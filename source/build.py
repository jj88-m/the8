import json, shutil, os, hashlib
from PIL import Image, ImageDraw, ImageFont
src, dist = 'src', 'dist'
ex = json.load(open(f'{src}/exercises.json'))
clips = sorted(f[:-4] for f in os.listdir(f'{dist}/audio') if f.endswith('.mp3'))
open(f'{dist}/data.js','w').write('window.EXDATA=' + json.dumps(ex, separators=(',',':')).replace('<','\\u003c') + ';\nwindow.CLIPS=' + json.dumps(clips) + ';\n')
os.makedirs(f'{dist}/vendor',exist_ok=True)
shutil.copy('/home/claude/vend/x/package/build/three.min.js',f'{dist}/vendor/three.min.js'); shutil.copy('/home/claude/vend/x/package/examples/js/controls/OrbitControls.js',f'{dist}/vendor/OrbitControls.js')
shutil.copytree(f'{src}/model', f'{dist}/model', dirs_exist_ok=True)
shutil.copytree(f'{src}/figs', f'{dist}/figs', dirs_exist_ok=True)
for f in ['index.html','app.js','art.js','art3d.js']: shutil.copy(f'{src}/{f}', f'{dist}/{f}')
json.dump({"name":"The 8 — Home Workout","short_name":"The 8","start_url":"./","scope":"./","display":"standalone","background_color":"#121417","theme_color":"#14161a",
  "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}, open(f'{dist}/manifest.webmanifest','w'), indent=1)
font='/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
if not os.path.exists(font): font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
for n in (192,512):
    im=Image.new('RGB',(n,n),'#ff5a36'); d=ImageDraw.Draw(im)
    f=ImageFont.truetype(font,int(n*.72)); d.text((n/2,n*.53),'8',font=f,fill='white',anchor='mm')
    im.save(f'{dist}/icon-{n}.png')
files=['./','index.html','app.js','art.js','art3d.js','vendor/three.min.js','vendor/OrbitControls.js','model/anatomy.json','model/anatomy.bin','data.js','manifest.webmanifest','icon-192.png','icon-512.png']+[f'audio/{c}.mp3' for c in clips]+[f'figs/{f}' for f in sorted(os.listdir(f'{src}/figs'))]
_h=hashlib.sha1()
for f in files[1:]: _h.update(open(f'{dist}/{f}','rb').read())  # every cached file: a changed picture or model also refreshes phones
h=_h.hexdigest()[:10]
open(f'{dist}/sw.js','w').write(f"""const C='the8-{h}';const F={json.dumps(files)};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('the8-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))}});
const slow=u=>/\\/(audio|vendor|model|figs)\\/|icon-/.test(u);
self.addEventListener('fetch',e=>{{const r=e.request;if(r.method!=='GET')return;const u=r.url;
 if(slow(u)){{e.respondWith(caches.match(r,{{ignoreSearch:true}}).then(x=>x||fetch(r).then(res=>{{if(res.ok){{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}}return res}})));return}}
 // app code: network first so updates show immediately, cache when offline
 e.respondWith(fetch(r).then(res=>{{if(res.ok&&(u.startsWith(self.location.origin)||u.includes('fonts.g'))){{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}}return res}}).catch(()=>caches.match(r,{{ignoreSearch:true}}).then(x=>x||caches.match('index.html'))))}});
""")
print('built', len(clips), 'clips')
