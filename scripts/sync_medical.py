"""병원·약국 운영시간을 공공데이터(국립중앙의료원)에서 받아 지역별 파일로 저장한다. GitHub Actions 에서만 돈다."""
import json,os,re,socket,time
import xml.etree.ElementTree as ET
from collections import Counter
from urllib.parse import urlencode
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from sync_data import KEY,ROOT,TODAY,clean,region,reason
BASE="https://apis.data.go.kr/B552657/"
HOSP=BASE+"HsptlAsembySearchService/getHsptlMdcncListInfoInqire"
MOON=BASE+"HsptlAsembySearchService/getBabyListInfoInqire"
PHAR=BASE+"ErmctInsttInfoInqireService/getParmacyListInfoInqire"
EMER=BASE+"ErmctInfoInqireService/getEgytListInfoInqire"
OUT=ROOT/"public/med"
# 이름으로 나누는 진료과. 앞 글자 하나로 저장한다
KIDS={"n":"이비인후과","t":"치과","s":"피부과","y":"안과"}
ADULT={"o":"산부인과|산부의|여성의원|여성병원|여성전문","i":"내과|가정의학","b":"정형외과"}
def call(url,params):
    last=""
    for n in range(4):
        try:
            with urlopen(Request(url+"?"+urlencode({**params,"serviceKey":KEY}),headers={"User-Agent":"Slmamsaeng-DataSync/1.0"}),timeout=90) as f:raw=f.read()
            root=ET.fromstring(raw);code=clean(root.findtext(".//resultCode"))
            if code in ("00","0"):return root
            last="응답 코드 "+(code or clean(root.findtext(".//returnAuthMsg")) or "없음")
        except HTTPError as e:last="HTTP "+str(e.code)+reason(e)
        except Exception as e:last=type(e).__name__+" "+str(getattr(e,"reason",""))[:80]
        print("  다시 시도:",last,flush=True);time.sleep(5*(n+1))
    raise RuntimeError(last)
def rows(name,url,extra=None,size=1000):
    out=[];page=1
    while page<=130:
        root=call(url,{"pageNo":page,"numOfRows":size,**(extra or {})})
        items=[{c.tag:clean(c.text) for c in i} for i in root.iter("item")];total=int(clean(root.findtext(".//totalCount")) or 0)
        out+=items;print(name,page,"쪽",len(out),"/",total,flush=True)
        if not items or len(out)>=total:break
        page+=1
    if out:print(name,"항목 이름:",",".join(sorted({k for r in out[:300] for k in r})),flush=True)
    return out
def hm(v):
    v=re.sub(r"\D","",v or "")
    return v.zfill(4) if v and len(v)<=4 and int(v.zfill(4)[2:])<60 and int(v)<=3000 else ""
def times(r):
    """월~일, 공휴일 순서. 쉬는 날은 빈칸."""
    t=[]
    for d in range(1,9):
        s,c=hm(r.get(f"dutyTime{d}s")),hm(r.get(f"dutyTime{d}c"));t.append(s+c if s and c and s!=c else "")
    while t and not t[-1]:t.pop()
    return ",".join(t)
def merge(a,b):
    """낮 진료시간과 달빛(밤·휴일) 진료시간을 하루씩 합친다. 떨어져 있으면 / 로 나눈다."""
    A,B=(a.split(",")+[""]*8)[:8],(b.split(",")+[""]*8)[:8];out=[]
    for x,y in zip(A,B):
        t=sorted({v for v in (x,y) if v})
        if len(t)==2 and t[1][:4]<=t[0][4:] and t[0][:4]<t[0][4:] and t[1][:4]<t[1][4:]:t=[t[0][:4]+max(t[0][4:],t[1][4:])]
        out.append("/".join(t))
    while out and not out[-1]:out.pop()
    return ",".join(out)
def num(v):
    try:return round(float(v),5)
    except (TypeError,ValueError):return 0
def record(r,kind):
    p,city=region(r.get("dutyAddr"));name=r.get("dutyName","")
    if not p or not name:return None
    addr=re.sub(r"^\S+\s*","",r["dutyAddr"])
    return p,[name,city,addr,re.sub(r"[^\d-]","",r.get("dutyTel1","")),num(r.get("wgs84Lat")),num(r.get("wgs84Lon")),times(r),kind]
def lines(key,L):
    return '"'+key+'":[\n'+",\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in L)+"\n]"
def emergency():
    out=[]
    for r in rows("응급의료기관",EMER):
        x=record({**r,"dutyTel1":r.get("dutyTel3") or r.get("dutyTel1","")},r.get("dutyEmclsName",""))
        if x:out.append(x[1]+[x[0]])
    if len(out)<300:raise RuntimeError(f"응급실 건수가 너무 적음: {len(out)}")
    OUT.mkdir(parents=True,exist_ok=True);out.sort(key=lambda x:(x[8],x[1],x[0]))
    (OUT/"er.json").write_text("{"+lines("e",out)+"}\n")
    print("::notice::응급실 저장:",len(out),dict(Counter(x[7] for x in out)),"전화 없음",sum(not x[3] for x in out))
