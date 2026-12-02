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

BONES = ['torso', 'head', 'uaN', 'uaF', 'faN', 'faF', 'haN', 'haF', 'thN', 'thF', 'shN', 'shF', 'ftN', 'ftF', 'fgN', 'fgF', 'fpN', 'fpF', 'tbN', 'tbF']
KNUCKLE, MIDJ = 0.15, 0.205  # finger joints, distance from the wrist along the hand (rig units)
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
    _d = (JR['finger' + s] - JR['wrist' + s]) / np.linalg.norm(JR['finger' + s] - JR['wrist' + s])
    REST['fg' + n] = frame(JR['wrist' + s] + _d * KNUCKLE, _d); REST['fp' + n] = frame(JR['wrist' + s] + _d * MIDJ, _d)  # fingers: knuckles and middle joints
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

def clean(m, k=3.0):
    # drop needle triangles (very long edge or nearly zero width) and keep only the main piece
    T_ = m.triangles; e = np.stack([np.linalg.norm(T_[:, a] - T_[:, b], axis=1) for a, b in ((0, 1), (1, 2), (0, 2))], 1); L_ = e.max(1)
    area = m.area_faces; med = np.median(L_)
    keep = ~((L_ > 2.5 * med) & (area / (L_ ** 2 + 1e-12) < 0.06))
    m = trimesh.Trimesh(m.vertices, m.faces[keep], process=True)
    print('clean: dropped', int((~keep).sum()), 'of', len(keep)); return m
def in_extremity(V):
    # inside the hand or foot skin: forearm/shin tendons and the small bones there would only poke through the skin
    out = np.zeros(len(V), bool)
    for s_ in 'RL':
        w, f = JR['wrist' + s_], JR['finger' + s_]; d = (f - w) / np.linalg.norm(f - w)
        t = (V - w) @ d; r = np.linalg.norm((V - w) - np.outer(t, d), axis=1); out |= (t > 0.012) & (r < 0.14)
        a = JR['ankle' + s_]; out |= (V[:, 1] < a[1] + 0.035) & (np.abs(V[:, 2] - a[2]) < 0.13)
    return out
NEEDLES = [0]
def drop_inside(m):
    bad = in_extremity(m.vertices)[m.faces].any(1)
    T_ = m.triangles; L_ = np.max(np.stack([np.linalg.norm(T_[:, a] - T_[:, b], axis=1) for a, b in ((0, 1), (1, 2), (0, 2))], 1), 1)
    needle = (L_ > 0.03) & (m.area_faces / (L_ ** 2 + 1e-12) < 0.012); NEEDLES[0] += int(needle.sum()); bad |= needle
    if bad.all(): return None
    if not bad.any(): return m
    m2 = trimesh.Trimesh(m.vertices, m.faces[~bad], process=True); m2.remove_unreferenced_vertices(); return m2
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
    foot_masks[n] = (C[:, 1] < a[1] + 0.13) & (np.abs(C[:, 2] - a[2]) < 0.12)  # include the ankle so the skin's edge sits inside the shin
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
NB_ = [np.array(x) for x in nbr]
def smooth_r(r, it, mask=None):
    for _ in range(it):
        r2 = np.array([0.5 * r[k] + 0.5 * r[NB_[k]].mean() for k in range(len(r))])
        r = r2 if mask is None else np.where(mask, r2, r)
    return r
r = smooth_r(r, 45)  # erase face/ears, keep outline
head = trimesh.Trimesh(cen + dirs * r[:, None], ico.faces, process=True)
# a short neck so the head sits on the shoulders
nb = JR['neck'] + np.array([0.01, 0, 0]); neck = trimesh.creation.cylinder(radius=0.085, segment=[nb - [0, 0.02, 0], nb + [0.02, 0.17, 0]], sections=28)
skins = [dict(id='head', m=head, name='head', group='skin', kind='head', seg='head')]  # the neck is built from real neck muscles, not a skin tube
for n in 'NF':
    skins.append(dict(id='hand' + n, m=decimate(crop(hand_masks[n]), 8000), name='hand', group='skin', kind='skin', seg='ha' + n))
    skins.append(dict(id='foot' + n, m=decimate(crop(foot_masks[n]), 4000), name='foot', group='skin', kind='skin', seg='ft' + n))
