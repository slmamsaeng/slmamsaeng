"""Fetch public data only from GitHub Actions, never in a visitor browser."""
import datetime as dt, hashlib, html, json, os, re, sys, time
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit, unquote
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
TODAY=dt.datetime.now(ZoneInfo("Asia/Seoul")).date()
KEY_FORM=r"[0-9a-fA-F]{64}|[A-Za-z0-9+/]{86}=="
def tidy_key(raw):
    """붙여넣다가 섞인 빈칸, 줄바꿈, 앞뒤 글자를 걷어내고 인증키만 남긴다."""
    text=unquote(raw.strip());parts=text.split()
    for t in parts+["".join(parts)]:
        if re.fullmatch(KEY_FORM,t):return t
    found=re.search(r"(?<![0-9A-Za-z+/])(?:"+KEY_FORM+r")(?![0-9A-Za-z+/=])",text)
    return found.group(0) if found else text
KEY=tidy_key(os.environ.get("DATA_GO_KR_API_KEY",""))
REGIONS={"서울특별시":"서울","서울":"서울","경기도":"경기","경기":"경기","인천광역시":"인천","인천":"인천","부산광역시":"부산","부산":"부산","대구광역시":"대구","대구":"대구","대전광역시":"대전","대전":"대전","광주광역시":"광주","광주":"광주","울산광역시":"울산","울산":"울산","세종특별자치시":"세종","세종":"세종","강원특별자치도":"강원","강원도":"강원","강원":"강원","충청북도":"충북","충북":"충북","충청남도":"충남","충남":"충남","전북특별자치도":"전북","전라북도":"전북","전북":"전북","전라남도":"전남","전남":"전남","경상북도":"경북","경북":"경북","경상남도":"경남","경남":"경남","제주특별자치도":"제주","제주도":"제주","제주":"제주"}
EVENTS="https://api.data.go.kr/openapi/tn_pubr_public_pblprfr_event_info_api"
FESTIVAL="https://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api"
TOUR="https://apis.data.go.kr/B551011/KorService2"
WELFARE="https://api.odcloud.kr/api/gov24/v3"
ADULT=re.compile(r"모주|막걸리|전통주|와이너리|와인|맥주|양조|교사$|성지$|사지구")
FARM=re.compile(r"한우|젖소|가축|축산|사육|농업|농가|농기계|어업|양식|창업|귀농|종자|소상공인|기업|노인|어르신|보훈|유공|성폭력|성매매|학대|인신매매|스토킹|범죄|피해|진폐|기능보강|실내환경|운영 지원|기관 운영|기관 안내")
PARENT=re.compile(r"임산부|임신|출산|난임|신생아|영유아|유아|육아|보육|다자녀|한부모")
UNKNOWN={}
CHILD=re.compile(r"어린이|아동|유아|영유아|초등(?!대)|가족|키즈|동화|인형극|청소년|체험|가정|육아|출산|임신|부모|아이돌봄|보육")
SUPPORT=re.compile(r"임산부|임신|출산|난임|신생아|영유아|아동수당|부모급여|육아|보육|어린이집|유치원|아이돌봄|자녀|다자녀|양육|초등|아동|산모|산후")
def clean(v):
    return re.sub(r"\s+", " ",re.sub(r"<[^>]+>", " ",html.unescape(str(v or "")))).strip()
def val(r,*keys):
    return next((clean(r[k]) for k in keys if k in r and clean(r[k])),"")
def safeurl(v,fallback):
    v=clean(v)
    if v.startswith("www."): v="https://"+v
    try:
        p=urlsplit(v)
        return v if p.scheme in ("https","http") and p.netloc and not p.username and not p.password else fallback
    except ValueError:return fallback
