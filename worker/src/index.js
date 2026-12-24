// Қарзнома — огоҳиҳои фаврӣ (Cloudflare Worker).
// Барнома пас аз ҳар амал (қарзи нав, тасдиқ, пардохт, дархости обуна) POST {d:id} ё {r:id} мефиристад
// бо Firebase ID token. Worker ҳуҷҷатро аз Firestore мехонад, санҷида огоҳиро тавассути FCM мефиристад
// ва дар ҳуҷҷат `nf` мегузорад, то скрипти GitHub (notify.mjs) онро дубора нафиристад.
// Secret: FIREBASE_SA (JSON-и калиди хидматии Firebase).

const PROJECT = 'qarz-7b9e7';
const ADMIN = 'musofirovmehrojiddin@gmail.com';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const FRESH = 5 * 60e3; // танҳо амалҳои 5 дақиқаи охир

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' };
const res = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...CORS } });

const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const enc = s => new TextEncoder().encode(s);

// ---- санҷиши Firebase ID token ----
let jwks = null, jwksExp = 0;
async function verifyId(tok) {
  const [h, p, sig] = (tok || '').split('.');
  if (!sig) throw new Error('no token');
  const hd = JSON.parse(new TextDecoder().decode(ub64(h))), pl = JSON.parse(new TextDecoder().decode(ub64(p)));
  const now = Date.now() / 1000;
  if (pl.aud !== PROJECT || pl.iss !== 'https://securetoken.google.com/' + PROJECT || pl.exp < now || pl.iat > now + 300 || !pl.sub) throw new Error('bad claims');
  if (!jwks || Date.now() > jwksExp) {
    const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
    jwks = (await r.json()).keys; jwksExp = Date.now() + 3600e3;
  }
  const jwk = jwks.find(k => k.kid === hd.kid);
  if (!jwk || hd.alg !== 'RS256') throw new Error('bad key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, ub64(sig), enc(h + '.' + p)))) throw new Error('bad sig');
  if (!pl.email || pl.email_verified === false) throw new Error('no email');
  return pl.email.toLowerCase();
}

// ---- калиди хидматӣ → access token ----
let at = null, atExp = 0;
async function access(env) {
  if (at && Date.now() < atExp) return at;
  const sa = JSON.parse(env.FIREBASE_SA), now = Math.floor(Date.now() / 1000);
  const h = b64u(enc(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const c = b64u(enc(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const pem = sa.private_key.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', ub64(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const s = b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc(h + '.' + c)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + h + '.' + c + '.' + s });
  const j = await r.json();
  if (!j.access_token) throw new Error('token: ' + JSON.stringify(j));
  at = j.access_token; atExp = Date.now() + (j.expires_in - 120) * 1000;
  return at;
}

// ---- Firestore REST ----
const val = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : 'arrayValue' in v ? (v.arrayValue.values || []).map(val)
  : 'mapValue' in v ? obj(v.mapValue.fields) : 'timestampValue' in v ? Date.parse(v.timestampValue) : null;
const obj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));
// nf-ро танҳо агар ҳоло ҳамон набошад мегузорем (ду дархости якхела → як огоҳӣ)
async function claim(t, path, nf, upd) {
  const name = `projects/${PROJECT}/databases/(default)/documents/${path}`;
  const r = await fetch(`${FS.replace(/\/documents$/, '')}/documents:commit`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ update: { name, fields: { nf: { stringValue: nf } } }, updateMask: { fieldPaths: ['nf'] }, currentDocument: { updateTime: upd } }] }),
  });
  return r.ok;
}
async function tokensOf(t, email) {
  const r = await fetch(`${FS}:runQuery`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter: { field: { fieldPath: 'email' }, op: 'EQUAL', value: { stringValue: email } } }, limit: 1 } }),
  });
  const row = (await r.json()).find(x => x.document);
  if (!row) return null;
  const f = obj(row.document.fields), tok = f.tok || [];
  return { name: row.document.name, off: f.chatOff === true, blk: f.blocked === true, tok, ctok: (f.ctok || []).filter(x => tok.includes(x)) };
}

