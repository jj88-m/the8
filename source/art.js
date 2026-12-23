/* Exercise illustrations: a small 2-bone IK stick figure, side view, facing right.
   Each pose gives hip, torso angle (t, degrees, screen coords), hand/foot targets.
   Near limbs are dark, far limbs (hand2/foot2) lighter. Two poses per move animate A <-> B. */
(function () {
  const TOR = 44, NECK = 15, HR = 9, UA = 26, FA = 24, TH = 30, SH = 30;
  const rad = d => d * Math.PI / 180;
  const add = (p, a, l) => [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

  // Two-bone IK. pole = direction the joint (elbow/knee) must point, from the body's front/back.
  // If the target is within 7% of full reach, the limb locks out straight (no fake micro-bends).
  function ik(a, target, l1, l2, pole) {
    let d = dist(a, target);
    const base = Math.atan2(target[1] - a[1], target[0] - a[0]);
    if (d >= (l1 + l2) * 0.93) { const j = add(a, base, l1); return [j, add(a, base, l1 + l2)]; }
    d = Math.max(d, Math.abs(l1 - l2) + 0.01);
    const ang = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
    const j1 = add(a, base + ang, l1), j2 = add(a, base - ang, l1);
    const dot = j => (j[0] - a[0]) * pole[0] + (j[1] - a[1]) * pole[1];
    return [dot(j1) >= dot(j2) ? j1 : j2, target];
  }
  // body straight from a foot (or knee) to a shoulder point
  function plank(foot, sh, legLen = TH + SH) {
    const L = dist(foot, sh), ux = (sh[0] - foot[0]) / L, uy = (sh[1] - foot[1]) / L;
    const hip = [foot[0] + ux * legLen, foot[1] + uy * legLen];
    return { hip, t: Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) * 180 / Math.PI };
  }
  // shoulder on a circle of radius r around foot at height y (in front)
  function shAt(foot, y, r = TOR + TH + SH) { const dy = y - foot[1]; return [foot[0] + Math.sqrt(Math.max(0, r * r - dy * dy)), y]; }

  function solve(p) {
    const hip = p.hip, t = rad(p.t);
    const sh = add(hip, t, TOR);
    const head = add(sh, t + rad(p.head || 0), NECK);
    // body frame: up = hips→shoulders, front = chest side (figure faces +x when upright)
    // sup = lying face-up / chest facing the other way (rows, wall handstand)
    const up = [Math.cos(t), Math.sin(t)], front = p.sup ? [up[1], -up[0]] : [-up[1], up[0]];
    // knees always bend toward the front; elbows always point back and toward the hips
    const kneePole = front;
    const elbowPole = p.ep === 'down' ? [-up[0], -up[1]] : p.ep === 'up' ? [up[0] + front[0] * 0.2, up[1] + front[1] * 0.2] : p.e === 'back' ? [-front[0] + up[0] * 0.3, -front[1] + up[1] * 0.3] : [-front[0] - up[0] * 0.6, -front[1] - up[1] * 0.6]; // 'back': dips, elbows straight back
    const [el, hand] = ik(sh, p.hand, UA, FA, elbowPole);
    const [el2, hand2] = ik(sh, p.hand2 || p.hand, UA, FA, elbowPole);
    const [kn, foot] = ik(hip, p.foot, TH, SH, kneePole);
    const [kn2, foot2] = ik(hip, p.foot2 || p.foot, TH, SH, kneePole);
    return { hip, sh, head, el, hand, el2, hand2, kn, foot, kn2, foot2, up, front, ep: [elbowPole[0], elbowPole[1]] };
  }

  const STAND = { hip: [100, 90], t: -90, hand: [103, 95], foot: [100, 150], foot2: [96, 150] };
  const HB = { hip: [100, 109], t: -90, hand: [104, 16], foot: [84, 147], k: 'fwd' };            // hang bottom
  const HT = { hip: [100, 66], t: -88, hand: [104, 16], foot: [88, 116], e: 'down' };            // hang top
  const BAR = { bar: [62, 150, 14] };
  const RAIL_ROW = { rail: [100, 180, 88] };
  const RAIL_DIP = { rail: [108, 192, 62] };
  const o = (...a) => Object.assign({}, ...a);
  // move the hips but keep the shoulders where they were (for 'sagging' mistakes)
  const sag = (p, dx, dy) => { const t = rad(p.t), sh = [p.hip[0] + Math.cos(t) * TOR, p.hip[1] + Math.sin(t) * TOR], hip = [p.hip[0] + dx, p.hip[1] + dy]; return o(p, { hip, t: Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) * 180 / Math.PI }); };

  const pushTop = o(plank([58, 150], [149, 100]), { hand: [152, 150], foot: [58, 150] });
  const pushBot = o(plank([58, 150], shAt([58, 150], 136)), { hand: [152, 150], foot: [58, 150], e: 'up' });
  const knTop = o(plank([86, 150], [144, 104], TH), { hand: [148, 150], foot: [60, 140], k: 'down' });
  const knBot = o(plank([86, 150], shAt([86, 150], 136, TOR + TH), TH), { hand: [148, 150], foot: [60, 140], k: 'down', e: 'up' });
  const incTop = o(plank([56, 150], [121, 69]), { hand: [160, 100], foot: [56, 150] });
  const incBot = o(plank([56, 150], shAt([56, 150], 92)), { hand: [160, 100], foot: [56, 150], e: 'up' });
  const defTop = o(plank([62, 150], shAt([62, 150], 86)), { hand: [148, 134], foot: [62, 150] });
  const defBot = o(plank([62, 150], shAt([62, 150], 131)), { hand: [148, 134], foot: [62, 150], e: 'up' });
  const decTop = o(plank([46, 120], [148, 100]), { hand: [148, 150], foot: [46, 120] });
  const decBot = o(plank([46, 120], shAt([46, 120], 136)), { hand: [148, 150], foot: [46, 120], e: 'up' });
  const rowB = o(plank([40, 150], [143.1, 136.2]), { hand: [114, 88], foot: [40, 150], sup: 1 });
  const rowT = o(plank([40, 150], shAt([40, 150], 98)), { hand: [114, 88], foot: [40, 150], sup: 1 });
  const ferB = o(plank([30, 118], [132.9, 133.2]), { hand: [116, 88], foot: [30, 118], sup: 1 });
  const ferT = o(plank([30, 118], shAt([30, 118], 100)), { hand: [116, 88], foot: [30, 118], sup: 1 });
  const dipT = { hip: [131, 55], t: -82, hand: [139, 62], foot: [108, 98], k: 'fwd' };
  const dipB = { hip: [137, 75], t: -60, hand: [139, 62], foot: [108, 92], k: 'fwd', e: 'back' };
  // pike: top = straight line hips→shoulders→hands; bottom = head travels in front of hands, elbows back
  const pikeT = { hip: [100, 92], t: 38, hand: [174, 150], foot: [85, 150], head: 6 };
  const pikeB = { hip: [112, 98], t: 48, hand: [174, 150], foot: [85, 150], e: 'up', head: 6 };
  const sqB = { hip: [84, 118], t: -62, hand: [142, 82], foot: [100, 150], foot2: [96, 150], ep: 'down' };
  const hingeA = o(STAND, { hand: [104, 90], e: 'back' });
  const hingeB = { hip: [84, 94], t: -20, hand: [88, 92], foot: [100, 150], foot2: [96, 150], e: 'up' };

  const POSES = {
    'dead-hang': [HB, o(HB, { hip: [100, 108] })], 'scap-pull': [HB, o(HB, { hip: [100, 102] })],
    'neg-pullup': [HT, HB], 'pullup': [HB, HT], 'weighted-pullup': [HB, HT],
    'assisted-pullup': [o(HB, { foot: [106, 140], foot2: [98, 140], k: 'fwd', k2: 'fwd' }), o(HT, { hip: [100, 72], foot: [106, 140], foot2: [98, 140] })],
    'bent-row': [{ hip: [104, 145], t: -10, hand: [121, 88], foot: [80, 150], sup: 1 }, { hip: [104, 122], t: -38, hand: [121, 88], foot: [80, 150], sup: 1 }],
    'inv-row': [rowB, rowT], 'fe-row': [ferB, ferT],
    'db-row': [{ hip: [82, 98], t: -12, hand: [124, 140], hand2: [152, 112], e2: 'back', foot: [72, 150], foot2: [62, 150] },
               { hip: [82, 98], t: -12, hand: [104, 106], hand2: [152, 112], e: 'up', e2: 'back', foot: [72, 150], foot2: [62, 150] }],
    'incline-pushup': [incTop, incBot], 'knee-pushup': [knTop, knBot], 'pushup': [pushTop, pushBot],
    'deficit-pushup': [defTop, defBot], 'decline-pushup': [decTop, decBot],
    'bench-dip': [{ hip: [96, 108], t: -96, hand: [80, 110], foot: [156, 150], k: 'up' }, { hip: [110, 128], t: -100, hand: [80, 110], foot: [156, 150], k: 'up', e: 'back' }],
    'dip-hold': [dipT, o(dipT, { hip: [131, 56] })], 'neg-dip': [dipT, dipB], 'dip': [dipT, dipB], 'weighted-dip': [dipT, dipB],
    'incline-pike': [{ hip: [100, 92], t: 26.5, hand: [184, 134], foot: [85, 150], head: 6 }, { hip: [110, 94], t: 30, hand: [184, 134], foot: [85, 150], e: 'up', head: 6 }],
    'pike-pushup': [pikeT, pikeB],
    'elevated-pike': [{ hip: [106, 62], t: 80, hand: [119, 150], foot: [60, 100], head: 6 }, { hip: [108, 74], t: 80, hand: [119, 150], foot: [60, 100], e: 'up', head: 6 }],
    'db-press': [o(STAND, { hand: [102, 26], ep: 'down' }), o(STAND, { hand: [101, -4] })],
    'wall-hs': [{ hip: [154, 57], t: 95, hand: [150, 150], foot: [164, -2], sup: 1 }, { hip: [154, 58], t: 95, hand: [150, 150], foot: [164, -2], sup: 1 }],
    'box-squat': [STAND, o(sqB, { hip: [80, 111.5] })], 'squat': [STAND, sqB],
    'goblet-squat': [o(STAND, { hand: [112, 64], ep: 'down' }), o(sqB, { hand: [118, 94] })],
    'tempo-squat': [o(STAND, { hand: [112, 64], ep: 'down' }), o(sqB, { hand: [118, 94] })],
    'supported-split': [{ hip: [96, 94], t: -90, hand: [136, 96], hand2: [98, 98], foot: [120, 150], foot2: [66, 148], k2: 'down' },
                        { hip: [94, 122], t: -88, hand: [136, 96], hand2: [96, 126], foot: [120, 150], foot2: [64, 148], k2: 'down' }],
    'split-squat': [{ hip: [96, 94], t: -90, hand: [98, 98], foot: [120, 150], foot2: [66, 148], k2: 'down' },
                    { hip: [94, 122], t: -88, hand: [96, 126], foot: [120, 150], foot2: [64, 148], k2: 'down' }],
    'db-split': [{ hip: [96, 94], t: -90, hand: [99, 100], foot: [120, 150], foot2: [66, 148], k2: 'down' },
                 { hip: [94, 122], t: -88, hand: [97, 128], foot: [120, 150], foot2: [64, 148], k2: 'down' }],
    'bulgarian': [{ hip: [98, 94], t: -90, hand: [100, 99], foot: [124, 150], foot2: [52, 114], k2: 'down' },
                  { hip: [92, 120], t: -86, hand: [95, 126], foot: [124, 150], foot2: [52, 114], k2: 'down' }],
    'hip-hinge': [hingeA, hingeB],
    'kb-rdl': [o(STAND, { hand: [111, 99] }), { hip: [84, 96], t: -25, hand: [126, 128], foot: [100, 150], foot2: [96, 150] }],
    'sl-rdl': [o(STAND, { hand: [111, 99], foot2: [92, 146] }), { hip: [88, 94], t: -10, hand: [133, 136], foot: [100, 150], foot2: [32, 86], k2: 'down' }],
    'wu-jacks': [o(STAND, { foot2: [92, 150] }), o(STAND, { hand: [122, 4], hand2: [80, 4], foot2: [90, 150] })],
    'wu-arms': [o(STAND, { hand: [150, 46] }), o(STAND, { hand: [101, -4] })],
    'wu-scap': [pushTop, o(pushTop, plank([58, 150], [150, 106]))],
    'wu-hips': [o(STAND, { hip: [94, 90] }), o(STAND, { hip: [106, 90] })],
    'wu-gm': [o(STAND, { hand: [96, 92] }), o(hingeB, { hand: [86, 94] })],
    'wu-squat': [STAND, { hip: [92, 130], t: -70, hand: [120, 122], foot: [104, 150], foot2: [100, 150], ep: 'down' }],
    // common mistakes, shown in red in the Guide
    'mk-pushup': [sag(pushTop, 0, 13), sag(pushBot, 0, 9)],
    'mk-row': [sag(rowB, 0, 10), sag(rowT, 0, 14)],
    'mk-pullup': [HB, o(HT, { hip: [100, 94], foot: [88, 140] })],
    'mk-dip': [dipT, o(dipB, { hip: [139, 90], t: -42 })],
    'mk-pike': [o(pikeT, { hip: [116, 112], t: 22 }), o(pikeB, { hip: [124, 116], t: 30 })],
    'mk-squat': [STAND, o(sqB, { hip: [80, 112], t: -22, hand: [126, 128] })],
    'mk-split': [{ hip: [100, 94], t: -90, hand: [102, 98], foot: [112, 150], foot2: [84, 146], k2: 'down' }, { hip: [104, 112], t: -84, hand: [106, 116], foot: [112, 150], foot2: [84, 140], k2: 'down' }],
    'mk-rdl': [o(STAND, { hand: [104, 96], e: 'back' }), { hip: [86, 116], t: -52, hand: [108, 126], foot: [100, 150], foot2: [96, 150], e: 'up' }],
    // after a long case in the OR: neck, upper back, low back
    'or-chin': [o(STAND, { head: 0 }), o(STAND, { head: -14, hip: [99, 90] })],
    'or-roll': [o(STAND, { hand: [150, 46] }), o(STAND, { hand: [101, -4] })],
    'or-ext': [o(STAND, { hand: [90, 92], e: 'back' }), o(STAND, { t: -100, hip: [102, 90], hand: [92, 92], e: 'back' })],
    // cool-down stretches (held; the two poses differ only slightly so the figure "breathes" into the stretch)
    'cd-chest': [o(STAND, { hand: [90, 100], e: 'back' }), o(STAND, { t: -94, hand: [84, 104], e: 'back' })],
    'cd-lat': [{ hip: [80, 98], t: -12, hand: [160, 110], foot: [96, 150], foot2: [92, 150], k: 'fwd' }, { hip: [76, 100], t: -6, hand: [160, 110], foot: [96, 150], foot2: [92, 150], k: 'fwd' }],
    'cd-quad': [o(STAND, { t: -86, hand: [88, 96], hand2: [150, 58], foot: [86, 98], foot2: [100, 150] }), o(STAND, { t: -86, hand: [86, 94], hand2: [150, 58], foot: [84, 96], foot2: [100, 150] })],
    'cd-ham': [{ hip: [94, 92], t: -58, hand: [116, 114], foot: [124, 150], foot2: [92, 150] }, { hip: [92, 93], t: -48, hand: [119, 118], foot: [124, 150], foot2: [92, 150] }],
    'cd-hip': [{ hip: [92, 118], t: -88, hand: [96, 116], foot: [126, 150], foot2: [58, 150] }, { hip: [96, 120], t: -94, hand: [98, 118], foot: [126, 150], foot2: [58, 150] }],
    'cd-calf': [{ hip: [96, 92], t: -72, hand: [154, 70], foot: [114, 150], foot2: [62, 150] }, { hip: [100, 94], t: -68, hand: [154, 70], foot: [116, 150], foot2: [62, 150] }],
    // L-sit Path (parallettes at x≈94, handle height y=134; floor y=150)
    'ls-stretch': [{ hip: [80, 142], t: -68, hand: [124, 140], foot: [140, 147] }, { hip: [80, 142], t: -38, hand: [138, 143], foot: [140, 147], head: 10 }],
    'ls-toetap': [{ hip: [100, 92], t: 38, hand: [174, 150], foot: [85, 150], head: 6 }, { hip: [100, 92], t: 38, hand: [174, 150], foot: [130, 142], foot2: [85, 150], head: 6 }],
    'ls-hop': [{ hip: [104, 90], t: 40, hand: [168, 150], foot: [84, 150], head: 6 }, { hip: [132, 70], t: 70, hand: [168, 150], foot: [140, 132], head: 6 }],
    'ls-floatback': [{ hip: [102, 124], t: -58, hand: [128, 134], foot: [108, 150], head: 4 }, o(plank([42, 150], [125, 87]), { hand: [128, 134], foot: [42, 150] })],
    'ls-fold': [{ hip: [92, 130], t: -80, hand: [99, 134], foot: [106, 150], foot2: [102, 150] }, { hip: [95, 127], t: -86, hand: [97, 134], foot: [154, 128], foot2: [104, 150] }],
    'ls-legraise': [{ hip: [80, 142], t: -102, hand: [92, 147], foot: [140, 147] }, { hip: [80, 142], t: -106, hand: [92, 147], foot: [134, 117] }],
    'ls-slraise': [{ hip: [92, 142], t: -96, hand: [93, 134], foot: [152, 147] }, { hip: [92, 142], t: -100, hand: [93, 134], foot: [145, 114], foot2: [152, 147] }],
    'ls-hiplift': [{ hip: [92, 142], t: -94, hand: [93, 134], foot: [152, 147] }, { hip: [94, 128], t: -90, hand: [94, 134], foot: [154, 147] }],
    'lsit-tuck': [{ hip: [95, 128], t: -93, hand: [94, 134], foot: [116, 139] }, { hip: [95, 126], t: -93, hand: [94, 134], foot: [117, 137] }],
    'lsit-one': [{ hip: [95, 128], t: -96, hand: [94, 134], foot: [154, 129], foot2: [116, 139] }, { hip: [95, 126], t: -96, hand: [94, 134], foot: [154, 127], foot2: [117, 137] }],
    'lsit-full': [{ hip: [95, 128], t: -98, hand: [94, 134], foot: [154, 130] }, { hip: [95, 126], t: -98, hand: [94, 134], foot: [155, 127] }],
    // one-dumbbell complex (Centr reel): 7 moves × 10, back to back
    'cx-curl': [o(STAND, { hand: [106, 95] }), o(STAND, { hand: [118, 55] })],
    'cx-press': [o(STAND, { hand: [102, 26], ep: 'down' }), o(STAND, { hand: [101, -4] })],
    'cx-tri': [o(STAND, { hand: [101, -4] }), o(STAND, { hand: [88, 30], ep: 'up' })],
    'cx-squat': [o(STAND, { hand: [114, 50], ep: 'down' }), o(sqB, { hand: [124, 82] })],
    'cx-lunge': [o(STAND, { hand: [103, 98] }), { hip: [94, 122], t: -88, hand: [97, 128], foot: [120, 150], foot2: [64, 148], k2: 'down' }],
    'cx-row': [{ hip: [84, 94], t: -22, hand: [126, 130], foot: [100, 150], foot2: [96, 150] }, { hip: [84, 94], t: -22, hand: [106, 104], foot: [100, 150], foot2: [96, 150], e: 'up' }],
    'cx-twist': [o(STAND, { hand: [146, 70] }), o(STAND, { hand: [114, 72], hand2: [104, 72] })],
    // review 23 Dec: poses for moves that had none
    'pushup-hold': [pushBot, o(pushBot, {})],
    'split-hold': [{ hip: [94, 122], t: -88, hand: [96, 126], foot: [120, 150], foot2: [64, 148], k2: 'down' }, { hip: [94, 121], t: -88, hand: [96, 125], foot: [120, 150], foot2: [64, 148], k2: 'down' }],
    'door-press': [{ hip: [96, 92], t: -84, hand: [140, 62], foot: [108, 150], foot2: [80, 150] }, { hip: [98, 92], t: -80, hand: [140, 62], foot: [108, 150], foot2: [78, 150] }],
    'towel-pull': [{ hip: [94, 98], t: -80, hand: [124, 84], foot: [104, 150], foot2: [100, 150] }, { hip: [94, 97], t: -82, hand: [124, 82], foot: [104, 150], foot2: [100, 150] }],
    'hollow-hold': [{ hip: [90, 142], t: -172, hand: [-2, 128], foot: [150, 136], head: 0 }, { hip: [90, 142], t: -173, hand: [-2, 127], foot: [150, 135], head: 0 }],
    'lsit-chair': [{ hip: [95, 106], t: -93, hand: [94, 112], foot: [116, 117] }, { hip: [95, 104], t: -96, hand: [94, 112], foot: [154, 108] }],
    'wu-wrist': [{ hip: [82, 110], t: -10, hand: [124, 150], foot: [52, 148], foot2: [52, 148] }, { hip: [94, 108], t: -10, hand: [124, 150], foot: [56, 148], foot2: [56, 148] }],
    'wu-hip90': [{ hip: [92, 118], t: -88, hand: [96, 116], foot: [126, 150], foot2: [58, 150] }, { hip: [100, 121], t: -92, hand: [104, 118], foot: [126, 150], foot2: [58, 150] }],
    // Hemsworth vacation routine (bands + kettlebell)
    'hv-curl': [o(STAND, { hand: [106, 95] }), o(STAND, { hand: [118, 55] })],
    'hv-revfly': [o(STAND, { hand: [148, 48] }), o(STAND, { hand: [104, 48] })],
    'hv-sidebend': [o(STAND, { hand: [101, 96] }), o(STAND, { t: -84, hand: [106, 104] })],
    'hv-farmer': [{ hip: [100, 90], t: -89, hand: [101, 96], foot: [116, 150], foot2: [84, 150] }, { hip: [102, 90], t: -89, hand: [103, 96], foot: [88, 150], foot2: [118, 150] }],
    'hv-kickback': [o(STAND, { hand: [130, 70] }), o(STAND, { t: -84, hand: [132, 72], foot: [52, 124] })],
    'hv-abduct': [o(STAND, { hand: [104, 94], hand2: [100, 54] }), o(STAND, { hand: [104, 94], hand2: [100, 54], foot: [100, 140] })],
    'hv-chestfly': [o(STAND, { hand: [104, 50], hand2: [101, 96] }), o(STAND, { hand: [146, 52], hand2: [101, 96] })],
    'hv-pallof': [o(STAND, { hand: [112, 66] }), o(STAND, { hand: [148, 64] })],
    'hv-row': [o(STAND, { hand: [148, 60] }), o(STAND, { hand: [104, 74] })],
    'hv-punch': [o(STAND, { hand: [112, 58] }), o(STAND, { hand: [152, 52], hand2: [112, 58] })],
    'hv-hkpress': [{ hip: [100, 108], t: -90, hand: [104, 66], foot: [128, 150], foot2: [72, 147], ep: 'down', k2: 'down' }, { hip: [100, 108], t: -90, hand: [101, 16], foot: [128, 150], foot2: [72, 147], k2: 'down' }],
    'hv-chop': [o(STAND, { hand: [130, 16] }), { hip: [94, 106], t: -66, hand: [124, 126], foot: [110, 150], foot2: [92, 150] }],
    'hv-pushclimb': [o(plank([40, 150], [132, 98]), { hand: [134, 150], foot: [40, 150] }), o(plank([40, 150], [132, 98]), { hand: [134, 150], foot: [104, 140], foot2: [40, 150] })],
    'hv-vup': [{ hip: [90, 145], t: 180, hand: [-2, 141], foot: [150, 146], head: 0 }, { hip: [90, 146], t: -124, hand: [118, 98], foot: [126, 100] }],
    'hv-hyper': [{ hip: [80, 144], t: 0, hand: [86, 146], foot: [20, 148] }, { hip: [80, 144], t: -14, hand: [90, 140], foot: [20, 147] }],
    'hv-extrot': [{ hip: [80, 144], t: 0, hand: [128, 136], foot: [20, 148] }, { hip: [80, 144], t: -16, hand: [118, 116], hand2: [130, 136], foot: [20, 147] }],
    'hv-deadbug': [{ hip: [90, 144], t: 180, hand: [48, 96], foot: [116, 116], head: 0 }, { hip: [90, 144], t: 180, hand: [88, 106], hand2: [48, 96], foot: [148, 136], foot2: [116, 116], head: 2 }],
  };

  const PROPS = {
    'dead-hang': BAR, 'scap-pull': BAR, 'neg-pullup': BAR, 'pullup': BAR, 'assisted-pullup': o(BAR, { chair: [88, 116, 140] }),
    'weighted-pullup': o(BAR, { wt: 'feet' }),
    'bent-row': RAIL_ROW, 'inv-row': RAIL_ROW, 'fe-row': o(RAIL_ROW, { chair: [10, 46, 118] }), 'db-row': { chair: [134, 186, 112], wt: 'hand' },
    'incline-pushup': { rail: [140, 200, 100] }, 'deficit-pushup': { par: [148, 134] }, 'decline-pushup': { chair: [24, 60, 120] },
    'bench-dip': { chair: [36, 84, 110] }, 'dip-hold': RAIL_DIP, 'neg-dip': RAIL_DIP, 'dip': RAIL_DIP, 'weighted-dip': o(RAIL_DIP, { wt: 'feet' }),
    'incline-pike': { par: [184, 134] }, 'elevated-pike': { chair: [36, 76, 100] }, 'db-press': { wt: 'hand' }, 'wall-hs': { wall: 172 },
    'box-squat': { chair: [46, 80, 116] }, 'goblet-squat': { wt: 'kbhand' }, 'tempo-squat': { wt: 'kbhand' },
    'supported-split': { rail: [76, 156, 96] }, 'mk-pullup': BAR, 'mk-row': RAIL_ROW, 'mk-dip': RAIL_DIP, 'cd-lat': { chair: [150, 190, 112] }, 'cd-quad': { wall: 156 }, 'cd-calf': { wall: 160 }, 'db-split': { wt: 'hand' }, 'bulgarian': { chair: [26, 64, 114] },
    'kb-rdl': { wt: 'kbhand' }, 'sl-rdl': { wt: 'kbhand' },
    'ls-floatback': { par: [128, 134] }, 'ls-fold': { par: [98, 134] }, 'ls-slraise': { par: [93, 134] }, 'ls-hiplift': { par: [94, 134] },
    'lsit-tuck': { par: [94, 134] }, 'lsit-one': { par: [94, 134] }, 'lsit-full': { par: [94, 134] },
    'cx-curl': { wt: 'hand' }, 'cx-press': { wt: 'hand' }, 'cx-tri': { wt: 'kbhand' }, 'cx-squat': { wt: 'hand' }, 'cx-lunge': { wt: 'hand' }, 'cx-row': { wt: 'hand' }, 'cx-twist': { wt: 'kbhand' },
    'door-press': { door: 146 }, 'towel-pull': { towel: [['foot', 'hand'], ['foot2', 'hand2']] }, 'lsit-chair': { chairs: [70, 118, 112], gw: [[0.42, 0.42], [0.42, 0.42]] },
    'hv-kickback': { band: [['foot', 'foot2']], wall: 140 }, 'hv-abduct': { band: [['foot', 'foot2']], fz: [[0.12, 0.5], [0.1, 0.1]], gw: [[0.2, 0.2], [0.75, 0.75]] },
    'hv-punch': { band: [[[40, 56, 0.25], 'hand']] },
    'hv-row': { band: [[[196, 60, 0.18], 'hand']] },
    'hv-pallof': { band: [[[100, 64, 1.3], 'hand'], [[100, 64, 1.3], 'hand2']] },
    'hv-chestfly': { band: [[[52, 50, 0.85], 'hand']], gw: [[0.78, 0.12], [0.24, 0.24]] },
    'hv-revfly': { band: [['hand', 'hand2']], gw: [[0.2, 0.78], [0.2, 0.78]] },
    'hv-curl': { wt: 'hand', band: [['foot', 'hand'], ['foot2', 'hand2']] },
    'hv-sidebend': { wt: 'kbhand' },
    'hv-farmer': { wt: 'kbhand' },
    'hv-hkpress': { wt: 'kbhand' },
    'hv-chop': { wt: 'kbhand' },
    'hv-vup': { wt: 'kbhand' },
  };

  const f = n => n.toFixed(1);
  const line = (a, b, c, w) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const poly = (pts, c, w) => `<polyline points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

  function propsSvg(pr, j) {
    let s = '';
    const P = 'var(--prop)';
    if (pr.bar) { const [a, b, y] = pr.bar; s += line([a, y], [b, y], P, 5) + line([a, y], [a, 150], P, 3) + line([b, y], [b, 150], P, 3); }
    if (pr.rail) { const [a, b, y] = pr.rail; s += line([a, y], [b, y], P, 5) + line([a + 6, y], [a + 6, 150], P, 3) + line([b - 6, y], [b - 6, 150], P, 3); }
    if (pr.chair) { const [a, b, y] = pr.chair; s += `<rect x="${a}" y="${y}" width="${b - a}" height="6" rx="2" fill="${P}"/>` + line([a + 4, y], [a + 4, 150], P, 3) + line([b - 4, y], [b - 4, 150], P, 3); }
    if (pr.par) { const [x, y] = pr.par; s += line([x - 12, y], [x + 12, y], P, 4) + line([x - 9, y], [x - 12, 150], P, 3) + line([x + 9, y], [x + 12, 150], P, 3); }
    if (pr.wall) s += `<rect x="${pr.wall}" y="-14" width="10" height="164" fill="${P}" opacity=".55"/>`;
    if (pr.door) s += `<rect x="${pr.door}" y="-6" width="5" height="156" fill="${P}" opacity=".8"/><rect x="${pr.door - 30}" y="-10" width="35" height="5" fill="${P}" opacity=".8"/>`;
    if (pr.towel) for (const [a, b] of pr.towel) { const A = j[a], B = j[b]; if (A && B) s += line(A, B, '#e8dcc4', 4); }
    if (pr.chairs) { const [a, b, y] = pr.chairs; s += line([a, y], [b, y], P, 4) + line([a + 3, y], [a + 3, 150], P, 3) + line([b - 3, y], [b - 3, 150], P, 3); }
    if (pr.band) for (const [a, b] of pr.band) { const pt = e => typeof e === 'string' ? j[e] : [e[0], e[1]]; const A = pt(a), B = pt(b); if (A && B) s += line(A, B, '#2bb673', 2.5); if (typeof a !== 'string') s += line([a[0], a[1]], [a[0], 150], P, 2.5); }
    return s;
  }
  function weightSvg(kind, j) {
    const A = 'var(--accent)';
    if (!kind) return '';
    if (kind === 'feet') { const p = [(j.foot[0] + j.foot2[0]) / 2, Math.max(j.foot[1], j.foot2[1]) + 2]; return dumbbell(p, A); }
    if (kind === 'hand') return dumbbell([j.hand[0], j.hand[1] + 2], A);
    if (kind === 'kbhand') return `<circle cx="${f(j.hand[0])}" cy="${f(j.hand[1] + 9)}" r="8" fill="${A}"/><path d="M${f(j.hand[0] - 5)} ${f(j.hand[1] + 3)} q5 -8 10 0" stroke="${A}" stroke-width="3" fill="none"/>`;
    return '';
  }
  const dumbbell = (p, c) => `<rect x="${f(p[0] - 11)}" y="${f(p[1] - 3)}" width="22" height="6" rx="2" fill="${c}"/><rect x="${f(p[0] - 13)}" y="${f(p[1] - 7)}" width="6" height="14" rx="2" fill="${c}"/><rect x="${f(p[0] + 7)}" y="${f(p[1] - 7)}" width="6" height="14" rx="2" fill="${c}"/>`;

  // marker on the protruding side of a joint: kneecap (front of knee) / point of the elbow
  function tipDot(J, A, B, fb) {
    let vx = J[0] - (A[0] + B[0]) / 2, vy = J[1] - (A[1] + B[1]) / 2, L = Math.hypot(vx, vy);
    if (L < 1.5) { vx = fb[0]; vy = fb[1]; L = Math.hypot(vx, vy) || 1; }
    return `<circle cx="${f(J[0] + vx / L * 4.5)}" cy="${f(J[1] + vy / L * 4.5)}" r="2.6" fill="var(--mark, #2a8fa6)"/>`;
  }
  function figure(j, pr) {
    const INK = 'var(--fig)', FAR = 'var(--figfar)';
    return weightSvg(pr.wt === 'feet' ? 'feet' : null, j) +
      poly([j.sh, j.el2, j.hand2], FAR, 6) + poly([j.hip, j.kn2, j.foot2], FAR, 7) +
      poly([j.hip, j.kn, j.foot], INK, 7.5) + line(j.hip, j.sh, INK, 9) + tipDot(j.kn, j.hip, j.foot, j.front) +
      `<circle cx="${f(j.head[0])}" cy="${f(j.head[1])}" r="${HR}" fill="${INK}"/>` +
      `<circle cx="${f(j.head[0] + j.front[0] * 6)}" cy="${f(j.head[1] + j.front[1] * 6)}" r="2.8" fill="var(--accent)"/>` +
      poly([j.sh, j.el, j.hand], INK, 6.5) + tipDot(j.el, j.sh, j.hand, j.ep) + weightSvg(pr.wt !== 'feet' ? pr.wt : null, j);
  }

  function lerpJ(a, b, k) { const r = {}; for (const key in a) r[key] = [a[key][0] + (b[key][0] - a[key][0]) * k, a[key][1] + (b[key][1] - a[key][1]) * k]; return r; }
  const SWING = new Set(['wu-jacks', 'wu-arms', 'or-roll']);
  function straighten(j) {
    for (const [e, h] of [['el', 'hand'], ['el2', 'hand2']]) {
      const dx = j[h][0] - j.sh[0], dy = j[h][1] - j.sh[1], L = Math.hypot(dx, dy) || 1;
      j[e] = [j.sh[0] + dx / L * UA, j.sh[1] + dy / L * UA]; j[h] = [j.sh[0] + dx / L * (UA + FA), j.sh[1] + dy / L * (UA + FA)];
    }
  }
  const cache = {};
  function joints(id) {
    if (cache[id]) return cache[id];
    const p = POSES[id] || [STAND, STAND];
    return (cache[id] = [solve(p[0]), solve(p[1])]);
  }
  function svgInner(id, k) {
    const [A, B] = joints(id); const pr = PROPS[id] || {};
    const j = lerpJ(A, B, k); if (SWING.has(id)) straighten(j);
    return `<line x1="0" y1="152" x2="220" y2="152" stroke="var(--prop)" stroke-width="3" opacity=".6"/>` + propsSvg(pr, j) + figure(j, pr);
  }
  // public: static svg (k = 0..1), or animated holder
  const easeK = ph => { let k = ph < .5 ? ph * 2 : 2 - ph * 2; k = Math.min(1, Math.max(0, (k - .12) / .76)); return k * k * (3 - 2 * k); };
  window.Art = {
    has: id => !!POSES[id],
    pose(id, k) { const [A, B] = joints(id); const j = lerpJ(A, B, k); if (SWING.has(id)) straighten(j); return { j, pr: PROPS[id] || {} }; },
    easeK,
    svg(id, k = 1, cls = '') {
      return `<svg class="art ${cls}" viewBox="0 -16 220 172" role="img" aria-label="Exercise illustration" data-art="${id}">${svgInner(id, k)}</svg>`;
    },
    animate(root) {
      // animate every svg[data-anim] currently in the DOM; one loop
      if (Art._raf) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tick = (ts) => {
        const els = document.querySelectorAll('svg[data-anim]');
        if (!els.length) { Art._raf = 0; return; }
        const period = 2600, ph = (ts % period) / period;
        // ease: hold at ends
        let k = easeK(ph);
        els.forEach(el => { el.innerHTML = svgInner(el.dataset.art, k); });
        Art._raf = requestAnimationFrame(tick);
      };
      Art._raf = requestAnimationFrame(tick);
    },
    _raf: 0,
  };
})();
