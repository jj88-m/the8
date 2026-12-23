/* 3D rotatable mannequin that performs each exercise.
   Driven by the same 2D side-view poses as art.js (x,y), extruded to 3D:
   near-side limbs at +z, far-side limbs at -z. three.js r147 is loaded on demand. */
(function () {
  let loading = null;
  function loadThree() {
    if (window.THREE && THREE.OrbitControls) return Promise.resolve();
    if (loading) return loading;
    const add = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    loading = add('vendor/three.min.js').then(() => add('vendor/OrbitControls.js'));
    return loading;
  }
  const S = 0.02, FLOOR = 152; let UP = null;
  const LEN = { ua: 26 * S, fa: 24 * S, th: 30 * S, sh: 30 * S };
  const LATERAL = new Set(['dead-hang', 'scap-pull', 'neg-pullup', 'assisted-pullup', 'pullup', 'weighted-pullup', 'db-press', 'wu-jacks']);
  const PUSHERS = new Set(['incline-pushup', 'knee-pushup', 'pushup', 'deficit-pushup', 'decline-pushup', 'wu-scap', 'incline-pike', 'pike-pushup', 'elevated-pike']);
  const PIKE = new Set(['incline-pike', 'pike-pushup', 'elevated-pike']);
  const SQUATS = new Set(['box-squat', 'squat', 'goblet-squat', 'tempo-squat', 'wu-squat']);
  const RAILW = 0.29;
  // how the hand closes around a bar of each thickness, measured on the model: finger curl at the knuckles and middle joints,
  // and where the bar's centre sits in the hand (out from the palm, along the hand from the wrist)
  const GRIPS = [{ r: 0.025, c: [1.6, 1.1], o: [0.028, 0.129], t: [-0.5, 1.3] }, { r: 0.03, c: [1.4, 0.8], o: [0.037, 0.132], t: [-0.5, 1.2] }, { r: 0.035, c: [1.1, 0.7], o: [0.043, 0.135], t: [-0.4, 1.2] }];
  const gripFit = r => GRIPS.reduce((a, g) => Math.abs(g.r - (r || 0.035)) < Math.abs(a.r - (r || 0.035)) ? g : a); // dip bars / parallettes: half the distance between them
  let FCURL = 1; // finger curl direction (+1 toward the palm)
  const PULLS = new Set(['dead-hang', 'scap-pull', 'neg-pullup', 'assisted-pullup', 'pullup', 'weighted-pullup']);
  const DIPS = new Set(['dip-hold', 'neg-dip', 'dip', 'weighted-dip', 'bench-dip']);
  // mistake demos move like the real exercise
  const MKBASE = { 'mk-pushup': 'pushup', 'mk-pike': 'pike-pushup', 'mk-squat': 'squat', 'mk-pullup': 'pullup', 'mk-dip': 'dip', 'mk-row': 'inv-row', 'mk-split': 'split-squat', 'mk-rdl': 'hip-hinge' };
  for (const [mk, b] of Object.entries(MKBASE)) for (const S_ of [LATERAL, PUSHERS, PIKE, SQUATS, PULLS, DIPS]) if (S_.has(b)) S_.add(mk);
  // two-bone IK in 3D: root A, target T, lengths, pole = preferred bend direction
  function ik3(A, T, l1, l2, pole, zbias = 0) {
    const d = new THREE.Vector3().subVectors(T, A); let L = d.length();
    const dh = d.clone().normalize();
    // lock-out eases in over the last few percent of reach instead of snapping straight (keeps the motion fluid)
    const r = L / (l1 + l2), lock = Math.min(1, Math.max(0, (r - 0.9) / 0.09)), ease = lock * lock * (3 - 2 * lock);
    const end = r >= 1 ? A.clone().addScaledVector(dh, l1 + l2) : T.clone();
    L = Math.min(Math.max(L, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.9999);
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)) * (1 - ease);
    let p = pole.clone().addScaledVector(dh, -pole.dot(dh)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    if (zbias) { p.z += zbias; p.addScaledVector(dh, -p.dot(dh)).normalize(); }
    return [A.clone().addScaledVector(dh, a + (l1 - a) * ease).addScaledVector(p, h), end];
  }
  // muscles worked: P = main (red), S = helpers (orange)
  const FRONTM = new Set(['pecs', 'abs', 'fdelts', 'biceps', 'quads']);
  const SLOTMUS = {
    pullup: { P: ['lats', 'biceps'], S: ['traps', 'rdelts', 'forearms'] },
    row: { P: ['lats', 'traps'], S: ['biceps', 'rdelts', 'forearms'] },
    pushup: { P: ['pecs'], S: ['fdelts', 'triceps', 'abs', 'serratus'] },
    dip: { P: ['pecs', 'triceps'], S: ['fdelts'] },
    pike: { P: ['fdelts', 'sdelts'], S: ['triceps', 'traps', 'rdelts', 'serratus'] },
    squat: { P: ['quads', 'glutes'], S: ['adductors', 'hamstrings', 'calves', 'abs'] },
    split: { P: ['quads', 'glutes'], S: ['adductors', 'hamstrings', 'calves'] },
    rdl: { P: ['hamstrings', 'glutes'], S: ['lowback', 'adductors', 'forearms'] },
  };
  const VARMUS = {
    'dead-hang': { P: ['forearms', 'lats'], S: ['biceps'] }, 'scap-pull': { P: ['lats', 'traps'], S: ['forearms'] },
    'db-press': { P: ['fdelts', 'sdelts'], S: ['triceps', 'traps', 'rdelts'] }, 'wall-hs': { P: ['fdelts', 'sdelts'], S: ['triceps', 'traps', 'abs'] },
    'dip-hold': { P: ['triceps'], S: ['pecs', 'fdelts', 'abs'] },
    'pushup-hold': { P: ['pecs', 'triceps'], S: ['fdelts', 'abs'] }, 'split-hold': { P: ['quads', 'glutes'], S: ['hamstrings', 'calves'] },
    'door-press': { P: ['pecs', 'fdelts'], S: ['triceps'] }, 'hollow-hold': { P: ['abs'], S: ['quads'] }, 'towel-pull': { P: ['traps', 'biceps'], S: ['forearms', 'rdelts'] }, 'lsit-chair': { P: ['abs', 'triceps'], S: ['quads', 'fdelts'] }, 'bench-dip': { P: ['triceps'], S: ['fdelts', 'pecs'] },
    'hip-hinge': { P: ['hamstrings'], S: ['glutes', 'lowback'] },
    'pushup-hold': { P: ['pecs', 'triceps'], S: ['abs', 'fdelts'] }, 'split-hold': { P: ['quads', 'glutes'], S: ['adductors', 'calves'] },
    'door-press': { P: ['pecs', 'fdelts'], S: ['triceps', 'abs'] }, 'towel-pull': { P: ['traps', 'biceps', 'lowback'], S: ['forearms', 'glutes', 'hamstrings'] },
    'hollow-hold': { P: ['abs'], S: ['quads', 'fdelts'] }, 'lsit-chair': { P: ['abs', 'triceps'], S: ['quads', 'fdelts', 'traps'] },
    'wu-wrist': { P: ['forearms'], S: [] }, 'wu-hip90': { P: ['quads'], S: ['glutes', 'abs'] },
    'cd-chest': { P: ['pecs'], S: ['fdelts', 'biceps'] }, 'cd-lat': { P: ['lats'], S: ['triceps', 'rdelts'] }, 'cd-quad': { P: ['quads'], S: [] }, 'cd-ham': { P: ['hamstrings'], S: ['calves', 'lowback'] },
    'cd-hip': { P: ['quads'], S: ['abs'] }, 'cd-calf': { P: ['calves'], S: ['hamstrings'] }, 'or-roll': { P: ['traps', 'sdelts'], S: ['fdelts', 'rdelts'] }, 'or-ext': { P: ['abs', 'pecs'], S: ['fdelts'] },
    'hv-curl': { P: ['biceps'], S: ['forearms'] },
    'hv-revfly': { P: ['rdelts', 'traps'], S: ['lats'] },
    'hv-sidebend': { P: ['abs'], S: ['lowback'] },
    'hv-farmer': { P: ['forearms', 'traps'], S: ['abs', 'calves'] },
    'hv-kickback': { P: ['glutes'], S: ['hamstrings', 'lowback'] },
    'hv-abduct': { P: ['glutes'], S: ['adductors'] },
    'hv-chestfly': { P: ['pecs'], S: ['fdelts'] },
    'hv-pallof': { P: ['abs'], S: ['fdelts', 'pecs'] },
    'hv-row': { P: ['lats', 'rdelts'], S: ['biceps', 'traps'] },
    'hv-punch': { P: ['abs', 'fdelts'], S: ['pecs', 'triceps'] },
    'hv-hkpress': { P: ['fdelts', 'sdelts'], S: ['triceps', 'abs', 'glutes'] },
    'hv-chop': { P: ['abs', 'fdelts'], S: ['glutes', 'quads', 'lowback'] },
    'hv-pushclimb': { P: ['pecs', 'abs'], S: ['triceps', 'fdelts', 'quads'] },
    'hv-vup': { P: ['abs'], S: ['quads', 'fdelts'] },
    'hv-hyper': { P: ['lowback'], S: ['glutes', 'hamstrings'] },
    'hv-extrot': { P: ['lowback'], S: ['rdelts', 'traps', 'glutes'] },
    'hv-deadbug': { P: ['abs'], S: ['quads', 'fdelts'] },
    'ls-stretch': { P: ['hamstrings'], S: ['lowback', 'calves'] }, 'ls-toetap': { P: ['abs', 'fdelts'], S: ['quads', 'triceps'] }, 'ls-hop': { P: ['abs', 'fdelts'], S: ['quads', 'triceps', 'calves'] },
    'ls-floatback': { P: ['fdelts', 'triceps', 'abs'], S: ['pecs', 'serratus'] }, 'ls-fold': { P: ['abs', 'quads', 'triceps'], S: ['fdelts', 'forearms'] },
    'ls-legraise': { P: ['abs', 'quads'], S: ['triceps'] }, 'ls-slraise': { P: ['quads', 'abs'], S: ['triceps'] }, 'ls-hiplift': { P: ['triceps', 'traps'], S: ['abs', 'fdelts', 'forearms'] },
    'lsit-tuck': { P: ['abs', 'triceps'], S: ['quads', 'fdelts', 'traps'] }, 'lsit-one': { P: ['abs', 'triceps', 'quads'], S: ['fdelts', 'traps'] }, 'lsit-full': { P: ['abs', 'quads', 'triceps'], S: ['fdelts', 'traps', 'forearms'] },
    'cx-curl': { P: ['biceps'], S: ['forearms'] }, 'cx-press': { P: ['fdelts', 'sdelts'], S: ['triceps', 'traps'] }, 'cx-tri': { P: ['triceps'], S: ['fdelts', 'abs'] },
    'cx-squat': { P: ['quads', 'glutes'], S: ['adductors', 'abs'] }, 'cx-lunge': { P: ['quads', 'glutes'], S: ['hamstrings', 'adductors', 'calves'] }, 'cx-row': { P: ['lats', 'traps'], S: ['biceps', 'rdelts', 'lowback'] }, 'cx-twist': { P: ['abs'], S: ['fdelts', 'lowback'] },
    'wu-jacks': { P: [], S: ['calves', 'sdelts', 'quads'] }, 'wu-arms': { P: ['fdelts', 'sdelts', 'rdelts'], S: [] }, 'wu-scap': { P: [], S: ['traps', 'pecs'] },
    'wu-hips': { P: [], S: ['abs', 'glutes'] }, 'wu-gm': { P: ['hamstrings'], S: ['lowback'] }, 'wu-squat': { P: [], S: ['quads', 'glutes'] },
  };
  function musclesFor(vid) { if (/^mk-/.test(vid) && typeof MKBASE !== 'undefined' && MKBASE[vid]) vid = MKBASE[vid]; if (VARMUS[vid]) return VARMUS[vid]; const v = window.EXDATA && EXDATA.variants.find(x => x.id === vid); return (v && SLOTMUS[v.slot]) || { P: [], S: [] }; }
  const V = (p, z) => new THREE.Vector3((p[0] - 100) * S, (FLOOR - p[1]) * S, z);
  // ---- realistic anatomy model (BodyParts3D, CC BY 4.0) ----
  let modelP = null, LOADP = 0, MODEL_DONE = false;
  // quality: 'auto' picks by device and drops detail if the phone struggles; 'low' = no shadows, 1x pixels; 'high' = full
  const q3d = () => { try { return window.Q3D || 'auto'; } catch (e) { return 'auto'; } };
  function loadModel() {
    if (modelP) return modelP;
    const get = (u, f) => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r[f](); });
    const prog = p => { LOADP = p; try { window.dispatchEvent(new CustomEvent('m3dprog', { detail: p })); } catch (e) { } };
    const stream = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); const tot = +r.headers.get('content-length') || 3.3e6; if (!r.body || !r.body.getReader) return r.arrayBuffer();
      const rd = r.body.getReader(), parts = []; let got = 0;
      const pump = () => rd.read().then(({ done, value }) => { if (done) { const out = new Uint8Array(got); let o = 0; for (const c of parts) { out.set(c, o); o += c.length; } prog(1); return out.buffer; } parts.push(value); got += value.length; prog(Math.min(0.99, got / tot)); return pump(); });
      return pump(); });
    const bin = stream('model/anatomy.bin').catch(() => get('model/anatomy-bin.json', 'json').then(o => { const s = atob(o.data); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }));
    modelP = Promise.all([get('model/anatomy.json', 'json'), bin]).then(([meta, buf]) => {
      const n = meta.v, ni = meta.i; let o = 0;
      const q = new Uint16Array(buf, o, n * 3); o += n * 6;
      const nr = new Int8Array(buf, o, n * 3); o += n * 3;
      const si = new Uint8Array(buf, o, n * 2); o += n * 2;
      const sw = new Uint8Array(buf, o, n); o += n;
      const g = new Uint8Array(buf, o, n); o += n;
      const fb = new Int8Array(buf, o, n * 3); o += n * 3;
      const te = new Uint8Array(buf, o, n); o += n;
      const idx = new Uint32Array(buf.slice(o, o + ni * 4)); o += ni * 4;
      const hasM = buf.byteLength >= o + n * 3, mid = hasM ? new Uint16Array(buf.slice(o, o + n * 2)) : null, prf = hasM ? new Uint8Array(buf, o + n * 2, n) : null;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), fib = new Float32Array(n * 3);
      const ski = new Uint16Array(n * 4), skw = new Float32Array(n * 4), grp = new Float32Array(n), ten = new Float32Array(n), mia = new Float32Array(n), pra = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) { pos[i * 3 + c] = meta.lo[c] + q[i * 3 + c] / 65535 * (meta.hi[c] - meta.lo[c]); nor[i * 3 + c] = nr[i * 3 + c] / 127; fib[i * 3 + c] = fb[i * 3 + c] / 127; }
        ski[i * 4] = si[i * 2]; ski[i * 4 + 1] = si[i * 2 + 1]; const w = sw[i] / 255; skw[i * 4] = w; skw[i * 4 + 1] = 1 - w;
        grp[i] = g[i]; ten[i] = te[i] / 255; mia[i] = mid ? mid[i] : 65535; pra[i] = prf ? prf[i] / 255 : 0;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ski, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(skw, 4));
      geo.setAttribute('grp', new THREE.BufferAttribute(grp, 1)); geo.setAttribute('fib', new THREE.BufferAttribute(fib, 3)); geo.setAttribute('ten', new THREE.BufferAttribute(ten, 1)); geo.setAttribute('mid', new THREE.BufferAttribute(mia, 1)); geo.setAttribute('prf', new THREE.BufferAttribute(pra, 1));
      // drop forearm/shin tendons that run inside the hand and foot skin: they poke through when the wrist or ankle bends
      const HB = [meta.bones.indexOf('haN'), meta.bones.indexOf('haF')], FB = [meta.bones.indexOf('ftN'), meta.bones.indexOf('ftF')];
      const GF = meta.groups.indexOf('forearms'), GS = meta.groups.indexOf('shin'), GC = meta.groups.indexOf('calves');
      const wOn = (i, B) => (B.includes(si[i * 2]) ? sw[i] / 255 : 0) + (B.includes(si[i * 2 + 1]) ? 1 - sw[i] / 255 : 0);
      const GB = meta.groups.indexOf('bone');
      const hide = (i) => ((g[i] === GF || g[i] === GB) && wOn(i, HB) >= 0.3) || (g[i] === GB && wOn(i, FB) >= 0.3) || ((g[i] === GS || g[i] === GC) && wOn(i, FB) >= 0.3);
      const GK = meta.groups.indexOf('skin'), LIMB = ['haN', 'haF', 'ftN', 'ftF', 'faN', 'faF', 'shN', 'shF'].map(b => meta.bones.indexOf(b));
      const P3 = (i) => [meta.lo[0] + q[i * 3] / 65535 * (meta.hi[0] - meta.lo[0]), meta.lo[1] + q[i * 3 + 1] / 65535 * (meta.hi[1] - meta.lo[1]), meta.lo[2] + q[i * 3 + 2] / 65535 * (meta.hi[2] - meta.lo[2])];
      const sliver = (a, b, c) => { // long needle-like triangles left by decimating the hand/foot skin
        if (g[a] !== GK || g[b] !== GK || g[c] !== GK || !LIMB.includes(si[a * 2])) return false;
        const A = P3(a), B = P3(b), C = P3(c), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], w = [C[0] - B[0], C[1] - B[1], C[2] - B[2]];
        const L = Math.sqrt(Math.max(u[0] ** 2 + u[1] ** 2 + u[2] ** 2, v[0] ** 2 + v[1] ** 2 + v[2] ** 2, w[0] ** 2 + w[1] ** 2 + w[2] ** 2));
        const cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0], area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
        return L > 0.05 && area / (L * L) < 0.02;
      };
      const keep = []; for (let t = 0; t < ni; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!(hide(a) || hide(b) || hide(c) || sliver(a, b, c))) keep.push(a, b, c); }
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); geo.computeBoundingSphere();
      const restM = {}, restInv = {};
      for (const b of meta.bones) { const r = meta.rest[b]; const m = basisM(new THREE.Vector3(...r.x), new THREE.Vector3(...r.y), new THREE.Vector3(...r.o)); restM[b] = m; restInv[b] = m.clone().invert(); }
      return { meta, geo, restM, restInv };
    });
    return modelP;
  }
  function basisM(x, y, o) { const z = new THREE.Vector3().crossVectors(x, y).normalize(); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o); }
  function anatomyMaterial(meta) {
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
    const uState = { value: new Array(32).fill(0) };
    const NB = Math.max(1, Math.ceil(((meta.muscles || []).length) / 4)), uBulge = { value: Array.from({ length: NB }, () => new THREE.Vector4()) };
    m.userData.uState = uState; m.userData.uBulge = uBulge;
    m.onBeforeCompile = sh => {
      sh.uniforms.uState = uState; sh.uniforms.uBulge = uBulge;
      const c = (h) => { const k = lin(h); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute float grp; attribute vec3 fib; attribute float ten; attribute float mid; attribute float prf; uniform float uState[32]; uniform vec4 uBulge[${NB}];
        varying float vAct; varying float vKind; varying vec3 vFib; varying vec3 vRest; varying float vTen;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        if (mid < 60000.0) { // a muscle crossing a joint swells as it shortens and slims as it lengthens
          int mi = int(mid + 0.5); int q4 = mi / 4; vec4 bq = uBulge[0];
          for (int k = 0; k < ${NB}; k++) { if (k == q4) bq = uBulge[k]; }
          int r4 = mi - q4 * 4; float amp = r4 == 0 ? bq.x : r4 == 1 ? bq.y : r4 == 2 ? bq.z : bq.w;
          transformed += normalize(objectNormal) * amp * prf;
        }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        int gi = int(grp + 0.5); vAct = uState[gi]; vKind = gi == 1 ? 1.0 : (gi == 2 ? 2.0 : 0.0);
        vFib = fib; vRest = position; vTen = ten;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vAct; varying float vKind; varying vec3 vFib; varying vec3 vRest; varying float vTen;
        float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fibre(vec3 p, vec3 a){ float al = dot(p, a); vec3 q = (p - a * al) * 150.0 + a * al * 5.0; return vn(q) * 0.65 + vn(q * 2.7) * 0.35; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 grey = ${c('#8e9196')}; vec3 boneC = ${c('#9b9ea2')}; vec3 red = ${c('#a3231b')}; vec3 tan = ${c('#c9774a')}; vec3 cream = ${c('#e9dcc4')};
        vec3 base = vKind > 0.5 && vKind < 1.5 ? boneC : grey;
        if (vAct > 0.5) {
          vec3 a = vFib; float la = length(a); float f = la > 0.1 ? fibre(vRest, a / la) : 0.5;
          base = (vAct > 1.5 ? red : tan) * (0.72 + 0.5 * f);
          base = mix(base, cream, smoothstep(0.15, 0.9, vTen));
        } else if (vKind < 0.5) { base = mix(base, base * 1.12, smoothstep(0.3, 0.9, vTen)); }
        diffuseColor.rgb = base;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = vAct > 0.5 ? 0.42 : 0.9;`);
    };
    return m;
  }
  function cssColor(name, fb) { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v && !v.startsWith('light-dark') ? v : fb; }
  function isDark() { const t = document.documentElement.dataset.theme; if (t) return t === 'dark'; return matchMedia('(prefers-color-scheme: dark)').matches; }

  function mount(host, vid, opts = {}) {
    const state = { vid, playing: true, speed: 1, t0: performance.now(), phase: 0, last: performance.now(), dead: false };
    const api = {
      set(v) { state.vid = v; state.fa = null; state.fm = null; state.ha = null; buildProps(); if (body.pelvis) paint(); paintModel(); if (MD) { poseModel(1); poseModel(0); } },
      play(p) { state.playing = p; },
      speed(s) { state.speed = s; },
      view(name) { api._view = name; setView(name); },
      dispose() { state.dead = true; },
      hasModel() { return !!MD; },
      setK(k) { state.playing = false; state.phase = k / 2; },
      seek(ph) { state.phase = ((ph % 1) + 1) % 1; },
      getPhase() { return state.phase; },
      isPlaying() { return state.playing; },
      onTick: null,
      inspect(k) { if (MD) poseModel(k); else poseBody(k); const o = { fwd: api._fwd.toArray(), lat: LATERAL.has(state.vid), pron: api._pron, fmode: api._fmode }; for (const key in api._joints) o[key] = api._joints[key].toArray(); return o; },
      muscles() { return musclesFor(state.vid); },
      _cam() { return { camera, controls, scene, renderer }; },
      _fcurl(v) { FCURL = v; },
      ready: null,
    };
    let renderer, scene, camera, controls, body = {}, propsGroup, ro, mats, _m, Z, MD = null; const parts = [];
    api.ready = loadThree().then(init).catch(() => { host.innerHTML = window.Art ? Art.svg(vid, 1) : ''; host.classList.add('no3d'); });
    return api;

    function init() {
      UP = UP || new THREE.Vector3(0, 1, 0); _m = new THREE.Matrix4(); Z = new THREE.Vector3(0, 0, 1);
      const dark = true; // dark studio backdrop (matches the anatomy references)
      const TH = !!opts.thumb; // picture mode (used to pre-render the list pictures): transparent background, no floor grid
      const Q = q3d(), weak = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
      state.low = !TH && (Q === 'low' || (Q === 'auto' && weak));
      try { renderer = new THREE.WebGLRenderer({ antialias: !state.low, alpha: TH, preserveDrawingBuffer: TH, powerPreference: state.low ? 'low-power' : 'default' }); } catch (e) { throw e; }
      renderer.setClearColor(0x17191d, TH ? 0 : 1);
      renderer.setPixelRatio(state.low ? 1 : Math.min(Q === 'high' ? 2 : 1.75, window.devicePixelRatio || 1));
      renderer.shadowMap.enabled = !state.low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      host.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
      controls.minDistance = 3; controls.maxDistance = 12; controls.maxPolarAngle = Math.PI * 0.53;
      scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1c20, 0.55));
      const sun = new THREE.DirectionalLight(0xfff4e8, 1.15); const rim = new THREE.DirectionalLight(0xbcd2ff, 0.7); rim.position.set(-3, 3.5, -4); scene.add(rim);
      const fill = new THREE.DirectionalLight(0xffffff, 0.3); fill.position.set(3, 1, -2); scene.add(fill);
      sun.position.set(2.5, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
      scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), TH ? new THREE.ShadowMaterial({ opacity: 0.45 }) : new THREE.MeshStandardMaterial({ color: 0x040405, roughness: 1 }));
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      if (!TH) { const grid = new THREE.PolarGridHelper(3.4, 8, 6, 48, 0x34383f, 0x2c3036); grid.position.y = 0.002; scene.add(grid); }
      const accent = new THREE.Color(cssColor('--accent', '#ff5a36'));
      mats = {
        skin: new THREE.MeshStandardMaterial({ color: dark ? 0xa4a8ae : 0x9b9ea3, roughness: .7, metalness: 0 }),
        muscle: new THREE.MeshStandardMaterial({ color: dark ? 0x979ba2 : 0x8d9096, roughness: .6, metalness: 0 }),
        hot: new THREE.MeshStandardMaterial({ color: 0xd33a2c, roughness: .45, emissive: 0x3a0804 }),
        warm: new THREE.MeshStandardMaterial({ color: 0xf2925a, roughness: .5, emissive: 0x2a1004 }),
        prop: new THREE.MeshStandardMaterial({ color: dark ? 0x6b737f : 0x8a9099, roughness: .45, metalness: .35 }),
        wood: new THREE.MeshStandardMaterial({ color: dark ? 0x7a6450 : 0xb89272, roughness: .8 }),
        wt: new THREE.MeshStandardMaterial({ color: dark ? 0x3a3f47 : 0x2e3238, roughness: .4, metalness: .5 }),
        band: new THREE.MeshStandardMaterial({ color: 0x2bb673, roughness: .55, emissive: 0x062a16 }),
        wall: new THREE.MeshStandardMaterial({ color: dark ? 0x5a616c : 0xc9c1b2, roughness: 1, transparent: true, opacity: .62, depthWrite: false }),
        towel: new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: .95 }),
      };
      propsGroup = new THREE.Group(); scene.add(propsGroup); buildProps();
      if (!TH && !MODEL_DONE) { const bar = document.createElement('div'); bar.className = 'm3load'; bar.innerHTML = '<span>Loading 3D body…</span><i><b></b></i>'; host.appendChild(bar);
        const upd = () => { const b = bar.querySelector('b'); if (b) b.style.width = Math.round(LOADP * 100) + '%'; }; upd(); window.addEventListener('m3dprog', upd);
        api._unbar = () => { window.removeEventListener('m3dprog', upd); bar.remove(); }; }
      loadModel().then(m => { MODEL_DONE = true; api._unbar && api._unbar(); buildModel(m); }).catch(() => { api._unbar && api._unbar(); buildBody(); });
      setView(opts.view || 'focus');
      ro = new ResizeObserver(resize); ro.observe(host); resize();
      requestAnimationFrame(loop);
    }
    function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function setView(name) {
      if (!camera) return;
      const tgt = centerOf();
      const d = 6.4, el = 0.28;
      const dir = { side: [0, el, 1], front: [1, el, 0], three: [0.75, 0.42, 0.85], top: [0.3, 1.6, 0.6], back: [-0.75, 0.42, 0.85] }[name];
      const v = (dir ? new THREE.Vector3(...dir) : focusDir()).normalize().multiplyScalar(d);
      controls.target.copy(tgt); camera.position.copy(tgt).add(v); controls.update();
    }
    // Focus view: look at the side of the body where the main muscles are (front or back), 3/4 from the near side,
    // dropping low when that side faces the floor (e.g. the chest in push-ups)
    function focusDir() {
      const { j } = Art.pose(state.vid, 0.5);
      const t = Math.atan2(j.sh[1] - j.hip[1], j.sh[0] - j.hip[0]);
      const tdir = new THREE.Vector3(Math.cos(t), -Math.sin(t), 0);
      const f = new THREE.Vector3(j.front[0], -j.front[1], 0); f.addScaledVector(tdir, -f.dot(tdir)).normalize();
      const m = musclesFor(state.vid); const list = m.P.length ? m.P : m.S;
      const face = list.length && !FRONTM.has(list[0]) ? f.clone().negate() : f; // side of the first main muscle
      const v = face.clone().add(new THREE.Vector3(0, 0, 0.85));
      if (face.y < -0.5) { v.addScaledVector(new THREE.Vector3(tdir.x, 0, 0), 0.9); v.y = 0.04; } // muscles face the floor: look from low in front
      else v.y = Math.min(0.55, Math.max(0.2, v.y + 0.3));
      return v;
    }
    // ---- realistic model: skinned mesh driven by our 2D poses ----
    function buildModel(M) {
      if (state.dead) return;
      const mat = anatomyMaterial(M.meta);
      const bones = M.meta.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
      const skel = new THREE.Skeleton(bones, M.meta.bones.map(b => M.restInv[b].clone()));
      const mesh = new THREE.SkinnedMesh(M.geo, mat); mesh.bind(skel, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
      MD = { mesh, bones, meta: M.meta, restM: M.restM, restInv: M.restInv, mat, rig: M.meta.rig, BI: Object.fromEntries(M.meta.bones.map((b, i) => [b, i])) };
      { // sample points of each foot (and hand) surface, to keep them on top of the floor and bars
        const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, pts = {};
        for (const bn of ['ftN', 'ftF', 'haN', 'haF', 'head', 'fgN', 'fgF', 'fpN', 'fpF']) pts[bn] = [];
        for (let i = 0; i < pos.count; i++) { const bn = M.meta.bones[si.getX(i)]; if (pts[bn] && sw.getX(i) > 0.6) pts[bn].push(new THREE.Vector3().fromBufferAttribute(pos, i)); }
        for (const bn in pts) { const a = pts[bn], step = Math.max(1, Math.floor(a.length / 260)); pts[bn] = a.filter((_, i) => i % step === 0); }
        MD.pts = pts;
      }
      paintModel(); buildProps();
    }
    // each muscle that crosses a joint: compare the distance between its two attachments with its resting length
    function updateBulge() {
      const ms = MD.meta.muscles; if (!ms) return;
      const _ma = new THREE.Matrix4(), _mb = new THREE.Matrix4(), _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
      const u = MD.mat.userData.uBulge.value, names = MD.meta.bones;
      ms.forEach((m, i) => {
        _ma.multiplyMatrices(MD.bones[m.a].matrixWorld, MD.restInv[names[m.a]]); _mb.multiplyMatrices(MD.bones[m.b].matrixWorld, MD.restInv[names[m.b]]);
        _pa.fromArray(m.pa).applyMatrix4(_ma); _pb.fromArray(m.pb).applyMatrix4(_mb);
        const r = Math.sqrt(m.L0 / Math.max(0.05, _pa.distanceTo(_pb))) - 1; // keep volume: shorter -> thicker
        const amp = m.thick * Math.max(-0.35, Math.min(0.6, r * 1.3));
        u[i >> 2].setComponent(i & 3, amp);
      });
    }
    function paintModel() {
      if (!MD) return;
      const m = musclesFor(state.vid), arr = MD.mat.userData.uState.value, bad = /^mk-/.test(state.vid);
      MD.meta.groups.forEach((g, i) => { arr[i] = bad ? (['none', 'bone', 'skin'].includes(g) ? 0 : 2) : m.P.includes(g) ? 2 : m.S.includes(g) ? 1 : 0; }); // a mistake demo shows the whole body in red
    }
    function anchorHand(h, pr, sgz, shY) {
      const W = (x, y) => new THREE.Vector3((x - 100) * S, y, sgz);
      const K = (v, kind) => { v.kind = kind; return v; };
      if (h[1] >= 146.5) return K(W(h[0], 0.035), 'flat');
      const BC = (v, y) => { v.bc = W(h[0], y); return v; }; // the bar's centre line, where the fingers wrap
      if (pr.bar && Math.abs(h[1] - pr.bar[2]) < 4) { const y = (FLOOR - pr.bar[2]) * S + (state.barDY || 0); const v = BC(K(W(h[0], y), 'bar'), y); v.r = 0.035; return v; }
      // gripping a rail or parallette: the wrist sits just above and inside the bar, which lies in the palm
      if (pr.rail && Math.abs(h[1] - pr.rail[2]) < 4 && h[0] >= pr.rail[0] - 4 && h[0] <= pr.rail[1] + 4) { const u = Math.min(1, Math.max(0, (shY - h[1] + 2) / 10)), pull = u * u * (3 - 2 * u); const v = BC(K(W(h[0], (FLOOR - pr.rail[2]) * S + 0.045 - 0.105 * pull), 'grip'), (FLOOR - pr.rail[2]) * S); v.r = 0.03; return v; } // pulling: wrist eases below the rail
      if (pr.par && Math.abs(h[1] - pr.par[1]) < 4) { const v = BC(K(W(h[0], (FLOOR - pr.par[1]) * S + 0.045), 'grip'), (FLOOR - pr.par[1]) * S); v.r = 0.025; return v; }
      if (pr.chair && Math.abs(h[1] - pr.chair[2]) < 4 && h[0] >= pr.chair[0] - 4 && h[0] <= pr.chair[1] + 4) return K(W(h[0], (FLOOR - pr.chair[2]) * S + 0.03), 'flat');
      if (pr.chairs && Math.abs(h[1] - pr.chairs[2]) < 4 && h[0] >= pr.chairs[0] - 4 && h[0] <= pr.chairs[1] + 4) return K(W(h[0], (FLOOR - pr.chairs[2]) * S + 0.03), 'flat');
      return null;
    }
    function anchorFoot(f, pr, sgz, ankleH) {
      if (f[1] >= 148) { const v = new THREE.Vector3((f[0] - 100) * S, ankleH, sgz); v.base = 0; return v; }
      if (pr.chair && Math.abs(f[1] - pr.chair[2]) < 6 && f[0] >= pr.chair[0] - 6 && f[0] <= pr.chair[1] + 6) { const top = (FLOOR - pr.chair[2]) * S; const v = new THREE.Vector3((f[0] - 100) * S, top + ankleH * 0.7, sgz); v.base = top; v.chair = true; return v; }
      return null;
    }
    // distance from the wrist to the point the arm's reach is measured to (part-way into the palm)
    function GW() { if (state.gw == null) state.gw = MD.rig.fa - new THREE.Vector3().setFromMatrixPosition(MD.restM.haN).distanceTo(new THREE.Vector3().setFromMatrixPosition(MD.restM.faN)); return state.gw; }
    function poseModel(k) {
      const { j, pr } = Art.pose(state.vid, k); const R = MD.rig, J = {};
      const LAT = LATERAL.has(state.vid), PUSH = PUSHERS.has(state.vid), SQ = SQUATS.has(state.vid);
      const tdir = new THREE.Vector3().subVectors(V(j.sh, 0), V(j.hip, 0)).normalize();
      const fwd = new THREE.Vector3(j.front[0], -j.front[1], 0); fwd.addScaledVector(tdir, -fwd.dot(tdir)).normalize(); api._fwd = fwd.clone();
      const hipW = V(j.hip, 0);
      const tight = pr.wt === 'kbhand';
      let grip = LAT ? 0.4 : tight ? 0.08 : pr.bar ? 0.3 : pr.rail || pr.par ? RAILW : PUSH ? 0.3 : pr.wt === 'hand' ? R.shoulderHalf + 0.1 : R.shoulderHalf; // dumbbells held clear of the thighs
      if (state.vid === 'wu-jacks') grip = R.shoulderHalf + 0.9 * Math.sin(Math.PI * k);
      const fzs = state.vid === 'wu-jacks' ? R.hipHalf + 0.3 * k : SQ ? 0.2 : R.hipHalf;
      const armS = (R.ua + R.fa) / 1.0, legS = (R.th + R.sh) / 1.2;
      const sides = [['N', 1, j.hand, j.foot, j.el, j.ep], ['F', -1, j.hand2, j.foot2, j.el2, j.ep]];
      const torsoAt = (h) => basisM(fwd, tdir, h);
      const T = (Mt, p) => new THREE.Vector3(...p).applyMatrix4(MD.restInv.torso).applyMatrix4(Mt);
      let Mt = torsoAt(hipW);
      const sideW = (spec, s, d) => spec ? (q => q[0] + (q[1] - q[0]) * k)(spec[s === 'N' || s === 'n' ? 0 : 1]) : d;
      const solve = (Mt) => {
        const out = {};
        const zw = new THREE.Vector3(0, 0, 1).transformDirection(Mt).z >= 0 ? 1 : -1;
        for (const [s, sg0, ha, ft] of sides) {
          const sg = sg0 * zw;
          const S0 = T(Mt, R.joints[s === 'N' ? 'shoulderR' : 'shoulderL']), H0 = T(Mt, R.joints[s === 'N' ? 'hipR' : 'hipL']);
          const gS = sideW(pr.gw, s, grip), fS = sideW(pr.fz, s, fzs);
          let aH = anchorHand(ha, pr, sg * gS, j.sh[1]);
          if (!aH) { // same for a hand that holds a bar or rests on a support at either end of the move
            if (!state.ha) state.ha = {};
            if (!(s in state.ha)) { state.ha[s] = null; for (const kk of [0, 1]) { const jj = Art.pose(state.vid, kk).j, h2 = s === 'N' ? jj.hand : jj.hand2; const a2 = anchorHand(h2, pr, 0, jj.sh[1]); if (a2) state.ha[s] = a2; } }
            const c = state.ha[s]; if (c) { aH = new THREE.Vector3((ha[0] - 100) * S, c.y, sg * gS); aH.kind = c.kind; aH.r = c.r; if (c.bc) aH.bc = new THREE.Vector3(aH.x, c.bc.y, 0); }
          }
          if (aH && aH.bc) aH.bc.z = aH.kind === 'grip' ? sg * RAILW : aH.z; // rails and parallettes sit at fixed width
          if (aH && aH.bc) { // aim the palm (not the bar's centre) so the body is placed for a real grip from the start
            const up = aH.bc.y > S0.y ? 1 : -1, inw = new THREE.Vector3(0, 0, -sg), outw = new THREE.Vector3(0, 0, sg), tb = new THREE.Vector3(0, up, 0);
            let hn_, hf_;
            if (aH.kind === 'grip') { hn_ = inw.clone().multiplyScalar(0.45).add(tb).normalize(); hf_ = tb.clone().multiplyScalar(2).addScaledVector(outw, 0.6).normalize(); hf_.addScaledVector(hn_, -hf_.dot(hn_)).normalize(); }
            else { hf_ = tb.clone(); hn_ = new THREE.Vector3(fwd.x, 0, fwd.z).normalize(); if (hn_.lengthSq() < 0.5) hn_.set(1, 0, 0); }
            const gf = gripFit(aH.r), p_ = aH.bc.clone().addScaledVector(hf_, -gf.o[1] + GW()).addScaledVector(hn_, -gf.o[0]); // the arm's end point sits a little past the wrist
            const bc_ = aH.bc, kd_ = aH.kind, r_ = aH.r; aH = p_; aH.bc = bc_; aH.kind = kd_; aH.r = r_;
          }
          let aF = anchorFoot(ft, pr, sg * fS, R.ankleH);
          if (!aF) { // a foot that is planted at either end of the move stays planted the whole way (no popping on and off the floor)
            if (!state.fa) state.fa = {};
            if (!(s in state.fa)) { state.fa[s] = null; for (const kk of [0, 1]) { const jj = Art.pose(state.vid, kk).j, f2 = s === 'N' ? jj.foot : jj.foot2; const a2 = anchorFoot(f2, pr, 0, R.ankleH); if (a2) state.fa[s] = a2; } }
            const c = state.fa[s]; if (c) { aF = new THREE.Vector3((ft[0] - 100) * S, c.y, sg * fS); aF.base = c.base; aF.chair = c.chair; }
          }
          const fH = S0.clone().add(new THREE.Vector3().subVectors(V(ha, 0), V(j.sh, 0)).multiplyScalar(armS)); fH.z = sg * gS;
          const fF = H0.clone().add(new THREE.Vector3().subVectors(V(ft, 0), V(j.hip, 0)).multiplyScalar(legS)); fF.z = sg * fS;
          out[s] = { sg, mesh: sg0, S0, H0, aH, aF, tH: aH || fH, tF: aF || fF, freeH: fH };
        }
        return out;
      };
      let L = solve(Mt);
      if (pr.bar && state.barDY == null && k === 0) { state.barDY = (L.N.freeH.y + L.F.freeH.y) / 2 - (FLOOR - pr.bar[2]) * S + (L.N.aF || L.F.aF ? 0 : 0.42); L = solve(Mt); } // free hangs: lift so the feet clear the floor
      const anyH = L.N.aH || L.F.aH, anyF = L.N.aF || L.F.aF;
      if (anyH && !anyF) {
        // hanging / supporting on the hands: move the body so the arms keep the pose's shape and the hands stay on the bar
        const d = new THREE.Vector3(); let c = 0;
        for (const s of ['N', 'F']) if (L[s].aH) { d.add(new THREE.Vector3().subVectors(L[s].aH, L[s].freeH)); c++; }
        d.multiplyScalar(1 / c); d.z = 0; Mt = torsoAt(hipW.clone().add(d)); L = solve(Mt);
      }
      const ikAll = () => {
        for (const s of ['N', 'F']) {
          const o = L[s], sg = o.sg;
          let pole = new THREE.Vector3(j.ep[0], -j.ep[1], 0);
          if (LAT) pole = tdir.clone().negate().add(new THREE.Vector3(0, 0, sg * 1.3));
          if (PUSH) pole = tdir.clone().negate().addScaledVector(fwd, -0.4).add(new THREE.Vector3(0, 0, sg * 0.5)); // push-ups and pikes: elbows back toward the hips/knees and a little out
          [o.E, o.Hd] = ik3(o.S0, o.tH, R.ua, R.fa, pole, o.zb = PIKE.has(state.vid) ? sg * 0.35 : PUSH ? (o.aH && o.aH.kind === 'grip' ? sg * 0.3 : sg * 0.75) : 0); o.epole = pole.clone().normalize();
          // the knee points the way the front of the thigh faces: forward when the leg is under the body, down when it reaches back (rear leg on a chair), up when it is lifted
          const legD = new THREE.Vector3().subVectors(o.tF, o.H0).normalize(), hipAx = new THREE.Vector3().crossVectors(tdir.clone().negate(), fwd).normalize();
          o.kpole = new THREE.Vector3().crossVectors(hipAx, legD).normalize();
          [o.K, o.A] = ik3(o.H0, o.tF, R.th, R.sh, o.kpole, SQ ? sg * 0.35 : 0);
          if (o.aF && !o.fmode && state.fm && state.fm[s]) { o.fmode = state.fm[s]; if (o.fmode === 'ball') { o.aF.y = o.aF.base + 0.16; [o.K, o.A] = ik3(o.H0, o.tF, R.th, R.sh, o.kpole, SQ ? sg * 0.35 : 0); } }
          if (o.aF && !o.fmode) {
            // how the foot meets its support: flat sole, heel (face-up), ball of the foot with toes tucked, or top of the foot (rear foot on a chair)
            const sn = new THREE.Vector3().subVectors(o.A, o.K).normalize();
            const up = fwd.y > 0.3, prone = fwd.y < -0.3;
            const behind = new THREE.Vector3().subVectors(o.tF, o.H0).dot(fwd) < 0 && Math.abs(tdir.y) > 0.6 && tdir.y > 0;
            o.fmode = o.aF.chair ? (prone ? 'ball' : up ? 'heel' : behind ? 'top' : 'ball') : up ? 'heel' : (sn.y < -0.85 || (sn.y < -0.55 && fwd.y > -0.6)) ? 'flat' : 'ball';
            if (o.fmode === 'ball') { o.aF.y = o.aF.base + 0.16; [o.K, o.A] = ik3(o.H0, o.tF, R.th, R.sh, o.kpole, SQ ? sg * 0.35 : 0); }
          }
        }
      };
      if (anyH && anyF && PUSH) {
        // push-ups and pikes: put the shoulders where the pose puts them relative to the hands (so the elbows bend as drawn),
        // then let the feet slide along the floor to keep the legs' drawn shape
        const hands = new THREE.Vector3(); let c = 0;
        for (const s of ['N', 'F']) if (L[s].aH) { hands.add(L[s].aH); c++; }
        hands.multiplyScalar(1 / c);
        const sT = hands.clone().add(new THREE.Vector3().subVectors(V(j.sh, 0), V(j.hand, 0)).multiplyScalar(armS / (50 * S) * 1.0));
        const sNow = L.N.S0.clone().add(L.F.S0).multiplyScalar(0.5);
        const dd = new THREE.Vector3().subVectors(sT, sNow); dd.z = 0;
        Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).add(dd)); L = solve(Mt);
        for (const s of ['N', 'F']) {
          const o = L[s]; if (!o.aF || o.aF.chair) continue;
          const ft = s === 'N' ? j.foot : (j.foot2 || j.foot);
          o.aF.x = o.H0.x + (ft[0] - j.hip[0]) * S * legS * 1.2 / 1.2;
        }
      }
      ikAll();
      { // a kneeling knee rests on the floor, never in it
        const lowK = Math.min(L.N.K.y, L.F.K.y);
        if (lowK < 0.07) { Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).add(new THREE.Vector3(0, 0.07 - lowK, 0))); L = solve(Mt); ikAll(); }
      }
      if (anyH && anyF) {
        // both hands and feet planted: if the hands fall short, shift the body toward them once
        const d = new THREE.Vector3(); let c = 0;
        for (const s of ['N', 'F']) if (L[s].aH) { d.add(new THREE.Vector3().subVectors(L[s].aH, L[s].Hd)); c++; }
        d.multiplyScalar(1 / c); d.z = 0;
        if (d.length() > 0.012) {
          Mt = torsoAt(hipW.clone().add(d)); L = solve(Mt); ikAll();
          const d2 = new THREE.Vector3(); let c2 = 0; // second pass: close any remaining gap so the hands really touch
          for (const s of ['N', 'F']) if (L[s].aH) { d2.add(new THREE.Vector3().subVectors(L[s].aH, L[s].Hd)); c2++; }
          d2.multiplyScalar(1 / c2); d2.z = 0; if (d2.length() > 0.006) { Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).add(d2)); L = solve(Mt); ikAll(); }
        }
      }
      if (anyH) {
        // never fold the elbows past ~45°: keep the shoulders at least 55% of the arm's reach from a planted hand
        const d = new THREE.Vector3(); let c = 0; const minD = ((j.up && fwd.y > 0.3) || PULLS.has(state.vid) ? 0.3 : 0.55) * (R.ua + R.fa); // rows fold the arm further (chest to the bar)
        for (const s of ['N', 'F']) { const o = L[s]; if (!o.aH) continue; const v = new THREE.Vector3().subVectors(o.S0, o.aH); const l = v.length(); if (l < minD) { d.add(v.normalize().multiplyScalar(minD - l)); c++; } }
        if (c) { d.multiplyScalar(1 / c); d.z = 0; Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).add(d)); L = solve(Mt); ikAll(); }
      }
      // gripping: aim each arm so the bar ends up inside the closed hand, using the hand's real angle on the bar
      const wantFor = (o) => {
        const fa_ = new THREE.Vector3().subVectors(o.Hd, o.E).normalize(), sg = o.sg; let hn_, hf_;
        if (o.aH.kind === 'bar') { hf_ = fa_.clone(); hf_.z = 0; hf_.normalize(); hn_ = fwd.clone().sub(tdir); hn_.z = 0; hn_.addScaledVector(hf_, -hn_.dot(hf_)).normalize(); }
        else { const toBar = new THREE.Vector3(0, o.aH.bc.y > o.S0.y ? 1 : -1, 0); hn_ = new THREE.Vector3(0, 0, -sg).multiplyScalar(0.45).add(toBar).normalize(); hf_ = fa_.clone().add(toBar).addScaledVector(new THREE.Vector3(0, 0, sg), 0.6); if (toBar.y > 0) hf_.x = 0; hf_.normalize(); hf_.addScaledVector(hn_, -hf_.dot(hn_)).normalize(); }
        const gf = gripFit(o.aH.r); return o.aH.bc.clone().addScaledVector(hf_, -gf.o[1]).addScaledVector(hn_, -gf.o[0]).addScaledVector(fa_, GW());
      };
      const regrip = () => { for (const s of ['N', 'F']) { const o = L[s]; if (!o.aH || !o.aH.bc) continue; const w = wantFor(o), a = o.aH; a.copy(w); o.tH = a; } };
      state.gripFix = null;
      if (anyH && (L.N.aH && L.N.aH.bc || L.F.aH && L.F.aH.bc)) {
        const solve0 = solve; let g0 = null;
        for (let r = 0; r < 3; r++) { regrip(); g0 = ['N', 'F'].map(s => L[s].aH && L[s].aH.clone()); for (const s of ['N', 'F']) { const o = L[s]; if (o.aH) [o.E, o.Hd] = ik3(o.S0, o.tH, R.ua, R.fa, o.epole, o.zb || 0); } }
        // keep these grip points when the body is solved again below
        state.gripFix = g0;
      }
      if (anyH && state.gripFix) {
        // hanging, supported, or holding a bar with the feet down: if the arms fall short of the grip, move the whole body to it
        for (let it = 0; it < (anyF ? 4 : 8); it++) {
          const d = new THREE.Vector3(); let c = 0;
          for (const s of ['N', 'F']) if (L[s].aH) { d.add(new THREE.Vector3().subVectors(L[s].aH, L[s].Hd)); c++; }
          d.multiplyScalar(1.4 / c); d.z = 0; if (d.length() < 0.005) break;
          Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).add(d)); L = solve(Mt); ikAll(); regrip(); for (const s of ['N', 'F']) { const o = L[s]; if (o.aH) [o.E, o.Hd] = ik3(o.S0, o.tH, R.ua, R.fa, o.epole, o.zb || 0); }
        }
      }
      api._dbg2 = () => ['N', 'F'].map(s => ({ any: [!!anyH, !!anyF], tH: L[s].tH.toArray().map(x => +x.toFixed(3)), aH: L[s].aH && L[s].aH.toArray().map(x => +x.toFixed(3)), Hd: L[s].Hd.toArray().map(x => +x.toFixed(3)), bc: L[s].aH && L[s].aH.bc && L[s].aH.bc.toArray().map(x => +x.toFixed(3)), S0: L[s].S0.toArray().map(x => +x.toFixed(3)) }));
      // ---- bone matrices
      // ---- head and neck: how the head is carried for each move (the neck muscles bend smoothly between torso and head)
      const headM = (Mt_) => {
        let a = 0; // + tips the head back (look up), - tucks the chin
        const lean = Math.acos(Math.max(-1, Math.min(1, tdir.y)));
        if (state.vid === 'or-chin') a = -0.28 * Math.min(1, Math.max(0, k)); // chin tuck: head glides back, chin drops
        else if (PULLS.has(state.vid)) a = 0.24 * Math.min(1, Math.max(0, k)); // eyes up to the bar as the chin rises over it
        else if (DIPS.has(state.vid)) a = -0.12; // slight chin tuck, eyes forward-down
        else if (PUSHERS.has(state.vid) || fwd.y > 0.3) a = 0; // push-ups, pikes, rows: head in line with the spine
        else if (tdir.y > 0.2 && fwd.y < 0) a = Math.min(0.55, lean * 0.55); // leaning forward (squats, hinges): eyes ahead, not at the floor
        const hdir = tdir.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, -Math.sin(a)).normalize();
        const hf = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(tdir, Math.sin(a)).normalize();
        return basisM(hf, hdir, T(Mt_, R.joints.neck));
      };
      if (pr.bar && anyH && MD.pts) {
        // the head never goes through the bar: the body hangs a little behind it so the face passes in front of the bar
        for (let it = 0; it < 4; it++) {
          let bx = 0, by = 0, c = 0; for (const s of ['N', 'F']) if (L[s].aH) { bx += L[s].aH.x; by += L[s].aH.y; c++; } bx /= c; by /= c;
          const Ms = headM(Mt).multiply(MD.restInv.head); let mn = 9;
          for (const p of MD.pts.head) { const q = p.clone().applyMatrix4(Ms); const dd = Math.hypot(q.x - bx, q.y - by); if (dd < mn) mn = dd; }
          const need = 0.07 - mn; if (need <= 0.003) break;
          const back = new THREE.Vector3(-fwd.x, 0, 0).normalize(); if (!isFinite(back.x) || back.lengthSq() < 0.5) break;
          Mt = torsoAt(new THREE.Vector3().setFromMatrixPosition(Mt).addScaledVector(back, need + 0.01)); L = solve(Mt); ikAll();
        }
      }
      const setB = (name, m) => { MD.bones[MD.BI[name]].matrixWorld.copy(m); };
      const child = (Mparent, parent, name) => Mparent.clone().multiply(MD.restInv[parent]).multiply(MD.restM[name]);
      setB('torso', Mt);
      setB('head', headM(Mt));
      const out = {};
      for (const s of ['N', 'F']) {
        const o = L[s], sg = o.sg;
        let ua, fa, Mua, Mfa, Mha, hn, hf, kind;
        for (let pass = 0; pass < 4; pass++) {
        ua = new THREE.Vector3().subVectors(o.E, o.S0).normalize(); fa = new THREE.Vector3().subVectors(o.Hd, o.E).normalize();
        const tip = new THREE.Vector3().subVectors(o.E, o.S0.clone().add(o.Hd).multiplyScalar(.5)), sh2h = new THREE.Vector3().subVectors(o.Hd, o.S0).normalize();
        tip.addScaledVector(sh2h, -tip.dot(sh2h)); // how far the elbow sticks out of the shoulder-hand line
        const armFront = perp(tip.length() > 0.012 ? tip.clone().negate() : o.epole.clone().negate(), ua, fwd); // elbow crease, opposite the point of the elbow
        Mua = basisM(armFront, ua, o.S0);
        // ---- hand: palm direction (hn) and finger direction (hf) for each kind of grip
        const inward = new THREE.Vector3(0, 0, -sg), outward = new THREE.Vector3(0, 0, sg), DOWN = new THREE.Vector3(0, -1, 0);
        hf = fa.clone();
        kind = o.aH && o.aH.kind;
        if (kind === 'flat') {
          // palm flat on the floor or chair. Fingers point away from the feet (push-ups, pikes), toward the feet when the hands are behind the hips (bench dips), or where the chest faces (handstand)
          const footX = (L.N.tF.x + L.F.tF.x) / 2;
          const behind = new THREE.Vector3().subVectors(o.aH, o.H0).dot(fwd) < 0 && tdir.y > 0.6;
          const fx = behind ? Math.sign(fwd.x) : Math.abs(o.aH.x - footX) > 0.25 ? Math.sign(o.aH.x - footX) : Math.sign(fwd.x);
          hn = DOWN.clone(); hf = new THREE.Vector3(fx || 1, 0, 0);
        } else if (kind === 'grip') {
          // neutral grip on a rail or parallette: palm faces in and onto the bar, fingers wrap around its outer side, thumb forward
          const toBar = o.aH.y > o.S0.y ? new THREE.Vector3(0, 1, 0) : DOWN.clone(); // pulling: bar above the hand; pushing: bar under the palm
          hn = inward.clone().multiplyScalar(0.45).add(toBar).normalize(); hf = fa.clone().add(toBar).addScaledVector(outward, 0.6); if (toBar.y > 0) hf.x = 0; hf.normalize(); // no tilt along the rail, so it lies straight across the palm
        } else if (kind === 'bar') {
          hf = fa.clone(); hf.z = 0; hf.normalize(); // the bar runs straight across the palm: the wrist takes up the angle of a wide grip
          hn = fwd.clone().sub(tdir); hn.z = 0; hn.addScaledVector(hf, -hn.dot(hf)).normalize(); // overhand: palms face away from you
        } else if (state.vid === 'db-press') hn = perp(fwd, fa, fwd);
        else if (pr.wt === 'kbhand') hn = perp(fwd.clone().negate(), fa, fwd); // both hands on one handle, palms toward the thighs
        else if (Math.abs(fa.y) < 0.6 && !pr.wt) hn = perp(DOWN, fa, fwd); // arms reaching forward or out: palms down
        else hn = perp(inward, fa, fwd); // hanging arms, held dumbbells: palms face in
        hf.addScaledVector(hn, -hf.dot(hn)).normalize();
        // forearm twist: share the turn between forearm and wrist so neither the wrist nor the elbow wrings
        const elAx = new THREE.Vector3().crossVectors(ua, armFront).normalize(); const fx0 = new THREE.Vector3().crossVectors(elAx, fa).normalize();
        // the forearm's thumb side follows the hand's thumb side (the wrist bends about that axis)
        const zh = new THREE.Vector3().crossVectors(hn, hf).normalize(); zh.addScaledVector(fa, -zh.dot(fa));
        const fx1 = zh.lengthSq() > 0.02 ? new THREE.Vector3().crossVectors(fa, zh).normalize() : perp(hn, fa, fwd);
        const ap = fa.clone().multiplyScalar(-o.mesh); // pronation turns the palm toward the midline
        const twist = (fx1) => { let t = Math.atan2(new THREE.Vector3().crossVectors(fx0, fx1).dot(ap), fx0.dot(fx1)); if (t < -1.75) t += Math.PI * 2; return t; };
        let tw = twist(fx1);
        if (!kind && tw > 3.4) { hn.negate(); fx1.negate(); tw = twist(fx1); } // free hand: turn the palm the easy way
        o.pron = tw;
        const fxT = fx0.clone().applyAxisAngle(ap, Math.max(-1.05, Math.min(2.1, tw * 0.6)));
        Mfa = basisM(fxT, fa, o.E);
        const wrist = new THREE.Vector3().setFromMatrixPosition(child(Mfa, 'fa' + s, 'ha' + s));
        Mha = basisM(hn, hf, wrist); o.hn = hn; o.hf = hf; o.fa = fa;
          // gripping: the bar lies across the base of the fingers on the palm side, not through the hand
          if (pass === 3 || !kind || kind === 'flat' || !o.aH.bc) break;
          // measure where the bar actually sits in this hand, and move the hand by the miss (not along the bar)
          const gf = gripFit(o.aH.r), cur = wrist.clone().addScaledVector(hn, gf.o[0]).addScaledVector(hf, gf.o[1]);
          const miss = new THREE.Vector3().subVectors(o.aH.bc, cur), bax = kind === 'bar' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
          miss.addScaledVector(bax, -miss.dot(bax)); if (miss.length() < 0.003) break;
          const tgt = o.Hd.clone().add(miss); tgt.kind = kind; tgt.bc = o.aH.bc; tgt.r = o.aH.r; o.aH = tgt; o.tH = tgt;
          [o.E, o.Hd] = ik3(o.S0, o.tH, R.ua, R.fa, o.epole, o.zb || 0);
        }
        setB('ua' + s, Mua); setB('fa' + s, Mfa); setB('ha' + s, Mha);
        { // fingers: wrap around a bar, rest flat on the floor, curl round a weight, relax otherwise
          const kd = o.aH && o.aH.kind, gf = (kd === 'bar' || kd === 'grip') && gripFit(o.aH.r); let c1 = gf ? gf.c[0] : kd === 'flat' ? 0.08 : pr.wt ? 1.25 : 0.35, c2 = gf ? gf.c[1] : kd === 'flat' ? 0.05 : pr.wt ? 1.35 : 0.45;
          if (window.__curl) [c1, c2] = window.__curl;
          const Mfg = Mha.clone().multiply(MD.restInv['ha' + s]).multiply(MD.restM['fg' + s]).multiply(new THREE.Matrix4().makeRotationZ(-FCURL * c1));
          const Mfp = Mfg.clone().multiply(MD.restInv['fg' + s]).multiply(MD.restM['fp' + s]).multiply(new THREE.Matrix4().makeRotationZ(-FCURL * c2));
          if (MD.BI['fg' + s] != null) { setB('fg' + s, Mfg); setB('fp' + s, Mfp); }
          if (MD.BI['tb' + s] != null) { let ct = kd === 'bar' || kd === 'grip' ? 0.95 : kd === 'flat' ? 0 : pr.wt ? 0.8 : 0.2, tz = ct * 0.5; if (gf && gf.t) [ct, tz] = gf.t; if (window.__thumb) [ct, tz] = window.__thumb;
            setB('tb' + s, Mha.clone().multiply(MD.restInv['ha' + s]).multiply(MD.restM['tb' + s]).multiply(new THREE.Matrix4().makeRotationY((s === 'N' ? -1 : 1) * FCURL * ct)).multiply(new THREE.Matrix4().makeRotationZ(-FCURL * tz))); }
        }
        let th, sn, shinFront, Mth, Msh, Mft;
        for (let pass = 0; pass < 5; pass++) {
        th = new THREE.Vector3().subVectors(o.K, o.H0).normalize(); sn = new THREE.Vector3().subVectors(o.A, o.K).normalize();
        const kt = new THREE.Vector3().subVectors(o.K, o.H0.clone().add(o.A).multiplyScalar(.5)), h2a = new THREE.Vector3().subVectors(o.A, o.H0).normalize();
        kt.addScaledVector(h2a, -kt.dot(h2a)); if (kt.length() < 0.012) kt.set(0, 0, 0);
        const legFront = perp(kt.lengthSq() > 4e-4 ? kt : o.kpole, th, o.kpole), knAx = new THREE.Vector3().crossVectors(th, legFront).normalize(); shinFront = new THREE.Vector3().crossVectors(knAx, sn).normalize();
        Mth = basisM(legFront, th, o.H0); Msh = basisM(shinFront, sn, o.K);
        Mft = child(Msh, 'sh' + s, 'ft' + s);
        if (o.fmode === 'flat') {
          // standing: sole flat, toes forward, heel behind
          let tx = new THREE.Vector3(shinFront.x, 0, 0); if (tx.lengthSq() < 0.04) tx.set(Math.sign(fwd.x) || 1, 0, 0); tx.normalize(); // toes where the shin faces
          if (tx.dot(sn) > 0.5) { // leg reaching forward: rock back onto the heel rather than over-pointing the ankle
            tx = sn.clone().multiplyScalar(0.5).addScaledVector(perp(tx, sn, fwd), 0.866).normalize();
            Mft = basisM(tx, perp(new THREE.Vector3(0, -1, 0), tx, fwd), o.A);
          } else Mft = basisM(tx, new THREE.Vector3(0, -1, 0), o.A);
        } else if (o.fmode === 'top') {
          // rear foot laces-down on the chair: ankle pointed, toes behind, sole up
          let tx = new THREE.Vector3(Math.sign(o.A.x - o.K.x) || -1, -0.15, 0).normalize();
          if (tx.dot(sn) > Math.cos(0.7)) tx = sn.clone().multiplyScalar(Math.cos(0.7)).addScaledVector(perp(new THREE.Vector3(0, -1, 0), sn, fwd), Math.sin(0.7)).normalize(); // ankle can point only so far
          Mft = basisM(tx, new THREE.Vector3(0, 1, 0).addScaledVector(tx, -new THREE.Vector3(0, 1, 0).dot(tx)).normalize(), o.A);
        }
          // the lowest point of a planted foot sits exactly on its support (no toes or heel in the floor, no hovering)
          if (o.aF && o.aF.chair && pr.chair && pass < 4) { // foot on a chair: the ankle sits just past the seat edge so the shin clears the seat
            const ex = [(pr.chair[0] - 100) * S, (pr.chair[1] - 100) * S], top = o.aF.base;
            const edge = Math.abs(o.K.x - ex[0]) < Math.abs(o.K.x - ex[1]) ? ex[0] : ex[1], side = Math.sign(o.K.x - edge) || 1;
            if (o.K.y < top + 0.12 && (o.aF.x - edge) * side < 0.04) { o.aF.x = edge + side * 0.045; [o.K, o.A] = ik3(o.H0, o.tF, R.th, R.sh, o.kpole, SQ ? sg * 0.35 : 0); continue; }
          }
          if (!MD.pts || pass === 4) break;
          const Mskin = Mft.clone().multiply(MD.restInv['ft' + s]); let mn = 9;
          for (const p of MD.pts['ft' + s]) { const y = p.clone().applyMatrix4(Mskin).y; if (y < mn) mn = y; }
          if (o.aF) {
            const dy = (o.aF.base || 0) + 0.004 - mn; if (Math.abs(dy) < 0.003) break;
            // slide the foot along its support so the leg keeps the length it had (no knee popping in and out)
            const d0 = o.aF.distanceTo(o.H0), sx = Math.sign(o.aF.x - o.H0.x) || 1;
            o.aF.y += dy;
            const rem = d0 * d0 - (o.aF.y - o.H0.y) ** 2 - (o.aF.z - o.H0.z) ** 2; { const f_ = Math.min(1, Math.max(0, (Math.abs(o.aF.x - o.H0.x) / d0 - 0.5) / 0.3)); if (rem > 0) o.aF.x += (o.H0.x + sx * Math.sqrt(rem) - o.aF.x) * f_ * f_ * (3 - 2 * f_); } // mostly for legs stretched out behind (planks)
          } else { // a free foot (hanging) never dips into the floor: the knee bends a little more instead
            const dy = 0.01 - mn; if (dy <= 0) break;
            o.tF = o.tF.clone(); o.tF.y += dy;
          }
          [o.K, o.A] = ik3(o.H0, o.tF, R.th, R.sh, o.kpole, SQ ? sg * 0.35 : 0);
        }
        setB('th' + s, Mth); setB('sh' + s, Msh);
        setB('ft' + s, Mft);
        o.toe = new THREE.Vector3(1, 0, 0).transformDirection(Mft); o.sn = sn.clone();
        J[s] = { hand: o.Hd };
        Object.assign(out, { [(s === 'N' ? 'n' : 'f') + 'toe']: o.toe, [(s === 'N' ? 'n' : 'f') + 'hn']: o.hn, [(s === 'N' ? 'n' : 'f') + 'hf']: o.hf, [(s === 'N' ? 'n' : 'f') + 'sh']: o.S0, [(s === 'N' ? 'n' : 'f') + 'hp']: o.H0, [(s === 'N' ? 'n' : 'f') + 'el']: o.E, [(s === 'N' ? 'n' : 'f') + 'ha']: o.Hd, [(s === 'N' ? 'n' : 'f') + 'kn']: o.K, [(s === 'N' ? 'n' : 'f') + 'ft']: o.A });
      }
      updateBulge();
      if (!state.fm && k === 1) state.fm = { N: L.N.fmode, F: L.F.fmode }; // keep each foot's contact the same through the rep
      api._joints = out; api._bc = ['N', 'F'].map(q => L[q].aH && L[q].aH.bc ? { kind: L[q].aH.kind, c: L[q].aH.bc.toArray() } : null); api._pron = [L.N.pron, L.F.pron]; api._fmode = [L.N.fmode || '', L.F.fmode || ''];  api._dbg = [L.N.dbg, L.F.dbg];
      if (propsGroup && propsGroup.userData.wt) {
        const W = propsGroup.userData.wt;
        if (W.kind === 'kb') W.m.position.copy(J.N.hand).add(new THREE.Vector3(0, -0.2, 0));
        if (W.kind === 'feet') W.m.position.copy(out.nft.clone().add(out.fft).multiplyScalar(.5)).add(new THREE.Vector3(0, -0.05, 0));
        if (W.kind === 'hand') { // the handle lies across the palm, plates either side of the fist
          const place = (m, o) => { const ax = new THREE.Vector3().crossVectors(o.hn, o.hf).normalize(); m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ax); m.position.copy(o.Hd).addScaledVector(o.hn, 0.03).addScaledVector(o.hf, 0.03); };
          place(W.m, L.N); if (W.m2) place(W.m2, L.F);
        }
      }
      bandSync(n => ({ hand: J.N.hand, hand2: J.F.hand, foot: out.nft, foot2: out.fft })[n]);
    }
    function centerOf() {
      const { j } = Art.pose(state.vid, 0.5); const pts = ['hip', 'sh', 'head', 'el', 'hand', 'el2', 'hand2', 'kn', 'foot', 'kn2', 'foot2'].map(k => j[k]).filter(Boolean); // joints only (not the direction vectors)
      const ys = pts.map(p => p[1]), xs = pts.map(p => p[0]);
      return V([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 + 6], 0);
    }

    // ---- anatomy body ----
    // Every part is a unit sphere/cylinder scaled into an ellipsoid and placed in a local frame:
    // torso frame (x = front, y = up the spine) or limb frame (x = front of the limb, y = along the bone).
    function ell(group, segs = 20) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, segs, Math.round(segs * 0.7)), mats.skin); m.castShadow = true; m.userData.g = group; scene.add(m); parts.push(m); return m; }
    function cyl(group) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), mats.skin); m.castShadow = true; m.userData.g = group; scene.add(m); parts.push(m); return m; }
    function setE(m, c, x, y, r) { const z = new THREE.Vector3().crossVectors(x, y).normalize(); _m.makeBasis(x, y, z); m.quaternion.setFromRotationMatrix(_m); m.position.copy(c); m.scale.set(r[0], r[1], r[2]); }
    function setC(m, a, b, r) { const d = new THREE.Vector3().subVectors(b, a), L = d.length() || 1e-3; m.position.copy(a).addScaledVector(d, .5); m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, d.normalize()); }
    function buildBody() {
      const T = body;
      T.pelvis = ell(); T.waist = ell(); T.ribs = ell(); T.abs = ell(); for (let i = 0; i < 6; i++) T['ab' + i] = ell('abs', 14); T.neck = cyl(); T.head = ell(); T.nose = ell(null, 10); T.brow = ell(null, 12); T.jaw = ell(null, 14);
      for (const s of ['n', 'f']) {
        Object.assign(T, {
          [s + 'pec']: ell('pecs'), [s + 'obl']: ell('abs'), [s + 'sdelt']: ell('sdelts'), [s + 'fore2']: ell('forearms'), [s + 'vl']: ell('quads'), [s + 'vm']: ell('quads'), [s + 'ham2']: ell('hamstrings'), [s + 'calf2']: ell('calves'), [s + 'tri2']: ell('triceps'), [s + 'lat']: ell('lats'), [s + 'trap']: ell('traps'), [s + 'rhomb']: ell('traps'), [s + 'low']: ell('lowback'), [s + 'glute']: ell('glutes'),
          [s + 'fdelt']: ell('fdelts'), [s + 'rdelt']: ell('rdelts'), [s + 'hum']: cyl(), [s + 'bi']: ell('biceps'), [s + 'tri']: ell('triceps'), [s + 'elb']: ell(null, 12),
          [s + 'fore']: ell('forearms'), [s + 'wrist']: cyl(), [s + 'hand']: ell(null, 12),
          [s + 'femur']: cyl(), [s + 'quad']: ell('quads'), [s + 'ham']: ell('hamstrings'), [s + 'knee']: ell(null, 14), [s + 'tib']: cyl(), [s + 'calf']: ell('calves'), [s + 'foot']: ell(null, 14),
        });
      }
      paint();
    }
    function paint() {
      const m = musclesFor(state.vid);
      for (const p of parts) { const g = p.userData.g; p.material = !g ? mats.skin : m.P.includes(g) ? mats.hot : m.S.includes(g) ? mats.warm : mats.muscle; }
    }
    function place(m, a, b) {
      const d = new THREE.Vector3().subVectors(b, a), L = d.length() || 1e-3;
      m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1);
      m.quaternion.setFromUnitVectors(UP, d.normalize());
    }
    function perp(v, axis, fb) { const p = v.clone().addScaledVector(axis, -v.dot(axis)); if (p.lengthSq() < 1e-5) { p.copy(fb).addScaledVector(axis, -fb.dot(axis)); } return p.normalize(); }
    function poseBody(k) {
      const { j, pr } = Art.pose(state.vid, k); const J = {}; const T = body;
      const tight = pr.wt === 'kbhand';
      const hz = tight ? 0.07 : pr.bar ? 0.3 : pr.rail || pr.par ? 0.25 : 0.24;
      const sh = V(j.sh, 0), hip = V(j.hip, 0), head = V(j.head, 0);
      const tdir = new THREE.Vector3().subVectors(sh, hip).normalize();
      const fwd = new THREE.Vector3(j.front[0], -j.front[1], 0); fwd.addScaledVector(tdir, -fwd.dot(tdir)).normalize(); api._fwd = fwd.clone();
      const at = (y, x, z) => hip.clone().addScaledVector(tdir, y).addScaledVector(fwd, x).addScaledVector(Z, z);
      // torso
      setE(T.pelvis, at(0.04, -0.01, 0), fwd, tdir, [0.165, 0.15, 0.225]);
      setE(T.waist, at(0.3, 0, 0), fwd, tdir, [0.15, 0.21, 0.195]);
      setE(T.ribs, at(0.6, -0.01, 0), fwd, tdir, [0.175, 0.26, 0.245]);
      setE(T.abs, at(0.32, 0.06, 0), fwd, tdir, [0.07, 0.2, 0.11]);
      for (let i = 0; i < 6; i++) setE(T['ab' + i], at(0.2 + Math.floor(i / 2) * 0.11, 0.105, (i % 2 ? 1 : -1) * 0.042), fwd, tdir, [0.034, 0.05, 0.038]);
      const hdir = new THREE.Vector3().subVectors(head, sh).normalize();
      setC(T.neck, sh.clone().addScaledVector(tdir, -0.02), head, 0.068);
      const hf = perp(fwd, hdir, fwd);
      setE(T.head, head.clone().addScaledVector(hdir, 0.03), hf, hdir, [0.13, 0.16, 0.115]);
      setE(T.jaw, head.clone().addScaledVector(hdir, -0.07).addScaledVector(hf, 0.05), hf, hdir, [0.08, 0.07, 0.085]);
      setE(T.nose, head.clone().addScaledVector(hdir, 0.0).addScaledVector(hf, 0.135), hf, hdir, [0.03, 0.045, 0.022]);
      setE(T.brow, head.clone().addScaledVector(hdir, 0.06).addScaledVector(hf, 0.1), hf, hdir, [0.04, 0.03, 0.1]);
      const LAT = LATERAL.has(state.vid), PUSH = PUSHERS.has(state.vid), SQ = SQUATS.has(state.vid);
      let grip = LAT ? 0.42 : PUSH && !pr.rail && !pr.par ? 0.3 : hz;
      if (state.vid === 'wu-jacks') grip = 0.25 + 0.9 * Math.sin(Math.PI * Math.min(1, k));
      const out = {};
      for (const [s, sg, ha, ft] of [['n', 1, j.hand, j.foot], ['f', -1, j.hand2, j.foot2]]) {
        // side muscles of the torso
        setE(T[s + 'pec'], at(0.66, 0.1, sg * 0.105), fwd, tdir, [0.075, 0.115, 0.13]);
        setE(T[s + 'lat'], at(0.52, -0.06, sg * 0.165), fwd, tdir, [0.085, 0.24, 0.095]);
        setE(T[s + 'trap'], at(0.86, -0.06, sg * 0.1), fwd, tdir, [0.07, 0.1, 0.15]);
        setE(T[s + 'rhomb'], at(0.66, -0.12, sg * 0.07), fwd, tdir, [0.06, 0.14, 0.08]);
        setE(T[s + 'low'], at(0.26, -0.11, sg * 0.05), fwd, tdir, [0.05, 0.18, 0.05]);
        setE(T[s + 'glute'], at(-0.01, -0.1, sg * 0.085), fwd, tdir, [0.115, 0.135, 0.11]);
        const S0 = V(j.sh, sg * 0.25), H0 = V(j.hip, sg * 0.11);
        setE(T[s + 'fdelt'], S0.clone().addScaledVector(fwd, 0.04).addScaledVector(Z, sg * 0.02), fwd, tdir, [0.085, 0.105, 0.09]);
        setE(T[s + 'rdelt'], S0.clone().addScaledVector(fwd, -0.04).addScaledVector(Z, sg * 0.02), fwd, tdir, [0.085, 0.105, 0.09]);
        setE(T[s + 'sdelt'], S0.clone().addScaledVector(Z, sg * 0.06).addScaledVector(tdir, -0.01), fwd, tdir, [0.07, 0.1, 0.06]);
        setE(T[s + 'obl'], at(0.3, 0.02, sg * 0.135), fwd, tdir, [0.065, 0.16, 0.05]);
        // arm (elbows point back toward the hips, or down & out when hanging/pressing)
        const fz = state.vid === 'wu-jacks' ? 0.12 + 0.32 * k : SQ ? 0.2 : 0.12;
        const Ht = V(ha, sg * (pr.gw ? (q => q[0] + (q[1] - q[0]) * k)(pr.gw[/^n/i.test(s) ? 0 : 1]) : grip)), Ft = V(ft, sg * (pr.fz ? (q => q[0] + (q[1] - q[0]) * k)(pr.fz[/^n/i.test(s) ? 0 : 1]) : fz));
        let pole = new THREE.Vector3(j.ep[0], -j.ep[1], 0);
        if (LAT) pole = tdir.clone().negate().add(new THREE.Vector3(0, 0, sg * 1.3));
        const [E, Hd] = ik3(S0, Ht, LEN.ua, LEN.fa, pole, PIKE.has(state.vid) ? sg * 0.35 : PUSH ? sg * 0.75 : 0);
        const [K, Fo] = ik3(H0, Ft, LEN.th, LEN.sh, fwd.clone(), SQ ? sg * 0.35 : 0); // knees bend toward the front
        const ua = new THREE.Vector3().subVectors(E, S0).normalize(), fa = new THREE.Vector3().subVectors(Hd, E).normalize();
        const elbTip = new THREE.Vector3().subVectors(E, S0.clone().add(Hd).multiplyScalar(.5));
        const armFront = perp(elbTip.lengthSq() > 4e-4 ? elbTip.clone().negate() : fwd, ua, fwd); // biceps side = inside of the bend
        setC(T[s + 'hum'], S0, E, 0.06);
        setE(T[s + 'bi'], S0.clone().lerp(E, 0.55).addScaledVector(armFront, 0.035), armFront, ua, [0.06, 0.15, 0.058]);
        const armSide = new THREE.Vector3().crossVectors(ua, armFront).normalize(); if (armSide.z * sg < 0) armSide.negate();
        setE(T[s + 'tri'], S0.clone().lerp(E, 0.45).addScaledVector(armFront, -0.04).addScaledVector(armSide, 0.018), armFront, ua, [0.05, 0.16, 0.05]);
        setE(T[s + 'tri2'], S0.clone().lerp(E, 0.55).addScaledVector(armFront, -0.04).addScaledVector(armSide, -0.02), armFront, ua, [0.045, 0.14, 0.045]);
        setE(T[s + 'elb'], E, armFront, ua, [0.058, 0.058, 0.058]);
        const foreFront = perp(armFront, fa, fwd);
        setE(T[s + 'fore'], E.clone().lerp(Hd, 0.3).addScaledVector(foreFront, 0.022), foreFront, fa, [0.05, 0.15, 0.055]);
        setE(T[s + 'fore2'], E.clone().lerp(Hd, 0.3).addScaledVector(foreFront, -0.022), foreFront, fa, [0.048, 0.14, 0.05]);
        setC(T[s + 'wrist'], E.clone().lerp(Hd, 0.45), Hd, 0.042);
        setE(T[s + 'hand'], Hd.clone().addScaledVector(fa, 0.04), foreFront, fa, [0.032, 0.075, 0.05]);
        // leg
        const th = new THREE.Vector3().subVectors(K, H0).normalize(), sn = new THREE.Vector3().subVectors(Fo, K).normalize();
        const kneeTip = new THREE.Vector3().subVectors(K, H0.clone().add(Fo).multiplyScalar(.5));
        const legFront = perp(kneeTip.lengthSq() > 4e-4 ? kneeTip : fwd, th, fwd); // quads/kneecap side
        setC(T[s + 'femur'], H0, K, 0.085);
        const legSide = new THREE.Vector3().crossVectors(th, legFront).normalize(); if (legSide.z * sg < 0) legSide.negate();
        setE(T[s + 'quad'], H0.clone().lerp(K, 0.45).addScaledVector(legFront, 0.05), legFront, th, [0.06, 0.25, 0.06]);
        setE(T[s + 'vl'], H0.clone().lerp(K, 0.5).addScaledVector(legFront, 0.02).addScaledVector(legSide, 0.045), legFront, th, [0.065, 0.23, 0.06]);
        setE(T[s + 'vm'], H0.clone().lerp(K, 0.75).addScaledVector(legFront, 0.03).addScaledVector(legSide, -0.045), legFront, th, [0.055, 0.11, 0.055]);
        setE(T[s + 'ham'], H0.clone().lerp(K, 0.45).addScaledVector(legFront, -0.045).addScaledVector(legSide, 0.03), legFront, th, [0.06, 0.23, 0.06]);
        setE(T[s + 'ham2'], H0.clone().lerp(K, 0.48).addScaledVector(legFront, -0.045).addScaledVector(legSide, -0.03), legFront, th, [0.058, 0.22, 0.058]);
        const shinFront = perp(legFront, sn, fwd);
        setE(T[s + 'knee'], K.clone().addScaledVector(shinFront.clone().add(legFront).normalize(), 0.015), legFront, th, [0.075, 0.078, 0.075]);
        setC(T[s + 'tib'], K, Fo, 0.055);
        const shinSide = new THREE.Vector3().crossVectors(sn, shinFront).normalize(); if (shinSide.z * sg < 0) shinSide.negate();
        setE(T[s + 'calf'], K.clone().lerp(Fo, 0.3).addScaledVector(shinFront, -0.04).addScaledVector(shinSide, 0.022), shinFront, sn, [0.05, 0.14, 0.048]);
        setE(T[s + 'calf2'], K.clone().lerp(Fo, 0.33).addScaledVector(shinFront, -0.04).addScaledVector(shinSide, -0.024), shinFront, sn, [0.052, 0.13, 0.05]);
        const toe = perp(fwd, sn, fwd);
        setE(T[s + 'foot'], Fo.clone().addScaledVector(toe, 0.07).addScaledVector(sn, 0.02), sn, toe, [0.045, 0.14, 0.06]);
        J[s] = { hand: Hd };
        Object.assign(out, { [s + 'sh']: S0, [s + 'hp']: H0, [s + 'el']: E, [s + 'ha']: Hd, [s + 'kn']: K, [s + 'ft']: Fo });
      }
      api._joints = out; api._pron = [L.N.pron, L.F.pron]; api._fmode = [L.N.fmode || '', L.F.fmode || ''];  api._dbg = [L.N.dbg, L.F.dbg];
      // weights follow hands
      if (propsGroup && propsGroup.userData.wt) {
        const W = propsGroup.userData.wt;
        if (W.kind === 'kb') W.m.position.copy(V(j.hand, 0)).add(new THREE.Vector3(0, -0.2, 0));
        if (W.kind === 'feet') W.m.position.copy(V([(j.foot[0] + j.foot2[0]) / 2, Math.max(j.foot[1], j.foot2[1]) - 6], 0));
        if (W.kind === 'hand') { W.m.position.copy(J.n.hand); if (W.m2) W.m2.position.copy(J.f.hand); }
      }
      bandSync(n => ({ hand: J.n.hand, hand2: J.f.hand, foot: V(j.foot, 0.1), foot2: V(j.foot2, -0.1) })[n]);
    }

    // ---- props ----
    function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; propsGroup.add(m); return m; }
    function rod(a, b, r, mat) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 16), mat); place(m, a, b); m.castShadow = true; propsGroup.add(m); return m; }
    function dumbbell() {
      const g = new THREE.Group();
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 10), mats.prop); h.rotation.z = Math.PI / 2; g.add(h);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 18), mats.wt); p.rotation.z = Math.PI / 2; p.position.x = s * 0.15; p.castShadow = true; g.add(p); }
      propsGroup.add(g); return g;
    }
    function kettlebell() {
      const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), mats.wt); b.castShadow = true; g.add(b);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 20, Math.PI), mats.wt); h.position.y = 0.12; g.add(h);
      propsGroup.add(g); return g;
    }
    function buildProps() {
      if (!propsGroup) return;
      propsGroup.clear(); propsGroup.userData = {};
      const { j, pr } = Art.pose(state.vid, 0);
      const Y = y => (FLOOR - y) * S, X = x => (x - 100) * S;
      if (pr.bar && MD) { state.barDY = null; poseModel(0); }
      if (pr.bar) { const [a, b, y0] = pr.bar, y = y0 - (MD && state.barDY ? state.barDY / S : 0), x = X(j.hand[0]), w = 0.62; rod(new THREE.Vector3(x, Y(y), -w), new THREE.Vector3(x, Y(y), w), 0.035, mats.prop); for (const z of [-w, w]) rod(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, Y(y), z), 0.04, mats.prop); }
      if (pr.rail) { const [a, b, y] = pr.rail; for (const z of [-RAILW, RAILW]) { rod(new THREE.Vector3(X(a), Y(y), z), new THREE.Vector3(X(b), Y(y), z), 0.03, mats.prop); for (const x of [a + 6, b - 6]) rod(new THREE.Vector3(X(x), 0, z), new THREE.Vector3(X(x), Y(y), z), 0.035, mats.prop); } }
      if (pr.par) { const [x, y] = pr.par; for (const z of [-RAILW, RAILW]) { rod(new THREE.Vector3(X(x - 12), Y(y), z), new THREE.Vector3(X(x + 12), Y(y), z), 0.025, mats.prop); rod(new THREE.Vector3(X(x - 10), Y(y), z), new THREE.Vector3(X(x - 13), 0, z), 0.02, mats.prop); rod(new THREE.Vector3(X(x + 10), Y(y), z), new THREE.Vector3(X(x + 13), 0, z), 0.02, mats.prop); } }
      if (pr.chair) { const [a, b, y] = pr.chair, w = X(b) - X(a), cx = (X(a) + X(b)) / 2, top = Y(y); box(w, 0.08, 0.6, mats.wood, cx, top - 0.04, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.06, top - 0.08, 0.06, mats.wood, cx + sx * (w / 2 - 0.05), (top - 0.08) / 2, sz * 0.25); }
      if (pr.chairs) { const [a, b, y] = pr.chairs, w = X(b) - X(a), cx = (X(a) + X(b)) / 2, top = Y(y); for (const cz of [-0.5, 0.5]) { box(w, 0.06, 0.34, mats.wood, cx, top - 0.03, cz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, top - 0.06, 0.05, mats.wood, cx + sx * (w / 2 - 0.05), (top - 0.06) / 2, cz + sz * 0.13); box(w, 0.5, 0.04, mats.wood, cx, top + 0.25, cz + Math.sign(cz) * 0.17); } }
      if (pr.door) { const x = X(pr.door) + 0.05; for (const z of [-0.47, 0.47]) box(0.12, 2.15, 0.08, mats.wood, x, 1.075, z); box(0.12, 0.1, 1.02, mats.wood, x, 2.15, 0); }
      if (pr.wall) { const w = box(0.06, 3.4, 1.6, mats.wall, X(pr.wall) + 0.135, 1.7, 0); w.castShadow = false; }
      if (pr.wt === 'kbhand') propsGroup.userData.wt = { kind: 'kb', m: kettlebell() };
      if (pr.wt === 'feet') propsGroup.userData.wt = { kind: 'feet', m: dumbbell() };
      if (pr.wt === 'hand') { const two = Math.hypot(j.hand[0] - j.hand2[0], j.hand[1] - j.hand2[1]) < 3; propsGroup.userData.wt = { kind: 'hand', m: dumbbell(), m2: two ? dumbbell() : null }; }
      const bandSpec = pr.band || pr.towel;
      if (bandSpec) propsGroup.userData.band = bandSpec.map(([a, b]) => {
        const fix = e => typeof e === 'string' ? null : new THREE.Vector3(X(e[0]), Y(e[1]), e[2] || 0);
        for (const e of [a, b]) { const f = fix(e); if (f) { rod(new THREE.Vector3(f.x, 0, f.z), f, 0.018, mats.prop); const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), mats.prop); k.position.copy(f); propsGroup.add(k); } }
        const m = new THREE.Mesh(pr.towel ? new THREE.BoxGeometry(0.11, 1, 0.012) : new THREE.CylinderGeometry(0.013, 0.013, 1, 8), pr.towel ? mats.towel : mats.band); propsGroup.add(m); return { a, b, fa: fix(a), fb: fix(b), m };
      });
      if (camera) setView(api._view || 'focus');
    }
    function bandSync(P) { // P(name) → world point of a hand or foot
      const B = propsGroup && propsGroup.userData.band; if (!B) return;
      for (const s of B) { const a = s.fa || P(s.a), b = s.fb || P(s.b); if (a && b) place(s.m, a, b); }
    }

    function loop(now) {
      if (!state.dead && !host.isConnected) {
        // parked (e.g. during rest): idle cheaply, resume if re-attached, free after 3 min
        state.away = state.away || now;
        if (now - state.away < 180000) { setTimeout(() => requestAnimationFrame(loop), 400); return; }
        state.dead = true;
      }
      state.away = 0;
      if (state.dead) { try { controls.dispose(); renderer.dispose(); ro.disconnect(); } catch (e) { } return; }
      const dt = now - state.last; state.last = now;
      if (!state.low && q3d() === 'auto' && state.playing && dt > 0 && dt < 500) { state.ft = (state.ft || 0) + dt; state.fn = (state.fn || 0) + 1;
        if (state.fn === 90) { if (state.ft / state.fn > 42) { state.low = true; renderer.shadowMap.enabled = false; renderer.setPixelRatio(1); scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); resize(); } } }
      if (state.playing) state.phase = (state.phase + dt * state.speed / 2600) % 1;
      if (MD) poseModel(Art.easeK(state.phase)); else if (body.pelvis) poseBody(Art.easeK(state.phase));
      if (api.onTick) try { api.onTick(state.phase, state.playing); } catch (e) { }
      controls.update(); renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }
  }
  const MNAMES = { pecs: 'Chest', lats: 'Lats', traps: 'Traps & upper back', lowback: 'Lower back', glutes: 'Glutes', abs: 'Abs & core', fdelts: 'Front shoulders', sdelts: 'Side shoulders', rdelts: 'Rear shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms & grip', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves', adductors: 'Inner thighs', serratus: 'Serratus (side ribs)', shin: 'Shins', neck: 'Neck' };
  window.Art3D = { mount, preload: loadThree, raw: vid => musclesFor(vid), names: MNAMES, muscles: vid => { const m = musclesFor(vid); return { main: m.P.map(x => MNAMES[x]), help: m.S.map(x => MNAMES[x]) }; } };
})();