for sp in skins:
    if sp['id'] not in ('head', 'neck'):
        trimesh.smoothing.filter_taubin(sp['m'], iterations=8)
        sp['m'] = clean(sp['m'])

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
    p['m'] = drop_inside(p['m'])
parts = [p for p in parts if p['m'] is not None and len(p['m'].faces) > 8]
print('needles dropped', NEEDLES[0])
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


# ---- muscle skinning: each muscle is pinned to the bones at its two ends and stretches smoothly across the joint(s) between
PARENT = {'torso': None, 'head': 'torso'}
for n_ in 'NF':
    PARENT.update({'ua' + n_: 'torso', 'fa' + n_: 'ua' + n_, 'ha' + n_: 'fa' + n_, 'th' + n_: 'torso', 'sh' + n_: 'th' + n_, 'ft' + n_: 'sh' + n_})
for n_ in 'NF': PARENT.update({'fg' + n_: 'ha' + n_, 'fp' + n_: 'fg' + n_, 'tb' + n_: 'ha' + n_})
DEPTH = {b: 0 for b in BONES}
for b in BONES:
    x = b
    while PARENT[x]: DEPTH[b] += 1; x = PARENT[x]
def joint_of(child):  # rest position of the joint between a bone and its parent
    s_ = 'R' if child.endswith('N') else 'L'
    k = {'ua': 'shoulder', 'fa': 'elbow', 'ha': 'wrist', 'th': 'hip', 'sh': 'knee', 'ft': 'ankle'}.get(child[:2])
    return JR['neck'] if child == 'head' else JR[k + s_]
def path(a, b):
    up_a = [a]
    while PARENT[up_a[-1]]: up_a.append(PARENT[up_a[-1]])
    up_b = [b]
    while PARENT[up_b[-1]]: up_b.append(PARENT[up_b[-1]])
    common = next(x for x in up_a if x in up_b)
    return up_a[:up_a.index(common) + 1] + list(reversed(up_b[:up_b.index(common)]))
def end_shares(lbl):
    if len(lbl) == 0: return {}
    u, c = np.unique(lbl, return_counts=True); return {BONES[x]: sh for x, sh in zip(u, c / c.sum()) if sh >= 0.12}
def end_pair(la, lb):
    A_, B_ = end_shares(la), end_shares(lb); best = None
    for a, sa in A_.items():
        for b, sb in B_.items():
            if a != b and (best is None or sa + sb > best[0]): best = (sa + sb, a, b)
    if best: return best[1], best[2]
    one = max({**A_, **B_}.items(), key=lambda x: x[1])[0] if (A_ or B_) else None
    return one, one
def sstep(a, b, x): x = np.clip((x - a) / max(b - a, 1e-6), 0, 1); return x * x * (3 - 2 * x)
def muscle_weights(V, t, ski0, ax):
    prim = ski0[:, 0]
    A, B = end_pair(prim[t < 0.12], prim[t > 0.88])
    if A is None or B is None or A == B:  # lies on one bone: move rigidly with it (no tearing inside the muscle)
        one = A or B or BONES[np.bincount(prim).argmax()]; I = np.zeros((len(V), 2), np.uint8); I[:, 0] = BI[one]; return I, _rigid(ski0), None
    ch = path(A, B)
    if len(ch) > 3: return ski0, skw0_g[0], None
    # joints crossed, as positions along the muscle (0 = end A, 1 = end B)
    lo_, hi_ = (V @ ax).min(), (V @ ax).max()
    tj = []
    for x, y in zip(ch[:-1], ch[1:]):
        child = y if PARENT[y] == x else x
        tj.append(float(np.clip((joint_of(child) @ ax - lo_) / (hi_ - lo_ + 1e-9), 0.08, 0.92)))
    if len(tj) == 2 and tj[0] > tj[1]: tj = [min(tj), max(tj)]
    n = len(V)
    if True:  # smooth field: weight by closeness to each bone of the chain (wide falloff), so neighbouring muscles move together
        I, W = field_weights(V, ch, FACES_G[0])
        pA = V[t < 0.08].mean(0); pB = V[t > 0.92].mean(0)
        return I, W, dict(a=BI[A], b=BI[B], pa=pA.tolist(), pb=pB.tolist(), L0=float(np.linalg.norm(pB - pA)))
    I = np.zeros((n, 2), np.uint8); W = np.zeros((n, 2), np.float32)
    if len(tj) == 1:
        a, b = max(0.04, tj[0] - 0.3), min(0.96, tj[0] + 0.3)
        w = sstep(a, b, t); I[:, 0] = BI[ch[0]]; I[:, 1] = BI[ch[1]]; W[:, 0] = 1 - w; W[:, 1] = w
    else:
        m_ = (tj[0] + tj[1]) / 2
        a1, b1 = max(0.04, tj[0] - 0.3), min(m_, tj[0] + 0.3); a2, b2 = max(m_, tj[1] - 0.3), min(0.96, tj[1] + 0.3)
        w1 = sstep(a1, b1, t); w2 = sstep(a2, b2, t); first = t < m_
        I[first, 0] = BI[ch[0]]; I[first, 1] = BI[ch[1]]; W[first, 0] = 1 - w1[first]; W[first, 1] = w1[first]
        I[~first, 0] = BI[ch[1]]; I[~first, 1] = BI[ch[2]]; W[~first, 0] = 1 - w2[~first]; W[~first, 1] = w2[~first]
    pA = V[t < 0.08].mean(0); pB = V[t > 0.92].mean(0)
    return I, W, dict(a=BI[A], b=BI[B], pa=pA.tolist(), pb=pB.tolist(), L0=float(np.linalg.norm(pB - pA)))

