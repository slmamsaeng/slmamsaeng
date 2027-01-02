import {DatabaseSync} from 'node:sqlite';import {handle,SCHEMA,sendGift,lookup,goodsInfo,bizMoney} from '../src/api.js';import assert from 'node:assert';import {SEED} from '../src/seed.js';
const d=new DatabaseSync(':memory:');SCHEMA.forEach(s=>d.exec(s));
const st=(sql,a=[])=>({bind:(...x)=>st(sql,x),_r(){const r=d.prepare(sql).run(...a);const c=/^\s*(INSERT|UPDATE|DELETE)/i.test(sql)?Number(r.changes):0;return{meta:{changes:c}}},async run(){return this._r()},async all(){return{results:d.prepare(sql).all(...a).map(o=>({...o}))}},async first(){const r=d.prepare(sql).get(...a);return r?{...r}:null}});
const db={prepare:s=>st(s),async batch(l){d.exec('BEGIN');try{const r=l.map(s=>s._r());d.exec('COMMIT');return r}catch(e){d.exec('ROLLBACK');throw e}}};
let now=Date.parse('2027-01-04T03:00:00Z'),sent=[],mode='sent';
const env={GIFTISHOW_CODE:'a',GIFTISHOW_TOKEN:'b',GIFTISHOW_USER:'c',GIFTISHOW_CALLBACK:'d',PHONE_SALT:'s'};
const send=async o=>{sent.push(o.id);if(mode==='throw')throw 1;return{state:mode,message:'m',gift:'1'}};
const tels={};const call=async(user,b,o={})=>{if(b?.action==='join')b={terms:true,name:'홍길동',birth:'1990-01-01',phone:tels[user.id]??='0101'+String(1e6+Object.keys(tels).length).padStart(7,'0'),...b};const r=await handle(new Request('https://x/api/slmam?view=admin',b?{method:'POST',headers:{'Content-Type':'application/json','X-Slmam':'1'},body:JSON.stringify(b)}:{}),{db,user,env,now,send,...o});return{s:r.status,...await r.json()}};
const A={id:'adm',admin:true},U={id:'u1'},V={id:'u2'},rid=()=>'sm'+crypto.randomUUID().replaceAll('-','').slice(0,20),tel={phone:'010-1234-5678',agree:true};
assert.equal((await call(null)).signed,false);assert.equal((await call(U,{action:'admin.pause'})).s,403);assert(!(await call(U)).A);
await call(A,{action:'admin.product',name:'커피',brand:'카페',kind:'커피',code:'G1',cost:4000,price:120,stock:1,shown:1});
await call(A,{action:'admin.round',id:1,product:1,capacity:20,prizes:3});
assert.equal((await call(U,{action:'join',nick:'초록맘',agree:true})).points,100);assert((await call(V,{action:'join',nick:'초록맘',agree:true})).error);
let r=await call(U,{action:'attend'});assert.equal(r.points,110);assert(r.did.att);assert.equal(r.week,1);assert((await call(U,{action:'attend'})).error);
let id=rid();assert.match((await call(U,{action:'buy',id,product:1,...tel})).error,/모자라/);
for(let i=2;i<=7;i++){now+=864e5;r=await call(U,{action:'attend'});assert.equal(r.week,i)}assert.equal(r.points,220);
now+=864e5;assert.equal((await call(U)).week,0);assert.equal((await call(U,{action:'attend'})).week,1);
r=await Promise.all([1,2,3].map(()=>call(U,{action:'buy',id,product:1,...tel})));r=await call(U);assert.equal(r.points,110);assert.equal(r.orders.length,1);assert.equal(r.shop[0].stock,0);
assert.match((await call(U,{action:'buy',id:rid(),product:1,...tel})).error,/품절/);
mode='throw';assert((await call(A,{action:'admin.approve',id})).error);assert.equal((await call(A)).A.orders[0].status,'check');assert.match((await call(A,{action:'admin.approve',id})).error,/이미/);assert.equal(sent.length,1);
await call(A,{action:'admin.reject',id});await call(A,{action:'admin.reject',id});r=await call(U);assert.equal(r.points,230);assert.equal(r.shop[0].stock,1);
id=rid();await call(U,{action:'buy',id,product:1,...tel});mode='sent';await Promise.all([1,2].map(()=>call(A,{action:'admin.approve',id})));assert.equal(sent.length,2);r=await call(A);let o=r.A.orders.find(x=>x.id===id);assert.equal(o.status,'sent');assert.equal(o.phone,'5678');
await call(U,{action:'review',id,review:'굿'});assert.equal((await call(null)).feed.length,0);await call(A,{action:'admin.moderate',id,publish:true,review:'굿'});r=await call(U);assert.equal(r.points,210);assert.equal(r.feed.length,1);
let wins=0,ws=[];for(let i=0;i<25;i++){const u={id:'m'+i};await call(u,{action:'join',nick:'회원'+i,agree:true});await call(u,{action:'draw',round:1,follow:true,like:true});const x=await call(u,{action:'draw',round:1,follow:true,like:true});if(i<20){assert.equal(x.entries.length,1);if(x.entries[0].won){wins++;ws.push([u,x.entries[0].id])}else assert.equal(x.points,110)}else assert(x.error)}
assert.equal(wins,3);await call(ws[0][0],{action:'claim',id:ws[0][1],...tel});assert.match((await call(ws[1][0],{action:'claim',id:ws[1][1],...tel})).error,/번호/);assert(( await call(U,{action:'claim',id:ws[2][1],...tel})).error);
const base={join:100,att:10,streak:50,game:10,review:100,lose:10,report:300,refBy:500,refNew:500,refDay:3,refPost:3,dayMax:5000,auto:0,r1:1000,r2:500,r3:100};await call(A,{action:'admin.settings',...base});id=(await call(ws[0][0])).orders[0].id;assert.match((await call(A,{action:'admin.approve',id})).error,/한도/);assert.match((await call(A,{action:'admin.approve',id},{env:{PHONE_SALT:'s'}})).error,/키/);
await call(A,{action:'admin.done',id});assert.equal((await call(ws[0][0])).orders[0].status,'sent');
assert((await call(A,{action:'admin.grant',nick:'초록맘',amt:-9999,why:'x',id:'1'})).error);await call(A,{action:'admin.grant',nick:'초록맘',amt:5,why:'x',id:'2'});assert.equal((await call(U)).points,215);
await call(A,{action:'admin.block',nick:'초록맘',block:true});assert((await call(U,{action:'attend'})).error);
const L=ws[0][0];assert(!(await call(L,{action:'leave'})).error);r=await call(L);assert.equal(r.member,null);assert.equal(r.points,0);assert.match((await call(L,{action:'join',nick:'또왔어',agree:true})).error,/30일/);assert(!JSON.stringify(d.prepare('SELECT * FROM sm_orders').all()).includes('"m'+L.id.slice(1)+'"'));now+=31*864e5;assert(!(await call(L,{action:'join',nick:'또왔어',agree:true})).error);
const N={id:'new'};for(const [x,re] of [[{birth:'2015-01-01'},/14세/],[{birth:'1990-02-30'},/생년월일/],[{name:'1'},/이름/],[{phone:'123'},/휴대폰/],[{agree:false},/동의/],[{phone:tels['m5']},/이미/]])assert.match((await call(N,{action:'join',nick:'새회원',agree:true,...x})).error,re);
d.exec("INSERT INTO sm_members(uid,nick,at) VALUES('old','옛회원',1)");r=await call({id:'old'});assert.equal(r.member,null);assert.equal(r.nick,'옛회원');assert.match((await call({id:'old'},{action:'attend'})).error,/회원가입/);r=await call({id:'old'},{action:'join',nick:'옛회원',agree:true});assert.equal(r.points,100);r=await call({id:'old'},{action:'join',nick:'옛회원2',agree:true});assert.equal(r.points,100);assert.equal(r.member.nick,'옛회원2');
r=await call(A);assert(!JSON.stringify(r.A.members).includes('홍길동')&&!JSON.stringify(r.A.members).includes(tels.old));r=await call(A,{action:'admin.who',nick:'옛회원2'});assert.equal(r.A.who.name,'홍길동');assert((await call({id:'old'},{action:'admin.who',nick:'옛회원2'})).s===403);
for(const [q,n] of [['옛회원2',1],['홍길동',99],[tels.old.slice(-4),1],['없는사람',0],['',99]]){r=await call(A,{action:'admin.find',q});assert(n===99?r.A.found.length>5:r.A.found.length===n,q)}assert.equal((await call(A,{action:'admin.find',q:'옛회원2'})).A.found[0].phone,tels.old);assert.equal((await call({id:'old'},{action:'admin.find',q:''})).s,403);
await call({id:'old'},{action:'leave'});assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_profiles WHERE uid='old'").get().n,0);assert.match((await call({id:'other'},{action:'join',nick:'다른',agree:true,phone:tels.old})).error,/30일/);
const PT={action:'partner',company:'체험농장',person:'김담당',phone:'054-123-4567',email:'',kind:'회원 혜택',area:'경북 구미시',link:'',body:'함께해요',agree:true};
assert((await call(null,PT)).ok);for(const x of [{agree:false},{phone:'1'},{email:'x'},{link:'javascript:alert(1)'},{company:''}])assert((await call(null,{...PT,...x})).error,JSON.stringify(x));assert((await call(null,{...PT,site:'bot'})).ok);await call(null,PT);await call(null,PT);assert.match((await call(null,PT)).error,/내일/);
r=await call(A);assert.equal(r.A.partners.length,3);await call(A,{action:'admin.partner',id:r.A.partners[0].id,status:'talk'});await call(A,{action:'admin.partner',id:r.A.partners[1].id,remove:true});r=await call(A);assert.equal(r.A.partners.length,2);assert.equal((await call(U,{action:'admin.partner',id:1,remove:true})).s,403);assert(!JSON.stringify(await call(U)).includes('체험농장'));
{ // 게임 순위
const E={...env,ADMIN_IDS:'adm'},P=[1,2,3,4].map(i=>({id:'p'+i})),c=(u,b)=>call(u,b,{env:E,...(b?.q?{}:{})});for(const[i,p]of P.entries())await c(p,{action:'join',nick:'선수'+(i+1),agree:true});await c(A,{action:'join',nick:'운영자',agree:true});
now=Date.parse('2027-05-10T03:00:00Z');const play=async(u,g,score,sec)=>{const s=await c(u,{action:'game.start',game:g});now+=sec*1e3;return[await c(u,{action:'game',run:s.run,score}),s.run]};
const rk=async u=>(await(await handle(new Request('https://x/api/slmam?view=rank'),{db,user:u,env:E,now})).json()).rank;
let[x,run1]=await play(P[0],'merge',1000,100);assert.equal(x.points,110);assert.equal(x.rank.top[0].nick,'선수1');assert.match((await c(P[0],{action:'game',run:run1,score:2000})).error,/이미/);
assert.match((await play(P[1],'merge',99999,10))[0].error,/확인하지 못해/);assert.match((await play(P[1],'toy',500,3))[0].error,/확인하지 못해/);assert.match((await c(P[1],{action:'game.start',game:'__proto__'})).error,/잘못/);
assert((await c(P[1],{action:'game',run:(await c(P[2],{action:'game.start',game:'toy'})).run,score:1})).error);
await play(P[1],'merge',500,60);await play(P[1],'toy',300,31);await play(P[2],'toy',150,31);await play(P[3],'merge',100,20);await play(A,'merge',1500,100);await play(P[0],'merge',200,50);
let r1=await rk(P[3]);assert.deepEqual(r1.top.map(t=>[t.nick,t.total]),[['선수1',1000],['선수2',800],['선수3',150],['선수4',100]]);assert(r1.top[3].me&&!JSON.stringify(r1).includes('"p1"'));assert.equal(r1.boards.merge[0].score,1000);assert((await rk(null)).top.length===4);assert((await rk(A)).admin);
assert((await c(A,{action:'admin.award',month:'2027-05'})).error);now=Date.parse('2027-06-01T00:00:00Z');assert.equal((await rk(null)).top.length,0);
const ad=async()=>(await c(A)).A.rank;let q=await ad();assert(!q.paid);assert.equal(q.last[0].nick,'선수1');assert.equal((await c(P[0],{action:'admin.award',month:'2027-05'})).s,403);
const b4=(await c(P[0])).points;const two=await Promise.all([1,2].map(()=>c(A,{action:'admin.award',month:'2027-05'})));assert.equal(two.filter(t=>t.error).length,1);
assert.equal((await c(P[0])).points,b4+1000);assert((await c(P[1])).ledger[0].amt===500&&(await c(P[2])).ledger[0].amt===100);assert.equal((await rk(null)).past.length,3);assert((await ad()).paid);
await play(P[0],'hush',50,10);await c(A,{action:'admin.block',nick:'선수1',block:true});assert.equal((await rk(null)).top.length,0);await c(A,{action:'admin.block',nick:'선수1',block:false});assert.equal((await rk(null)).top.length,1);await c(A,{action:'admin.unscore',nick:'선수1',month:'2027-06'});assert.equal((await rk(null)).top.length,0);
await c(P[0],{action:'leave'});assert.equal((await rk(null)).past[0].nick,null);}
{ // 아이 정보. 다섯까지, 몇째인지 고른다
const c=(u,b)=>call(u,b),B={id:'bb1'},ok1={action:'baby',ord:1,name:'콩이',kind:'baby',date:'2026-09-01',region:'경기',city:'수원시',agree:true};now=Date.parse('2027-01-10T03:00:00Z');
const names=r=>r.kids.map(k=>k.ord+k.name).join();
assert((await c(B,ok1)).error);await c(B,{action:'join',nick:'콩이맘',agree:true});assert.deepEqual((await c(B)).kids,[]);assert.match((await c(B,{...ok1,agree:undefined})).error,/동의/);
for(const x of[{date:'2026-02-30'},{date:'1990-01-01'},{kind:'x'},{name:'가'.repeat(13)},{region:'<b>'},{ord:0},{ord:6},{ord:'1'},{ord:undefined},{from:3}])assert((await c(B,{...ok1,...x})).error);
assert.deepEqual((await c(B,ok1)).kids,[{ord:1,name:'콩이',kind:'baby',date:'2026-09-01',region:'경기',city:'수원시'}]);assert(!(await c(U)).kids?.length);assert(!JSON.stringify((await c(A)).A).includes('콩이"'));
assert.match((await c(B,{...ok1,name:'팥이'})).error,/이미/);assert.equal(names(await c(B,{...ok1,ord:2,name:'팥이',region:'서울',city:'마포구'})),'1콩이,2팥이');
assert((await c(B)).kids.every(k=>k.region==='서울'&&k.city==='마포구'));
assert.equal(names(await c(B,{...ok1,from:2,ord:1,name:'팥이'})),'1팥이,2콩이');assert.equal(names(await c(B,{...ok1,from:2,ord:4,name:'콩이'})),'1팥이,4콩이');
assert.equal(names(await c(B,{action:'baby',remove:true,ord:1})),'4콩이');assert((await c(B,{action:'baby',remove:true})).error);
d.prepare("INSERT INTO sm_baby VALUES('old','옛콩이','baby','2026-09-01','경기','',1)").run();SCHEMA.forEach(x=>d.exec(x));assert.equal(d.prepare("SELECT name||ord n FROM sm_kids WHERE uid='old'").get().n,'옛콩이1');assert.equal(d.prepare('SELECT COUNT(*) n FROM sm_baby').get().n,0);d.exec("DELETE FROM sm_kids WHERE uid='old'");
await c(B,{action:'leave'});assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_kids").get().n,0);}
{ // 제보
const c=(u,b)=>call(u,b),B={id:'rp1'},ok1={action:'report',kind:'고장 났어요',page:'미니게임',body:'버튼이 눌리지 않아요'};now=Date.parse('2027-03-10T03:00:00Z');
assert((await c(B,ok1)).error);await c(B,{action:'join',nick:'제보맘',agree:true});for(const x of[{kind:'x'},{body:'짧다'},{body:'가'.repeat(1001)},{page:'가'.repeat(81)}])assert((await c(B,{...ok1,...x})).error);
let r=await c(B,ok1);assert.equal(r.reports.length,1);assert(!(await c(U)).reports.length);assert.equal((await c(U,{action:'admin.report',id:1,status:'done',reply:'x'})).s,403);
const id=(await c(A)).A.reports[0].id;r=await c(A,{action:'admin.report',id,status:'done',reply:'고쳤어요'});assert.equal(r.A.reports[0].nick,'제보맘');r=await c(B);assert.deepEqual([r.reports[0].reply,r.reports[0].fresh,r.reports[0].status],['고쳤어요',1,'done']);assert.equal((await c(B,{action:'report.seen'})).reports[0].fresh,0);
await c(A,{action:'admin.report',id,status:'look',reply:'고쳤어요'});assert.equal((await c(B)).reports[0].fresh,0);
{const p0=(await c(B)).points;const two=await Promise.all([1,2].map(()=>c(A,{action:'admin.report',id,status:'done',reply:'고쳤어요',reward:true})));assert.equal(two.filter(t=>t.error).length,1);const z=await c(B);assert.equal(z.points,p0+300);assert.deepEqual([z.reports[0].paid,z.reports[0].fresh,z.reports[0].status],[300,1,'done']);assert.equal((await c(B,{action:'admin.report',id,reward:true})).s,403)}
for(let i=0;i<9;i++)assert(!(await c(B,ok1)).error);assert.match((await c(B,ok1)).error,/하루/);await c(A,{action:'admin.block',nick:'제보맘',block:true});now+=2*864e5;assert(!(await c(B,ok1)).error);await c(A,{action:'admin.block',nick:'제보맘',block:false});
await c(B,{action:'leave'});assert.equal(d.prepare('SELECT COUNT(*) n FROM sm_reports').get().n,0);}
let body;const ok=await sendGift({id:'t',code:'G',phone:'010',name:'n'},env,async(u,x)=>{body=x.body;return new Response('{"code":"0000","result":{"code":"0000","result":{"orderNo":"9"}}}')});assert.equal(ok.state,'sent');assert.equal(ok.gift,'9');assert.equal(body.get('api_code'),'0204');
{ // 규격서 v1.06 응답
const R=o=>new Response(JSON.stringify(o)),O={id:'t',code:'G',phone:'010',name:'n'},seq=(...l)=>{const calls=[];const f=async(u,x)=>{calls.push([u.split('bizApi/')[1],Object.fromEntries(x.body)]);const v=l.shift();if(v==='x')throw Error('시간 초과');return R(v)};f.calls=calls;return f};
const E2={GIFTISHOW_CODE:'a',GIFTISHOW_TOKEN:'b',GIFTISHOW_USER:'c'},OK={code:'0000',message:'정상'};
let f=seq({code:'0000',result:{code:'0000',result:{orderNo:'1',code:'ERR0999',message:'매체에 등록된 상품이 없습니다.'}}},{code:'0000',result:{code:'0000',result:null}}),x=await sendGift(O,E2,f);
assert.equal(x.state,'wait');assert(x.fresh);assert.match(x.message,/돌려받/);assert.deepEqual(f.calls.map(c=>[c[0],c[1].api_code]),[['send','0204'],['sendFail/cancel','0205']]);assert.equal(f.calls[0][1].callback_no,'15886474');assert(f.calls[0][1].mms_title.length<=10);
x=await sendGift(O,E2,seq({code:'0000',result:{code:'0000',result:{orderNo:'1',code:'ERR0999'}}},{code:'ERR0805'}));assert.equal(x.state,'check');
x=await sendGift(O,E2,seq({code:'E0010',message:'x',result:null}));assert.equal(x.state,'wait');assert(!x.fresh);assert.match(x.message,/충전/);
f=seq('x',OK);x=await sendGift({...O,tr:'t1'},E2,f);assert.equal(x.state,'wait');assert(x.fresh);assert.equal(f.calls[1][0],'cancel');assert.equal(f.calls[1][1].tr_id,'t1');
assert.equal((await sendGift(O,E2,seq('x',{code:'ERR0214'}))).state,'check');assert.equal((await sendGift(O,E2,seq('x','x'))).state,'check');assert.equal((await sendGift(O,E2,seq({code:'ERR0215'}))).state,'check');
const cp=(p,s)=>({code:'0000',result:[{couponInfoList:[{pinStatusCd:p,sendStatusCd:s}],resCode:'0000'}]});
assert.equal((await lookup('t',E2,seq(cp('01','발송완료')))).state,'sent');assert.equal((await lookup('t',E2,seq(cp('07','발송완료')))).state,'wait');assert.equal((await lookup('t',E2,seq({code:'0000',result:[]}))).state,'check');
assert.equal(await bizMoney(E2,seq({code:'0000',message:'',balance:'250000'})),250000);const g=await goodsInfo('G00000280811',E2,seq({code:'0000',result:{goodsDetail:{goodsName:'비타',brandName:'세븐',discountPrice:750,salePrice:800,limitDay:30,goodsStateCd:'SALE',goodsTypeDtlNm:'편의점'}}}));assert.equal(g.cost,750);assert(g.on);
// 실패 → 새 거래번호로 재발송 → 발송 취소와 포인트 환급
const M={id:'gg1'},EV={...E2,PHONE_SALT:'s'},go=(b,...l)=>{const n=seq(...l);return call(A,b,{env:EV,send:(o,e)=>sendGift(o,e,n),net:n}).then(r=>({...r,calls:n.calls}))};now=Date.parse('2027-08-10T03:00:00Z');
await call(M,{action:'join',nick:'선물맘',agree:true});await call(A,{action:'admin.grant',nick:'선물맘',amt:5000,why:'시험',id:rid()});await call(A,{action:'admin.product',name:'빵',brand:'빵집',kind:'빵',code:'G2',cost:1000,price:1500,stock:3,shown:1});
const pid=(await call(A)).A.products.at(-1).id,oid=rid();await call(M,{action:'buy',id:oid,product:pid,...tel});const st1=async()=>(await call(A)).A.orders.find(o=>o.id===oid);
let y=await go({action:'admin.approve',id:oid},{code:'0000',result:{code:'0000',result:{orderNo:'1',code:'ERR0999'}}},{code:'0000'});assert(y.error);assert.equal((await st1()).status,'wait');assert.equal(y.calls[0][1].tr_id,oid);
y=await go({action:'admin.approve',id:oid},{code:'0000',result:{code:'0000',result:{orderNo:'77'}}});assert(!y.error,y.error);assert.equal((await st1()).status,'sent');assert.equal(y.calls[0][1].tr_id,oid+'r1');assert(y.calls[0][1].tr_id.length<=25);
const p0=(await call(M)).points;y=await go({action:'admin.cancel',id:oid},{code:'COUPON.0007'});assert.match(y.error,/사용한/);assert.equal((await st1()).status,'sent');
y=await go({action:'admin.cancel',id:oid},{code:'0000',message:'정상'});assert(!y.error,y.error);assert.equal((await st1()).status,'reject');assert.equal((await call(M)).points,p0+1500);assert.equal((await call(A)).A.products.at(-1).stock,3);
assert.equal((await go({action:'admin.money'},{code:'0000',balance:'10'})).money,10);assert.equal((await call(M,{action:'admin.money'})).s,403);}
console.log('서버 테스트 모두 통과',(await call(A)).A.sum);

{ // 포인트만 있으면 한 달에 몇 번이든 교환된다. 모자라면 막힌다.
const W={id:'many'};await call(W,{action:'join',nick:'많이바꿔',agree:true});await call(A,{action:'admin.product',name:'젤리',brand:'편의점',kind:'간식',code:'G9',cost:10,price:20,stock:50,shown:1});
const pid=(await call(W)).shop.find(x=>x.name==='젤리').id;for(let i=0;i<5;i++)assert(!(await call(W,{action:'buy',id:rid(),product:pid,phone:'010-7777-1234',agree:true})).error);
const z=await call(W);assert.equal(z.points,0);assert.equal(z.orders.length,5);assert.match((await call(W,{action:'buy',id:rid(),product:pid,phone:'010-7777-1234',agree:true})).error,/모자라/);}

{ // 친구 초대와 소통방
const J=(id,nick,x={})=>call({id},{action:'join',nick,agree:true,...x}),body=n=>`오늘 아이와 공원에 다녀온 이야기 ${n}번째예요`,post=(u,n,x={})=>call(u,{action:'talk',cat:'자유 이야기',title:'공원 나들이',body:body(n),...x});
const get=async(qs,user=null)=>(await handle(new Request('https://x/api/slmam?'+qs),{db,user,env,now,send})).json();
const H={id:'host'},F={id:'fr1'},G={id:'fr2'};await J('host','추천왕');let h=await call(H,{action:'invite'});const code=h.invite.code;assert.match(code,/^[a-z2-9]{8}$/);assert.equal((await call(H,{action:'invite'})).invite.code,code);
assert.deepEqual(await get('view=ref&c='+code),{nick:'추천왕',gift:500,day:3,post:3});assert.equal((await get('view=ref&c=x')).nick,'');
assert.match((await J('fr1','친구하나',{host:'없는사람임'})).error,/추천인/);assert.equal((await call(F)).member,null);
let f=await J('fr1','친구하나',{invite:code});assert.deepEqual({...f.gift},{days:0,posts:0});await J('fr2','친구둘',{host:'추천왕'});await J('fr3','친구셋',{invite:'없는코드'});assert.equal((await call({id:'fr3'})).gift,null);
await J('fr3','친구셋',{host:'추천왕'});assert.equal((await call({id:'fr3'})).gift,null);                     // 가입 뒤에는 추천인을 넣을 수 없다
h=await call(H);assert.equal(h.invite.n,2);assert.equal(h.invite.done,0);const p0=h.points;
for(let i=0;i<3;i++){await call(F,{action:'attend'});now+=864e5}assert.equal((await call(H)).points,p0);        // 출석만으로는 안 준다
assert.match((await post(F,1,{body:'짧아요'})).error,/10자/);assert.match((await post(F,1,{cat:'x'})).error,/게시판/);
await post(F,1);assert.match((await post(F,1)).error,/같은/);f=await post(F,2);const id2=f.id;await call(F,{action:'talk.del',id:id2});await post(F,3);assert.equal((await call(H)).points,p0);
const fp=(await call(F)).points;await Promise.all([post(F,4),post(F,5)]);f=await call(F);assert.equal(f.points,fp+500);assert.equal(f.gift,null);h=await call(H);assert.equal(h.points,p0+500);assert.equal(h.invite.got,500);assert.equal(h.invite.done,1);
await call(F,{action:'attend'});assert.equal((await call(H)).points,p0+500);
// 글이 먼저, 출석이 나중. 보류하면 안 주고 풀면 준다
for(let i=0;i<3;i++)await post(G,10+i);let a=await call(A);const g=a.A.refs.find(x=>x.nick==='친구둘');assert.equal(g.host,'추천왕');assert.equal(g.same,2);await call(A,{action:'admin.ref',id:g.id,hold:true});
for(let i=0;i<3;i++){await call(G,{action:'attend'});now+=864e5}assert.equal((await call(H)).points,p0+500);assert.equal((await call(G)).gift,null);await call(A,{action:'admin.ref',id:g.id,hold:false});assert.equal((await call(H)).points,p0+1000);assert.match((await call(A,{action:'admin.ref',id:g.id,hold:true})).error,/이미/);
// 소통방 읽기, 댓글, 신고
let L=await get('view=talk');assert(L.list.length>=6&&!JSON.stringify(L).includes('fr1'));const pid=L.list[0].id;assert.equal((await get('view=talk&cat='+encodeURIComponent('육아 질문'))).list.length,0);assert.equal((await get('view=talk&mine=1',F)).list.length,4);assert(!(await get('view=talk&before='+pid)).list.some(x=>x.id>=pid));
await call(F,{action:'reply',post:pid,body:'좋은 이야기네요'});let P=await get('view=talk&id='+pid,F);assert.equal(P.replies.length,1);assert.equal(P.replies[0].mine,1);assert.equal(P.post.mine,0);assert.equal((await get('view=talk&id='+pid,G)).post.mine,1);
assert.match((await call(G,{action:'flag',kind:'p',id:pid})).error,/내가/);assert((await call(F,{action:'talk',id:pid,cat:'자유 이야기',title:'남의 글',body:body(99)})).error);assert((await call(F,{action:'talk.del',id:pid})).error);assert.equal((await call(F,{action:'admin.talk',kind:'p',id:pid,do:'del'})).s,403);
await call(F,{action:'flag',kind:'p',id:pid});assert((await call(F,{action:'flag',kind:'p',id:pid})).error);await call(H,{action:'flag',kind:'p',id:pid});assert((await get('view=talk&id='+pid)).post);await call({id:'fr3'},{action:'flag',kind:'p',id:pid});assert.equal((await get('view=talk&id='+pid)).post,null);
a=await call(A);assert.equal(a.A.talk[0].id,pid);assert.equal(a.A.talk[0].flags,3);await call(A,{action:'admin.talk',kind:'p',id:pid,do:'show'});assert((await get('view=talk&id='+pid)).post);for(const u of[F,H,{id:'fr3'}])await call(u,{action:'flag',kind:'p',id:pid});assert((await get('view=talk&id='+pid)).post);
await call(A,{action:'admin.talk',kind:'p',id:pid,do:'pin'});L=await get('view=talk');assert.equal(L.pins[0].id,pid);assert(!L.list.some(x=>x.id===pid));
await call(A,{action:'admin.talk',kind:'c',id:P.replies[0].id,do:'hide'});P=await get('view=talk&id='+pid);assert.equal(P.replies[0].hide,1);assert(!('body' in P.replies[0]));
// 활동정지된 추천인에게는 안 간다. 탈퇴하면 글과 댓글, 초대 코드가 지워진다
await call(A,{action:'admin.block',nick:'추천왕',block:true});assert((await call(H,{action:'talk'})).error);assert.equal((await get('view=ref&c='+code)).nick,'');await call(A,{action:'admin.block',nick:'추천왕',block:false});
await call(G,{action:'reply',post:L.list[0].id,body:'댓글이에요'});assert(!(await call(G,{action:'leave'})).error);assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_talk WHERE uid='fr2'").get().n+d.prepare("SELECT COUNT(*) n FROM sm_talkre WHERE uid='fr2'").get().n+d.prepare("SELECT COUNT(*) n FROM sm_refs WHERE uid='fr2'").get().n,0);assert.equal((await call(H)).invite.done,2);
await call(H,{action:'leave'});assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_refs WHERE host='host'").get().n+d.prepare("SELECT COUNT(*) n FROM sm_codes").get().n,0);await call(A);
console.log('초대·소통방 통과')}

{ // 운영자 글, 첫 글, 약관 동의
const get=async(qs,user=null)=>(await handle(new Request('https://x/api/slmam?'+qs),{db,user,env,now,send})).json();
SEED.forEach(s=>d.exec(s));SEED.forEach(s=>d.exec(s));let L=await get('view=talk');assert.equal(L.pins.filter(p=>p.staff).length,3);assert.equal(L.pins.find(p=>p.staff).nick,'슬맘생 운영자');assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_talk WHERE uid='staff'").get().n,9);
const gone=L.list[0].id;await call(A,{action:'join',nick:'슬맘생지기',agree:true});assert(!(await call(A,{action:'talk.del',id:gone})).error);SEED.forEach(s=>d.exec(s));assert.equal(d.prepare("SELECT COUNT(*) n FROM sm_talk WHERE uid='staff'").get().n,8);
assert.match((await call({id:'z1'},{action:'join',nick:'슬맘생운영자',agree:true})).error,/오해/);assert.match((await call({id:'z1'},{action:'join',nick:'제트',agree:true,terms:false})).error,/이용약관/);await call({id:'z1'},{action:'join',nick:'제트',agree:true});
const Z={id:'z1'},B='운영자가 쓰는 안내 글이에요 반가워요';let r=await call(A,{action:'talk',cat:'자유 이야기',title:'안내',body:B,staff:true});assert.equal((await get('view=talk&id='+r.id)).post.nick,'슬맘생 운영자');assert.equal((await get('view=talk&id='+r.id,Z)).post.mine,0);assert.equal((await get('view=talk&id='+r.id,A)).post.mine,1);
r=await call(Z,{action:'talk',cat:'자유 이야기',title:'사칭',body:B+'요',staff:true});assert.equal((await get('view=talk&id='+r.id)).post.nick,'제트');assert((await call(Z,{action:'talk.del',id:L.pins[0].id})).error);
await call(A,{action:'admin.talk',kind:'p',id:r.id,do:'hide'});assert.equal((await get('view=talk&id='+r.id)).post,null);assert.equal((await get('view=talk&id='+r.id,Z)).post.hide,2);assert.equal((await get('view=talk&mine=1',Z)).list[0].hide,2);assert((await call(Z,{action:'reply',post:r.id,body:'댓글'})).error);assert((await call(A)).A.talk.some(x=>x.nick==='슬맘생 운영자'));
console.log('운영자 글 통과')}
{ // 사진
const {photos}=await import('../src/api.js');const store=new Map(),files={put:async(k,v)=>{store.set(k,v)},get:async k=>store.get(k)||null,delete:async k=>{store.delete(k)}};env.PHOTOS=files;
const jpg=(n=500)=>{const b=new Uint8Array(n);b.set([255,216,255,224]);return b},up=async(user,body=jpg(),h={'X-Slmam':'1'})=>(await photos(new Request('https://x/api/photo',{method:'POST',headers:h,body}),{db,user,files,now})).json(),see=async(id,user=null)=>(await photos(new Request('https://x/photo/'+id),{db,user,files,id,now})).status;
const P={id:'pic1'},Q={id:'pic2'};assert.match((await up(P)).error,/로그인/);for(const[u,n]of[[P,'사진맘'],[Q,'사진맘둘']])await call(u,{action:'join',nick:n,agree:true});
assert.match((await up(P,new TextEncoder().encode('<svg onload=alert(1)>'.repeat(9)))).error,/파일/);assert.match((await up(P,jpg(950000))).error,/커요/);assert.match((await up(P,jpg(),{})).error,/잘못/);
const ids=[];for(let i=0;i<5;i++)ids.push((await up(P)).id);assert.equal(await see(ids[0]),404);assert.equal(await see(ids[0],P),200);assert.equal(await see(ids[0],Q),404);
const T=(u,x)=>call(u,{action:'talk',cat:'체험 후기',title:'사진 글',body:'사진을 함께 올리는 체험 후기예요',...x});assert.match((await T(P,{photos:ids})).error,/네 장/);assert.match((await T(Q,{photos:[ids[0]]})).error,/다시/);
let r=await T(P,{photos:ids.slice(0,3)});const pid=r.id,get=async(u=null)=>(await handle(new Request('https://x/api/slmam?view=talk&id='+pid),{db,user:u,env,now,send})).json();assert.deepEqual((await get()).post.photos,ids.slice(0,3));assert.equal(await see(ids[0]),200);
assert(!(await T(P,{id:pid,photos:[ids[2],ids[0]]})).error);assert.deepEqual((await get()).post.photos,[ids[2],ids[0]]);assert(!store.has(ids[1]));assert((await T(P,{photos:[ids[0]],body:'다른 글에 같은 사진을 붙이려는 글'})).error);
await call(A,{action:'admin.talk',kind:'p',id:pid,do:'hide'});assert.equal(await see(ids[0]),404);assert.equal(await see(ids[0],P),200);assert.equal(await see(ids[0],A),200);await call(A,{action:'admin.talk',kind:'p',id:pid,do:'show'});
await call(P,{action:'talk.del',id:pid});assert(!store.has(ids[0])&&!store.has(ids[2]));await T(P,{photos:[ids[3]]});now+=2*864e5;await up(Q);assert(!store.has(ids[4])&&store.has(ids[3]));await call(P,{action:'leave'});assert(!store.has(ids[3]));
for(let i=0;i<19;i++)await up(Q);assert.match((await up(Q)).error,/20장/);console.log('사진 통과')}
