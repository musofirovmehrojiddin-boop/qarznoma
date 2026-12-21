const C='qarz-v7';
const FB='https://www.gstatic.com/firebasejs/10.12.2/';
const CDN=[FB+'firebase-app-compat.js',FB+'firebase-auth-compat.js',FB+'firebase-firestore-compat.js',FB+'firebase-messaging-compat.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js','https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'];
const X=/^https:\/\/(www\.gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

// Push-огоҳиҳо дар браузер (FCM). Агар интернет набошад, SW бе онҳо ҳам кор мекунад.
try{
  importScripts(FB+'firebase-app-compat.js',FB+'firebase-messaging-compat.js');
  firebase.initializeApp({apiKey:"AIzaSyBRIDdyDoDk_HrvZnBOHGaB29Nv310lhV0",authDomain:"qarz-7b9e7.firebaseapp.com",projectId:"qarz-7b9e7",storageBucket:"qarz-7b9e7.firebasestorage.app",messagingSenderId:"1074034171770",appId:"1:1074034171770:web:6653e6e16ccd40fdbf80c3"});
  firebase.messaging();
}catch(e){}

self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all([
  c.addAll(['./','index.html','logo.png','manifest.json','icon-192.png','privacy.html']).catch(()=>{}),
  ...CDN.map(u=>c.add(new Request(u,{mode:'cors'})).catch(()=>{}))])))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  // Китобхонаҳои CDN (нусхаашон собит): аввал аз кеш, то бе интернет ҳам кушода шавад
  if(X.test(r.url)){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(x=>{if(x.ok||x.type==='opaque'){const y=x.clone();caches.open(C).then(c=>c.put(r,y)).catch(()=>{})}return x})));return}
  if(new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y)).catch(()=>{})}return x}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))));
});
self.addEventListener('notificationclick',e=>{if(e.notification.data&&e.notification.data.FCM_MSG)return;e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l)if('focus' in c)return c.focus();return self.clients.openWindow('./')}))});
