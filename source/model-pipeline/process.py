"""Build the anatomy figure for The 8 from BodyParts3D (CC BY 4.0, (c) The Database Center for Life Science).
Steps: load selected parts -> rig space -> crop skin (head/hands/feet) -> decimate -> skin weights from bone
proximity -> per-vertex group / fibre axis / tendon -> pack one binary + meta JSON."""
import json, re, struct, numpy as np, trimesh, fast_simplification
from scipy.spatial import cKDTree

D = '/home/claude/bp3d/repo/assets/BodyParts3D_data/stl/'
OUT = '/home/claude/app/src/model/'
sel = json.load(open('selection.json'))
J = {k: np.array(v) for k, v in json.load(open('joints.json')).items()}
S = 1.24 / J['hipR'][2]  # model mm -> rig units (hip height 1.24)
# model axes: x = body left, y = back (front is -y), z = up.  rig: X = front, Y = up, Z = body RIGHT ("near" side)
def to_rig(P): P = np.asarray(P, float); return np.stack([-P[..., 1], P[..., 2], -P[..., 0]], -1) * S
JR = {k: to_rig(v) for k, v in J.items()}
hipc = (JR['hipR'] + JR['hipL']) / 2
OFF = np.array([hipc[0], 0, hipc[2]])  # centre the hips on x/z
JR = {k: v - OFF for k, v in JR.items()}
shc = (JR['shoulderR'] + JR['shoulderL']) / 2; hipc = (JR['hipR'] + JR['hipL']) / 2

BONES = ['torso', 'head', 'uaN', 'uaF', 'faN', 'faF', 'haN', 'haF', 'thN', 'thF', 'shN', 'shF', 'ftN', 'ftF']
BI = {b: i for i, b in enumerate(BONES)}
FRONT = np.array([1., 0, 0])
def frame(o, ydir, xref=FRONT):
    y = ydir / np.linalg.norm(ydir); x = xref - y * xref.dot(y); x /= np.linalg.norm(x); return dict(o=o.tolist(), x=x.tolist(), y=y.tolist())
grip = {s: JR['wrist' + s] + 0.42 * (JR['finger' + s] - JR['wrist' + s]) for s in 'RL'}
REST = {'torso': frame(hipc, shc - hipc), 'head': frame(JR['neck'], JR['top'] - JR['neck'])}
for s, n in (('R', 'N'), ('L', 'F')):
    REST['ua' + n] = frame(JR['shoulder' + s], JR['elbow' + s] - JR['shoulder' + s])
    REST['fa' + n] = frame(JR['elbow' + s], grip[s] - JR['elbow' + s])
    REST['ha' + n] = frame(JR['wrist' + s], JR['finger' + s] - JR['wrist' + s])
    REST['th' + n] = frame(JR['hip' + s], JR['knee' + s] - JR['hip' + s])
    REST['sh' + n] = frame(JR['knee' + s], JR['ankle' + s] - JR['knee' + s])
    toe = JR['toe' + s] - JR['ankle' + s]; toe[1] = 0
    REST['ft' + n] = frame(JR['ankle' + s], JR['ankle' + s] - JR['knee' + s], toe / np.linalg.norm(toe))
L = lambda a, b: float(np.linalg.norm(JR[a] - JR[b]))
META_RIG = dict(torso=float(np.linalg.norm(shc - hipc)), shoulderHalf=float(abs(JR['shoulderR'][2])), hipHalf=float(abs(JR['hipR'][2])),
                ua=L('shoulderR', 'elbowR'), fa=float(np.linalg.norm(grip['R'] - JR['elbowR'])), th=L('hipR', 'kneeR'), sh=L('kneeR', 'ankleR'),
                ankleH=float(JR['ankleR'][1]), grip={'N': (grip['R']).tolist(), 'F': (grip['L']).tolist()}, neck=float(np.linalg.norm(JR['neck'] - shc)), headLen=L('neck', 'top'),
                shoulderUp=float((shc - hipc)[1]), joints={k: v.tolist() for k, v in JR.items()})
print('rig', {k: round(v, 3) for k, v in META_RIG.items() if not isinstance(v, dict)})

def side_of(name):
    return 'N' if name.startswith('right') or ' of right' in name or 'right ' in name else 'F' if name.startswith('left') or ' of left' in name or 'left ' in name else None
def bone_seg(name):
    s = side_of(name)
    if re.search(r'humerus', name): return 'ua' + s
    if re.search(r'radius|ulna', name): return 'fa' + s
    if re.search(r'metacarpal|finger|thumb', name): return 'ha' + s
    if re.search(r'femur|iliotibial', name): return 'th' + s
    if re.search(r'tibia|fibula|patella', name): return 'sh' + s
    if re.search(r'calcaneus|talus|cuboid|navicular|cuneiform|metatarsal|toe', name): return 'ft' + s
    return 'torso'

GROUPS = ['none', 'bone', 'skin', 'pecs', 'fdelts', 'sdelts', 'rdelts', 'traps', 'lats', 'serratus', 'abs', 'lowback', 'glutes', 'biceps', 'triceps',
          'forearms', 'quads', 'adductors', 'hamstrings', 'calves', 'shin', 'neck']