def region(address):
    t=clean(address).split()
    if not t:return ("","")
    p=REGIONS.get(t[0],"")
    if t[0].startswith("전남광주") or t[0]=="광주특별시":   # 2026-07-01 통합. 화면의 지역 고르기는 옛 광주와 전남으로 나눈다
        p="광주" if len(t)>1 and t[1] in ("동구","서구","남구","북구","광산구") else "전남"
    if not p:
        if re.fullmatch(r"[가-힣]{2,14}(시|도)",t[0]):UNKNOWN[t[0]]=UNKNOWN.get(t[0],0)+1
        return ("","")
    if p=="세종":return p,"세종시"
    city=next((x for x in t[1:] if re.fullmatch(r"[가-힣]+[시군구]",x)),"")
    return p,city
def date(v):
    s=re.sub(r"[^0-9]","",str(v or ""))
    try:return dt.datetime.strptime(s[:8],"%Y%m%d").date()
    except ValueError:return None
class ApiError(RuntimeError):
    pass
REASONS=("SERVICE_KEY_IS_NOT_REGISTERED_ERROR","SERVICE_KEY_IS_NOT_REGISTERED","SERVICE_ACCESS_DENIED_ERROR","SERVICE_ACCESS_DENIED","LIMITED_NUMBER_OF_SERVICE_REQUESTS","DEADLINE_HAS_EXPIRED","UNREGISTERED_IP","INVALID_REQUEST_PARAMETER_ERROR","등록되지 않은 인증키","인증키는 필수","Unauthorized","Forbidden")
def reason(exc):
    """거부 응답에서 미리 정한 문구만 골라낸다. 응답 원문과 인증키는 기록하지 않는다."""
    try:body=exc.read(4000).decode("utf-8","replace")
    except Exception:return ""
    return next((" / "+x for x in REASONS if x.lower() in body.lower()),"")
def key_shape():
    """인증키 값 대신 모양만 확인한다."""
    if not KEY:return "비어 있음"
    if re.search(r"\s",KEY):return "빈칸으로 나뉜 "+str(len(KEY.split()))+"조각이고, 글자 수는 "+", ".join(str(len(x)) for x in KEY.split()[:6])
    if re.fullmatch(KEY_FORM,KEY):return "정상"
    if "=" in KEY[:-2] or ":" in KEY or KEY.startswith("DATA_GO"):return "키가 아닌 다른 글자가 섞인 것으로 보임"
    return "공공데이터포털 인증키 모양과 다름 (일부만 복사됐을 수 있음)"
def req(url,params):
    if not KEY:raise ApiError("DATA_GO_KR_API_KEY is not configured")
    query=dict(params,serviceKey=KEY)
    last="unknown error"
    for attempt in range(4):
        print("Request",urlsplit(url).netloc,urlsplit(url).path,"page",params.get("pageNo",params.get("page",1)),"attempt",attempt+1,flush=True)
        try:
            with urlopen(Request(url+"?"+urlencode(query),headers={"User-Agent":"Slmamsaeng-DataSync/1.0","Accept":"application/json"}),timeout=90) as f:
                raw=f.read().decode("utf-8-sig")
            try:
                result=json.loads(raw)
            except ValueError:
                known=next((s for s in ("SERVICE_KEY_IS_NOT_REGISTERED_ERROR","SERVICE_KEY_IS_NOT_REGISTERED","SERVICE_ACCESS_DENIED_ERROR","LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR","INVALID_REQUEST_PARAMETER_ERROR") if s in raw),"non-JSON response")
                raise ApiError(known) from None
            if not isinstance(result,dict):raise ApiError("Expected JSON object")
            return result
        except HTTPError as exc:
            last="HTTP "+str(exc.code)+reason(exc)
            if exc.code not in (408,429,500,502,503,504):raise ApiError(last) from None
        except ApiError:
            raise
        except (TimeoutError,URLError) as exc:
            last="Network "+type(getattr(exc,"reason",exc)).__name__
        except Exception as exc:
            last=type(exc).__name__
        print("Request failed:",last,flush=True)
        if attempt<3:time.sleep(4*(attempt+1))
    raise ApiError(last+" (page "+str(params.get("pageNo",params.get("page",1)))+")")
