// Қарзнома — фиристодани push-огоҳиҳо (FCM). Ҳар 10 дақиқа аз GitHub Actions иҷро мешавад.
// Калиди хидматии Firebase аз secret-и FIREBASE_SA (JSON) гирифта мешавад.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const SA = process.env.FIREBASE_SA;
if (process.env.FIRESTORE_EMULATOR_HOST) initializeApp({ projectId: 'qarz-test' }); // санҷиш
else if (!SA) { console.log('FIREBASE_SA нест — огоҳиҳо фиристода намешаванд.'); process.exit(0); }
else initializeApp({ credential: cert(JSON.parse(SA)) });
const db = getFirestore(), fcm = getMessaging();
const ADMIN = 'musofirovmehrojiddin@gmail.com', SITE = 'https://musofirovmehrojiddin-boop.github.io/qarznoma/';
const DRY = process.env.DRY_RUN === '1';
// Android: high priority + канали 'qarz' (дар барнома сохта мешавад) — огоҳӣ вақте барнома пӯшида аст ҳам бо садо меояд
const AND = { priority: 'high', ttl: 3 * 864e5, notification: { color: '#2F8CFF', channelId: 'qarz', sound: 'default', defaultVibrateTimings: true, visibility: 'public', notificationPriority: 'PRIORITY_MAX' } };

const andOf = k => k === 'chat' ? { ...AND, notification: { ...AND.notification, channelId: 'qarz_msg', sound: 'qarz_msg' } } : AND; // оҳанги паём

const fmt = n => Math.round(n * 100) / 100 + '';
const UN = { usd: '$', eur: '€', rub: '₽' }, un = d => UN[d.cur] || 'сом.';
const nameOf = (d, email) => email === d.lenderEmail ? d.lenderName : d.borrowerName;
const rest = d => Math.max(0, Math.round((d.amount - (d.paid || 0)) * 100) / 100);
// Санаи Душанбе (UTC+5)
const tjDate = ms => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);

const stateRef = db.collection('config').doc('notify');
const state = (await stateRef.get()).data() || {};
const now = Date.now();
// Бори аввал танҳо 15 дақиқаи охирро мебинем, то огоҳиҳои кӯҳна наоянд
const last = state.last || now - 15 * 60e3;
const out = []; // {email, title, body, k, c}
const add = (email, title, body, k = '', c = '') => { if (email) out.push({ email: email.toLowerCase(), title, body, k, c }); };

