// Offline copy of the app itself. Data is kept offline by Firestore, not here.
const VERSION='1796012532';
const FILES=['./','index.html','app.css','manifest.webmanifest','icons/icon.svg','icons/icon-192.png','icons/icon-512.png',
 'js/app.js','js/util.js','js/model.js','js/store.js','js/ui.js','js/schedule.js','js/classes.js','js/editor.js','js/library.js','js/settings.js','js/print.js',
 'vendor/firebase-app.js','vendor/firebase-auth.js','vendor/firebase-firestore.js'];
const CACHE='yoga-'+VERSION;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('yoga-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='update')self.skipWaiting()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(new URL('./',location).pathname))return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request))));
});
