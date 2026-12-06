# Regenerates study/sw.js (offline file list + cache version). Run: python3 study/tools/build_sw.py
import os, hashlib, json
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
files = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs']
h = hashlib.md5(b''.join(open(f, 'rb').read() for f in files if f != './')).hexdigest()[:10]
open('sw.js', 'w').write(f"""// Study Hall offline cache — regenerate with tools/build_sw.py
const C='sh-{h}';const F={json.dumps(files)};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('sh-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))}});
self.addEventListener('fetch',e=>{{const r=e.request;if(r.method!=='GET'||!r.url.startsWith(self.location.origin))return;
 e.respondWith(fetch(r,{{cache:"no-cache"}}).then(res=>{{if(res.ok){{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}}return res}}).catch(()=>caches.match(r,{{ignoreSearch:true}}).then(x=>x||caches.match('index.html'))))}});
""")
print('sw', h)
