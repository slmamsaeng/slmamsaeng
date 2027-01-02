/* 슬맘생 홈페이지 서버 (Cloudflare Workers)
   화면은 public/index.html, 포인트·뽑기·교환권은 api.js, 로그인은 이 파일에 있다.
   Cloudflare 비밀값: KAKAO_REST_KEY, KAKAO_SECRET, ADMIN_IDS (쉼표로 구분한 계정 번호), 기프티쇼 비즈 상용 키 GIFTISHOW_CODE, GIFTISHOW_TOKEN, GIFTISHOW_USER (GIFTISHOW_CALLBACK 은 선택, 없으면 15886474) */
import { handle, photos, SCHEMA } from './api.js';
import { SEED } from './seed.js';

const DAYS = 30, enc = new TextEncoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const unb64 = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function seal(text, secret) { return text + '.' + b64(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(text))) }
export async function open(token, secret) {
  const i = (token || '').lastIndexOf('.'); if (i < 1) return null;
  try { return await crypto.subtle.verify('HMAC', await key(secret), unb64(token.slice(i + 1)), enc.encode(token.slice(0, i))) ? token.slice(0, i) : null } catch { return null }
}
const cookies = r => Object.fromEntries((r.headers.get('Cookie') || '').split(/;\s*/).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)] }));
const go = (to, ...set) => { const h = new Headers({ Location: to, 'Cache-Control': 'no-store' }); set.forEach(c => h.append('Set-Cookie', c)); return new Response(null, { status: 302, headers: h }) };
const say = (t, status = 503) => new Response(`<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>슬맘생</title><body style="font:18px/1.7 sans-serif;padding:15vh 24px;text-align:center;word-break:keep-all"><p>${t}</p><p><a href="/">홈으로 가기</a></p>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
const wants = v => /^(draw|attend|account|baby|report|talk|invite|buy\d{1,9})$/.test(v || '') ? v : 'account';

/* 표와 서명용 비밀값을 처음 한 번 만든다. */
let ready;
const setup = db => ready ??= (async () => {
  await db.batch([...SCHEMA, 'CREATE TABLE IF NOT EXISTS sm_keys(k TEXT PRIMARY KEY, v TEXT NOT NULL)', ...SEED].map(s => db.prepare(s)));
  for (const k of ['session', 'phone']) await db.prepare('INSERT OR IGNORE INTO sm_keys VALUES(?,?)').bind(k, b64(crypto.getRandomValues(new Uint8Array(32)))).run();
  await db.prepare('DELETE FROM sm_left WHERE at<?').bind(Date.now() - 30 * 864e5).run();
  await db.prepare('DELETE FROM sm_partners WHERE at<?').bind(Date.now() - 365 * 864e5).run();
  return Object.fromEntries((await db.prepare('SELECT k, v FROM sm_keys').all()).results.map(r => [r.k, r.v]));
})().catch(e => { ready = null; throw e });

export default {
  async fetch(request, env, ctx, net = fetch) {
    const url = new URL(request.url), path = url.pathname, local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const cookie = (n, v, age) => `${local ? '' : '__Host-'}${n}=${v}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}`;
    const read = n => cookies(request)[(local ? '' : '__Host-') + n];
    const back = url.origin + '/auth/kakao';

    if (path === '/logout') return go('/', cookie('sm', '', 0));
    if (path === '/login') {
      if (!env.KAKAO_REST_KEY || !env.KAKAO_SECRET) return say('로그인을 준비하고 있어요. 조금만 기다려 주세요.');
      const keys = await setup(env.DB), st = await seal([crypto.randomUUID(), wants(url.searchParams.get('to')), Date.now() + 6e5].join('|'), keys.session);
      return go('https://kauth.kakao.com/oauth/authorize?' + new URLSearchParams({ client_id: env.KAKAO_REST_KEY, redirect_uri: back, response_type: 'code', state: st }), cookie('st', encodeURIComponent(st), 600));
    }
    if (path === '/auth/kakao') {
      const keys = await setup(env.DB), st = url.searchParams.get('state'), mine = decodeURIComponent(read('st') || ''), ok = st && st === mine && await open(st, keys.session);
      const [, to, until] = (ok || '').split('|'), code = url.searchParams.get('code');
      if (!ok || Date.now() > +until) return say('로그인 시간이 지났어요. 다시 로그인해 주세요.', 400);
      if (!code) return go(to === 'baby' ? '/#info' : to === 'report' ? '/#report' : to === 'talk' ? '/#talk' : '/', cookie('st', '', 0));                    // 카카오 화면에서 취소
      try {
        const t = await net('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: env.KAKAO_REST_KEY, client_secret: env.KAKAO_SECRET, redirect_uri: back, code }) });
        const tj = await t.json(); if (!t.ok) throw Error('token ' + tj.error_code);
        const m = await net('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: 'Bearer ' + tj.access_token } });
        const id = (await m.json()).id; if (!m.ok || !id) throw Error('me ' + m.status);
        return go('/?join=' + to, cookie('sm', await seal(`k${id}|${Date.now() + DAYS * 864e5}`, keys.session), DAYS * 86400), cookie('st', '', 0));
      } catch (e) { console.error('kakao', e.message); return say('카카오 로그인이 되지 않았어요. 잠시 후 다시 시도해 주세요.', 502) }
    }
    const pic = path.match(/^\/photo\/([0-9a-f]{24})$/);
    if (path === '/api/slmam' || path === '/api/photo' || pic) {
      const keys = await setup(env.DB), [uid, until] = ((await open(read('sm'), keys.session)) || '').split('|');
      const user = uid && Date.now() < +until ? { id: uid, admin: (env.ADMIN_IDS || '').split(',').map(s => s.trim()).includes(uid) } : null;
      if (path !== '/api/slmam') return photos(request, { db: env.DB, user, files: env.PHOTOS, id: pic?.[1] });
      return handle(request, { db: env.DB, user, env: { ...env, PHONE_SALT: keys.phone } });
    }
    const info = path.match(/^\/info\/([a-z-]+)\/?$/);
    return go(info ? '/#info-' + info[1] : /^\/(admin|town|sick|info|game|shop|talk|report|partner|about|help|guide|terms|privacy|rules)\/?$/.test(path) ? '/#' + path.split('/')[1] : '/');
  }
};