FACES_G = [None]
BTREE = {}
def field_weights(V, chain, faces, sigma=0.05):
    chain = [b for b in chain if (lab == BI[b]).any()] or chain[:1]
    for b in chain:
        if b not in BTREE: BTREE[b] = cKDTree(pts[lab == BI[b]]) if (lab == BI[b]).any() else None
    if len(chain) == 1 or any(BTREE[b] is None for b in chain):
        I = np.zeros((len(V), 2), np.uint8); I[:, 0] = BI[chain[0]]; W = np.zeros((len(V), 2), np.float32); W[:, 0] = 1; return I, W
    D = np.stack([BTREE[b].query(V)[0] for b in chain], 1)
    E = np.exp(-(D - D.min(1, keepdims=True)) / sigma)
    # smooth over the surface so the blend has no seams inside a muscle
    nb = [[] for _ in range(len(V))]
    for a_, b_, c_ in faces: nb[a_] += [b_, c_]; nb[b_] += [a_, c_]; nb[c_] += [a_, b_]
    for _ in range(6): E = 0.5 * E + 0.5 * np.array([E[x].mean(0) if x else E[i] for i, x in enumerate(nb)])
    if len(chain) == 3:  # keep the blend continuous: the middle bone always takes part, the two ends never at once
        a_, m_, b_ = E[:, 0], E[:, 1], E[:, 2]; E = np.stack([np.maximum(0, a_ - b_), m_, np.maximum(0, b_ - a_)], 1)
    order = np.argsort(-E, 1)[:, :2]; I = np.zeros((len(V), 2), np.uint8); W = np.zeros((len(V), 2), np.float32)
    for k in range(2):
        I[:, k] = [BI[chain[j]] for j in order[:, k]] if len(chain) > 1 or k == 0 else BI[chain[0]]
        W[:, k] = np.take_along_axis(E, order[:, k:k + 1], 1)[:, 0] if (len(chain) > 1 or k == 0) else 0
    W /= W.sum(1, keepdims=True); return I, W
def neck_blend(V):
    # the neck bends along its whole length: torso below, head above, smooth in between
    y0 = JR['neck'][1]; b = np.clip((V[:, 1] - (y0 - 0.24)) / 0.27, 0, 1); b = b * b * (3 - 2 * b)
    I = np.zeros((len(V), 2), np.uint8); I[:, 0] = BI['torso']; I[:, 1] = BI['head']; W = np.stack([1 - b, b], 1).astype(np.float32); return I, W
skw0_g = [None]
def _rigid(ski0):
    W = np.zeros((len(ski0), 2), np.float32); W[:, 0] = 1; return W

