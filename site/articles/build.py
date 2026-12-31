# 글 원고(*.html) -> site/public/info/<slug>.html, sitemap.xml, rss.xml, robots.txt
# 도메인을 연결하면 BASE 를 바꾸고, 정식으로 여는 날 OPEN=True 로 바꾼다.
import glob,json,os,re
from html import escape as E
from email.utils import format_datetime
from datetime import datetime,timezone,timedelta
BASE='https://slmamsaeng.s753123.workers.dev';OPEN=False
P='/home/claude/site/public'
home=open('/home/claude/next/index.html').read()
logo=re.search(r'<a class="logo".*?</a>',home,re.S)[0].replace('#home','/')
tabs=re.search(r'<nav class="tabs".*?</nav>',home,re.S)[0].replace('href="#home"','href="/"').replace('href="#','href="/#').replace('href="/#info"','href="/#info" aria-current="true"')
base=re.search(r'<style>(:root.*?)</style>',home.replace('<style>\n','<style>'),re.S)[1]
top=re.search(r'<style>\s*(\.top\{.*?)</style>',home,re.S)[1]
css=base+top+'''
main{max-width:760px;margin:auto;padding:26px 20px 60px}
.crumb{font-size:14px;color:var(--soft)}.crumb a{display:inline-flex;align-items:center;min-height:44px}
.tag{display:inline-block;background:var(--mint);color:var(--green);font-weight:700;font-size:14px;border-radius:99px;padding:5px 14px}
h1{font-size:clamp(34px,8vw,50px);margin:12px 0 8px}.by{font-size:14px;color:var(--soft)}
main img{display:block;width:100%;height:auto;border-radius:22px;margin:24px 0}
article p{font-size:18px;line-height:1.85;margin:0 0 18px}
article h2{font-size:clamp(28px,6vw,36px);margin:58px 0 20px}article h3{font-size:clamp(23px,5vw,27px);margin:38px 0 14px;color:var(--green)}
article ul{padding-left:22px;margin:0 0 20px}article li{font-size:18px;line-height:1.7;margin-bottom:9px}article li::marker{color:var(--green)}
.key{background:#fff3c4;border-radius:22px;padding:24px 24px 6px;margin:0 0 28px}.key p{margin-bottom:14px}
.ask{background:var(--mint);border-radius:20px;padding:20px 22px 8px;margin:6px 0 20px}.ask>b{display:block;font-size:18px;margin-bottom:10px}
.say p{background:#d9effa;border-radius:20px 20px 20px 4px;padding:12px 20px;width:fit-content;margin-bottom:10px}.say{margin-bottom:24px}
table{width:100%;border-collapse:separate;border-spacing:0;margin:6px 0 22px;font-size:17px;line-height:1.55;border:1.5px solid var(--line);border-radius:18px;overflow:hidden}
th{background:var(--mint);text-align:left;color:var(--deep)}th,td{padding:13px 16px;vertical-align:top;width:50%}td{border-top:1.5px solid var(--line)}
.toc{border:1.5px solid var(--line);border-radius:18px;padding:8px 20px;margin:0 0 28px}.toc a{display:flex;align-items:center;min-height:46px;font-weight:600;text-decoration:none;font-size:17px}.toc a+a{border-top:1px solid var(--line)}.toc a:hover{color:var(--green)}
.chk{border:2px solid var(--green);border-radius:20px;padding:8px 20px}.chk label{display:flex;gap:14px;align-items:center;min-height:54px;font-size:18px;cursor:pointer}.chk label+label{border-top:1px solid var(--line)}.chk input{width:24px;height:24px;flex:none;accent-color:var(--green)}.chk label:has(:checked){color:var(--soft);text-decoration:line-through}
details{border-top:1.5px solid var(--line)}details:last-of-type{border-bottom:1.5px solid var(--line)}summary{cursor:pointer;font-weight:700;font-size:18px;padding:16px 0}
.srch{font-size:22px!important}.src li{font-size:15px;margin-bottom:6px}article .fine{font-size:14px;line-height:1.7}
.next{background:var(--mint);border-radius:24px;padding:26px 24px;margin-top:44px}.next h2{font-size:26px;margin-bottom:14px}.next .r{display:flex;flex-wrap:wrap;gap:10px}
footer{background:#f1f5f2;color:var(--soft);font-size:14px}footer .in{padding-block:26px}footer a{display:inline-flex;align-items:center;min-height:44px;margin-right:16px}
.top .btn{min-height:44px;padding:6px 16px;font-size:15px}
'''
js='''document.querySelectorAll('.chk').forEach(c=>{const k='sm-chk-'+c.dataset.key,b=[...c.querySelectorAll('input')];let v=[];try{v=JSON.parse(localStorage.getItem(k))||[]}catch{}b.forEach((x,i)=>{x.checked=!!v[i];x.onchange=()=>{try{localStorage.setItem(k,JSON.stringify(b.map(y=>+y.checked)))}catch{}}})})'''
A=[]
for f in sorted(glob.glob('/home/claude/articles/*.html')):
    s=open(f).read();m,body=re.match(r'<!--\n(.*?)\n-->\n(.*)',s,re.S).groups()
    a=dict(l.split(': ',1) for l in m.split('\n'));a['body']=body;A.append(a)