// Чат аз панели админ хомӯш аст? Мисли chatOn() дар firestore.rules: барои ҳама (config/app), барои ҳамин корбар, ё ҳисобаш баста аст.
// Агар фаҳмида нашавад, хомӯш мешуморем.
async function chatOff(env, email) {
  const t = await access(env);
  const [r, u] = await Promise.all([fetch(`${FS}/config/app`, { headers: { Authorization: 'Bearer ' + t } }), tokensOf(t, email)]);
  if (!r.ok && r.status !== 404) throw new Error('config ' + r.status);
  return (r.ok && obj((await r.json()).fields).chatOff === true) || !u || u.off || u.blk;
}

// ---- FCM ----
// Каналҳо бо оҳанги худамон (APK аз 4.2). Агар канал дар телефон набошад, Android канали 'qarz'-ро мегирад
const SND = { call: 'qarz_call', chat: 'qarz_msg' };
const send = (t, tk, title, body, k, c) => fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
  method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: {
    token: tk, notification: { title, body }, data: { k: k || '', c: c || '' },
    android: { priority: 'HIGH', ttl: k === 'call' ? '40s' : '259200s', notification: { color: '#2F8CFF', channel_id: SND[k] || 'qarz', sound: SND[k] || 'default', default_vibrate_timings: true, visibility: 'PUBLIC', notification_priority: 'PRIORITY_MAX', ...(c ? { tag: 'chat:' + c } : {}) } },
    webpush: { headers: { Urgency: 'high', ...(k === 'call' ? { TTL: '40' } : {}) }, notification: { icon: 'https://musofirovmehrojiddin-boop.github.io/qarznoma/icon-192.png' }, fcm_options: { link: 'https://musofirovmehrojiddin-boop.github.io/qarznoma/' } },
  } }),
});
// Танҳо data: APK аз 4.3 худаш экрани зангро мекушояд (QarzMessaging.java)
const sendData = (t, tk, data) => fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
  method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: { token: tk, data, android: { priority: 'HIGH', ttl: '40s' } } }),
});
async function push(t, env, email, title, body, k, c, call) {
  const u = await tokensOf(t, email);
  if (!u || !u.tok.length) return 0;
  if (u.off && (k === 'chat' || k === 'call')) return 0; // админ чатро барои ин корбар хомӯш кардааст
  let n = 0; const dead = [];
  await Promise.all(u.tok.map(async tk => {
    const r = await (call && u.ctok.includes(tk) ? sendData(t, tk, call) : send(t, tk, title, body, k, c));
    if (r.ok) n++;
    else { const e = await r.text(); if (/UNREGISTERED|INVALID_ARGUMENT|NOT_FOUND/.test(e)) dead.push(tk); }
  }));
  if (dead.length) await fetch(`${FS.replace(/\/documents$/, '')}/documents:commit`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: { document: u.name, fieldTransforms: [{ fieldPath: 'tok', removeAllFromArray: { values: dead.map(x => ({ stringValue: x })) } }] } }] }),
  }).catch(() => {});
  return n;
}

const fmt = n => Math.round(n * 100) / 100 + '';
const UN = { usd: '$', eur: '€', rub: '₽' }, un = d => UN[d.cur] || 'сом.';
const rest = d => Math.max(0, Math.round((d.amount - (d.paid || 0)) * 100) / 100);