GI = {g: i for i, g in enumerate(GROUPS)}

def load(i):
    m = trimesh.load(D + i + '.stl', process=True)
    m.vertices = to_rig(m.vertices) - OFF
    return m
def decimate(m, n):
    if len(m.faces) <= n: return m
    v, f = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=1 - n / len(m.faces))
    return trimesh.Trimesh(v, f, process=True)

parts = []
areas = {}
print('loading...')
for i, info in sel.items():
    if info['kind'] == 'skin': continue
    m = load(i); areas[i] = m.area
    parts.append(dict(id=i, m=m, **info))
# ---- skin crops: head (smoothed to a plain outline), hands, feet
print('skin...')
sk = load('FMA7163'); C = sk.triangles_center
def crop(mask):
    sub = sk.submesh([np.where(mask)[0]], append=True); sub.remove_unreferenced_vertices(); return sub
head_mask = (C[:, 1] > JR['neck'][1] + 0.05) & (np.abs(C[:, 2]) < 0.16)
hand_masks = {}
for s, n in (('R', 'N'), ('L', 'F')):
    w, f = JR['wrist' + s], JR['finger' + s]; d = (f - w) / np.linalg.norm(f - w)
    t = (C - w) @ d; r = np.linalg.norm((C - w) - np.outer(t, d), axis=1)
    hand_masks[n] = (t > -0.01) & (r < 0.13) & (t < 0.3)
foot_masks = {}
for s, n in (('R', 'N'), ('L', 'F')):
    a = JR['ankle' + s]
    foot_masks[n] = (C[:, 1] < a[1] + 0.03) & (np.abs(C[:, 2] - a[2]) < 0.12)
# plain head: convex outline of the skin above the chin (no facial features), refined and smoothed
hv = sk.vertices[(sk.vertices[:, 1] > JR['neck'][1] + 0.08) & (np.abs(sk.vertices[:, 2]) < 0.2)]
cen = np.array([hv[:, 0].mean() - 0.01, JR['neck'][1] + 0.27, 0.0])
ico = trimesh.creation.icosphere(subdivisions=4)
dirs = ico.vertices; rel = hv - cen; rn = np.linalg.norm(rel, axis=1); ru = rel / rn[:, None]
r = np.zeros(len(dirs))
for k, d in enumerate(dirs):
    m = ru @ d > 0.975
    r[k] = np.percentile(rn[m], 92) if m.sum() > 5 else np.nan
r[np.isnan(r)] = np.nanmin(r)  # nothing there (under the chin): close the bottom
nbr = [[] for _ in dirs]
for a, b in ico.edges_unique: nbr[a].append(b); nbr[b].append(a)
for _ in range(45): r = np.array([0.5 * r[k] + 0.5 * r[nbr[k]].mean() for k in range(len(r))])  # erase face/ears, keep outline
head = trimesh.Trimesh(cen + dirs * r[:, None], ico.faces, process=True)
# a short neck so the head sits on the shoulders
nb = JR['neck'] + np.array([0.01, 0, 0]); neck = trimesh.creation.cylinder(radius=0.085, segment=[nb - [0, 0.02, 0], nb + [0.02, 0.17, 0]], sections=28)
skins = [dict(id='head', m=head, name='head', group='skin', kind='head', seg='head'), dict(id='neck', m=neck, name='neck', group='skin', kind='skin', seg='head')]
for n in 'NF':
    skins.append(dict(id='hand' + n, m=decimate(crop(hand_masks[n]), 3500), name='hand', group='skin', kind='skin', seg='ha' + n))
    skins.append(dict(id='foot' + n, m=decimate(crop(foot_masks[n]), 2500), name='foot', group='skin', kind='skin', seg='ft' + n))
for sp in skins:
    if sp['id'] not in ('head', 'neck'): trimesh.smoothing.filter_taubin(sp['m'], iterations=8)

# ---- decimate by surface area (muscles get more triangles than hidden bones)
BUDGET_M, BUDGET_B = 95000, 30000
am = sum(areas[p['id']] for p in parts if p['kind'] == 'muscle'); ab = sum(areas[p['id']] for p in parts if p['kind'] == 'bone')
for p in parts:
    a = areas[p['id']]
    if p['kind'] == 'bone':
        hidden = re.search(r'vertebra|sacrum|costal cartilage|rib$', p['name'])
        n = max(40, int(BUDGET_B * a / ab * (0.45 if hidden else 1.4)))
    else:
        n = max(120, int(BUDGET_M * a / am))
    p['m'] = decimate(p['m'], n)
print('tris', sum(len(p['m'].faces) for p in parts + skins))

# ---- bone proximity skinning
pts, lab = [], []
for p in parts:
    if p['kind'] != 'bone': continue
    seg = bone_seg(p['name']); p['seg'] = seg
    v = p['m'].vertices; pts.append(v); lab += [BI[seg]] * len(v)
pts.append(head.vertices); lab += [BI['head']] * len(head.vertices)
for n in 'NF':  # hands/feet skin helps forearm muscles end correctly
    pass
