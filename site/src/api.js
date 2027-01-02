/* 슬맘생 포인트 · 뽑기 · 기프티콘 서버
   handle(request, { db, user, env }) 를 /api/slmam 의 GET, POST 에 연결한다.
   - db   : Cloudflare D1 (SQLite) 과 같은 prepare().bind().run()/all()/first(), batch() 를 가진 DB
            batch() 는 반드시 하나의 트랜잭션으로 실행돼야 한다.
   - user : 서버에서 확인한 로그인 사용자 { id, admin } 또는 null. 브라우저가 보낸 값을 쓰면 안 된다.
   - env  : GIFTISHOW_CODE, GIFTISHOW_TOKEN, GIFTISHOW_USER, GIFTISHOW_CALLBACK, PHONE_SALT (서버 비밀값) */

export const SCHEMA = [
`CREATE TABLE IF NOT EXISTS sm_members(uid TEXT PRIMARY KEY, nick TEXT NOT NULL UNIQUE COLLATE NOCASE, blocked INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_profiles(uid TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, phone_h TEXT NOT NULL UNIQUE, birth TEXT NOT NULL, agreed INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_ledger(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, amt INTEGER NOT NULL, why TEXT NOT NULL, k TEXT NOT NULL UNIQUE, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_ledger_uid ON sm_ledger(uid, id)`,
`CREATE TABLE IF NOT EXISTS sm_products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, brand TEXT NOT NULL, kind TEXT NOT NULL, code TEXT NOT NULL, cost INTEGER NOT NULL, price INTEGER NOT NULL, stock INTEGER NOT NULL, shown INTEGER NOT NULL DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS sm_rounds(id INTEGER PRIMARY KEY, product INTEGER NOT NULL, capacity INTEGER NOT NULL, prizes INTEGER NOT NULL, paused INTEGER NOT NULL DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS sm_entries(id TEXT PRIMARY KEY, uid TEXT NOT NULL, round INTEGER NOT NULL, won INTEGER NOT NULL, at INTEGER NOT NULL, UNIQUE(uid, round))`,
`CREATE TABLE IF NOT EXISTS sm_orders(id TEXT PRIMARY KEY, uid TEXT NOT NULL, entry TEXT UNIQUE, round INTEGER, product INTEGER NOT NULL, name TEXT NOT NULL, code TEXT NOT NULL, cost INTEGER NOT NULL, price INTEGER NOT NULL, phone TEXT NOT NULL, phone_h TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'wait', err TEXT NOT NULL DEFAULT '', gift TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, sent_at INTEGER, review TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0)`,
`CREATE UNIQUE INDEX IF NOT EXISTS sm_one_phone ON sm_orders(round, phone_h) WHERE round IS NOT NULL AND status <> 'reject'`,
`CREATE TABLE IF NOT EXISTS sm_partners(id INTEGER PRIMARY KEY, company TEXT NOT NULL, person TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, kind TEXT NOT NULL, area TEXT NOT NULL, link TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', ip_h TEXT NOT NULL, at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_runs(id TEXT PRIMARY KEY, uid TEXT NOT NULL, game TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER)`,
`CREATE INDEX IF NOT EXISTS sm_runs_uid ON sm_runs(uid, at)`,
`CREATE TABLE IF NOT EXISTS sm_scores(month TEXT NOT NULL, uid TEXT NOT NULL, game TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(month, uid, game))`,
`CREATE TABLE IF NOT EXISTS sm_awards(month TEXT NOT NULL, place INTEGER NOT NULL, uid TEXT NOT NULL, amt INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(month, place))`,
`CREATE TABLE IF NOT EXISTS sm_baby(uid TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, date TEXT NOT NULL, region TEXT NOT NULL, city TEXT NOT NULL, agreed INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_kids(uid TEXT NOT NULL, ord INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, date TEXT NOT NULL, region TEXT NOT NULL, city TEXT NOT NULL, agreed INTEGER NOT NULL, PRIMARY KEY(uid, ord))`,
// 한 명만 저장하던 때의 정보를 첫째로 옮긴다
`INSERT OR IGNORE INTO sm_kids(uid,ord,name,kind,date,region,city,agreed) SELECT uid,1,name,kind,date,region,city,agreed FROM sm_baby`,
`DELETE FROM sm_baby`,
`CREATE TABLE IF NOT EXISTS sm_reports(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, kind TEXT NOT NULL, page TEXT NOT NULL, body TEXT NOT NULL, device TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '', fresh INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_reports_uid ON sm_reports(uid, at)`,
`CREATE TABLE IF NOT EXISTS sm_codes(uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE)`,
// 친구 초대. uid 는 초대받아 가입한 회원, host 는 추천인
`CREATE TABLE IF NOT EXISTS sm_refs(id TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, host TEXT NOT NULL, hold INTEGER NOT NULL DEFAULT 0, paid INTEGER, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_refs_host ON sm_refs(host, at)`,
// 소통방 글과 댓글. hide: 0 보임, 1 신고로 숨김, 2 관리자가 숨김. ok: 관리자가 확인해 신고로 다시 숨기지 않음
`CREATE TABLE IF NOT EXISTS sm_talk(id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, cat TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, pin INTEGER NOT NULL DEFAULT 0, hide INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, edited INTEGER, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_talk_uid ON sm_talk(uid, at)`,
`CREATE TABLE IF NOT EXISTS sm_talkre(id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER NOT NULL, uid TEXT NOT NULL, body TEXT NOT NULL, hide INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_talkre_post ON sm_talkre(post, id)`,
`CREATE INDEX IF NOT EXISTS sm_talkre_uid ON sm_talkre(uid, at)`,
// 소통방 사진. 파일은 KV(PHOTOS)에 있고 여기에는 주인과 글만 적는다. post 가 비면 아직 올리지 않은 사진
`CREATE TABLE IF NOT EXISTS sm_photos(id TEXT PRIMARY KEY, uid TEXT NOT NULL, post INTEGER, ord INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS sm_photos_post ON sm_photos(post, ord)`,
`CREATE INDEX IF NOT EXISTS sm_photos_uid ON sm_photos(uid, at)`,
`CREATE TABLE IF NOT EXISTS sm_flags(kind TEXT NOT NULL, id INTEGER NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(kind, id, uid))`,
`CREATE TABLE IF NOT EXISTS sm_tries(id TEXT PRIMARY KEY, n INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_left(h TEXT PRIMARY KEY, at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sm_settings(k TEXT PRIMARY KEY, v INTEGER NOT NULL)`
];
const DEFAULTS = { join: 100, att: 10, streak: 50, game: 10, review: 100, lose: 10, report: 300, refBy: 500, refNew: 500, refDay: 3, refPost: 3, dayMax: 30000, auto: 0, r1: 1000, r2: 500, r3: 100 };

/* 게임별로 그 시간에 낼 수 있는 점수의 넉넉한 한계. 넘으면 조작으로 보고 받지 않는다. [기본, 초당, 최소 초, 최대 초] */
const GAMES = { merge: [300, 40, 3, 86400], toy: [2500, 0, 25, 86400], hush: [60, 30, 1, 86400], block: [400, 150, 1, 86400] };
let rankCache = null;
const CATS = ['자유 이야기', '육아 질문', '동네 이야기', '체험 후기'];
// 운영자가 공식 이름으로 쓴 글은 uid 가 'staff'. 회원 표에는 없다
const BY = (t) => `CASE WHEN ${t}.uid='staff' THEN '슬맘생 운영자' ELSE m.nick END nick, ${t}.uid='staff' staff`;
const BOARD = { p: 'sm_talk', c: 'sm_talkre' };

