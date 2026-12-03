const C='qarz-v3';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','logo.png','manifest.json'])).catch(()=>{}))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y)).catch(()=>{})}return x}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))));
});
// 🔔 Firebase Cloud Messaging Push
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: "AIzaSyBRIDdyDoDk_HrvZnBOHGaB29Nv310lhV0",
  authDomain: "qarz-7b9e7.firebaseapp.com",
  projectId: "qarz-7b9e7",
  storageBucket: "qarz-7b9e7.firebasestorage.app",
  messagingSenderId: "1074034171770",
  appId: "1:1074034171770:web:6653e6e16ccd40fdbf80c3"
});
const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification || payload.data || {};
  self.registration.showNotification(title || 'Қарзнома', {
    body: body || 'Шумо огоҳии нав доред',
    icon: 'icon-192.png',
    badge: 'icon-192.png'
  });
});