def shape(v,depth=0):
    """값은 빼고 항목 이름만 보여준다."""
    if isinstance(v,dict) and depth<3:return "{"+",".join(re.sub(r"[^\w가-힣]","",str(k))[:24]+shape(x,depth+1) for k,x in list(v.items())[:6])+"}"
    return "[]" if isinstance(v,list) else ""
def standard_rows(url,extra=None,size=100,max_pages=400):
    out=[]
    for n in range(1,max_pages+1):
        j=req(url,{"pageNo":n,"numOfRows":size,**({"type":"json"} if not extra or "_type" not in extra else {}),**(extra or {})})
        response=j.get("response") or j          # 바깥 response 없이 바로 header, body 를 주는 곳도 있다
        header=response.get("header") or {}
        if not header and not isinstance(response.get("body"),dict):raise ApiError("다른 응답 형식: "+shape(j))
        if str(header.get("resultCode","")) not in ("0","00","0000"):raise ApiError("API resultCode="+re.sub(r"[^A-Za-z0-9_-]","",str(header.get("resultCode","missing")))[:40])
        b=response.get("body",{})
        items=b.get("items") or []
        if isinstance(items,dict):items=items.get("item",[])
        if isinstance(items,dict):items=[items]
        if not isinstance(items,list):raise RuntimeError("Unexpected response structure")
        out.extend(items)
        total=int(b.get("totalCount",len(out)))
        if len(out)>=total or not items:return out
    raise RuntimeError("Pagination limit reached; previous successful records retained")
def tourism_rows(endpoint,params,size=200,max_pages=100):
    return standard_rows(TOUR+"/"+endpoint,{"MobileOS":"ETC","MobileApp":"SLMAMSAENG","_type":"json",**params},size,max_pages)
def benefit_rows():
    out=[]
    for n in range(1,201):
        j=req(WELFARE+"/serviceList",{"page":n,"perPage":500,"returnType":"JSON"})
        rows=j.get("data")
        if not isinstance(rows,list):raise RuntimeError("Unexpected welfare response")
        out.extend(rows)
        if len(out)>=int(j.get("totalCount",len(out))) or not rows:return out
    raise RuntimeError("Welfare pagination limit reached")
def record(source,p,c,title,cat,cost,age,schedule,apply,desc,url,start="",end=""):
    ident=hashlib.sha256("|".join((source,p,c,title,schedule)).encode()).hexdigest()[:18]
    return [source+"-"+ident,p,c,title[:150],cat,cost[:80],age[:160],schedule[:100],apply[:180],desc[:450],url,start,end]
def norm_event(r,festival=False):
    title=val(r,"fstvlNm" if festival else "eventNm","축제명","행사명")
    desc=val(r,"fstvlCo" if festival else "eventCo","행사내용","축제내용")
    p,c=region(val(r,"rdnmadr","lnmadr","소재지도로명주소","소재지지번주소","opar"))
    start=date(val(r,"fstvlStartDate" if festival else "eventStartDate","행사시작일자","축제시작일자"))
    end=date(val(r,"fstvlEndDate" if festival else "eventEndDate","행사종료일자","축제종료일자"))
    if not title or not p or not end or end<TODAY or (not festival and not CHILD.search(title+" "+desc)):return None
    fallback="https://www.data.go.kr/data/"+("15013104" if festival else "15013106")+"/standard.do"
    return record("festival" if festival else "event",p,c,title,"지역축제" if festival else "공연·행사",val(r,"chrgeInfo","admfee","요금정보","관람요금") or "비용 확인",val(r,"entncAge","입장연령") or "대상 확인",f"{start or '시작일 확인'} ~ {end}",val(r,"presnatnInfo","예매정보") or "공식 안내 확인",desc or "공공데이터포털 등록 정보",safeurl(val(r,"homepageUrl","homepage","홈페이지주소"),fallback))