# ---- per-vertex attributes and packing
POS, NRM, SKI, SKW, GRP, FIB, TEN, IDX, MID, PRF = [], [], [], [], [], [], [], [], [], []
MUSCLES = []; LOG = []
base = 0
def add(m, gi, ski, skw, fib, ten, mid=None, prf=None):
    global base
    n_ = len(m.vertices); MID.append(mid if mid is not None else np.full(n_, 0xFFFF, np.uint16)); PRF.append(prf if prf is not None else np.zeros(n_))
    POS.append(m.vertices); NRM.append(m.vertex_normals); SKI.append(ski); SKW.append(skw)
    GRP.append(np.full(len(m.vertices), gi, np.uint8)); FIB.append(fib); TEN.append(ten); IDX.append(m.faces + base); base += len(m.vertices)
print('weights...')
for p in parts:
    m = p['m']; V = m.vertices; n = len(V)
    if p['kind'] == 'bone':
        ski = np.zeros((n, 2), np.uint8); ski[:, 0] = BI[p['seg']]; skw = np.zeros((n, 2), np.float32); skw[:, 0] = 1
        if 'patella' in p['name']: ski[:, 1] = BI['th' + p['seg'][2]]; skw[:, 0] = 0.5; skw[:, 1] = 0.5  # kneecap rides between thigh and shin
        if re.search(r'cervical vertebra|hyoid', p['name']): ski, skw = neck_blend(V)
        fib = np.zeros((n, 3)); ten = np.zeros(n)
        mid = np.full(n, 0xFFFF, np.uint16); prf = np.zeros(n)
    else:
        side = side_of(p['name']); ski, skw = weights_for(V, side, allow_head=p['group'] in ('neck', 'traps'))
        c = V - V.mean(0); _, sv, vt = np.linalg.svd(c, full_matrices=False); ax = vt[0]
        t = c @ ax; t = (t - t.min()) / (np.ptp(t) + 1e-9)
        fib = np.tile(ax, (n, 1)); e = np.abs(2 * t - 1)
        ten = np.clip((e - 0.84) / 0.12, 0, 1)
        if p['group'] in ('abs', 'lats', 'traps', 'serratus', 'pecs'): ten *= 0.35  # broad flat muscles: little visible tendon
        if p['group'] == 'neck' or p['name'] == 'trachea':
            ski, skw = neck_blend(V); add(m, GI[p['group']] if p['group'] in GI else GI['none'], ski, skw, fib, ten); continue
        skw0_g[0] = skw; FACES_G[0] = m.faces; ski, skw, info = muscle_weights(V, t, ski, ax); LOG.append((p['name'], p['group'], info and (BONES[info['a']], BONES[info['b']]), BONES[ski[0,0]]))
        mid = np.full(n, 0xFFFF, np.uint16); prf = np.zeros(n)
        if info:  # crosses a joint: record its two attachment points so the belly can bulge as it shortens
            thick = float(np.std(c @ vt[2])) * 2.2
            info.update(thick=min(thick, 0.06), g=p['group']); mid[:] = len(MUSCLES); MUSCLES.append(info)
            prf = np.sin(np.pi * np.clip((t - 0.06) / 0.88, 0, 1)) ** 1.5
    add(m, GI[p['group']] if p['kind'] == 'muscle' else GI['bone'], ski, skw, fib, ten, mid, prf)