async function onDebt(t, env, me, id) {
  const r = await fetch(`${FS}/debts/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields), now = Date.now();
  if (!(d.emails || []).includes(me)) return { skip: 'not yours' };
  let to, title, body, nf;
  if (!d.ev && d.status === 'pending') { // қарзи нав
    if (d.createdByEmail !== me || now - d.createdAt > FRESH) return { skip: 'old' };
    nf = 'c' + d.createdAt; to = d.emails.find(e => e !== me);
    title = 'Қарзи нав — тасдиқ лозим'; body = `${d.createdByName}: ${fmt(d.amount)} ${un(d)} Ворид шуда тасдиқ ё рад кунед.`;
  } else {
    if (d.evBy !== me || now - (d.u || 0) > FRESH) return { skip: 'old' };
    nf = 'e' + d.u; to = d.emails.find(e => e !== me);
    const who = me === d.lenderEmail ? d.lenderName : d.borrowerName;
    const a = d.pendingPay ? fmt(d.pendingPay.a) : (d.payments && d.payments.length ? fmt(d.payments[d.payments.length - 1].a) : '');
    const T = {
      confirmed: ['Қарз тасдиқ шуд ✅', `${who} қарзи ${fmt(d.amount)} ${un(d)}-ро тасдиқ кард.`],
      rejected: ['Қарз рад шуд ❌', `${who} қарзи ${fmt(d.amount)} ${un(d)}-ро рад кард.`],
      pay: ['Пардохт — тасдиқ лозим 💳', `${who} пардохти ${a} ${un(d)}-ро хабар дод. Тасдиқ кунед.`],
      payok: ['Пардохт тасдиқ шуд ✅', `${who} пардохти ${a} ${un(d)}-ро тасдиқ кард. Боқӣ: ${fmt(rest(d))} ${un(d)}`],
      payno: ['Пардохт рад шуд', `${who} пардохтро рад кард.`],
      recv: ['Пардохт сабт шуд 💵', `${who} пардохти ${a} ${un(d)}-и шуморо гирифт. Боқӣ: ${fmt(rest(d))} ${un(d)}`],
      edit: ['Тағйири қарз — тасдиқ лозим ✏️', `${who} пешниҳод мекунад, ки қарз тағйир дода шавад. Ворид шуда тасдиқ ё рад кунед.`],
      editok: ['Тағйир тасдиқ шуд ✅', `${who} тағйири қарзро тасдиқ кард. Маблағ: ${fmt(d.amount)} ${un(d)}`],
      editno: ['Тағйир рад шуд', `${who} тағйири қарзро рад кард.`],
      settled: ['Қарз баста шуд ✅', `${who} қарзи ${fmt(d.amount)} ${un(d)}-ро пурра баста кард. Боқӣ: 0 ${un(d)}`],
    }[d.ev];
    if (!T) return { skip: 'no event' };
    [title, body] = T;
  }
  if (!to || d.nf === nf) return { skip: 'done' };
  if (!(await claim(t, 'debts/' + id, nf, raw.updateTime))) return { skip: 'race' };
  return { sent: await push(t, env, to, title, body) };
}

async function onReq(t, env, me, id) {
  const r = await fetch(`${FS}/payreq/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), q = obj(raw.fields), now = Date.now();
  let to, title, body, nf;
  if (q.status === 'new' && q.email === me && now - q.at < FRESH) { nf = 'n' + q.at; to = ADMIN; title = 'Дархости обуна 🧾'; body = `${q.email}: ${q.months} моҳ, ${fmt(q.amount)} сом.`; }
  else if (me === ADMIN && (q.status === 'ok' || q.status === 'no') && now - (q.done || 0) < FRESH) {
    nf = 'd' + q.done; to = q.email;
    [title, body] = q.status === 'ok' ? ['Premium фаъол шуд 👑', `Обунаи ${q.months}-моҳа фаъол шуд. Ташаккур!`] : ['Дархости обуна рад шуд', 'Агар хато бошад, ба админ нависед.'];
  } else return { skip: 'old' };
  if (q.nf === nf) return { skip: 'done' };
  if (!(await claim(t, 'payreq/' + id, nf, raw.updateTime))) return { skip: 'race' };
  return { sent: await push(t, env, to, title, body) };
}

