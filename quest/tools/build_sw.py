# Regenerates sw.js (offline file list + cache version). Run from quest/: python3 tools/build_sw.py
import os, hashlib, json
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
files=['./','index.html','style.css','data.js','compass.js','app.js','manifest.webmanifest','icon-192.png','icon-512.png']+['audio/'+f for f in sorted(os.listdir('audio')) if f.endswith('.mp3') and not f.startswith('dv_')]+['worship.json']  # devotion audio is cached as it is used (and today's + tomorrow's are prefetched)+['vendor/leaflet/leaflet.js','vendor/leaflet/leaflet.css']
h=hashlib.md5(b''.join(open(f,'rb').read() for f in files if f!='./')).hexdigest()[:10]
src=open('sw.js').read().split('\n')
src[1]=f"const C='lq-{h}';const F={json.dumps(files)};"
open('sw.js','w').write('\n'.join(src)); print('sw', h)
