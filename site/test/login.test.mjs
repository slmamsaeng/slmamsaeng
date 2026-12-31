import test from 'node:test';import worker,{open,seal} from '../src/worker.js';
import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert';
const d=new DatabaseSync(':memory:');
const st=(sql,a=[])=>({bind:(...x)=>st(sql,x),_r(){const r=d.prepare(sql).run(...a);const c=/^\s*(INSERT|UPDATE|DELETE)/i.test(sql)?Number(r.changes):0;return{meta:{changes:c}}},async run(){return this._r()},async all(){return{results:d.prepare(sql).all(...a).map(o=>({...o}))}},async first(){const r=d.prepare(sql).get(...a);return r?{...r}:null}});
const db={prepare:s=>st(s),async batch(l){d.exec('BEGIN');try{const r=l.map(s=>s._r());d.exec('COMMIT');return r}catch(e){d.exec('ROLLBACK');throw e}}};
const env={DB:db,KAKAO_REST_KEY:'rk',KAKAO_SECRET:'ks',ADMIN_IDS:'k1, k777'};let id=777,seen;
const kakao=async(u,o)=>{seen=[...(seen||[]),[u,o]];return u.includes('/oauth/token')?Response.json({access_token:'t'}):Response.json({id})};
const get=(p,c='',o={})=>worker.fetch(new Request('https://any-domain.kr'+p,{...o,headers:{Cookie:c,...o.headers}}),env,{},kakao);
const jar=r=>r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
test('어떤 도메인에서도 카카오 로그인이 된다',async()=>{
  const a=await get('/login?to=draw'),loc=new URL(a.headers.get('Location'));assert.equal(loc.searchParams.get('redirect_uri'),'https://any-domain.kr/auth/kakao');assert.match(a.headers.getSetCookie()[0],/^__Host-st=.*Secure/);
  const st=encodeURIComponent(loc.searchParams.get('state'));
  assert.equal((await get('/auth/kakao?code=c&state='+st)).status,400);           // 다른 브라우저의 로그인 주소
  const b=await get('/auth/kakao?code=c&state='+st,jar(a));assert.equal(b.headers.get('Location'),'/?join=draw');assert.equal(seen[0][1].body.get('client_secret'),'ks');
  let j=await (await get('/api/slmam?view=admin',jar(b))).json();assert.equal(j.uid,'k777');assert(j.admin&&j.A);
  id=5;const c=await get('/auth/kakao?code=c&state='+st,jar(a));j=await (await get('/api/slmam?view=admin',jar(c))).json();assert.equal(j.uid,'k5');assert(!j.admin&&!j.A);
  const k=await get('/auth/kakao?error=access_denied&state='+st,jar(a));assert.equal(k.headers.get('Location'),'/');
});
test('서명이 틀린 로그인은 거부한다',async()=>{
  const j=await (await get('/api/slmam','__Host-sm='+await seal('k777|9999999999999','wrong'))).json();assert.equal(j.signed,false);assert.equal(await open('a.b','x'),null);
  assert.equal((await get('/login?to=//evil.com')).headers.get('Location').startsWith('https://kauth.kakao.com/'),true);
});