def others():
    """아이가 자주 가는 다른 과(-k)와 엄마 아빠 병원(-a)."""
    L=rows("전체 병·의원",HOSP)
    if len(L)<50000:raise RuntimeError(f"전체 병원 건수가 너무 적음: {len(L)}")
    data={};n=Counter();seen=set()
    for r in L:
        name=r.get("dutyName","")
        if r.get("hpid") in seen or re.search("한방|한의|요양",name):continue
        seen.add(r.get("hpid"))
        for box,M in(("k",KIDS),("a",ADULT)):
            c="".join(k for k,v in M.items() if re.search(v,name))
            if not c:continue
            x=record(r,c)
            if x:data.setdefault(x[0],{"k":[],"a":[]})[box].append(x[1]);n.update(c)
    for p,d in data.items():
        for b,v in d.items():
            v.sort(key=lambda x:(x[1],x[0],x[2]));(OUT/f"{p}-{b}.json").write_text("{"+lines(b,v)+"}\n")
    print("::notice::다른 과 저장:",dict(n),"지역",len(data))
def main():
    moon=rows("달빛어린이병원",MOON);ids={r.get("hpid") for r in moon}
    hosp=rows("소아청소년과",HOSP,{"QD":"D002"});phar=rows("약국",PHAR)
    if len(hosp)<1000 or len(phar)<10000 or len(moon)<50:raise RuntimeError(f"건수가 너무 적어 저장하지 않음: 병원 {len(hosp)}, 약국 {len(phar)}, 달빛 {len(moon)}")
    day={r.get("hpid"):times(r) for r in hosp}
    data={};seen=set();miss=Counter()
    for src,box,kind in ((moon,"h",2),(hosp,"h",None),(phar,"p",0)):
        for r in src:
            if (box,r.get("hpid")) in seen:continue
            k=kind if kind is not None else (2 if r.get("hpid") in ids else 1 if re.search("소아|아동|어린이|키즈|아이들",r.get("dutyName","")) and not re.search("재활|치과",r.get("dutyName","")) else 0)
            x=record(r,k)
            if not x:miss[clean(r.get("dutyAddr")).split(" ")[0][:12]]+=1;continue
            if k==2:x[1][6]=merge(day.get(r.get("hpid"),""),x[1][6])
            if k==0 and box=="h" and re.search("한방|한의|치과|요양|정신",x[1][0]):continue
            seen.add((box,r.get("hpid")));data.setdefault(x[0],{"h":[],"p":[]})[box].append(x[1])
    OUT.mkdir(parents=True,exist_ok=True)
    for p,d in data.items():
        for b in d.values():b.sort(key=lambda x:(x[1],x[0],x[2]))
        (OUT/(p+".json")).write_text('{"h":[\n'+",\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in d["h"])+'\n],"p":[\n'+",\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in d["p"])+"\n]}\n")
    # 내 주변 찾기에서 어느 지역 파일을 열지 고르는 데 쓰는 시군구 중심
    mid=lambda v:round(sorted(v)[len(v)//2],3);spot={}
    for p,d in data.items():
        for x in d["p"]:
            if x[4]:spot.setdefault((p,x[1]),[]).append(x)
    (OUT/"status.json").write_text(json.dumps({"updated":str(TODAY),"c":[[p,c,mid([x[4] for x in v]),mid([x[5] for x in v])] for (p,c),v in sorted(spot.items())]},ensure_ascii=False,separators=(",",":")))
    every=[x for d in data.values() for b in d.values() for x in b]
    print("::notice::병원·약국 저장:",", ".join(f"{p} 병원 {len(d['h'])} 약국 {len(d['p'])}" for p,d in sorted(data.items())))
    print("::notice::시간 있음",sum(bool(x[6]) for x in every),"좌표 있음",sum(bool(x[4]) for x in every),"전체",len(every),"달빛",sum(x[7]==2 for x in every),"공휴일 시간",sum(x[6].count(",")==7 for x in every),"지역 모름",dict(miss.most_common(5)))
if __name__=="__main__":
    # 서버에 연결이 안 되는 날은 오래 기다리지 않고 끝낸다. 예비 시간에 다시 받는다
    for n in range(4):
        try:socket.create_connection(("apis.data.go.kr",443),15).close();break
        except OSError as e:print("연결 확인 실패:",type(e).__name__,flush=True);time.sleep(10)
    else:print("::warning::공공데이터 서버에 연결되지 않아 병원·약국 자료를 어제 것으로 유지");raise SystemExit(0)
    # 하나가 실패해도 나머지는 저장하고, 실패한 것은 어제 자료를 그대로 쓴다
    DONE=OUT/"done.json";done=json.loads(DONE.read_text()) if DONE.exists() else {}
    for label,job in(("응급실",emergency),("소아과·약국",main),("다른 과",others)):
        if os.environ.get("SKIP_DONE") and done.get(label)==str(TODAY):print(label,"오늘 이미 받음");continue
        try:job();done[label]=str(TODAY);DONE.write_text(json.dumps(done,ensure_ascii=False)+"\n")
        except Exception as e:print("::warning::"+label+" 수집 실패:",str(e) if isinstance(e,RuntimeError) else type(e).__name__,flush=True)
