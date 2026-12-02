import json, sys, os
from playwright.sync_api import sync_playwright
from PIL import Image
ex=json.load(open('/home/claude/app/src/exercises.json'))
ids=[v['id'] for v in ex['variants']]+[w['id'] for w in ex['warmup']]
if len(sys.argv)>1: ids=sys.argv[1].split(',')
out='/home/claude/app/src/figs'; os.makedirs(out,exist_ok=True)
W,H=352,276
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1000,'height':1000})
    pg.goto('http://localhost:8765/_thumb.html'); pg.wait_for_function('window.M && M.hasModel && M.hasModel()', timeout=60000); pg.wait_for_timeout(800)
    for vid in ids:
        fr=[]
        for k in (0,1):
            pg.evaluate(f"""(()=>{{M.set('{vid}');M.view('side');M.setK({k});const c=M._cam();const t=c.controls.target.clone();
              const d=new THREE.Vector3(0.42,0.22,1).normalize().multiplyScalar(8.6);c.camera.position.copy(t).add(d);c.controls.update();}})()""")
            pg.wait_for_timeout(200)
            f=f'/tmp/th_{vid}_{k}.png'; pg.screenshot(path=f, omit_background=True); fr.append(Image.open(f).convert('RGBA'))
        # union bounding box of the figure (alpha > 0) over both frames
        bb=None
        for im in fr:
            a=im.split()[3].point(lambda v:255 if v>24 else 0).getbbox()
            bb=a if bb is None else (min(bb[0],a[0]),min(bb[1],a[1]),max(bb[2],a[2]),max(bb[3],a[3]))
        x0,y0,x1,y1=bb; pad=10; x0-=pad;y0-=pad;x1+=pad;y1+=pad
        bw,bh=x1-x0,y1-y0; sc=min(W/bw,H/bh)
        for k,im in enumerate(fr):
            c=im.crop((x0,y0,x1,y1)).resize((max(1,int(bw*sc)),max(1,int(bh*sc))),Image.LANCZOS)
            can=Image.new('RGBA',(W,H),(0,0,0,0)); can.paste(c,((W-c.width)//2,(H-c.height)//2 if bh*sc<H else 0),c)
            can.save(f'{out}/{vid}-{k}.webp','WEBP',quality=78,method=6)
        print(vid, bb)
    b.close()