os.makedirs(P+'/info',exist_ok=True)
for a in A:
    url=f"{BASE}/info/{a['slug']}";img=f"{BASE}/img/{a['slug']}.jpg"
    toc=''.join(f'<a href="#{i}">{t}</a>' for i,t in re.findall(r'<h2 id="(\w+)">(.*?)</h2>',a['body']))
    ld=[{"@context":"https://schema.org","@type":"Article","headline":a['title'],"description":a['desc'],"image":[img],"datePublished":a['date'],"dateModified":a.get('mod',a['date']),"inLanguage":"ko","mainEntityOfPage":url,"author":{"@type":"Organization","name":"슬맘생","url":BASE+'/'},"publisher":{"@type":"Organization","name":"슬맘생"}},
        {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"슬맘생","item":BASE+'/'},{"@type":"ListItem","position":2,"name":a['h1'],"item":url}]}]
    d=a.get('mod',a['date']).split('-');day=f'{d[0]}년 {int(d[1])}월 {int(d[2])}일'
    h=f'''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(a['title'])}</title>
{'' if OPEN else '<meta name="robots" content="noindex">'}
<meta name="description" content="{E(a['desc'])}">
<link rel="canonical" href="{url}">
<link rel="icon" href="/favicon.svg">
<link rel="alternate" type="application/rss+xml" title="슬맘생 육아정보" href="/rss.xml">
<meta property="og:type" content="article"><meta property="og:site_name" content="슬맘생"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{E(a['title'])}"><meta property="og:description" content="{E(a['desc'])}"><meta property="og:url" content="{url}">
<meta property="og:image" content="{img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="675"><meta property="og:image:alt" content="{E(a['alt'])}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&display=swap">
<style>{css}</style>
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script>
</head>
<body>
<header class="top"><div class="in">{logo}{tabs}<a class="btn" href="/#home">출석하기</a></div></header>
<main><article>
<nav class="crumb" aria-label="현재 위치"><a href="/#info">육아정보로 돌아가기</a></nav>
<span class="tag">{E(a['tag'])}</span>
<h1>{E(a['h1'])}</h1>
<p class="by">슬맘생 · {day} 확인</p>
<img src="/img/{a['slug']}.webp" width="1200" height="675" fetchpriority="high" alt="{E(a['alt'])}">
{a['body'].replace('</div>',f'</div><nav class="toc" aria-label="목차">{toc}</nav>',1)}
</article>
<aside class="next"><h2>이어서 볼까요?</h2><div class="r"><a class="btn" href="/#info">우리 아이 맞춤 정보</a><a class="btn line" href="https://slmamsaeng.github.io/slmamsaeng/#find">우리동네 체험 찾기</a></div></aside>
</main>
<footer><div class="in"><p>슬맘생 · 임신부터 육아까지 함께해요</p><a href="https://cafe.naver.com/allbaby" target="_blank" rel="noopener">네이버 카페</a><a href="https://www.instagram.com/slmomsaeng/" target="_blank" rel="noopener">인스타그램</a><a href="/#partner">제휴·협업</a><a href="/#privacy"><b>개인정보처리방침</b></a></div></footer>
<script>{js}</script>
</body></html>'''
    open(f"{P}/info/{a['slug']}.html",'w').write(h)
A.sort(key=lambda a:a['date'],reverse=True)
u=''.join(f"<url><loc>{BASE}/info/{a['slug']}</loc><lastmod>{a.get('mod',a['date'])}</lastmod></url>" for a in A)
open(P+'/sitemap.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{BASE}/</loc></url>{u}</urlset>')
dt=lambda s:format_datetime(datetime.fromisoformat(s+'T09:00:00').replace(tzinfo=timezone(timedelta(hours=9))))
it=''.join(f"<item><title>{E(a['title'])}</title><link>{BASE}/info/{a['slug']}</link><guid>{BASE}/info/{a['slug']}</guid><description>{E(a['desc'])}</description><pubDate>{dt(a['date'])}</pubDate></item>" for a in A)
open(P+'/rss.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>슬맘생 육아정보</title><link>{BASE}/</link><description>임신부터 육아까지, 짧고 쉬운 육아정보</description><language>ko</language>{it}</channel></rss>')
open(P+'/robots.txt','w').write('User-agent: *\nAllow: /\nDisallow: /api/\n'+(f'Sitemap: {BASE}/sitemap.xml\n' if OPEN else ''))
print(len(A),'편',[ (a['slug'],len(re.sub('<[^>]+>','',a['body']))) for a in A])
