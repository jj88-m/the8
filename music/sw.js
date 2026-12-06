const V = "studio-ada872e8";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(["./", "index.html", "style.css", "js/app.js", "js/engine.js", "js/rooms.js", "js/pictures.js", "manifest.json"]))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("studio") && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !new URL(e.request.url).pathname.includes("/music/") && !e.request.url.includes("netlify")) return;
  e.respondWith(fetch(e.request,{cache:"no-cache"}).then(r => { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