// ---- шикоят аз чат → огоҳӣ ба админ ----
const WHY = ['Фиреб', 'Таҳдид ё таҳқир', 'Мӯҳтавои номуносиб', 'Спам', 'Дигар'];
async function onReport(t, env, me, id) {
  const r = await fetch(`${FS}/reports/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields);
  if (d.by !== me) return { skip: 'not yours' };
  if (d.nf || Date.now() - d.at > FRESH) return { skip: 'old' };
  if (!(await claim(t, 'reports/' + id, 'r', raw.updateTime))) return { skip: 'race' };
  return { sent: await push(t, env, ADMIN, 'Шикоят ⚠️', `${WHY[d.why] || WHY[4]}: ${d.by} аз ${d.em}`) };
}

// ---- ёдоварӣ: қарздиҳанда ба қарзгиранда огоҳӣ мефиристад (на зиёда аз 1 бор дар соат барои ҳар қарз) ----
const REM_GAP = 3600e3;
async function onRemind(t, env, me, id) {
  const r = await fetch(`${FS}/debts/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields), now = Date.now();
  if (d.lenderEmail !== me || !d.borrowerEmail) return { skip: 'not lender' };
  if ((await tokensOf(t, me))?.blk) return { skip: 'blocked' };
  if (d.status !== 'confirmed' || rest(d) <= 0) return { skip: 'closed' };
  if (now - (d.rm || 0) < REM_GAP) return { wait: Math.ceil((REM_GAP - (now - d.rm)) / 60e3) };
  const name = `projects/${PROJECT}/databases/(default)/documents/debts/${id}`;
  const w = await fetch(`${FS.replace(/\/documents$/, '')}/documents:commit`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ update: { name, fields: { rm: { integerValue: String(now) } } }, updateMask: { fieldPaths: ['rm'] }, currentDocument: { updateTime: raw.updateTime } }] }),
  });
  if (!w.ok) return { skip: 'race' };
  const due = d.due ? ` Мӯҳлат: ${String(d.due).split('-').reverse().join('.')}.` : '';
  return { sent: await push(t, env, d.borrowerEmail, 'Ёдоварӣ дар бораи қарз 🔔', `${d.lenderName || me}: шумо ${fmt(rest(d))} ${un(d)} қарздоред.${due}`, 'remind') };
}