for sp in skins:
    n = len(sp['m'].vertices); ski = np.zeros((n, 2), np.uint8); ski[:, 0] = BI[sp['seg']]; skw = np.zeros((n, 2), np.float32); skw[:, 0] = 1
    if sp['seg'].startswith('ha'):  # blend wrist edge with forearm
        s = 'R' if sp['seg'] == 'haN' else 'L'; w = JR['wrist' + s]; dd = (JR['finger' + s] - w); dd /= np.linalg.norm(dd)
        t = (sp['m'].vertices - w) @ dd; a = np.clip(t / 0.04, 0, 1)
        ski[:, 1] = BI['fa' + sp['seg'][2]]; skw[:, 0] = a; skw[:, 1] = 1 - a
        # fingers (not the thumb) bend at the knuckles and at the middle joints, so they can wrap around a bar
        r_ = REST[sp['seg']]; x_ = np.array(r_['x']); y_ = np.array(r_['y']); z_ = np.cross(x_, y_)
        zl = (sp['m'].vertices - w) @ z_; fing = (zl > -0.066) if sp['seg'] == 'haN' else (zl < 0.066)
        n_ = sp['seg'][2]; ss = lambda a0, a1, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a0) / (a1 - a0), 0, 1))
        b1 = ss(KNUCKLE - 0.015, KNUCKLE + 0.015, t); b2 = ss(MIDJ - 0.01, MIDJ + 0.01, t)
        m1 = fing & (t >= KNUCKLE - 0.015) & (t < (KNUCKLE + MIDJ) / 2 + 0.005)
        ski[m1, 0] = BI['ha' + n_]; ski[m1, 1] = BI['fg' + n_]; skw[m1, 0] = 1 - b1[m1]; skw[m1, 1] = b1[m1]
        m2 = fing & (t >= (KNUCKLE + MIDJ) / 2 + 0.005)
        ski[m2, 0] = BI['fg' + n_]; ski[m2, 1] = BI['fp' + n_]; skw[m2, 0] = 1 - b2[m2]; skw[m2, 1] = b2[m2]
        # thumb: its own joint near the base, so it can close around the bar from the other side
        thm = (~fing) & (t > 0.03)
        band = thm & (t > 0.05) & (t < 0.07)
        piv = sp['m'].vertices[band].mean(0) if band.sum() > 5 else w + dd * 0.06
        REST['tb' + n_] = dict(o=piv.tolist(), x=r_['x'], y=r_['y'])
        b3 = ss(0.045, 0.08, t); m3 = thm
        ski[m3, 0] = BI['ha' + n_]; ski[m3, 1] = BI['tb' + n_]; skw[m3, 0] = 1 - b3[m3]; skw[m3, 1] = b3[m3]
    if sp['seg'].startswith('ft'):  # blend the ankle with the shin
        s_ = 'R' if sp['seg'] == 'ftN' else 'L'; a_ = JR['ankle' + s_][1]
        b = np.clip((sp['m'].vertices[:, 1] - (a_ + 0.01)) / 0.08, 0, 1); b = b * b * (3 - 2 * b)
        ski[:, 1] = BI['sh' + sp['seg'][2]]; skw[:, 0] = 1 - b; skw[:, 1] = b
    add(sp['m'], GI['skin'], ski, skw, np.zeros((n, 3)), np.zeros(n))

# slim deep-neck core (behind the neck muscles) so the gaps between them don't show through
y0n = JR['neck'][1]; nc = trimesh.creation.cylinder(radius=1, segment=[[0, 0, 0], [0, 1, 0]], sections=24)
nc.vertices[:, 0] *= 0.062; nc.vertices[:, 2] *= 0.052; nc.vertices[:, 1] = y0n - 0.26 + nc.vertices[:, 1] * 0.3; nc.vertices[:, 0] += JR['neck'][0] - 0.005
ski_c, skw_c = neck_blend(nc.vertices); add(nc, GI['none'], ski_c, skw_c, np.zeros((len(nc.vertices), 3)), np.zeros(len(nc.vertices)))
P = np.vstack(POS).astype(np.float32); Nn = np.vstack(NRM); SI = np.vstack(SKI); SW = np.vstack(SKW); G = np.concatenate(GRP)
F = np.vstack(FIB); T = np.concatenate(TEN); I = np.vstack(IDX).astype(np.uint32); MI = np.concatenate(MID).astype(np.uint16); PR = np.concatenate(PRF)
lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)
blob = b''.join([q.tobytes(), np.clip(np.round(Nn * 127), -127, 127).astype(np.int8).tobytes(), SI.astype(np.uint8).tobytes(),
                 np.round(SW[:, 0] * 255).astype(np.uint8).tobytes(), G.tobytes(), np.clip(np.round(F * 127), -127, 127).astype(np.int8).tobytes(),
                 np.round(T * 255).astype(np.uint8).tobytes(), I.tobytes(), MI.tobytes(), np.round(PR * 255).astype(np.uint8).tobytes()])
import os; os.makedirs(OUT, exist_ok=True)
open(OUT + 'anatomy.bin', 'wb').write(blob)
meta = dict(v=len(P), i=int(I.size), muscles=MUSCLES, lo=lo.tolist(), hi=hi.tolist(), bones=BONES, rest=REST, groups=GROUPS, rig=META_RIG,
            credit='BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International (modified: decimated, smoothed, rigged)')
json.dump(meta, open(OUT + 'anatomy.json', 'w'))
print('verts', len(P), 'tris', len(I), 'bytes', len(blob))
json.dump(LOG, open('/tmp/mlog.json','w'))
