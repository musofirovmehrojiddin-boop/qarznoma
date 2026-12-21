// Ном ва логотиперо, ки админ дар панел гузоштааст, пеш аз сохтани APK ба лоиҳа мегузорад.
// config/app барои хондан кушода аст, бинобар ин калид лозим нест.
import fs from 'fs';
const url = 'https://firestore.googleapis.com/v1/projects/qarz-7b9e7/databases/(default)/documents/config/app';
try {
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
  const f = (await r.json()).fields || {};
  const name = (f.appName && f.appName.stringValue || '').trim();
  const logo = f.logo && f.logo.stringValue || '';
  if (name) {
    const c = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')); c.appName = name;
    fs.writeFileSync('capacitor.config.json', JSON.stringify(c, null, 2));
    const sx = 'android/app/src/main/res/values/strings.xml', x = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, "\\'");
    if (fs.existsSync(sx)) fs.writeFileSync(sx, fs.readFileSync(sx, 'utf8').replace(/(<string name="(?:app_name|title_activity_main)">)[^<]*(<\/string>)/g, '$1' + x + '$2'));
    console.log('appName →', name);
  }
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(logo);
  if (m) {
    const sharp = (await import('sharp')).default, buf = Buffer.from(m[2], 'base64');
    const png = await sharp(buf).resize(1024, 1024, { fit: 'cover' }).png().toBuffer();
    for (const n of ['logo.png', 'icon-only.png']) fs.writeFileSync('assets/' + n, png);
    // adaptive icon: логотип дар миёна бо ҳошия, то дар доира бурида нашавад
    const fg = await sharp(buf).resize(680, 680, { fit: 'cover' }).extend({ top: 172, bottom: 172, left: 172, right: 172, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    fs.writeFileSync('assets/icon-foreground.png', fg); console.log('logo →', m[1], '→ assets/*.png');
  }
  else console.log('logo: стандартӣ');
} catch (e) { console.log('brand skipped:', e.message); }