// ---- чат: огоҳии паёми нав ба тарафи дигар (агар беовоз накарда ё набаста бошад) ----
async function onChat(t, env, me, cid) {
  const r = await fetch(`${FS}/chats/${encodeURIComponent(cid)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields), i = (d.emails || []).indexOf(me);
  if (i < 0) return { skip: 'not yours' };
  if (d.by !== me || Date.now() - d.at > FRESH) return { skip: 'old' };
  const o = 1 - i, nf = 'm' + d.at;
  if (d['m' + o] || d['b' + o] || !d['u' + o]) return { skip: 'quiet' };
  if (d.nf === nf) return { skip: 'done' };
  if (!(await claim(t, 'chats/' + cid, nf, raw.updateTime))) return { skip: 'race' };
  return { sent: await push(t, env, d.emails[o], '💬 ' + (d['n' + i] || me), String(d.t || '').slice(0, 160), 'chat', cid) };
}

// ---- занг: огоҳӣ ба шахсе, ки ба ӯ занг мезананд (ҳуҷҷатро қоидаҳои Firestore аллакай санҷидаанд) ----
async function onCall(t, env, me, id) {
  const r = await fetch(`${FS}/calls/${id}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields);
  if (d.by !== me) return { skip: 'not yours' };
  if (d.st !== 'ring' || d.nf || Date.now() - d.at > 45e3) return { skip: 'old' };
  if (!(await claim(t, 'calls/' + id, 'k', raw.updateTime))) return { skip: 'race' };
  return { sent: await push(t, env, d.to, (d.v ? '📹 ' : '📞 ') + (d.n || me), 'Занг мезанад. Барои ҷавоб пахш кунед', 'call', [me, d.to].sort().join('|'),
    { k: 'call', t: 'ring', id, n: String(d.n || me), v: d.v ? '1' : '0', x: await callKey(env, id) }) };
}
// Калиди якдафъаина барои «Рад кардан» аз экрани қулф: танҳо телефони қабулкунанда онро мегирад
async function callKey(env, id) {
  const k = await crypto.subtle.importKey('raw', enc(env.FIREBASE_SA), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc('decline:' + id)));
}
async function onDecline(env, id, key) {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || key !== await callKey(env, id)) return res({ error: 'key' }, 403);
  const t = await access(env), r = await fetch(`${FS}/calls/${id}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return res({ skip: 'no doc' });
  const raw = await r.json();
  if (obj(raw.fields).st !== 'ring') return res({ skip: 'over' });
  const w = await fetch(`${FS.replace(/\/documents$/, '')}/documents:commit`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ update: { name: raw.name, fields: { st: { stringValue: 'end' }, why: { stringValue: 'no' } } }, updateMask: { fieldPaths: ['st', 'why'] }, currentDocument: { updateTime: raw.updateTime } }] }),
  });
  return res({ ok: w.ok });
}
// Рӯйхати сабтшудагон барои чат: танҳо ном ва Gmail. Танҳо онҳое, ки худашон намоён шуданро интихоб кардаанд (hid == false); басташудагон намеоянд. Чат хомӯш бошад, рӯйхат холӣ аст. Кеш 5 дақиқа
let dirL = null, dirAt = 0;
async function onDir(env, me) {
  if (await chatOff(env, me)) return { users: [] };
  if (!dirL || Date.now() - dirAt > 5 * 60e3) {
    const t = await access(env), L = []; let p = '';
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`${FS}/users?pageSize=300${['name', 'email', 'hid', 'blocked'].map(x => '&mask.fieldPaths=' + x).join('')}${p ? '&pageToken=' + encodeURIComponent(p) : ''}`, { headers: { Authorization: 'Bearer ' + t } });
      if (!r.ok) throw new Error('dir ' + r.status);
      const j = await r.json();
      (j.documents || []).forEach(d => { const u = obj(d.fields); if (u.email) L.push({ e: String(u.email).toLowerCase(), n: String(u.name || '').slice(0, 60), h: u.hid !== false || u.blocked === true, b: u.blocked === true }); });
      p = j.nextPageToken; if (!p) break;
    }
    dirL = L; dirAt = Date.now();
  }
  if (!dirL.some(u => u.e === me && !u.b)) return { users: [] };
  return { users: dirL.filter(u => !u.h && u.e !== me).map(u => ({ e: u.e, n: u.n })) };
}
// Санҷиши огоҳӣ аз профил: баъди 8 сония ба дастгоҳҳои ХУДИ корбар; натиҷа дар барнома нишон дода мешавад
const testAt = new Map();
async function onTest(t, env, me, kind) {
  if (Date.now() - (testAt.get(me) || 0) < 15e3) return { error: 'wait' };
  if (testAt.size > 5000) testAt.clear();
  testAt.set(me, Date.now());
  const u = await tokensOf(t, me);
  if (!u || !u.tok.length) return { sent: 0, total: 0, lock: 0 };
  await new Promise(r => setTimeout(r, 8000));
  const id = 'test' + Date.now(), errs = new Set(), x = await callKey(env, id);
  const ok = await Promise.all(u.tok.map(async tk => {
    const r = await (kind === 'call' && u.ctok.includes(tk) ? sendData(t, tk, { k: 'call', t: 'ring', id, n: 'Қарзнома', v: '0', x })
      : send(t, tk, kind === 'call' ? '📞 Қарзнома' : '💬 Қарзнома', 'Санҷиш: огоҳӣ расид ✅', kind === 'call' ? 'call' : 'chat', ''));
    if (r.ok) return true;
    const e = await r.json().catch(() => ({}));
    errs.add(String((e.error && ((e.error.details || []).map(d => d.errorCode).find(Boolean) || e.error.status)) || r.status));
    return false;
  }));
  return { sent: ok.filter(Boolean).length, total: u.tok.length, lock: u.ctok.length, errs: [...errs] };
}
// Занг бекор шуд ё дар дастгоҳи дигар ҷавоб доданд → садоро дар телефонҳо қатъ мекунем
async function onCallStop(t, me, id) {
  const r = await fetch(`${FS}/calls/${id}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const d = obj((await r.json()).fields);
  if ((d.by !== me && d.to !== me) || d.st === 'ring') return { skip: 'no' };
  const u = await tokensOf(t, d.to);
  await Promise.all((u ? u.ctok : []).map(tk => sendData(t, tk, { k: 'call', t: 'stop', id })));
  return { ok: true };
}
// Ҳифз аз хароҷот: Cloudflare дар як моҳ 1000 ГБ-и TURN-ро ройгон медиҳад, баъд пулакӣ. Пеш аз додани маълумот сарфи воқеии
// 31 рӯзи охирро мепурсем (аз ҳар моҳи ҳисоб васеътар) ва дар 800 ГБ TURN-ро мебандем — занг танҳо мустақим мемонад.
// Агар сарфро фаҳмида нашавад, TURN дода намешавад: беҳтар занг пайваст нашавад, аз он ки пул гирифта шавад.
const TURN_CAP = 800e9, TURN_TTL = 7200, TURN_DAY = 40;
let useAt = 0, useB = 0;
async function turnUsed(env) {
  if (Date.now() - useAt < 60e3) return useB;
  const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'query($a:String!,$f:Date!,$t:Date!){viewer{accounts(filter:{accountTag:$a}){callsTurnUsageAdaptiveGroups(limit:1,filter:{date_geq:$f,date_leq:$t}){sum{egressBytes}}}}}', variables: { a: env.CF_ACCOUNT_ID, f: d(-31), t: d(0) } }),
  });
  const j = await r.json(), g = j.data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups;
  if (!r.ok || j.errors?.length || !Array.isArray(g)) throw new Error('usage ' + r.status + ' ' + String(j.errors?.[0]?.message || '').slice(0, 120));
  const b = g.length ? Number(g[0].sum.egressBytes) : 0;
  if (!Number.isFinite(b)) throw new Error('usage value');
  useB = b; useAt = Date.now();
  return b;
}
// Серверҳои ICE: бо калиди TURN-и Cloudflare маълумоти муваққатӣ медиҳем; бе калид барнома танҳо STUN истифода мебарад
async function onIce(env, me) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN || !env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID || !env.MEDIA) return res({ iceServers: [] });
  if (await chatOff(env, me)) return res({ iceServers: [], error: 'chatoff' });
  let used;
  try { used = await turnUsed(env); } catch (e) { console.log('TURN off:', e.message); return res({ iceServers: [], error: 'usage' }); }
  if (used >= TURN_CAP) { console.log('TURN off: cap', used); return res({ iceServers: [], error: 'cap' }); }
  // як корбар дар як рӯз то 40 бор — то касе бо ҳисоби худ ҳамаи ҳаҷмро сарф накунад
  const k = `ice:${new Date().toISOString().slice(0, 10)}:${me}`, n = +(await env.MEDIA.get(k)) || 0;
  if (n >= TURN_DAY) return res({ iceServers: [], error: 'rate' });
  await env.MEDIA.put(k, String(n + 1), { expirationTtl: 2 * 86400 });
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TURN_TTL }),
  });
  if (!r.ok) return res({ iceServers: [], error: 'turn ' + r.status });
  // порти 53-ро браузерҳо мебанданд ва пайвастшавиро суст мекунад
  const L = (await r.json()).iceServers || [];
  return res({ iceServers: (Array.isArray(L) ? L : [L]).map(s => ({ ...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length) });
}

// ---- гурӯҳ: огоҳӣ ба ҳамаи аъзоён, ғайр аз онҳое, ки беовоз кардаанд ----
// Нақшаи ройгони Cloudflare то 50 дархости дохилӣ медиҳад: токенҳоро бо як пурсиш мегирем ва то 40 огоҳӣ мефиристем.
async function onGroup(t, env, me, id) {
  const r = await fetch(`${FS}/groups/${id}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { skip: 'no doc' };
  const raw = await r.json(), d = obj(raw.fields), em = d.emails || [];
  if (!em.includes(me)) return { skip: 'not yours' };
  if (d.by !== me || !d.cnt || Date.now() - d.at > FRESH) return { skip: 'old' };
  const nf = 'm' + d.at, to = em.filter(e => e !== me && !(d.m || {})[e]);
  if (!to.length) return { skip: 'quiet' };
  if (d.nf === nf) return { skip: 'done' };
  if (!(await claim(t, 'groups/' + id, nf, raw.updateTime))) return { skip: 'race' };
  const q = await fetch(`${FS}:runQuery`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter: { field: { fieldPath: 'email' }, op: 'IN', value: { arrayValue: { values: to.map(e => ({ stringValue: e })) } } } }, select: { fields: [{ fieldPath: 'tok' }, { fieldPath: 'chatOff' }] } } }),
  });
  const T = (await q.json()).filter(x => x.document).map(x => obj(x.document.fields)).filter(u => u.chatOff !== true).map(u => (u.tok || []).slice().reverse()), toks = [];
  for (let i = 0; i < 5; i++) for (const a of T) if (a[i]) toks.push(a[i]); // аввал дастгоҳи охирини ҳар кас
  const title = '👥 ' + d.title, body = `${(d.n || {})[me] || me}: ${String(d.t || '').slice(0, 160)}`;
  const ok = await Promise.all(toks.slice(0, 40).map(tk => send(t, tk, title, body, 'chat', id).then(x => x.ok, () => false)));
  return { sent: ok.filter(Boolean).length };
}

// ---- файлҳои чат (KV): калид тасодуфӣ, дастрасӣ танҳо ба иштирокчиёни ҳамон чат/гурӯҳ ----
const MAXF = 20 * 1024 * 1024, DAY = 86400;
const PAIR = /^[^\s\/|]+@[^\s\/|]+\|[^\s\/|]+@[^\s\/|]+$/, GID = /^[A-Za-z0-9]{10,40}$/;
async function inChat(env, me, c) {
  if (PAIR.test(c)) return c.split('|').includes(me);
  if (!GID.test(c)) return false;
  const r = await fetch(`${FS}/groups/${c}`, { headers: { Authorization: 'Bearer ' + await access(env) } });
  return r.ok && (obj((await r.json()).fields).emails || []).includes(me);
}
// Файли история (c = 'st'): танҳо касе мебинад, ки дар stories/{калиди файл}.to ҳаст, ва танҳо 24 соат
async function inStory(env, me, k) {
  const r = await fetch(`${FS}/stories/${k}`, { headers: { Authorization: 'Bearer ' + await access(env) } });
  if (!r.ok) return false;
  const s = obj((await r.json()).fields);
  return (s.to || []).includes(me) && Date.now() - s.at < DAY * 1000;
}
const upN = new Map(); // ҳифзи оддӣ аз сел: то 60 файл дар соат аз як корбар (дар як нусхаи Worker)
async function onFile(req, env, me, url) {
  if (!env.MEDIA) return res({ error: 'off' }, 503);
  if (req.method === 'POST' && url.pathname === '/up') {
    const c = url.searchParams.get('c') || '';
    if (c !== 'st' && (c.length > 250 || !(await inChat(env, me, c)))) return res({ error: 'chat' }, 403);
    if (+req.headers.get('Content-Length') > MAXF) return res({ error: 'big' }, 413);
    const h = Math.floor(Date.now() / 3600e3), k0 = me + h, n = (upN.get(k0) || 0) + 1;
    if (upN.size > 5000) upN.clear();
    upN.set(k0, n);
    if (n > 60) return res({ error: 'rate' }, 429);
    if (await chatOff(env, me)) return res({ error: 'chatoff' }, 403);
    const b = await req.arrayBuffer();
    if (!b.byteLength || b.byteLength > MAXF) return res({ error: 'big' }, 413);
    const k = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    // хурдҳо (акс, овоз) 180 рӯз, калонҳо (видео, файл) 30 рӯз — то 1 ГБ-и ройгон пур нашавад
    try { await env.MEDIA.put(k, b, { metadata: { c, by: me }, expirationTtl: (c === 'st' ? 2 : b.byteLength < 1024 * 1024 ? 180 : 30) * DAY }); } catch (e) { return res({ error: 'full' }, 507); }
    return res({ k });
  }
  const m = url.pathname.match(/^\/f\/([a-f0-9]{32})$/);
  if (!m) return res({ error: 'path' }, 404);
  const { value, metadata } = await env.MEDIA.getWithMetadata(m[1], { type: 'stream' });
  if (!value || !metadata) return res({ error: 'gone' }, 404);
  if (req.method === 'DELETE') {
    await value.cancel();
    if (metadata.by !== me) return res({ error: 'not yours' }, 403);
    await env.MEDIA.delete(m[1]);
    return res({ ok: true });
  }
  if (req.method !== 'GET' || !(await (metadata.c === 'st' ? inStory(env, me, m[1]) : inChat(env, me, metadata.c)))) { await value.cancel(); return res({ error: 'chat' }, 403); }
  return new Response(value, { headers: { ...CORS, 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment', 'Cache-Control': 'private, max-age=31536000, immutable' } });
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/up' || url.pathname.startsWith('/f/')) {
      let who;
      try { who = await verifyId((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); } catch (e) { return res({ error: 'auth' }, 401); }
      try { return await onFile(req, env, who, url); } catch (e) { return res({ error: String(e.message || e).slice(0, 200) }, 500); }
    }
    if (url.pathname === '/decline' && req.method === 'POST') {
      try { const b = await req.json(); return await onDecline(env, String(b.k || ''), String(b.x || '')); } catch (e) { return res({ error: 'bad' }, 400); }
    }
    if (url.pathname === '/ice') {
      let who;
      try { who = await verifyId((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); } catch (e) { return res({ error: 'auth' }, 401); }
      try { return await onIce(env, who); } catch (e) { return res({ iceServers: [] }); }
    }
    if (req.method !== 'POST') return res({ ok: true, name: 'qarznoma-push' });
    let me;
    try { me = await verifyId((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); } catch (e) { return res({ error: 'auth' }, 401); }
    try {
      const b = await req.json();
      if (b.dir) return res(await onDir(env, me));
      if (b.test) return res(await onTest(await access(env), env, me, b.test === 'call' ? 'call' : 'msg'));
      if (b.c) {
        const c = String(b.c);
        if (GID.test(c)) return res(await onGroup(await access(env), env, me, c));
        if (c.length > 250 || !PAIR.test(c)) return res({ error: 'id' }, 400);
        return res(await onChat(await access(env), env, me, c));
      }
      if (b.p) {
        const p = String(b.p);
        if (p.length > 600 || p.includes('/') || !p.startsWith(me + '|')) return res({ error: 'id' }, 400);
        return res(await onReport(await access(env), env, me, p));
      }
      const id = String(b.d || b.r || b.m || b.k || b.ks || '');
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res({ error: 'id' }, 400);
      const t = await access(env);
      return res(b.ks ? await onCallStop(t, me, id) : b.k ? await onCall(t, env, me, id) : b.m ? await onRemind(t, env, me, id) : b.d ? await onDebt(t, env, me, id) : await onReq(t, env, me, id));
    } catch (e) { return res({ error: String(e.message || e).slice(0, 200) }, 500); }
  },
};