# 이름에 '체험', '가족', '동화'가 들어가 섞이지만 아이와 갈 곳이 아닌 곳: 학교 건물, 묘지, 절 이름, 술 체험
NOT_TRIP=re.compile(r'(초등학교|분교)\)?(본관동|\s*강당)?$|묘지|묘역|추모|^동화사|사가정|^호가정$|처음처럼|맥주|소주|막걸리|와이너리|양조')
def norm_tour(r):
    title=val(r,"title");p,c=region(val(r,"addr1"))
    if not title or not p or not CHILD.search(title) or ADULT.search(title) or NOT_TRIP.search(title):return None
    return record("tour",p,c,title,"가족 나들이","비용 확인","대상 확인","운영일 확인","방문 전 전화 확인",val(r,"addr1","addr2") or "공식 관광 정보","https://map.naver.com/p/search/"+quote(clean(c+" "+title),safe=""))
def norm_benefit(r):
    title=val(r,"서비스명");desc=val(r,"서비스목적요약","지원내용")
    if not title or FARM.search(title):return None
    if not SUPPORT.search(title) and not PARENT.search(val(r,"지원대상")):return None
    org=val(r,"소관기관명");p,c=region(org)
    kind=val(r,"소관기관유형");p=p or ("전국" if "중앙" in kind else "")
    if not p:return None
    cat="보육·교육" if re.search("어린이집|유치원|보육|초등|교육",title) else "출산·육아 지원"
    return record("benefit",p,c,title,cat,val(r,"지원유형") or "조건 확인",val(r,"지원대상") or "지원조건 확인",val(r,"신청기한") or "신청 기간 확인",val(r,"신청방법") or "공식 안내 확인",val(r,"지원내용","서비스목적요약"),safeurl(val(r,"상세조회URL"),"https://www.gov.kr/portal/rcvfvrSvc/main"))
def load_cache():
    try:return json.loads((ROOT/"data/cache.json").read_text())
    except (OSError,ValueError):return {}
def main():
    cache=load_cache();status={};seen=set();total=0
    jobs=[("event","공연행사",lambda:standard_rows(EVENTS),norm_event),("festival","문화축제",lambda:standard_rows(FESTIVAL),lambda r:norm_event(r,True)),("tour","관광정보",lambda:tourism_rows("areaBasedList2",{"contentTypeId":"12","arrange":"A"}),norm_tour),("benefit","육아지원",benefit_rows,norm_benefit)]
    print("::warning::인증키 모양: "+key_shape(),flush=True)
    for code,label,fetch,normalize in jobs:
        print(label,"수집 시작",flush=True)
        try:
            rows=fetch();data=[v for r in rows if (v:=normalize(r))]
            cache[code]={"updated":str(TODAY),"records":data}
            status[label]=str(TODAY)
            print(label,"수집 완료",len(data),"건")
        except Exception as exc:
            status[label]=cache.get(code,{}).get("updated","미수집")+" (갱신 실패)"
            print("::warning::"+label+" 수집 실패: "+(str(exc) if isinstance(exc,ApiError) else type(exc).__name__),flush=True)
    if UNKNOWN:print("::warning::모르는 지역 이름: "+", ".join(k+" "+str(v) for k,v in sorted(UNKNOWN.items(),key=lambda x:-x[1])[:8]),flush=True)
    records=[]
    for src in cache.values():
        for e in src.get("records",[]):
            # Remove dated events that ended even if one source temporarily failed.
            dates=re.findall(r"\d{4}-\d{2}-\d{2}",e[7])
            if e[4] in ("공연·행사","지역축제") and dates and date(dates[-1])<TODAY:continue
            signature=(e[1],e[2],re.sub(r"\W","",e[3]),e[7])
            if signature not in seen:seen.add(signature);records.append(e)
    (ROOT/"data/cache.json").write_text(json.dumps(cache,ensure_ascii=False,separators=(",",":")))
    # JSON in an external JavaScript file, not inline script. No API key is persisted.
    (ROOT/"public/live-data.js").write_text("const liveExperiences="+json.dumps(records,ensure_ascii=False)+";\nconst sourceUpdateStatus="+json.dumps(status,ensure_ascii=False)+";\n")
    print("Total normalized",len(records))
if __name__=="__main__":main()