class Oops extends Error {}
const no = m => { throw new Oops(m) };
const int = (v, lo, hi, name) => { v = Number(v); if (!Number.isInteger(v) || v < lo || v > hi) no(`${name}: ${lo.toLocaleString('ko-KR')}~${hi.toLocaleString('ko-KR')} 사이 숫자로 적어 주세요.`); return v };
const text = (v, max, name) => { v = String(v ?? '').trim(); if (!v || v.length > max) no(`${name}을(를) ${max}자 안으로 적어 주세요.`); return v };
const KST = 9 * 36e5, DAY = 864e5;
const day = t => new Date(t + KST).toISOString().slice(0, 10);
const dayStart = t => Math.floor((t + KST) / DAY) * DAY - KST;
const monthStart = t => { const d = new Date(t + KST); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - KST };
function birthday(v, t = Date.now()) {
  const s = String(v || '').replace(/\D/g, ''), iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`, d = new Date(iso + 'T00:00:00Z');
  if (s.length !== 8 || isNaN(d) || d.toISOString().slice(0, 10) !== iso || iso < '1900-01-01' || iso > day(t)) no('생년월일을 19900101처럼 8자리로 적어 주세요.');
  if (`${+iso.slice(0, 4) + 14}${iso.slice(4)}` > day(t)) no('만 14세부터 가입할 수 있어요.');
  return iso;
}
const hideName = n => n.length < 3 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n.at(-1);
const lastMonth = m => { const [y, n] = m.split('-').map(Number); return n > 1 ? `${y}-${String(n - 1).padStart(2, '0')}` : `${y - 1}-12` };
/* 종합 점수: 게임마다 그달 최고 기록을 그대로 더한다(상한 없음). 같으면 먼저 달성한 사람이 앞선다. */
export function standings(rows) {
  const who = {}, boards = {};
  for (const r of rows) { const w = who[r.uid] ??= { uid: r.uid, nick: r.nick, total: 0, last: 0 }; w.total += r.score; w.last = Math.max(w.last, r.at); (boards[r.game] ??= []).push(r) }
  const all = Object.values(who).sort((a, b) => b.total - a.total || a.last - b.last);
  for (const g in boards) boards[g].sort((a, b) => b.score - a.score || a.at - b.at);
  return { all, boards };
}
const newId = () => 'sm' + crypto.randomUUID().replaceAll('-', '').slice(0, 20);          // 기프티쇼 tr_id 는 25자 이하
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

/* 사진 올리기(POST)와 보기(GET). 화면에서 줄이고 위치 정보를 지운 JPEG 만 받는다. */
export async function photos(request, { db, user, files, id, now = Date.now() }) {
  const q = (s, ...a) => db.prepare(s).bind(...a), out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  const drop = async L => { for (const r of L) { await files.delete(r.id); await q('DELETE FROM sm_photos WHERE id=?', r.id).run() } };
  if (!files) return out({ error: '사진 올리기를 준비하고 있어요.' }, 503);
  if (request.method === 'GET') {
    const r = await q('SELECT p.uid, t.hide FROM sm_photos p LEFT JOIN sm_talk t ON t.id=p.post WHERE p.id=?', id).first();
    const ok = r && (r.hide === 0 || user && (user.id === r.uid || user.admin)), f = ok && await files.get(id, 'stream');
    return f ? new Response(f, { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' } }) : new Response('', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'POST' || request.headers.get('X-Slmam') !== '1') return out({ error: '잘못된 요청이에요.' }, 400);
  const m = user && await q('SELECT m.blocked FROM sm_members m JOIN sm_profiles p ON p.uid=m.uid WHERE m.uid=?', user.id).first();
  if (!m) return out({ error: '로그인하고 가입한 뒤 올릴 수 있어요.' }, 401);
  if (m.blocked) return out({ error: '활동이 정지된 계정이에요.' }, 403);
  if (Number(request.headers.get('Content-Length')) > 9e5) return out({ error: '사진이 너무 커요.' }, 413);
  const b = new Uint8Array(await request.arrayBuffer());
  if (b.length > 9e5) return out({ error: '사진이 너무 커요.' }, 413);
  if (b.length < 100 || b[0] !== 255 || b[1] !== 216 || b[2] !== 255) return out({ error: '사진 파일이 아니에요.' }, 400);
  if (!user.admin && (await q('SELECT COUNT(*) n FROM sm_photos WHERE uid=? AND at>?', user.id, now - 864e5).first()).n >= 20) return out({ error: '사진은 하루에 20장까지 올릴 수 있어요.' }, 429);
  await drop((await q('SELECT id FROM sm_photos WHERE post IS NULL AND at<? LIMIT 10', now - 864e5).all()).results);   // 글로 이어지지 않은 사진 치우기
  const k = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
  await files.put(k, b.buffer);
  await q('INSERT INTO sm_photos(id,uid,at) VALUES(?,?,?)', k, user.id, now).run();
  return out({ id: k });
}

export async function handle(request, { db, user, env = {}, now = Date.now(), send = sendGift, net = fetch }) {
  const q = (sql, ...a) => db.prepare(sql).bind(...a);
  const all = async (sql, ...a) => (await q(sql, ...a).all()).results;
  const one = (sql, ...a) => q(sql, ...a).first();
  const run = async (sql, ...a) => (await q(sql, ...a).run()).meta.changes;
  const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
  const connected = !!(env.GIFTISHOW_CODE && env.GIFTISHOW_TOKEN && env.GIFTISHOW_USER);
  const uid = user?.id;

  try {
    const set = { ...DEFAULTS };
    for (const r of await all('SELECT k, v FROM sm_settings')) if (r.k in set) set[r.k] = r.v;
    const row = uid ? await one('SELECT * FROM sm_members WHERE uid=?', uid) : null;
    const me = row && await one('SELECT 1 x FROM sm_profiles WHERE uid=?', uid) ? row : null;     // 필수 정보까지 적어야 회원
    const leftKey = async v => hash('left:' + (env.PHONE_SALT || '') + v);
    const admins = new Set((env.ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean));     // 운영자는 순위와 보상에서 뺀다
    let who = null, found = null, extra = {};
    const round = await one('SELECT * FROM sm_rounds ORDER BY id DESC LIMIT 1');
    const earn = (who, amt, why, k) => q('INSERT OR IGNORE INTO sm_ledger(uid,amt,why,k,at) SELECT ?,?,?,?,? WHERE ?<>0', who, amt, why, k, now, amt);

    /* 친구 초대 선물. 출석과 글 수를 모두 채운 뒤 추천인과 친구에게 한 번씩만 준다. */
    const refDays = `(SELECT COUNT(*) FROM sm_ledger WHERE uid=f.uid AND substr(k,1,4)='att:')`, refPosts = `(SELECT COUNT(*) FROM sm_talk WHERE uid=f.uid AND hide=0)`;
    async function payRef(u) {
      const f = await one(`SELECT f.*, ${refDays} days, ${refPosts} posts, h.blocked hb, g.blocked gb FROM sm_refs f JOIN sm_members g ON g.uid=f.uid LEFT JOIN sm_members h ON h.uid=f.host WHERE f.uid=? AND f.paid IS NULL AND f.hold=0`, u);
      if (!f || f.days < set.refDay || f.posts < set.refPost || f.hb || f.gb) return;
      await db.batch([...(f.hb === null ? [] : [earn(f.host, set.refBy, '친구 초대', 'ref:' + f.id)]), earn(u, set.refNew, '초대받은 가입 선물', 'refd:' + f.id), q('UPDATE sm_refs SET paid=? WHERE id=? AND paid IS NULL', now, f.id)]);
    }

    /* 거래번호(TR_ID)는 한 번 쓰면 다시 못 쓴다. 취소가 확인된 뒤 다시 보낼 때만 번호를 바꾼다. */
    const trOf = async id => { const t = await one('SELECT n FROM sm_tries WHERE id=?', id); return id + (t ? 'r' + t.n.toString(36) : '') };
    const newTr = id => run('INSERT INTO sm_tries(id,n) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET n=n+1', id);
    const linked = () => { if (!connected) no('기프티쇼 비즈 키가 아직 등록되지 않았어요.') };

    /* 주문 1건 발송. 상태를 먼저 sending 으로 바꾼 요청만 보낼 수 있어 중복 발송되지 않는다. */
    async function deliver(id) {
      if (!connected) no('기프티쇼 비즈 키가 아직 등록되지 않았어요. 직접 보낸 뒤 “직접 보냈어요”를 눌러 주세요.');
      const took = await run(`UPDATE sm_orders SET status='sending', err='', sent_at=? WHERE id=? AND status='wait' AND cost + (SELECT COALESCE(SUM(cost),0) FROM sm_orders WHERE status IN ('sending','check','sent') AND sent_at>=?) <= ?`, now, id, dayStart(now), set.dayMax);
      if (!took) no((await one('SELECT status FROM sm_orders WHERE id=?', id))?.status === 'wait' ? '하루 발송 한도를 넘어요. 한도를 올리거나 내일 보내 주세요.' : '이미 처리한 신청이에요.');
      const o = await one('SELECT * FROM sm_orders WHERE id=?', id);
      let r; o.tr = await trOf(id);
      try { r = await send(o, env) } catch { r = { state: 'check', message: '응답을 받지 못했어요. 기프티쇼 비즈 발송내역을 먼저 확인해 주세요.' } }
      if (r.fresh) await newTr(id);
      if (r.state === 'sent') await run(`UPDATE sm_orders SET status='sent', phone=substr(phone,-4), gift=? WHERE id=?`, String(r.gift || ''), id);
      else await run('UPDATE sm_orders SET status=?, err=? WHERE id=?', r.state === 'wait' ? 'wait' : 'check', String(r.message).slice(0, 200), id);
      return r;
    }

    if (request.method === 'POST') {
      if (request.headers.get('X-Slmam') !== '1' || !/^application\/json/.test(request.headers.get('Content-Type') || '')) return reply({ error: '잘못된 요청이에요.' }, 400);
      const b = await request.json().catch(() => no('잘못된 요청이에요.')), a = b.action;
      if (a === 'partner') { await partner(b); return reply({ ok: true }) }        // 업체 신청은 로그인 없이
      if (!uid) return reply({ error: '로그인이 필요해요.' }, 401);
      if (a === 'join') {
        const nick = String(b.nick || '').trim(), name = String(b.name || '').trim().replace(/\s+/g, ' ');
        if (!/^[가-힣A-Za-z0-9_]{2,12}$/.test(nick)) no('닉네임은 한글, 영문, 숫자, 밑줄로 2~12자까지 쓸 수 있어요.');
        if (!user.admin && nick !== me?.nick && /운영자|관리자|슬맘생/.test(nick)) no('운영자로 오해할 수 있는 닉네임은 쓸 수 없어요.');
        if (!me && b.terms !== true) no('이용약관과 운영방침에 동의해 주세요.');
        if (!/^\p{L}[\p{L} .'-]{1,29}$/u.test(name)) no('이름을 다시 확인해 주세요.');
        const birth = birthday(b.birth, now);
        const [tel, telH] = await phone(b, '개인정보 수집·이용에 동의해 주세요.');
        // 추천인은 처음 가입할 때 한 번만 정한다. 링크의 코드가 먼저이고, 적은 닉네임은 그다음이다.
        let host = null;
        if (!me) {
          if (b.invite) host = (await one('SELECT m.uid FROM sm_codes c JOIN sm_members m ON m.uid=c.uid WHERE c.code=? AND m.blocked=0 AND m.uid<>?', String(b.invite).slice(0, 20), uid))?.uid;
          const h = String(b.host || '').trim();
          if (!host && h && !b.invite) host = (await one('SELECT m.uid FROM sm_members m JOIN sm_profiles p ON p.uid=m.uid WHERE m.nick=? AND m.blocked=0 AND m.uid<>?', h, uid))?.uid || no('추천인 닉네임을 찾지 못했어요. 다시 확인하거나 비워 두세요.');
        }
        if (!row) {
          // 탈퇴와 재가입을 되풀이해 뽑기를 여러 번 하지 못하게 30일 동안만 막는다.
          await run('DELETE FROM sm_left WHERE at<?', now - 30 * DAY);
          if (await one('SELECT 1 x FROM sm_left WHERE h IN (?,?)', await leftKey(uid), await leftKey(telH))) no('탈퇴한 뒤 30일이 지나야 다시 가입할 수 있어요.');
        }
        if (await one('SELECT 1 x FROM sm_profiles WHERE phone_h=? AND uid<>?', telH, uid)) no('이미 가입에 쓰인 휴대폰 번호예요.');
        if (row) { if (!await run('UPDATE OR IGNORE sm_members SET nick=? WHERE uid=?', nick, uid)) no('이미 쓰고 있는 닉네임이에요.') }
        else if (!await run('INSERT OR IGNORE INTO sm_members(uid,nick,at) VALUES(?,?,?)', uid, nick, now)) no('이미 쓰고 있는 닉네임이에요.');
        if (!await run(`INSERT INTO sm_profiles(uid,name,phone,phone_h,birth,agreed) VALUES(?,?,?,?,?,?)
          ON CONFLICT(uid) DO UPDATE SET name=excluded.name, phone=excluded.phone, phone_h=excluded.phone_h, birth=excluded.birth, agreed=excluded.agreed`, uid, name, tel, telH, birth, now)) no('다시 시도해 주세요.');
        await earn(uid, set.join, '가입 축하', 'join:' + uid).run();
        if (host) { await run('INSERT OR IGNORE INTO sm_refs(id,uid,host,at) VALUES(?,?,?,?)', newId(), uid, host, now); await payRef(uid) }
      } else if (String(a).startsWith('admin.')) {
        if (!user.admin) return reply({ error: '관리자만 쓸 수 있어요.' }, 403);
        await admin(a.slice(6), b);
      } else {
        if (!me) no('먼저 회원가입을 마쳐 주세요.');
        if (me.blocked && !/^report/.test(a)) no('활동이 정지된 계정이에요. 운영자에게 문의해 주세요.');
        await member(a, b);
      }
    } else if (request.method === 'GET' && new URL(request.url).searchParams.get('view') === 'talk') return reply(await talk(new URL(request.url).searchParams));
    else if (request.method === 'GET' && new URL(request.url).searchParams.get('view') === 'ref') {
      const h = await one('SELECT m.nick FROM sm_codes c JOIN sm_members m ON m.uid=c.uid WHERE c.code=? AND m.blocked=0', (new URL(request.url).searchParams.get('c') || '').slice(0, 20));
      return reply({ nick: h?.nick || '', gift: set.refNew, day: set.refDay, post: set.refPost });
    } else if (request.method === 'GET' && new URL(request.url).searchParams.get('view') === 'rank') return reply({ rank: await ranking() });
    else if (request.method !== 'GET') return reply({ error: '잘못된 요청이에요.' }, 405);

    return reply({ ...await state(new URL(request.url).searchParams.get('view') === 'admin'), ...extra });

    async function partner(b) {
      if (b.site) return;                                                             // 사람 눈에 안 보이는 칸을 채우면 자동 프로그램
      const v = [text(b.company, 40, '업체·단체 이름'), text(b.person, 20, '담당자 이름')], tel = String(b.phone || '').replace(/\D/g, ''), mail = String(b.email || '').trim(), link = String(b.link || '').trim();
      if (!/^0\d{8,10}$/.test(tel)) no('연락처를 다시 확인해 주세요.');
      if (mail && (mail.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))) no('이메일을 다시 확인해 주세요.');
      if (link && (link.length > 200 || !/^https?:\/\/\S+$/.test(link))) no('홈페이지 주소는 https:// 부터 적어 주세요.');
      v.push(tel, mail, text(b.kind, 20, '제휴 종류'), text(b.area, 30, '지역'), link, text(b.body, 1000, '제안 내용'));
      if (b.agree !== true) no('개인정보 수집·이용에 동의해 주세요.');
      const ip = await hash('ip:' + (env.PHONE_SALT || '') + (request.headers.get('CF-Connecting-IP') || ''));
      const n = await one('SELECT COUNT(*) every, COALESCE(SUM(ip_h=?),0) mine FROM sm_partners WHERE at>=?', ip, now - DAY);
      if (n.mine >= 3 || n.every >= 200) no('오늘은 신청을 더 받을 수 없어요. 내일 다시 시도해 주세요.');
      await run('INSERT INTO sm_partners(company,person,phone,email,kind,area,link,body,ip_h,at) VALUES(?,?,?,?,?,?,?,?,?,?)', ...v, ip, now);
    }

    async function phone(b, ask = '번호를 발송에 쓰는 데 동의해 주세요.') {
      const p = String(b.phone || '').replace(/\D/g, '');
      if (!/^01[016789]\d{7,8}$/.test(p)) no('휴대폰 번호를 다시 확인해 주세요.');
      if (b.agree !== true) no(ask);
      if (!env.PHONE_SALT) no('운영 설정이 끝나지 않아 아직 신청할 수 없어요.');
      return [p, await hash(env.PHONE_SALT + p)];
    }

    async function dropPhotos(where, ...a) { for (const r of await all('SELECT id FROM sm_photos WHERE ' + where, ...a)) { await env.PHOTOS?.delete(r.id); await run('DELETE FROM sm_photos WHERE id=?', r.id) } }
    async function wipe(id) { await dropPhotos('post=?', id); await db.batch([q("DELETE FROM sm_flags WHERE kind='p' AND id=?", id), q("DELETE FROM sm_flags WHERE kind='c' AND id IN (SELECT id FROM sm_talkre WHERE post=?)", id), q('DELETE FROM sm_talkre WHERE post=?', id)]) }

    /* 소통방 읽기는 로그인 없이. 계정 번호는 내보내지 않는다. */
    async function talk(p) {
      const my = uid || '';
      if (p.get('id')) {
        const id = Number(p.get('id')) || 0;
        const post = await one('SELECT t.id, t.cat, t.title, t.body, t.pin, t.edited, t.at, t.hide, ' + BY('t') + ', t.uid IN (?1,?3) mine FROM sm_talk t LEFT JOIN sm_members m ON m.uid=t.uid WHERE t.id=?2 AND (t.hide=0 OR t.uid=?1)', my, id, user?.admin ? 'staff' : my);
        return { post: post ? { ...post, photos: (await all('SELECT id FROM sm_photos WHERE post=? ORDER BY ord', id)).map(x => x.id) } : null, replies: post ? await all('SELECT r.id, r.body, r.at, r.hide, ' + BY('r') + ', r.uid IN (?1,?3) mine FROM sm_talkre r LEFT JOIN sm_members m ON m.uid=r.uid WHERE r.post=?2 ORDER BY r.id LIMIT 300', my, id, user?.admin ? 'staff' : my).then(L => L.map(x => x.hide ? { id: x.id, at: x.at, hide: 1 } : x)) : [] };
      }
      const cat = CATS.includes(p.get('cat')) ? p.get('cat') : '', before = Number(p.get('before')) || 0, mine = p.get('mine') && uid;
      const cols = `SELECT t.id, t.cat, t.title, substr(t.body,1,90) body, t.pin, t.at, t.hide, ${BY('t')}, (SELECT COUNT(*) FROM sm_talkre WHERE post=t.id AND hide=0) n, (SELECT COUNT(*) FROM sm_photos WHERE post=t.id) pics FROM sm_talk t LEFT JOIN sm_members m ON m.uid=t.uid WHERE ${mine ? '1' : 't.hide=0'}`;
      const list = await all(`${cols} AND (?1='' OR t.cat=?1) AND (?2=0 OR t.id<?2) AND (?3='' OR t.uid=?3) AND (?3<>'' OR t.pin=0) ORDER BY t.id DESC LIMIT 21`, cat, before, mine ? uid : '');
      return { pins: before || mine ? [] : await all(`${cols} AND t.pin=1 ORDER BY t.id DESC LIMIT 5`), list: list.slice(0, 20), more: list.length > 20 };
    }

    async function member(a, b) {
      const today = day(now), mate = user.admin ? 'staff' : uid;
      if (a === 'attend') {
        if (!await earn(uid, set.att, '출석', `att:${uid}:${today}`).run().then(r => r.meta.changes)) no('오늘은 이미 출석했어요.');
        const w = await week();
        if (w === 7) await earn(uid, set.streak, '7일 연속 출석', `str:${uid}:${today}`).run();
        await payRef(uid);
      } else if (a === 'invite') {
        if (!await one('SELECT 1 x FROM sm_codes WHERE uid=?', uid)) await run('INSERT OR IGNORE INTO sm_codes(uid,code) VALUES(?,?)', uid, [...crypto.getRandomValues(new Uint8Array(8))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''));
      } else if (a === 'talk') {
        const as = b.staff === true && user.admin ? 'staff' : uid, cat = CATS.includes(b.cat) ? b.cat : no('게시판을 골라 주세요.'), title = String(b.title ?? '').trim(), body = String(b.body ?? '').trim();
        if (title.length < 2 || title.length > 50) no('제목은 2자부터 50자까지 적을 수 있어요.');
        if (body.replace(/\s/g, '').length < 10 || body.length > 2000) no('내용은 10자부터 2,000자까지 적을 수 있어요.');
        const pics = [...new Set(Array.isArray(b.photos) ? b.photos.map(String) : [])];
        if (pics.length > 4) no('사진은 네 장까지 올릴 수 있어요.');
        for (const p of pics) await one('SELECT 1 x FROM sm_photos WHERE id=? AND uid IN (?,?) AND (post IS NULL OR post=?)', p, uid, mate, Number(b.id) || 0) || no('사진을 다시 골라 주세요.');
        if (await one('SELECT 1 x FROM sm_talk WHERE uid=? AND body=? AND id<>?', as, body, Number(b.id) || 0)) no('같은 내용의 글을 이미 올렸어요.');
        if (b.id) { if (!await run('UPDATE sm_talk SET cat=?, title=?, body=?, edited=? WHERE id=? AND uid IN (?,?) AND hide=0', cat, title, body, now, int(b.id, 1, 1e9, '글'), uid, mate)) no('고칠 수 없는 글이에요.'); extra.id = b.id }
        else {
          if (!await run("INSERT INTO sm_talk(uid,cat,title,body,at,ok) SELECT ?1,?2,?3,?4,?5,?1='staff' WHERE ?1='staff' OR (SELECT COUNT(*) FROM sm_talk WHERE uid=?1 AND at>=?6) < 10", as, cat, title, body, now, dayStart(now))) no('글은 하루에 10개까지 쓸 수 있어요. 내일 또 들려주세요.');
          extra.id = (await one('SELECT MAX(id) id FROM sm_talk WHERE uid=?', as)).id;
          await payRef(uid);
        }
        if (Array.isArray(b.photos)) {
          const own = (await one('SELECT uid FROM sm_talk WHERE id=?', extra.id)).uid;
          for (const [i, p] of pics.entries()) await run('UPDATE sm_photos SET post=?, ord=?, uid=? WHERE id=?', extra.id, i, own, p);
          await dropPhotos(`post=? AND id NOT IN (SELECT value FROM json_each(?))`, extra.id, JSON.stringify(pics));
        }
      } else if (a === 'talk.del') {
        const id = int(b.id, 1, 1e9, '글');
        if (!await run('DELETE FROM sm_talk WHERE id=? AND uid IN (?,?)', id, uid, mate)) no('지울 수 없는 글이에요.');
        await wipe(id);
      } else if (a === 'reply') {
        const as = b.staff === true && user.admin ? 'staff' : uid, body = String(b.body ?? '').trim(), post = int(b.post, 1, 1e9, '글');
        if (body.length < 2 || body.length > 500) no('댓글은 2자부터 500자까지 적을 수 있어요.');
        await one('SELECT 1 x FROM sm_talk WHERE id=? AND hide=0', post) || no('숨겨졌거나 지워진 글이에요.');
        if (!await run("INSERT INTO sm_talkre(post,uid,body,at,ok) SELECT ?2,?1,?3,?4,?1='staff' WHERE ?1='staff' OR (SELECT COUNT(*) FROM sm_talkre WHERE uid=?1 AND at>=?5) < 100", as, post, body, now, dayStart(now))) no('댓글은 하루에 100개까지 쓸 수 있어요.');
      } else if (a === 'reply.del') {
        const id = int(b.id, 1, 1e9, '댓글');
        if (!await run('DELETE FROM sm_talkre WHERE id=? AND uid IN (?,?)', id, uid, mate)) no('지울 수 없는 댓글이에요.');
        await run("DELETE FROM sm_flags WHERE kind='c' AND id=?", id);
      } else if (a === 'flag') {
        const T = Object.hasOwn(BOARD, b.kind) ? BOARD[b.kind] : no('잘못된 요청이에요.'), id = int(b.id, 1, 1e9, '글');
        const x = await one(`SELECT uid FROM ${T} WHERE id=? AND hide=0`, id) || no('이미 숨겨졌거나 지워졌어요.');
        if (x.uid === uid) no('내가 쓴 글은 신고할 수 없어요.');
        if (!await run('INSERT OR IGNORE INTO sm_flags(kind,id,uid,at) VALUES(?,?,?,?)', b.kind, id, uid, now)) no('이미 신고했어요. 운영자가 확인할게요.');
        await run(`UPDATE ${T} SET hide=1 WHERE id=? AND hide=0 AND ok=0 AND (SELECT COUNT(*) FROM sm_flags WHERE kind=? AND id=?)>=3`, id, b.kind, id);
      } else if (a === 'report') {
        const v = k => String(b[k] ?? '').trim();
        if (!['고장 났어요', '정보가 틀려요', '쓰기 불편해요', '이런 게 있으면 좋겠어요', '기타'].includes(v('kind'))) no('어떤 내용인지 골라 주세요.');
        if (v('body').length < 5 || v('body').length > 1000 || v('page').length > 80) no('내용은 5자부터 1,000자까지 적을 수 있어요.');
        if (!await run(`INSERT INTO sm_reports(uid,kind,page,body,device,at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sm_reports WHERE uid=? AND at>=?) < 10`, uid, v('kind'), v('page'), v('body'), device(request.headers.get('User-Agent')), now, uid, now - DAY)) no('제보는 하루에 10번까지 보낼 수 있어요. 내일 다시 알려 주세요.');
      } else if (a === 'report.seen') {
        await run('UPDATE sm_reports SET fresh=0 WHERE uid=? AND fresh=1', uid);
      } else if (a === 'baby') {
        // 아이 정보는 따로 동의한 회원만 저장하고, 관리자 화면에는 내보내지 않는다
        // ord 는 몇째인지(1~5). from 이 있으면 그 아이를 고치고, 없으면 새로 넣는다.
        const nth = v => Number.isInteger(v) && v >= 1 && v <= 5;
        if (b.remove) { if (!nth(b.ord)) no('지울 아이를 다시 골라 주세요.'); await run('DELETE FROM sm_kids WHERE uid=? AND ord=?', uid, b.ord) }
        else {
          if (b.agree !== true) no('아이 정보 저장에 동의해 주세요.');
          const v = k => String(b[k] ?? '').trim(), d = v('date'), t = new Date(d + 'T00:00:00Z');
          if (!nth(b.ord) || b.from != null && !nth(b.from)) no('몇째인지 골라 주세요.');
          if (!['preg', 'baby'].includes(b.kind) || !/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(t) || t.toISOString().slice(0, 10) !== d || Math.abs(t - now) > 8 * 366 * 864e5) no('날짜를 다시 확인해 주세요.');
          if (v('name').length > 12 || !/^[가-힣]{2}$/.test(v('region')) || v('city').length > 20) no('아이 이름은 12자까지, 지역은 목록에서 골라 주세요.');
          const have = async n => one('SELECT 1 x FROM sm_kids WHERE uid=? AND ord=?', uid, n), L = [];
          if (b.from != null) {
            if (!await have(b.from)) no('아이 정보가 바뀌었어요. 새로고침한 뒤 다시 해 주세요.');
            // 이미 있는 순서로 바꾸면 두 아이의 순서를 맞바꾼다
            if (b.from !== b.ord) L.push(q('UPDATE sm_kids SET ord=0 WHERE uid=? AND ord=?', uid, b.from), q('UPDATE sm_kids SET ord=? WHERE uid=? AND ord=?', b.from, uid, b.ord), q('UPDATE sm_kids SET ord=? WHERE uid=? AND ord=0', b.ord, uid));
            L.push(q('UPDATE sm_kids SET name=?, kind=?, date=? WHERE uid=? AND ord=?', v('name'), b.kind, d, uid, b.ord));
          } else {
            if (await have(b.ord)) no('이미 적은 순서예요. 다른 순서를 골라 주세요.');
            L.push(q('INSERT INTO sm_kids(uid,ord,name,kind,date,region,city,agreed) VALUES(?,?,?,?,?,?,?,?)', uid, b.ord, v('name'), b.kind, d, v('region'), v('city'), now));
          }
          // 사는 지역은 한 가족이 함께 쓴다
          await db.batch([...L, q('UPDATE sm_kids SET region=?, city=? WHERE uid=?', v('region'), v('city'), uid)]);
        }
      } else if (a === 'leave') {
        if (await one(`SELECT 1 x FROM sm_orders WHERE uid=? AND status IN ('wait','sending','check')`, uid)) no('준비 중인 교환권이 있어요. 발송이 끝난 뒤 탈퇴할 수 있어요.');
        // 참여 수와 지출 합계는 남기되 누구의 기록인지는 되돌릴 수 없게 지운다.
        const gone = 'gone-' + crypto.randomUUID();
        await dropPhotos('uid=?', uid);
        await db.batch([
          q('INSERT OR REPLACE INTO sm_left(h,at) VALUES(?,?),(?,?)', await leftKey(uid), now, await leftKey((await one('SELECT phone_h FROM sm_profiles WHERE uid=?', uid)).phone_h), now),
          q('UPDATE sm_entries SET uid=? WHERE uid=?', gone, uid),
          q(`UPDATE sm_orders SET uid=?, phone='', phone_h=id, review='', published=0 WHERE uid=?`, gone, uid),
          q('DELETE FROM sm_ledger WHERE uid=?', uid), q('DELETE FROM sm_scores WHERE uid=?', uid), q('DELETE FROM sm_runs WHERE uid=?', uid), q('UPDATE sm_awards SET uid=? WHERE uid=?', gone, uid), q('DELETE FROM sm_profiles WHERE uid=?', uid), q('DELETE FROM sm_kids WHERE uid=?', uid), q('DELETE FROM sm_reports WHERE uid=?', uid),
          q('DELETE FROM sm_codes WHERE uid=?', uid), q("UPDATE sm_refs SET host='' WHERE host=?", uid), q('DELETE FROM sm_refs WHERE uid=? AND paid IS NULL', uid), q('UPDATE sm_refs SET uid=? WHERE uid=?', gone, uid),
          q('DELETE FROM sm_flags WHERE uid=?1 OR kind=\'c\' AND id IN (SELECT id FROM sm_talkre WHERE uid=?1 OR post IN (SELECT id FROM sm_talk WHERE uid=?1)) OR kind=\'p\' AND id IN (SELECT id FROM sm_talk WHERE uid=?1)', uid),
          q('DELETE FROM sm_talkre WHERE uid=?1 OR post IN (SELECT id FROM sm_talk WHERE uid=?1)', uid), q('DELETE FROM sm_talk WHERE uid=?', uid), q('DELETE FROM sm_members WHERE uid=?', uid)
        ]);
      } else if (a === 'game') {
        if (b.run !== undefined) {
          const run1 = await one('SELECT * FROM sm_runs WHERE id=? AND uid=? AND done IS NULL', String(b.run), uid) || no('이미 저장했거나 찾을 수 없는 게임이에요.');
          const lim = GAMES[run1.game], sec = (now - run1.at) / 1000, score = Number(b.score);
          if (!await run('UPDATE sm_runs SET done=? WHERE id=? AND done IS NULL', now, run1.id)) no('이미 저장한 게임이에요.');
          if (!Number.isInteger(score) || score < 0 || sec < lim[2] || sec > lim[3] || score > lim[0] + lim[1] * sec) no('기록을 확인하지 못해 순위에 올리지 못했어요.');
          if (score) await run(`INSERT INTO sm_scores(month,uid,game,score,at) VALUES(?,?,?,?,?) ON CONFLICT(month,uid,game) DO UPDATE SET score=excluded.score, at=excluded.at WHERE excluded.score>sm_scores.score`, today.slice(0, 7), uid, run1.game, score, now);
          rankCache = null; extra.rank = await ranking();
        }
        await earn(uid, set.game, '게임 한 판', `game:${uid}:${today}`).run();
      } else if (a === 'game.start') {
        if (!Object.hasOwn(GAMES, b.game)) no('잘못된 요청이에요.');
        if ((await one('SELECT COUNT(*) n FROM sm_runs WHERE uid=? AND at>=?', uid, dayStart(now))).n >= 300) no('오늘은 순위 도전을 많이 하셨어요. 내일 다시 도전해 주세요.');
        extra.run = newId();
        await run('INSERT INTO sm_runs(id,uid,game,at) VALUES(?,?,?,?)', extra.run, uid, b.game, now);
      } else if (a === 'draw') {
        if (b.follow !== true || b.like !== true) no('참여 조건을 확인해 주세요.');
        if (!round || b.round !== round.id) no('새 회차가 열렸어요. 새로고침해 주세요.');
        const id = newId();
        // 남은 자리에서 한 자리를 고르는 일과 기록을 한 문장으로 처리해 당첨 수가 넘치지 않는다.
        await run(`INSERT OR IGNORE INTO sm_entries(id,uid,round,won,at)
          SELECT ?,?,r.id, abs(random() % (r.capacity-s.n)) < r.prizes-s.w, ? FROM sm_rounds r, (SELECT COUNT(*) n, COALESCE(SUM(won),0) w FROM sm_entries WHERE round=?) s
          WHERE r.id=? AND r.paused=0 AND s.n<r.capacity`, id, uid, now, round.id, round.id);
        const e = await one('SELECT * FROM sm_entries WHERE uid=? AND round=?', uid, round.id);
        if (!e) no('이번 회차는 마감됐어요.');
        if (!e.won) await earn(uid, set.lose, '뽑기 참여', 'lose:' + e.id).run();
      } else if (a === 'claim') {
        const [p, h] = await phone(b);
        const e = await one('SELECT * FROM sm_entries WHERE id=? AND uid=? AND won=1', String(b.id), uid) || no('당첨 기록을 찾지 못했어요.');
        const id = newId();
        const n = await run(`INSERT OR IGNORE INTO sm_orders(id,uid,entry,round,product,name,code,cost,price,phone,phone_h,at)
          SELECT ?,?,?,r.id,p.id,p.name,p.code,p.cost,0,?,?,? FROM sm_rounds r JOIN sm_products p ON p.id=r.product WHERE r.id=?`, id, uid, e.id, p, h, now, e.round);
        if (!n && !await one('SELECT 1 x FROM sm_orders WHERE entry=?', e.id)) no('이 번호는 이번 회차에 이미 쓰였어요.');
        if (n && set.auto && connected) await deliver(id).catch(x => { if (!(x instanceof Oops)) throw x });
      } else if (a === 'buy') {
        const [p, h] = await phone(b), id = String(b.id || ''), pid = int(b.product, 1, 1e9, '상품');
        if (!/^sm[a-f0-9]{20}$/.test(id)) no('잘못된 요청이에요.');
        // 신청 저장, 포인트 차감, 재고 차감을 한 트랜잭션으로. 같은 id 로 다시 와도 한 번만 처리된다.
        const res = await db.batch([
          q(`INSERT OR IGNORE INTO sm_orders(id,uid,product,name,code,cost,price,phone,phone_h,at)
             SELECT ?,?,id,name,code,cost,price,?,?,? FROM sm_products WHERE id=? AND shown=1 AND stock>0
             AND price<=(SELECT COALESCE(SUM(amt),0) FROM sm_ledger WHERE uid=?)`, id, uid, p, h, now, pid, uid),
          q(`INSERT OR IGNORE INTO sm_ledger(uid,amt,why,k,at) SELECT uid,-price,name||' 교환','buy:'||id,? FROM sm_orders WHERE id=? AND uid=?`, now, id, uid),
          q('UPDATE sm_products SET stock=stock-1 WHERE id=? AND changes()>0', pid)
        ]);
        const made = res[0].meta.changes;
        if (!made && !await one('SELECT 1 x FROM sm_orders WHERE id=? AND uid=?', id, uid)) {
          const pr = await one('SELECT * FROM sm_products WHERE id=?', pid);
          no(!pr?.shown || pr.stock < 1 ? '지금은 품절이에요.' : await balance() < pr.price ? '포인트가 모자라요.' : '교환하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
        }
        if (made && set.auto && connected) await deliver(id).catch(x => { if (!(x instanceof Oops)) throw x });
      } else if (a === 'review') {
        const r = String(b.review || '').trim().slice(0, 180);
        if (!await run(`UPDATE sm_orders SET review=?, published=0 WHERE id=? AND uid=? AND status='sent'`, r, String(b.id), uid)) no('교환권을 받은 뒤에 쓸 수 있어요.');
      } else no('잘못된 요청이에요.');
    }

    async function table(month) {
      if (rankCache && rankCache.db === db && rankCache.month === month && Math.abs(now - rankCache.t) < 15000) return rankCache.data;
      const rows = (await all('SELECT c.uid, m.nick, c.game, c.score, c.at FROM sm_scores c JOIN sm_members m ON m.uid=c.uid WHERE c.month=? AND m.blocked=0', month)).filter(r => !admins.has(r.uid));
      const data = standings(rows);
      if (month === day(now).slice(0, 7)) rankCache = { db, month, t: now, data };
      return data;
    }
    async function ranking() {
      const month = day(now).slice(0, 7), { all: list, boards } = await table(month), cut = (l, n, f) => l.map((r, i) => ({ place: i + 1, nick: r.nick, me: r.uid === uid, ...f(r) })).filter(r => r.place <= n || r.me);
      const won = await all('SELECT a.month, a.place, a.amt, m.nick FROM sm_awards a LEFT JOIN sm_members m ON m.uid=a.uid WHERE a.month=(SELECT MAX(month) FROM sm_awards) ORDER BY a.place');
      return { month, prizes: [set.r1, set.r2, set.r3], n: list.length, admin: admins.has(uid), top: cut(list, 10, r => ({ total: r.total })),
        boards: Object.fromEntries(Object.keys(GAMES).map(g => [g, cut(boards[g] || [], 10, r => ({ score: r.score }))])), past: won };
    }

    async function balance() { return (await one('SELECT COALESCE(SUM(amt),0) n FROM sm_ledger WHERE uid=?', uid)).n }
    /* 지금 이어지고 있는 7일 묶음에서 며칠째인지 (오늘 출석 전이면 어제까지) */
    async function week() {
      const got = new Set((await all(`SELECT k FROM sm_ledger WHERE uid=? AND k LIKE 'att:%' ORDER BY id DESC LIMIT 400`, uid)).map(r => r.k.slice(-10)));
      let t = now, n = 0; if (!got.has(day(t))) t -= DAY;
      while (got.has(day(t))) { n++; t -= DAY }
      return n ? got.has(day(now)) ? (n - 1) % 7 + 1 : n % 7 : 0;
    }

    async function admin(a, b) {
      if (a === 'approve') { const r = await deliver(String(b.id)); if (r.state !== 'sent') no(r.message) }
      else if (a === 'done') { if (!await run(`UPDATE sm_orders SET status='sent', phone=substr(phone,-4), sent_at=COALESCE(sent_at,?), err='' WHERE id=? AND status IN ('wait','check')`, now, String(b.id))) no('이미 처리한 신청이에요.') }
      else if (a === 'retry') { if (!await run(`UPDATE sm_orders SET status='wait' WHERE id=? AND status='check'`, String(b.id))) no('이미 처리한 신청이에요.') }
      else if (a === 'check') {
        linked(); const id = String(b.id);
        if (!await one(`SELECT 1 x FROM sm_orders WHERE id=? AND status='check'`, id)) no('이미 처리한 신청이에요.');
        const r = await lookup(await trOf(id), env, net);
        if (r.state === 'sent') await run(`UPDATE sm_orders SET status='sent', phone=substr(phone,-4), err='' WHERE id=? AND status='check'`, id);
        else if (r.state === 'wait') { await newTr(id); await run(`UPDATE sm_orders SET status='wait', err=? WHERE id=? AND status='check'`, r.message, id) }
        else no(r.message);
      }
      else if (a === 'money') { linked(); extra.money = await bizMoney(env, net) }
      else if (a === 'goods') { linked(); extra.goods = await goodsInfo(text(b.code, 20, '상품코드'), env, net) }
      else if (a === 'reject' || a === 'cancel') {
        const id = String(b.id), from = a === 'cancel' ? `'sent'` : `'wait','check'`;
        if (a === 'cancel') {
          linked(); if (!await one(`SELECT 1 x FROM sm_orders WHERE id=? AND status='sent' AND gift<>''`, id)) no('홈페이지에서 보낸 교환권만 취소할 수 있어요.');
          await cancelGift(await trOf(id), env, net);
        }
        const res = await db.batch([
          q(`UPDATE sm_orders SET status='reject', phone=substr(phone,-4), err=? WHERE id=? AND status IN (${from})`, String(b.why || '').slice(0, 100), id),
          q(`INSERT OR IGNORE INTO sm_ledger(uid,amt,why,k,at) SELECT uid,price,name||' 취소 환급','refund:'||id,? FROM sm_orders WHERE id=? AND status='reject' AND price>0`, now, id),
          q(`UPDATE sm_products SET stock=stock+1 WHERE id=(SELECT product FROM sm_orders WHERE id=?) AND changes()>0`, id)
        ]);
        if (!res[0].meta.changes) no('이미 처리한 신청이에요.');
      }
      else if (a === 'product') {
        const v = [text(b.name, 40, '상품 이름'), text(b.brand, 20, '브랜드'), text(b.kind, 10, '종류'), String(b.code || '').trim().slice(0, 30), int(b.cost, 1, 1e6, '구매가'), int(b.price, 1, 1e6, '포인트 가격'), int(b.stock, 0, 9999, '남은 수량'), b.shown ? 1 : 0];
        if (b.id) await run('UPDATE sm_products SET name=?,brand=?,kind=?,code=?,cost=?,price=?,stock=?,shown=? WHERE id=?', ...v, int(b.id, 1, 1e9, '상품'));
        else await run('INSERT INTO sm_products(name,brand,kind,code,cost,price,stock,shown) VALUES(?,?,?,?,?,?,?,?)', ...v);
      }
      else if (a === 'pause') { if (round) await run('UPDATE sm_rounds SET paused=? WHERE id=?', b.pause ? 1 : 0, round.id) }
      else if (a === 'round') {
        const cap = int(b.capacity, 1, 100000, '참여 자리'), pz = int(b.prizes, 1, Math.min(cap, 1000), '당첨 수'), p = int(b.product, 1, 1e9, '경품');
        await one('SELECT 1 x FROM sm_products WHERE id=?', p) || no('경품을 골라 주세요.');
        if (round && !round.paused && (await one('SELECT COUNT(*) n FROM sm_entries WHERE round=?', round.id)).n < round.capacity) no('지금 회차를 먼저 멈춰 주세요.');
        if (!await run('INSERT OR IGNORE INTO sm_rounds(id,product,capacity,prizes) VALUES(?,?,?,?)', int(b.id, 1, 1e9, '회차'), p, cap, pz)) no('이미 열린 회차예요. 새로고침해 주세요.');
      }
      else if (a === 'grant') {
        const m = await one('SELECT uid FROM sm_members WHERE nick=?', String(b.nick)) || no('회원을 찾지 못했어요.');
        const amt = int(b.amt, -100000, 100000, '포인트'); if (!amt) no('0이 아닌 숫자를 적어 주세요.');
        const n = await run(`INSERT OR IGNORE INTO sm_ledger(uid,amt,why,k,at) SELECT ?,?,?,?,? WHERE ? + (SELECT COALESCE(SUM(amt),0) FROM sm_ledger WHERE uid=?) >= 0`, m.uid, amt, text(b.why, 40, '이유'), 'grant:' + text(b.id, 40, '요청 번호'), now, amt, m.uid);
        if (!n) no('가진 포인트보다 많이 뺄 수 없어요.');
      }
      else if (a === 'who') who = await one('SELECT m.nick, p.name, p.phone, p.birth FROM sm_members m JOIN sm_profiles p ON p.uid=m.uid WHERE m.nick=?', String(b.nick)) || no('아직 정보를 적지 않은 회원이에요.');
      else if (a === 'find') {
        const v = String(b.q || '').trim().toLowerCase().slice(0, 30), n = /^[\d\s-]+$/.test(v) ? v.replace(/\D/g, '') : '';
        found = await all(`SELECT m.nick, m.blocked, m.at, p.name, p.phone, p.birth, (SELECT COALESCE(SUM(amt),0) FROM sm_ledger WHERE uid=m.uid) points, (SELECT COUNT(*) FROM sm_orders WHERE uid=m.uid AND status='sent') got
          FROM sm_members m JOIN sm_profiles p ON p.uid=m.uid WHERE ?1='' OR instr(lower(m.nick),?1)>0 OR instr(lower(p.name),?1)>0 OR (?2<>'' AND instr(p.phone,?2)>0) ORDER BY m.at DESC LIMIT 500`, v, n);
      }
      else if (a === 'block') { await run('UPDATE sm_members SET blocked=? WHERE nick=?', b.block ? 1 : 0, String(b.nick)); rankCache = null }
      else if (a === 'unscore') { if (!await run('DELETE FROM sm_scores WHERE month=? AND uid=(SELECT uid FROM sm_members WHERE nick=?)', String(b.month), String(b.nick))) no('지울 기록이 없어요.'); rankCache = null }
      else if (a === 'award') {
        const month = lastMonth(day(now).slice(0, 7)); if (b.month !== month) no('지난달 순위만 지급할 수 있어요. 새로고침해 주세요.');
        const top = (await table(month)).all.slice(0, 3); if (!top.length) no('지난달 순위가 없어요.');
        // 1등 자리를 먼저 잡은 요청만 지급해 두 번 나가지 않는다.
        if (!await run('INSERT OR IGNORE INTO sm_awards(month,place,uid,amt,at) VALUES(?,1,?,?,?)', month, top[0].uid, set.r1, now)) no('이미 지급했어요.');
        await db.batch(top.flatMap((w, i) => { const amt = [set.r1, set.r2, set.r3][i]; return [q('INSERT OR IGNORE INTO sm_awards(month,place,uid,amt,at) VALUES(?,?,?,?,?)', month, i + 1, w.uid, amt, now), earn(w.uid, amt, `${Number(month.slice(5))}월 게임 순위 ${i + 1}등`, `rank:${month}:${i + 1}`)] }));
      }
      else if (a === 'moderate') {
        // 관리자가 읽은 글과 지금 글이 같을 때만 공개한다.
        if (!await run('UPDATE sm_orders SET published=? WHERE id=? AND review=?', b.publish ? 1 : 0, String(b.id), String(b.review))) no('후기가 바뀌었어요. 새로고침해 주세요.');
        const o = await one('SELECT * FROM sm_orders WHERE id=?', String(b.id));
        if (b.publish && o.review) await earn(o.uid, set.review, '후기 공개', 'rev:' + o.id).run();
      }
      else if (a === 'report') {
        const id = int(b.id, 1, 1e9, '제보'), reply = String(b.reply ?? '').trim();
        if (b.remove) await run('DELETE FROM sm_reports WHERE id=?', id);
        else {
          if (!['new', 'look', 'done'].includes(b.status) || reply.length > 1000) no('답변은 1,000자까지 적을 수 있어요.');
          // 승인한 제보에는 한 번만 포인트를 준다
          if (b.reward) {
            const r = await one('SELECT uid, at FROM sm_reports WHERE id=?', id); if (!r) no('제보를 찾지 못했어요.');
            if (!set.report) no('설정에서 제보 보상 포인트를 먼저 정해 주세요.');
            if (!(await earn(r.uid, set.report, '제보 보상', `rpt:${id}:${r.at}`).run()).meta.changes) no('이미 포인트를 준 제보예요.');
            await run("UPDATE sm_reports SET status='done', fresh=1, reply=? WHERE id=?", reply, id);
          } else
          // 답변이 새로 달리거나 바뀌었을 때만 회원에게 알린다
          await run(`UPDATE sm_reports SET status=?, fresh=CASE WHEN ?<>'' AND reply<>? THEN 1 WHEN ?='' THEN 0 ELSE fresh END, reply=? WHERE id=?`, b.status, reply, reply, reply, reply, id);
        }
      }
      else if (a === 'talk') {
        const T = Object.hasOwn(BOARD, b.kind) ? BOARD[b.kind] : no('잘못된 요청이에요.'), id = int(b.id, 1, 1e9, '글'), x = await one(`SELECT uid FROM ${T} WHERE id=?`, id) || no('이미 지워진 글이에요.');
        if (b.do === 'del') { await run(`DELETE FROM ${T} WHERE id=?`, id); if (b.kind === 'p') await wipe(id); else await run("DELETE FROM sm_flags WHERE kind='c' AND id=?", id) }
        else if (b.do === 'hide') await run(`UPDATE ${T} SET hide=2 WHERE id=?`, id);
        else if (b.do === 'show') { await run(`UPDATE ${T} SET hide=0, ok=1 WHERE id=?`, id); await run('DELETE FROM sm_flags WHERE kind=? AND id=?', b.kind, id); if (b.kind === 'p') await payRef(x.uid) }
        else if (b.kind === 'p' && (b.do === 'pin' || b.do === 'unpin')) await run('UPDATE sm_talk SET pin=? WHERE id=?', b.do === 'pin' ? 1 : 0, id);
        else no('잘못된 요청이에요.');
      }
      else if (a === 'ref') {
        const f = await one('SELECT uid, paid FROM sm_refs WHERE id=?', String(b.id)) || no('초대 기록을 찾지 못했어요.');
        if (f.paid) no('이미 포인트가 지급됐어요. 필요하면 회원·포인트에서 포인트를 조정해 주세요.');
        await run('UPDATE sm_refs SET hold=? WHERE id=?', b.hold ? 1 : 0, String(b.id));
        if (!b.hold) await payRef(f.uid);
      }
      else if (a === 'partner') {
        const id = int(b.id, 1, 1e9, '신청');
        if (b.remove) await run('DELETE FROM sm_partners WHERE id=?', id);
        else await run('UPDATE sm_partners SET status=? WHERE id=?', ['new', 'talk', 'done'].includes(b.status) ? b.status : no('잘못된 요청이에요.'), id);
      }
      else if (a === 'settings') {
        const lim = { join: 5000, att: 1000, streak: 5000, game: 1000, review: 5000, lose: 1000, report: 5000, refBy: 5000, refNew: 5000, refDay: 30, refPost: 30, dayMax: 1e7, auto: 1, r1: 100000, r2: 100000, r3: 100000 };
        await db.batch(Object.keys(lim).map(k => q('INSERT INTO sm_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, int(b[k], 0, lim[k], '설정값'))));
        Object.keys(lim).forEach(k => set[k] = Number(b[k]));
      }
      else no('잘못된 요청이에요.');
    }

    async function state(wantAdmin) {
      const mm = uid ? await one('SELECT m.nick, p.name, p.phone, p.birth FROM sm_members m LEFT JOIN sm_profiles p ON p.uid=m.uid WHERE m.uid=?', uid) : null, m = mm?.phone ? mm : null;
      const r = await one(`SELECT r.*, p.name, p.kind, (SELECT COUNT(*) FROM sm_entries WHERE round=r.id) total, (SELECT COALESCE(SUM(won),0) FROM sm_entries WHERE round=r.id) wins FROM sm_rounds r JOIN sm_products p ON p.id=r.product ORDER BY r.id DESC LIMIT 1`);
      const { monthMax, dayMax, auto, r1, r2, r3, ...rules } = set, month = day(now).slice(0, 7), prev = lastMonth(month);
      const S = {
        signed: !!uid, uid: uid || '', admin: !!user?.admin, member: m, nick: mm?.nick || '', rules, round: r || null,
        shop: await all('SELECT id,name,brand,kind,price,stock FROM sm_products WHERE shown=1 ORDER BY price'),
        feed: await all(`SELECT o.id, m.nick, o.name, o.review FROM sm_orders o JOIN sm_members m ON m.uid=o.uid WHERE o.published=1 AND o.review<>'' ORDER BY o.at DESC LIMIT 50`),
        kids: [], reports: [], invite: null, gift: null, points: 0, week: 0, did: {}, ledger: [], entries: [], orders: []
      };
      if (m) {
        const t = day(now);
        S.kids = await all('SELECT ord, name, kind, date, region, city FROM sm_kids WHERE uid=? ORDER BY ord', uid);
        S.reports = await all('SELECT r.id, r.kind, r.page, r.body, r.status, r.reply, r.fresh, r.at, (SELECT amt FROM sm_ledger WHERE k=\'rpt:\'||r.id||\':\'||r.at) paid FROM sm_reports r WHERE r.uid=? ORDER BY r.id DESC LIMIT 30', uid);
        S.invite = { code: (await one('SELECT code FROM sm_codes WHERE uid=?', uid))?.code || '', got: (await one(`SELECT COALESCE(SUM(amt),0) n FROM sm_ledger WHERE uid=? AND substr(k,1,4)='ref:'`, uid)).n,
          ...await one('SELECT COUNT(*) n, COUNT(paid) done FROM sm_refs WHERE host=?', uid),
          list: await all(`SELECT g.nick, f.at, f.paid, f.hold, ${refDays} days, ${refPosts} posts FROM sm_refs f JOIN sm_members g ON g.uid=f.uid WHERE f.host=? ORDER BY f.at DESC LIMIT 50`, uid) };
        S.gift = await one(`SELECT ${refDays} days, ${refPosts} posts FROM sm_refs f WHERE f.uid=? AND f.paid IS NULL AND f.hold=0`, uid);
        S.points = await balance(); S.week = await week();
        for (const x of await all('SELECT k FROM sm_ledger WHERE k IN (?,?)', `att:${uid}:${t}`, `game:${uid}:${t}`)) S.did[x.k.split(':')[0]] = 1;
        S.ledger = await all('SELECT amt, why, at FROM sm_ledger WHERE uid=? ORDER BY id DESC LIMIT 30', uid);
        S.entries = await all('SELECT e.id, e.round, e.won, e.at, o.id "order" FROM sm_entries e LEFT JOIN sm_orders o ON o.entry=e.id WHERE e.uid=? ORDER BY e.at DESC LIMIT 30', uid);
        S.orders = await all(`SELECT id, name, price, status, substr(phone,-4) tel, at, review, published FROM sm_orders WHERE uid=? ORDER BY at DESC LIMIT 30`, uid);
      }
      if (wantAdmin && user?.admin) await run(`UPDATE sm_orders SET status='check', err='보내는 중에 연결이 끊겼어요. 기프티쇼에서 확인해 주세요.' WHERE status='sending' AND sent_at<?`, now - 12e4);
      if (wantAdmin && user?.admin) S.A = {
        connected, settings: set, who, found,
        orders: await all(`SELECT o.id, m.nick, o.name, o.code, o.cost, o.price, o.phone, o.status, o.err, o.at, o.sent_at, o.gift<>'' viaApi, o.review, o.published FROM sm_orders o JOIN sm_members m ON m.uid=o.uid ORDER BY o.status IN ('wait','check','sending') DESC, o.at DESC LIMIT 200`),
        products: await all('SELECT * FROM sm_products ORDER BY id'),
        rank: { month, prev, paid: !!await one('SELECT 1 x FROM sm_awards WHERE month=?', prev), ...Object.fromEntries(await Promise.all([['now', month], ['last', prev]].map(async ([k, m]) => { const t = await table(m); return [k, t.all.slice(0, 10).map(w => ({ nick: w.nick, total: w.total, games: Object.fromEntries(Object.keys(GAMES).map(g => [g, t.boards[g]?.find(r => r.uid === w.uid)?.score || 0])) }))] }))) },
        reports: await all(`SELECT r.id, r.kind, r.page, r.body, r.device, r.status, r.reply, r.at, (SELECT amt FROM sm_ledger WHERE k='rpt:'||r.id||':'||r.at) paid, m.nick FROM sm_reports r LEFT JOIN sm_members m ON m.uid=r.uid ORDER BY r.status='done', r.id DESC LIMIT 300`),
        refs: await all(`SELECT f.id, f.at, f.paid, f.hold, ${refDays} days, ${refPosts} posts, g.nick, h.nick host, h.blocked hb, (SELECT COUNT(*) FROM sm_refs z WHERE z.host=f.host AND (z.at+${KST})/${DAY}=(f.at+${KST})/${DAY}) same FROM sm_refs f LEFT JOIN sm_members g ON g.uid=f.uid LEFT JOIN sm_members h ON h.uid=f.host ORDER BY f.at DESC LIMIT 300`),
        talk: await all(`SELECT * FROM (SELECT 'p' kind, t.id, t.id post, t.cat, t.title, t.body, t.pin, t.hide, t.at, (SELECT group_concat(id) FROM sm_photos WHERE post=t.id) pics, CASE WHEN t.uid='staff' THEN '슬맘생 운영자' ELSE m.nick END nick, (SELECT COUNT(*) FROM sm_flags WHERE kind='p' AND id=t.id) flags FROM sm_talk t LEFT JOIN sm_members m ON m.uid=t.uid
          UNION ALL SELECT 'c', r.id, r.post, '댓글', '', r.body, 0, r.hide, r.at, NULL, CASE WHEN r.uid='staff' THEN '슬맘생 운영자' ELSE m.nick END, (SELECT COUNT(*) FROM sm_flags WHERE kind='c' AND id=r.id) FROM sm_talkre r LEFT JOIN sm_members m ON m.uid=r.uid) ORDER BY (hide=0 AND flags>0) OR hide=1 DESC, at DESC LIMIT 200`),
        partners: await all(`SELECT id,company,person,phone,email,kind,area,link,body,status,at FROM sm_partners ORDER BY status='new' DESC, at DESC LIMIT 300`),
        members: (await all(`SELECT m.nick, m.blocked, m.at, p.name, p.phone, (SELECT COALESCE(SUM(amt),0) FROM sm_ledger WHERE uid=m.uid) points, (SELECT COUNT(*) FROM sm_orders WHERE uid=m.uid AND status='sent') got FROM sm_members m LEFT JOIN sm_profiles p ON p.uid=m.uid ORDER BY m.at DESC LIMIT 500`)).map(({ name, phone, ...x }) => ({ ...x, name: name ? hideName(name) : '', tel: (phone || '').slice(-4) })),
        rounds: await all(`SELECT r.id, r.capacity, r.prizes, p.name, (SELECT COUNT(*) FROM sm_entries WHERE round=r.id) total, (SELECT COALESCE(SUM(won),0) FROM sm_entries WHERE round=r.id) wins FROM sm_rounds r JOIN sm_products p ON p.id=r.product ORDER BY r.id DESC LIMIT 30`),
        sum: await one(`SELECT (SELECT COUNT(*) FROM sm_members) members, (SELECT COALESCE(SUM(amt),0) FROM sm_ledger) owed, (SELECT COALESCE(SUM(cost),0) FROM sm_orders WHERE status='sent' AND sent_at>=?) spent, (SELECT COUNT(*) FROM sm_orders WHERE status IN ('wait','check')) waiting`, monthStart(now))
      };
      return S;
    }
  } catch (e) {
    if (e instanceof Oops) return reply({ error: e.message }, 400);
    console.error('slmam', e?.message); // 전화번호와 키는 기록하지 않는다
    return reply({ error: '잠시 후 다시 시도해 주세요.' }, 500);
  }
}

/* 기프티쇼 비즈 연동 (연동규격서 v1.06 기준) ------------------------------------- */
const WHY = { E0008: '인증 키가 맞지 않아요. 상용 키인지 확인해 주세요.', E0009: '인증 토큰이 맞지 않아요. 상용 키인지 확인해 주세요.', E0010: '비즈머니가 부족해요. 충전한 뒤 다시 보내 주세요.', ERR0300: '기프티쇼 비즈 아이디를 확인해 주세요.', ERR0301: 'API 서비스 가입 정보가 없어요.', ERR0401: '없는 상품코드예요. 상품코드를 확인해 주세요.', 'COUPON.0011': '없는 상품코드예요. 상품코드를 확인해 주세요.', ERR0817: '받는 휴대폰 번호가 올바르지 않아요.', ERR0827: '기프티쇼 비즈에 정해 둔 발송 한도를 넘었어요.', ERR0829: '승인되지 않은 발신번호예요.' };
const DUP = ['ERR0215', 'COUPON.0015'], GONE = ['ERR0808', 'COUPON.0008'];
const why = (c, m) => WHY[c] || `기프티쇼 응답 ${c}: ${m || '내용 없음'}`;
async function gift(path, code, o, env, f) {
  const r = await f('https://bizapi.giftishow.com/bizApi/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ api_code: code, custom_auth_code: env.GIFTISHOW_CODE, custom_auth_token: env.GIFTISHOW_TOKEN, dev_yn: 'N', ...o })
  });
  const j = await r.json(); if (!j || typeof j.code !== 'string') throw Error('모르는 응답'); return j;
}
/* 응답은 code 가 여러 겹이다. 바깥이 0000 이어도 안쪽이 0000 이 아니면 실패다. [바깥 실패 코드, 안쪽 실패 코드, 설명, 맨 안쪽 값] */
function layers(j) {
  if (j.code !== '0000') return [j.code, '', j.message, {}];
  let x = j.result, last = x || {};
  while (x && typeof x === 'object' && !Array.isArray(x)) { if (x.code && x.code !== '0000') return ['', x.code, x.message, x]; last = x; x = x.result }
  return ['', '', '', last];
}
/* 결과: sent 발송됨 / wait 나가지 않은 것이 확실해 다시 보낼 수 있음(fresh 면 새 거래번호) / check 사람이 확인해야 함 */
export async function sendGift(o, env, f = fetch) {
  if (!o.code) return { state: 'wait', message: '이 상품에 기프티쇼 상품코드가 없어요.' };
  const tr_id = o.tr || o.id, who = { tr_id, user_id: env.GIFTISHOW_USER };
  let j;
  try {
    j = await gift('send', '0204', { ...who, goods_code: o.code, phone_no: o.phone, callback_no: env.GIFTISHOW_CALLBACK || '15886474', mms_title: '슬맘생 선물 도착', mms_msg: `슬맘생에서 준비한 선물이 도착했어요. ${o.name} 교환권이에요. 유효기간 안에 꼭 사용해 주세요. 슬맘생 홈페이지에 후기를 남기면, 확인 후 공개될 때 포인트를 드려요.`, gubun: 'N' }, env, f);
  } catch {
    // 응답을 못 받으면 이미 발행됐을 수 있어, 규격서대로 같은 거래번호로 취소를 요청한다.
    try { const [out, inn] = layers(await gift('cancel', '0202', who, env, f)), c = out || inn; if (!c || GONE.includes(c)) return { state: 'wait', fresh: true, message: '응답이 없어서 자동으로 취소했어요. 다시 보내 주세요.' } } catch {}
    return { state: 'check', message: '응답을 받지 못했어요. 기프티쇼에서 확인을 눌러 주세요.' };
  }
  const [out, inn, msg, last] = layers(j);
  if (DUP.includes(out || inn)) return { state: 'check', message: '이미 요청한 거래번호예요. 기프티쇼에서 확인을 눌러 주세요.' };
  if (out) return { state: 'wait', message: why(out, msg) };                                   // 돈이 나가지 않은 실패
  if (inn) {                                                                                  // 돈은 나갔는데 쿠폰이 없는 실패: 발송실패 취소(0205)로 돌려받는다
    try { const [o2, i2] = layers(await gift('sendFail/cancel', '0205', who, env, f)); if (!o2 && !i2) return { state: 'wait', fresh: true, message: why(inn, msg) + ' 비즈머니는 돌려받았어요.' } } catch {}
    return { state: 'check', message: why(inn, msg) + ' 비즈머니가 빠졌을 수 있으니 기프티쇼 비즈에서 확인해 주세요.' };
  }
  if (!last.orderNo) return { state: 'check', message: '주문번호를 받지 못했어요. 기프티쇼에서 확인을 눌러 주세요.' };
  return { state: 'sent', gift: last.orderNo };
}
const ask = async (...a) => { let j; try { j = await gift(...a) } catch { no('기프티쇼 비즈가 응답하지 않아요. 잠시 뒤 다시 해 주세요.') } return j };
export async function lookup(tr_id, env, f = fetch) {
  const j = await ask('coupons', '0201', { tr_id }, env, f); if (j.code !== '0000') no(why(j.code, j.message));
  const c = [].concat(j.result || [])[0]?.couponInfoList?.[0];
  if (!c) return { state: 'check', message: '기프티쇼에 이 거래의 교환권이 없어요. 비즈머니가 빠지지 않았는지 보고 “안 나갔어요”를 눌러 주세요.' };
  if (c.pinStatusCd === '07') return { state: 'wait', message: '기프티쇼에서 취소된 교환권이에요. 다시 보낼 수 있어요.' };
  if (['01', '02'].includes(c.pinStatusCd) && c.sendStatusCd === '발송완료') return { state: 'sent' };
  return { state: 'check', message: `기프티쇼 상태: ${c.pinStatusNm || c.pinStatusCd || '모름'}, ${c.sendStatusCd || '발송 상태 모름'}. 기프티쇼 비즈 발송내역을 확인해 주세요.` };
}
export async function cancelGift(tr_id, env, f = fetch) {
  const j = await ask('cancel', '0202', { tr_id, user_id: env.GIFTISHOW_USER }, env, f), [out, inn, msg] = layers(j), c = out || inn;
  if (c && !GONE.includes(c)) no(c === 'COUPON.0007' ? '이미 사용한 교환권이라 취소할 수 없어요.' : why(c, msg));
}
export async function bizMoney(env, f = fetch) {
  const j = await ask('bizmoney', '0301', { user_id: env.GIFTISHOW_USER }, env, f); if (j.code !== '0000') no(why(j.code, j.message));
  return Number(j.balance ?? j.result?.balance) || 0;
}
export async function goodsInfo(code, env, f = fetch) {
  if (!/^[A-Za-z0-9]{5,20}$/.test(code)) no('상품코드는 G로 시작하는 영문과 숫자예요.');
  const j = await ask('goods/' + code, '0111', { goods_code: code }, env, f), g = j.result?.goodsDetail; if (j.code !== '0000' || !g) no(j.code === '0000' ? '없는 상품코드예요.' : why(j.code, j.message));
  return { code, name: String(g.goodsName || '').slice(0, 40), brand: String(g.brandName || '').slice(0, 20), type: String(g.goodsTypeDtlNm || ''), cost: Number(g.discountPrice) || 0, retail: Number(g.salePrice) || 0, days: Number(g.limitDay) || 0, on: g.goodsStateCd === 'SALE' };
}

/* 제보를 살펴볼 때 쓰는 기기 이름. 전체 접속 정보는 남기지 않는다 */
function device(ua) {
  ua = String(ua || '');
  const d = /iPad/.test(ua) ? '아이패드' : /iPhone/.test(ua) ? '아이폰' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? '윈도우' : /Macintosh/.test(ua) ? '맥' : '기타 기기';
  const w = /KAKAOTALK/i.test(ua) ? '카카오톡' : /NAVER/.test(ua) ? '네이버 앱' : /Instagram/.test(ua) ? '인스타그램' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Whale/.test(ua) ? '웨일' : /Edg/.test(ua) ? '엣지' : /CriOS|Chrome/.test(ua) ? '크롬' : /Firefox|FxiOS/.test(ua) ? '파이어폭스' : /Safari/.test(ua) ? '사파리' : '기타';
  return d + ' · ' + w;
}