// 1) Қарзҳои нав → қарзгиранда тасдиқ кунад
for (const s of (await db.collection('debts').where('createdAt', '>', last).get()).docs) {
  const d = s.data();
  if (d.status !== 'pending' || d.nf === 'c' + d.createdAt) continue; // Worker аллакай фиристод
  const to = d.emails.find(e => e !== d.createdByEmail);
  add(to, 'Қарзи нав — тасдиқ лозим', `${d.createdByName}: ${fmt(d.amount)} ${un(d)} Ворид шуда тасдиқ ё рад кунед.`);
}
// 2) Амалҳо дар қарзҳо (тасдиқ, рад, пардохт)
for (const s of (await db.collection('debts').where('u', '>', last).get()).docs) {
  if (s.data().nf === 'e' + s.data().u) continue; // Worker аллакай фиристод
  const d = s.data(), by = d.evBy, who = nameOf(d, by) || by, to = d.emails.find(e => e !== by);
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
  if (T && to) add(to, T[0], T[1]);
}
// 2а) Паёмҳои чат, ки Worker нафиристод
for (const s of (await db.collection('chats').where('at', '>', new Date(last)).get()).docs) {
  const d = s.data(), i = d.emails.indexOf(d.by), o = 1 - i;
  if (i < 0 || d.nf === 'm' + d.at.toMillis() || d['m' + o] || d['b' + o] || !d['u' + o]) continue;
  add(d.emails[o], '💬 ' + (d['n' + i] || d.by), String(d.t || '').slice(0, 160), 'chat', s.id);
}
for (const s of (await db.collection('groups').where('at', '>', new Date(last)).get()).docs) {
  const d = s.data();
  if (!d.cnt || d.nf === 'm' + d.at.toMillis()) continue;
  for (const e of d.emails) if (e !== d.by && !d.m?.[e] && d.cnt > (d.s?.[e] || 0)) add(e, '👥 ' + d.title, `${d.n?.[d.by] || d.by}: ${String(d.t || '').slice(0, 160)}`, 'chat', s.id);
}
// 3) Дархостҳои обуна → админ; тасдиқшуда → корбар
for (const s of (await db.collection('payreq').where('at', '>', last).get()).docs) {
  const r = s.data();
  if (r.status === 'new' && r.nf !== 'n' + r.at) add(ADMIN, 'Дархости обуна 🧾', `${r.email}: ${r.months} моҳ, ${fmt(r.amount)} сом.`);
}
for (const s of (await db.collection('payreq').where('done', '>', last).get()).docs) {
  const r = s.data();
  if (r.nf === 'd' + r.done) continue;
  if (r.status === 'ok') add(r.email, 'Premium фаъол шуд 👑', `Обунаи ${r.months}-моҳа фаъол шуд. Ташаккур!`);
  if (r.status === 'no') add(r.email, 'Дархости обуна рад шуд', 'Агар хато бошад, ба админ нависед.');
}
// 4) Хотиррасонии мӯҳлат — як бор дар рӯз, соати 9:00 Душанбе
const today = tjDate(now), tomorrow = tjDate(now + 864e5), hourTJ = new Date(now + 5 * 3600e3).getUTCHours();
let dueDay = state.dueDay;
if (hourTJ >= 9 && dueDay !== today) {
  dueDay = today;
  for (const s of (await db.collection('debts').where('due', 'in', [today, tomorrow]).get()).docs) {
    const d = s.data();
    if (d.status !== 'confirmed' || rest(d) <= 0) continue;
    const when = d.due === today ? 'имрӯз' : 'фардо';
    add(d.borrowerEmail, 'Мӯҳлати қарз ' + when + ' ⏰', `Шумо ба ${d.lenderName} ${fmt(rest(d))} ${un(d)} қарздоред. Мӯҳлат ${when}.`);
    add(d.lenderEmail, 'Мӯҳлати қарз ' + when + ' ⏰', `${d.borrowerName} бояд ${fmt(rest(d))} ${un(d)} ${when} баргардонад.`);
  }
  // Қисмҳои графики пардохт (pd — санаҳои ҳар қисм). Қисми охирин бо мӯҳлати умумӣ дар боло фиристода мешавад.
  for (const s of (await db.collection('debts').where('pd', 'array-contains-any', [today, tomorrow]).get()).docs) {
    const d = s.data(), n = d.plan && d.plan.n, pd = d.pd || [];
    if (d.status !== 'confirmed' || rest(d) <= 0 || !(n > 1)) continue;
    for (let i = 0; i < pd.length; i++) {
      if ((pd[i] !== today && pd[i] !== tomorrow) || pd[i] === d.due) continue;
      const cum = i >= n - 1 ? d.amount : Math.round(d.amount * (i + 1) / n * 100) / 100, left = Math.round((cum - (d.paid || 0)) * 100) / 100;
      if (left <= 0) continue;
      const when = pd[i] === today ? 'имрӯз' : 'фардо', q = `қисми ${i + 1}/${n}`;
      add(d.borrowerEmail, `Пардохти ${q} ${when} 🗓️`, `Ба ${d.lenderName} ${fmt(left)} ${un(d)} ${when} баргардонед (${q}).`);
      add(d.lenderEmail, `Пардохти ${q} ${when} 🗓️`, `${d.borrowerName} бояд ${fmt(left)} ${un(d)} ${when} баргардонад (${q}).`);
    }
  }
}

// 5) Эълони админ ва нусхаи нав → ба ҳамаи корбарон (як бор барои ҳар эълон/нусха)
const app = (await db.collection('config').doc('app').get()).data() || {};
const appName = (app.appName || '').trim() || 'Қарзнома';
const bcast = []; // {title, body, k}
let noticeSent = state.noticeSent, latestSent = state.latestSent;
if (app.notice && app.noticeId && app.noticeId !== noticeSent) {
  // бори аввал (state холӣ) эълони кӯҳнаро намефиристем
  if (noticeSent !== undefined || now - app.noticeId < 30 * 60e3) bcast.push({ title: '📢 Эълон — ' + appName, body: String(app.notice).slice(0, 180), k: 'notice' });
  noticeSent = app.noticeId;
}
if (app.latest && app.latest !== latestSent) {
  if (latestSent !== undefined) bcast.push({ title: '🚀 Нусхаи нав ' + app.latest, body: `${appName}-ро кушоед ва «Нав кардан»-ро пахш кунед.`, k: 'upd' });
  latestSent = app.latest;
}

// 6) Огоҳии санҷишӣ аз админ-панел
let testSent = state.testSent;
if (app.testPush && app.testPush > (testSent || 0)) { add(ADMIN, '🔔 Санҷиши огоҳӣ', 'Огоҳиҳо ба телефони шумо мерасанд ✅'); testSent = now; }

