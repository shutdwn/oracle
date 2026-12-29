// Network first. Never store API requests, private profiles or forecast responses.
const cacheName='oracle-offline-v2',base=new URL('./',self.location.href);
const fallback=new URL('./offline.html',base).href;
const icon=new URL('./arena/orbi-192.png',base).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll([fallback,icon])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([
 caches.delete('oracle-offline-v1'),self.clients.claim()
])));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
 if(req.mode==='navigate')e.respondWith(fetch(req).catch(()=>caches.match(fallback)));
 else if(url.href===icon)e.respondWith(caches.match(icon).then(r=>r||fetch(req)));
});