pts = np.vstack(pts); lab = np.array(lab)
tree = cKDTree(pts)
SIDE_OK = {'N': {'torso', 'head', 'uaN', 'faN', 'haN', 'thN', 'shN', 'ftN'}, 'F': {'torso', 'head', 'uaF', 'faF', 'haF', 'thF', 'shF', 'ftF'}}
def weights_for(V, side, allow_head=False):
    d, idx = tree.query(V, k=48)
    out_i = np.zeros((len(V), 2), np.uint8); out_w = np.zeros((len(V), 2), np.float32)
    ok = SIDE_OK[side] if side else None
    for r in range(len(V)):
        best = {}
        for dd, ii in zip(d[r], idx[r]):
            b = BONES[lab[ii]]
            if ok is not None and b not in ok: continue
            if b == 'head' and not allow_head: continue
            if b not in best or dd < best[b]: best[b] = dd
        if not best: out_i[r] = (0, 0); out_w[r] = (1, 0); continue
        items = sorted(best.items(), key=lambda x: x[1])[:2]
        dmin = items[0][1]; ws = [np.exp(-(dd - dmin) / 0.018) for _, dd in items]
        tot = sum(ws); out_i[r, :len(items)] = [BI[b] for b, _ in items]; out_w[r, :len(items)] = [w / tot for w in ws]
    return out_i, out_w

# ---- per-vertex attributes and packing
POS, NRM, SKI, SKW, GRP, FIB, TEN, IDX = [], [], [], [], [], [], [], []
base = 0
def add(m, gi, ski, skw, fib, ten):
    global base
    POS.append(m.vertices); NRM.append(m.vertex_normals); SKI.append(ski); SKW.append(skw)
    GRP.append(np.full(len(m.vertices), gi, np.uint8)); FIB.append(fib); TEN.append(ten); IDX.append(m.faces + base); base += len(m.vertices)
print('weights...')
for p in parts:
    m = p['m']; V = m.vertices; n = len(V)
    if p['kind'] == 'bone':
        ski = np.zeros((n, 2), np.uint8); ski[:, 0] = BI[p['seg']]; skw = np.zeros((n, 2), np.float32); skw[:, 0] = 1
        fib = np.zeros((n, 3)); ten = np.zeros(n)
    else:
        side = side_of(p['name']); ski, skw = weights_for(V, side, allow_head=p['group'] in ('neck', 'traps'))
        c = V - V.mean(0); _, _, vt = np.linalg.svd(c, full_matrices=False); ax = vt[0]
        t = c @ ax; t = (t - t.min()) / (np.ptp(t) + 1e-9)
        fib = np.tile(ax, (n, 1)); e = np.abs(2 * t - 1)
        ten = np.clip((e - 0.84) / 0.12, 0, 1)
        if p['group'] in ('abs', 'lats', 'traps', 'serratus', 'pecs'): ten *= 0.35  # broad flat muscles: little visible tendon
    add(m, GI[p['group']] if p['kind'] == 'muscle' else GI['bone'], ski, skw, fib, ten)
for sp in skins:
    n = len(sp['m'].vertices); ski = np.zeros((n, 2), np.uint8); ski[:, 0] = BI[sp['seg']]; skw = np.zeros((n, 2), np.float32); skw[:, 0] = 1
    if sp['seg'].startswith('ha'):  # blend wrist edge with forearm
        s = 'R' if sp['seg'] == 'haN' else 'L'; w = JR['wrist' + s]; dd = (JR['finger' + s] - w); dd /= np.linalg.norm(dd)
        t = (sp['m'].vertices - w) @ dd; a = np.clip(t / 0.04, 0, 1)
        ski[:, 1] = BI['fa' + sp['seg'][2]]; skw[:, 0] = a; skw[:, 1] = 1 - a
    add(sp['m'], GI['skin'], ski, skw, np.zeros((n, 3)), np.zeros(n))

P = np.vstack(POS).astype(np.float32); Nn = np.vstack(NRM); SI = np.vstack(SKI); SW = np.vstack(SKW); G = np.concatenate(GRP)
F = np.vstack(FIB); T = np.concatenate(TEN); I = np.vstack(IDX).astype(np.uint32)
lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)
blob = b''.join([q.tobytes(), np.clip(np.round(Nn * 127), -127, 127).astype(np.int8).tobytes(), SI.astype(np.uint8).tobytes(),
                 np.round(SW[:, 0] * 255).astype(np.uint8).tobytes(), G.tobytes(), np.clip(np.round(F * 127), -127, 127).astype(np.int8).tobytes(),
                 np.round(T * 255).astype(np.uint8).tobytes(), I.tobytes()])
import os; os.makedirs(OUT, exist_ok=True)
open(OUT + 'anatomy.bin', 'wb').write(blob)
meta = dict(v=len(P), i=int(I.size), lo=lo.tolist(), hi=hi.tolist(), bones=BONES, rest=REST, groups=GROUPS, rig=META_RIG,
            credit='BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International (modified: decimated, smoothed, rigged)')
json.dump(meta, open(OUT + 'anatomy.json', 'w'))
print('verts', len(P), 'tris', len(I), 'bytes', len(blob))
