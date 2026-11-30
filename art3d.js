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
  // two-bone IK in 3D: root A, target T, lengths, pole = preferred bend direction
  function ik3(A, T, l1, l2, pole, zbias = 0) {
    const d = new THREE.Vector3().subVectors(T, A); let L = d.length();
    const dh = d.clone().normalize();
    if (L >= (l1 + l2) * 0.93) { const J = A.clone().addScaledVector(dh, l1); return [J, A.clone().addScaledVector(dh, l1 + l2)]; }
    L = Math.max(L, Math.abs(l1 - l2) + 1e-3);
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    let p = pole.clone().addScaledVector(dh, -pole.dot(dh)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    if (zbias) { p.z += zbias; p.addScaledVector(dh, -p.dot(dh)).normalize(); }
    return [A.clone().addScaledVector(dh, a).addScaledVector(p, h), T.clone()];
  }
  const V = (p, z) => new THREE.Vector3((p[0] - 100) * S, (FLOOR - p[1]) * S, z);
  function cssColor(name, fb) { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v && !v.startsWith('light-dark') ? v : fb; }
  function isDark() { const t = document.documentElement.dataset.theme; if (t) return t === 'dark'; return matchMedia('(prefers-color-scheme: dark)').matches; }

  function mount(host, vid, opts = {}) {
    const state = { vid, playing: true, speed: 1, t0: performance.now(), phase: 0, last: performance.now(), dead: false };
    const api = {
      set(v) { state.vid = v; buildProps(); },
      play(p) { state.playing = p; },
      speed(s) { state.speed = s; },
      view(name) { api._view = name; setView(name); },
      dispose() { state.dead = true; },
      setK(k) { state.playing = false; state.phase = k / 2; },
      seek(ph) { state.phase = ((ph % 1) + 1) % 1; },
      getPhase() { return state.phase; },
      isPlaying() { return state.playing; },
      onTick: null,
      inspect(k) { poseBody(k); const P = m => body[m].position.toArray(); const o = { fwd: api._fwd.toArray(), lat: LATERAL.has(state.vid) };
        for (const s of ['n', 'f']) Object.assign(o, { [s + 'sh']: P(s === 'n' ? 'shL' : 'shR'), [s + 'hp']: P(s === 'n' ? 'hipL' : 'hipR'), [s + 'el']: P(s + 'el'), [s + 'ha']: P(s + 'ha'), [s + 'kn']: P(s + 'kn'), [s + 'ft']: P(s + 'ft') }); return o; },
      ready: null,
    };
    let renderer, scene, camera, controls, body = {}, propsGroup, ro, mats;
    api.ready = loadThree().then(init).catch(() => { host.innerHTML = window.Art ? Art.svg(vid, 1) : ''; host.classList.add('no3d'); });
    return api;

    function init() {
      UP = UP || new THREE.Vector3(0, 1, 0);
      const dark = isDark();
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { throw e; }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      host.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
      controls.minDistance = 3; controls.maxDistance = 12; controls.maxPolarAngle = Math.PI * 0.53;
      scene.add(new THREE.HemisphereLight(dark ? 0xbfc6d4 : 0xffffff, dark ? 0x22252b : 0xb9b2a5, dark ? 0.75 : 0.85));
      const sun = new THREE.DirectionalLight(0xffffff, dark ? 0.85 : 0.75);
      sun.position.set(2.5, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
      scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshStandardMaterial({ color: dark ? 0x23272e : 0xe7e2d8, roughness: 1 }));
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      const grid = new THREE.PolarGridHelper(3.4, 8, 6, 48, dark ? 0x3a404a : 0xcfc8bb, dark ? 0x30353d : 0xd9d3c8); grid.position.y = 0.002; scene.add(grid);
      const accent = new THREE.Color(cssColor('--accent', '#ff5a36'));
      mats = {
        body: new THREE.MeshStandardMaterial({ color: dark ? 0xd9d6cf : 0x2b2f36, roughness: .55, metalness: .05 }),
        far: new THREE.MeshStandardMaterial({ color: dark ? 0x9fa4ad : 0x5a616c, roughness: .6 }),
        joint: new THREE.MeshStandardMaterial({ color: accent, roughness: .4 }),
        front: new THREE.MeshStandardMaterial({ color: dark ? 0x4fb3c8 : 0x2a8fa6, roughness: .5 }),
        prop: new THREE.MeshStandardMaterial({ color: dark ? 0x6b737f : 0x9aa1aa, roughness: .45, metalness: .35 }),
        wood: new THREE.MeshStandardMaterial({ color: dark ? 0x7a6450 : 0xb89272, roughness: .8 }),
        wt: new THREE.MeshStandardMaterial({ color: accent, roughness: .35, metalness: .2 }),
        wall: new THREE.MeshStandardMaterial({ color: dark ? 0x3b414b : 0xd8d2c6, roughness: 1, transparent: true, opacity: .28, depthWrite: false }),
      };
      buildBody();
      propsGroup = new THREE.Group(); scene.add(propsGroup); buildProps();
      setView(opts.view || 'three');
      ro = new ResizeObserver(resize); ro.observe(host); resize();
      requestAnimationFrame(loop);
    }
    function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function setView(name) {
      if (!camera) return;
      const tgt = centerOf();
      const d = 6.4, el = 0.28;
      const dir = { side: [0, el, 1], front: [1, el, 0], three: [0.75, 0.42, 0.85], top: [0.3, 1.6, 0.6], back: [-0.75, 0.42, 0.85] }[name] || [0.75, 0.42, 0.85];
      const v = new THREE.Vector3(...dir).normalize().multiplyScalar(d);
      controls.target.copy(tgt); camera.position.copy(tgt).add(v); controls.update();
    }
    function centerOf() {
      const { j } = Art.pose(state.vid, 0.5); const pts = Object.values(j);
      const ys = pts.map(p => p[1]), xs = pts.map(p => p[0]);
      return V([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 + 6], 0);
    }

    // ---- body ----
    function seg(r, mat) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 20), mat); m.castShadow = true; scene.add(m); return m; }
    function ball(r, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat); m.castShadow = true; scene.add(m); return m; }
    function buildBody() {
      const B = mats.body, F = mats.far, J = mats.joint;
      body.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 8, 20), B); body.torso.castShadow = true; scene.add(body.torso);
      body.pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 6, 16), B); body.pelvis.castShadow = true; scene.add(body.pelvis);
      body.neck = seg(0.06, B); body.head = ball(0.17, B); body.nose = ball(0.045, J);
      body.visor = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), mats.front); body.visor.scale.set(0.45, 0.55, 1.15); scene.add(body.visor);
      body.chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12), mats.front); body.chest.scale.set(0.3, 0.9, 1.25); scene.add(body.chest);
      body.shL = ball(0.085, J); body.shR = ball(0.085, J); body.hipL = ball(0.1, J); body.hipR = ball(0.1, J);
      for (const s of ['n', 'f']) {
        const M = s === 'n' ? B : F;
        body[s + 'ua'] = seg(0.07, M); body[s + 'fa'] = seg(0.06, M); body[s + 'th'] = seg(0.095, M); body[s + 'sh'] = seg(0.078, M);
        body[s + 'el'] = ball(0.075, J); body[s + 'kn'] = ball(0.09, J); body[s + 'ha'] = ball(0.065, M); body[s + 'ft'] = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.11), M);
        body[s + 'ft'].castShadow = true; scene.add(body[s + 'ft']);
        body[s + 'kc'] = ball(0.05, mats.front); body[s + 'ec'] = ball(0.045, mats.front);
      }
    }
    function place(m, a, b) {
      const d = new THREE.Vector3().subVectors(b, a), L = d.length() || 1e-3;
      m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1);
      m.quaternion.setFromUnitVectors(UP, d.normalize());
    }
    function orient(m, a, b) { const d = new THREE.Vector3().subVectors(b, a); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); }
    function poseBody(k) {
      const { j, pr } = Art.pose(state.vid, k); const J = {};
      const tight = pr.wt === 'kbhand';
      const hz = tight ? 0.07 : pr.bar ? 0.27 : pr.rail || pr.par ? 0.23 : 0.2;
      const sh = V(j.sh, 0), hip = V(j.hip, 0);
      orient(body.torso, hip.clone().lerp(sh, 0.05), sh.clone().lerp(hip, 0.05)); body.torso.scale.set(1, 1, 1.35);
      const tdir = new THREE.Vector3().subVectors(sh, hip).normalize();
      body.pelvis.position.copy(hip); body.pelvis.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, 0, 1));
      const head = V(j.head, 0); place(body.neck, sh, head); body.head.position.copy(head);
      const fwd = new THREE.Vector3(j.front[0], -j.front[1], 0); fwd.addScaledVector(tdir, -fwd.dot(tdir)).normalize(); api._fwd = fwd.clone(); body.nose.position.copy(head).addScaledVector(fwd, 0.16);
      // front markers: face visor + chest plate so the front of the body is obvious from any angle
      body.visor.position.copy(head).addScaledVector(fwd, 0.13).addScaledVector(tdir, 0.03); body.visor.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), fwd);
      body.chest.position.copy(hip).addScaledVector(tdir, 0.62).addScaledVector(fwd, 0.13); body.chest.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), fwd);
      const shN = V(j.sh, 0.21), shF = V(j.sh, -0.21), hpN = V(j.hip, 0.12), hpF = V(j.hip, -0.12);
      body.shL.position.copy(shN); body.shR.position.copy(shF); body.hipL.position.copy(hpN); body.hipR.position.copy(hpF);
      const LAT = LATERAL.has(state.vid), PUSH = PUSHERS.has(state.vid), SQ = SQUATS.has(state.vid);
      let grip = LAT ? 0.42 : PUSH && !pr.rail && !pr.par ? 0.27 : hz;
      if (state.vid === 'wu-jacks') grip = 0.21 + 0.95 * Math.sin(Math.PI * Math.min(1, k * 1.0));
      const limbs = [['n', 1, j.el, j.hand, j.kn, j.foot], ['f', -1, j.el2, j.hand2, j.kn2, j.foot2]];
      for (const [s, sg, el, ha, kn, ft] of limbs) {
        const S0 = sg > 0 ? shN : shF, H0 = sg > 0 ? hpN : hpF;
        const fz = state.vid === 'wu-jacks' ? 0.13 + 0.32 * k : SQ ? 0.19 : 0.13;
        const Ht = V(ha, sg * grip), Ft = V(ft, sg * fz);
        // elbow pole: lateral (down & out) for hanging/pressing; 2D bend direction otherwise
        // elbows point back & toward the hips (or down & out when hanging/pressing overhead)
        // elbow pole follows the 2D body-frame rule (back, slightly toward the hips; or down for holds)
        let pole = new THREE.Vector3(j.ep[0], -j.ep[1], 0);
        if (LAT) pole = tdir.clone().negate().add(new THREE.Vector3(0, 0, sg * 1.3));
        const [E, Hd] = ik3(S0, Ht, LEN.ua, LEN.fa, pole, PIKE.has(state.vid) ? sg * 0.35 : PUSH ? sg * 0.75 : 0);
        const kpole = fwd.clone(); // knees always bend toward the front of the body
        const [K, Fo] = ik3(H0, Ft, LEN.th, LEN.sh, kpole, SQ ? sg * 0.35 : 0);
        place(body[s + 'ua'], S0, E); place(body[s + 'fa'], E, Hd); place(body[s + 'th'], H0, K); place(body[s + 'sh'], K, Fo);
        body[s + 'el'].position.copy(E); body[s + 'ha'].position.copy(Hd); body[s + 'kn'].position.copy(K);
        // toes point to the front, perpendicular to the shin; kneecap sits on the front of the knee
        const foot = body[s + 'ft']; const shin = new THREE.Vector3().subVectors(Fo, K).normalize();
        const toe = fwd.clone().addScaledVector(shin, -fwd.dot(shin)); if (toe.lengthSq() < 1e-4) toe.copy(fwd); toe.normalize();
        foot.position.copy(Fo).addScaledVector(toe, 0.08); foot.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), toe);
        // protrusion markers: kneecap = front of knee, olecranon = point of elbow (outside of the bend)
        const tip = (J0, A, B, fallback) => { const m = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5); const v = new THREE.Vector3().subVectors(J0, m); if (v.length() < 0.03) v.copy(fallback); return v.normalize(); };
        body[s + 'kc'].position.copy(K).addScaledVector(tip(K, H0, Fo, fwd), 0.085);
        body[s + 'ec'].position.copy(E).addScaledVector(tip(E, S0, Hd, pole.clone().normalize()), 0.075);
        J[s] = { hand: Hd };
      }
      // weights follow hands
      if (propsGroup && propsGroup.userData.wt) {
        const W = propsGroup.userData.wt;
        if (W.kind === 'kb') W.m.position.copy(V(j.hand, 0)).add(new THREE.Vector3(0, -0.2, 0));
        if (W.kind === 'feet') W.m.position.copy(V([(j.foot[0] + j.foot2[0]) / 2, Math.max(j.foot[1], j.foot2[1]) - 6], 0));
        if (W.kind === 'hand') { W.m.position.copy(J.n.hand); if (W.m2) W.m2.position.copy(J.f.hand); }
      }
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
      if (pr.bar) { const [a, b, y] = pr.bar, x = X(j.hand[0]), w = 0.62; rod(new THREE.Vector3(x, Y(y), -w), new THREE.Vector3(x, Y(y), w), 0.035, mats.prop); for (const z of [-w, w]) rod(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, Y(y), z), 0.04, mats.prop); }
      if (pr.rail) { const [a, b, y] = pr.rail; for (const z of [-0.23, 0.23]) { rod(new THREE.Vector3(X(a), Y(y), z), new THREE.Vector3(X(b), Y(y), z), 0.03, mats.prop); for (const x of [a + 6, b - 6]) rod(new THREE.Vector3(X(x), 0, z), new THREE.Vector3(X(x), Y(y), z), 0.035, mats.prop); } }
      if (pr.par) { const [x, y] = pr.par; for (const z of [-0.23, 0.23]) { rod(new THREE.Vector3(X(x - 12), Y(y), z), new THREE.Vector3(X(x + 12), Y(y), z), 0.025, mats.prop); rod(new THREE.Vector3(X(x - 10), Y(y), z), new THREE.Vector3(X(x - 13), 0, z), 0.02, mats.prop); rod(new THREE.Vector3(X(x + 10), Y(y), z), new THREE.Vector3(X(x + 13), 0, z), 0.02, mats.prop); } }
      if (pr.chair) { const [a, b, y] = pr.chair, w = X(b) - X(a), cx = (X(a) + X(b)) / 2, top = Y(y); box(w, 0.08, 0.6, mats.wood, cx, top - 0.04, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.06, top - 0.08, 0.06, mats.wood, cx + sx * (w / 2 - 0.05), (top - 0.08) / 2, sz * 0.25); }
      if (pr.wall) { const w = box(0.06, 3.4, 1.6, mats.wall, X(pr.wall) + 0.1, 1.7, 0); w.castShadow = false; }
      if (pr.wt === 'kbhand') propsGroup.userData.wt = { kind: 'kb', m: kettlebell() };
      if (pr.wt === 'feet') propsGroup.userData.wt = { kind: 'feet', m: dumbbell() };
      if (pr.wt === 'hand') { const two = Math.hypot(j.hand[0] - j.hand2[0], j.hand[1] - j.hand2[1]) < 3; propsGroup.userData.wt = { kind: 'hand', m: dumbbell(), m2: two ? dumbbell() : null }; }
      if (camera) setView(api._view || 'three');
    }

    function loop(now) {
      if (state.dead || !host.isConnected) { try { controls.dispose(); renderer.dispose(); ro.disconnect(); } catch (e) { } return; }
      const dt = now - state.last; state.last = now;
      if (state.playing) state.phase = (state.phase + dt * state.speed / 2600) % 1;
      poseBody(Art.easeK(state.phase));
      if (api.onTick) try { api.onTick(state.phase, state.playing); } catch (e) { }
      controls.update(); renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }
  }
  window.Art3D = { mount, preload: loadThree };
})();
