// Always the newest version when online, the saved one when not.
const C='radepa-app';
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./',...'leaflet.css leaflet.js archivo.woff2 web.js tracker.js app.js profile.js cloud.js social.js boot.js icon-192.png icon-512.png manifest.webmanifest'.split(' ')])).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(registration.scope))return;const key=e.request.mode==='navigate'?registration.scope:u.origin+u.pathname;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok&&!u.search){const k=r.clone();caches.open(C).then(c=>c.put(key,k))}return r}).catch(()=>caches.match(key).then(r=>r||Response.error())))});