// Фиристодан
let sent = 0, dead = 0;
if (bcast.length) {
  const all = (await db.collection('users').get()).docs.filter(u => (u.data().tok || []).length);
  const toks = all.flatMap(u => u.data().tok.map(t => [t, u]));
  for (const m of bcast) {
    if (DRY) { console.log('[dry] ҳама:', toks.length, 'токен —', m.title, '—', m.body); continue; }
    for (let i = 0; i < toks.length; i += 500) {
      const part = toks.slice(i, i + 500);
      const r = await fcm.sendEachForMulticast({
        tokens: part.map(x => x[0]),
        notification: { title: m.title, body: m.body },
        data: { k: m.k },
        android: andOf(m.k),
        webpush: { notification: { icon: SITE + 'icon-192.png', badge: SITE + 'icon-192.png' }, fcmOptions: { link: SITE } },
      });
      sent += r.successCount;
      for (const [j, x] of r.responses.entries()) if (!x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '')) { dead++; await part[j][1].ref.update({ tok: FieldValue.arrayRemove(part[j][0]) }).catch(() => {}); }
    }
  }
}
const byEmail = {};
for (const m of out) (byEmail[m.email] ||= []).push(m);
for (const [email, msgs] of Object.entries(byEmail)) {
  const us = (await db.collection('users').where('email', '==', email).limit(1).get()).docs[0];
  const tok = us && (us.data().tok || []);
  if (!tok || !tok.length) continue;
  for (const m of msgs.filter(m => m.k !== 'chat' || us.data().chatOff !== true).slice(0, 5)) { // чаташ хомӯш → огоҳии чат не
    if (DRY) { console.log('[dry]', email, m.title, '—', m.body); continue; }
    const r = await fcm.sendEachForMulticast({
      tokens: tok,
      notification: { title: m.title, body: m.body },
      data: { k: m.k, c: m.c },
      android: andOf(m.k),
      webpush: { notification: { icon: SITE + 'icon-192.png', badge: SITE + 'icon-192.png' }, fcmOptions: { link: SITE } },
    });
    sent += r.successCount;
    const bad = r.responses.map((x, i) => !x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '') ? tok[i] : null).filter(Boolean);
    if (bad.length) { dead += bad.length; await us.ref.update({ tok: FieldValue.arrayRemove(...bad) }); tok.splice(0, tok.length, ...tok.filter(x => !bad.includes(x))); if (!tok.length) break; }
  }
}
const allU = (await db.collection('users').get()).docs.map(u => u.data());
// 7) Омори рӯзона барои админ: танҳо шумораҳо, бе ном ва email. a — ворид шуданд, n — нав, t — ҳамагӣ, p — Premium
// Дирӯзро низ нигоҳ мекунем: касе, ки баъди иҷрои охирини дирӯз ворид шуд, гум намешавад.
for (const back of [1, 0]) {
  const day = tjDate(now - back * 864e5), t0 = Date.parse(day + 'T00:00:00+05:00'), t1 = t0 + 864e5, inDay = x => x >= t0 && x < t1;
  const ref = db.collection('stat').doc(day.slice(0, 7)), key = day.slice(8), was = ((await ref.get()).data()?.d || {})[key];
  if (back && !was) continue; // рӯзе, ки ҳисоб набуд, ноқис навишта намешавад
  const a = Math.max(was?.a || 0, allU.filter(u => inDay(u.lastSeen || 0)).length), n = allU.filter(u => inDay(u.joined || 0)).length;
  const row = back ? { ...was, a, n } : { a, n, t: allU.length, p: allU.filter(u => (u.premiumUntil || 0) > now).length };
  if (!DRY && JSON.stringify(row) !== JSON.stringify(was)) await ref.set({ d: { [key]: row } }, { merge: true });
}
// 8) Историяҳои аз 24 соат кӯҳна (файлашон дар Worker худаш баъди 48 соат нест мешавад)
if (!DRY) for (const s of (await db.collection('stories').where('at', '<', new Date(now - 864e5)).limit(200).get()).docs) await db.recursiveDelete(s.ref);
if (!DRY) await stateRef.set({ last: now, dueDay: dueDay || null, ran: now, noticeSent: noticeSent ?? null, latestSent: latestSent ?? null, testSent: testSent ?? null, tokUsers: allU.filter(u => (u.tok || []).length).length }, { merge: true });
console.log(`Огоҳиҳо: ${out.length}, фиристода: ${sent}, токени кӯҳна: ${dead}`);
