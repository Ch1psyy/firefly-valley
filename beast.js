// Her mounts (v48): deer, fox, horse and bear. Each stands on its own skeleton of 34 to 41 bones:
//   front leg: shoulder blade, upper arm, forearm, cannon, pastern, hoof · hind leg: thigh, shin, cannon, pastern, hoof
//   back in four parts, neck in three, head, ears, tail, and the horse's mane
// Nothing here is a recorded clip. What the numbers follow:
//  - which foot comes down when (walk in four beats, trot in diagonal pairs, gallop with a moment in the air) and how long it stays, by the speed against the animal's size
//  - a standing knee is straight and locks; the fetlock sinks under the weight; in the air the knee folds first, then the leg reaches out and comes back a little before it lands
//  - in a hind leg the stifle and the hock can only bend together
//  - the blade slides on the ribs, the back rounds when the legs gather and opens when they reach
// Models look along +x, up is y; the game turns them
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, frac = (x) => x - Math.floor(x);
const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; }, ang = (v) => Math.atan2(v[1], v[0]), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const SIZE = { deer: 3.0, fox: 3.9, horse: 3.15, bear: 3.35 };   // metres for one unit of the model
const HOOF = { beat: { HL: [0, 0, 0], FL: [0.25, 0.5, 0.42], HR: [0.5, 0.5, 0.11], FR: [0.75, 1, 0.55] }, duty: [0.63, 0.44, 0.27], knee: [0.95, 1.15, 1.55], lift: [0.1, 0.17, 0.27], flex: 0.05, bob: [0.012, 0.035, 0.055], rock: 0.085, sink: 0.3, down: [0.58, 1.06, 1.46, 1.0] };
// half the thickness of each part of a leg (from the blade or the hip to the toe) and of the tail, in units of the model
const THICK = { deer: { F: [0.06, 0.056, 0.042, 0.035, 0.034], H: [0.127, 0.058, 0.038, 0.025, 0.019], T: [0.051, 0.04] }, fox: { F: [0.06, 0.035, 0.028, 0.017, 0.013], H: [0.099, 0.06, 0.024, 0.017, 0.012], T: [0.07, 0.1, 0.115, 0.09, 0.07] }, horse: { F: [0.067, 0.054, 0.036, 0.042, 0.038], H: [0.129, 0.06, 0.038, 0.043, 0.025], T: [0.04, 0.055, 0.075, 0.095, 0.09] }, bear: { F: [0.085, 0.065, 0.036, 0.022, 0.02], H: [0.12, 0.066, 0.036, 0.022, 0.018], T: [] } };
const KIND = {
  horse: HOOF,
  deer: { ...HOOF, knee: [1.0, 1.25, 1.7], lift: [0.12, 0.2, 0.32], duty: [0.62, 0.4, 0.24], flex: 0.07, bob: [0.012, 0.045, 0.085], rock: 0.1, down: [0.5, 0.95, 1.32, 0.8] },
  fox: { beat: { HL: [0, 0, 0], FL: [0.25, 0.5, 0.5], HR: [0.5, 0.5, 0.08], FR: [0.75, 1, 0.6] }, duty: [0.62, 0.42, 0.25], knee: [0.9, 1.1, 1.4], lift: [0.12, 0.18, 0.28], flex: 0.13, bob: [0.01, 0.035, 0.06], rock: 0.07, sink: 0, paw: true, down: [0.45, 0.85, 1.15, 0.75] },
  bear: { beat: { HL: [0, 0, 0], FL: [0.2, 0.32, 0.46], HR: [0.5, 0.5, 0.13], FR: [0.7, 0.82, 0.6] }, duty: [0.66, 0.54, 0.34], knee: [0.75, 0.9, 1.15], lift: [0.09, 0.13, 0.2], flex: 0.055, bob: [0.014, 0.02, 0.05], rock: 0.1, sink: 0, paw: true, flat: true, sway: 2.2, leap: 0.55, down: [0.32, 0.6, 0.85, 0.6] },
};
export function makeBeast(THREE, gltf, kind, clone) {
  const root = new THREE.Group(), obj = clone(gltf.scene), B = {}, bind = {}, size = SIZE[kind], K = KIND[kind], ex = gltf.parser?.json?.extras || {};
  root.add(obj); let saddle = null, body = null;
  obj.traverse((o) => { if (o.isBone) B[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (o.name === 'saddle') saddle = o; else body = o; } });
  for (const n in B) { let x = 0, y = 0, z = 0; for (let o = B[n]; o && o.isBone; o = o.parent) { x += o.position.x; y += o.position.y; z += o.position.z; } bind[n] = [x, y, z]; }
  const par = {}; for (const n in B) par[n] = B[n].parent?.isBone ? B[n].parent.name : null;
  const legs = ['HL', 'FL', 'HR', 'FR'].map((n) => {
    const front = n[0] === 'F', N = front ? 6 : 5, j = []; for (let i = 0; i < N; i++) j.push(bind[n + i]); j.push(ex.toe[n]); const v = j.slice(1).map((q, i) => [q[0] - j[i][0], q[1] - j[i][1]]), o = front ? 1 : 0;   // o: the shoulder blade comes before the leg itself
    return { n, front, j, v, o, scap: front ? v[0] : null, up: v[o], fo: v[o + 1], ca: v[o + 2], pa: v[o + 3], ho: v[o + 4], z: j[N - 1][2], toe: j[N], side: Math.sign(v[o][0] * v[o + 1][1] - v[o][1] * v[o + 1][0]) || 1, load: 0 };
  });
  const seat = ex.seat, hip = (bind.HL0[1] + bind.FL1[1]) / 2, tails = Object.keys(B).filter((n) => n.startsWith('tail')).sort(), manes = Object.keys(B).filter((n) => n.startsWith('mane')).sort();
  const tailV = tails.map((n, i) => { const a = bind[n], m = bind[tails[i + 1]], l = bind[tails[i - 1]]; return m ? [m[0] - a[0], m[1] - a[1]] : l ? [a[0] - l[0], a[1] - l[1]] : [-0.05, 0]; });
  const T = tails.map(() => ({ z: 0, vz: 0, y: 0, vy: 0 })), MN = manes.map(() => ({ x: 0, v: 0 }));
  const st = { ph: Math.random(), v: 0, acc: 0, sit: 0, air: 0, t: Math.random() * 20, turn: 0, look: 0, lookG: 0, graze: 0, slope: 0, idle: 'stand', idleT: 1 + Math.random() * 3, rest: 0, shake: 0, earL: 0, earR: 0, earT: 0, seatY: seat[1] * size, seatX: 0, pitch: 0, gallop: 0, beat: 0, roll: 0, land: 0, lF: 0, lH: 0, lieF: 0, lieH: 0, lie: false, lieT: 0, rear: 0, bow: 0, act: null, actT: 0, push: 0, y: 0 };
  // v59: what an animal does besides walking. The list comes from the free and shop animation packs (graze, alert, paw the ground, rear, lie down, doze, get up,
  // stretch, pounce) and the order of the movements from how the real ones do it: down in front first; a horse gets up in front first, a deer behind first
  const bell = (a, b0, c, d) => sm(a, b0, st.actT) * (1 - sm(c, d, st.actT)), ACT = { rear: 2.1, stand: 5.2, stamp: 1.1, paw: 2.3, pounce: 2.4, bow: 2.8 }, RMAX = { horse: 0.82, deer: 0.8, fox: 0.85, bear: 1.44 }[kind];
  const play = (n) => { if (st.act || st.lieF > 0.05 || !ACT[n]) return false; st.act = n; st.actT = 0; return true; };
  const E = new THREE.Euler(), GY = [0, 0, 0, 0], PIV = [bind.back[0], hip * 0.85];
  function update(dt, o = {}) {
    dt = Math.min(dt, 0.05); const e = (r) => 1 - Math.exp(-r * dt), H = hip * size; let v = o.speed || 0; const a0 = dt > 0 ? (v - st.v) / dt : 0; st.v = v; st.acc += (clamp(a0, -14, 14) - st.acc) * e(5); st.t += dt; const t = st.t;
    const tr = o.turn || 0; if (v < 0.5 && Math.abs(tr) > 0.15) v = Math.max(v, 0.9 * Math.min(1, Math.abs(tr)));   // turning on the spot it steps round
    if (st.air > 0.5 && !o.air) st.land = 1; st.land *= 1 - e(6);
    st.sit += ((o.sit || 0) - st.sit) * e(2.5); st.air += ((o.air ? 1 : 0) - st.air) * e(10); st.turn += (tr - st.turn) * e(4);
    const Fr = v / Math.sqrt(9.8 * H), G = sm(0.5, 0.75, Fr) + sm(1.15, 1.5, Fr), gi = Math.min(1, Math.floor(G)), gf = G - gi, tri = (q) => mix(q[gi], q[gi + 1], gf), run = clamp(G - 1, 0, 1), trot = clamp(1 - Math.abs(G - 1), 0, 1), walk = clamp(1 - G, 0, 1);
    const go = sm(0.08, 0.7, v), S = H * (0.92 + 1.12 * Math.min(Fr, 2.7)), duty = tri(K.duty); st.ph = frac(st.ph + dt * v / S); const ph = st.ph, cyc = (p, n = 1) => Math.cos((ph - p) * n * TAU);
    const stride = Math.min(S * duty / size, hip * 1.02) * go, lift = hip * tri(K.lift) * go, still = 1 - go;
    // standing about: it looks round, grazes, shakes itself, rests a hind leg
    if ((st.idleT -= dt) < 0) { const r = Math.random(), calm = !o.ridden && !o.alert && !o.near; st.idle = r < 0.3 ? 'stand' : r < 0.55 ? 'look' : r < 0.85 && calm ? 'graze' : r < 0.93 ? 'shake' : 'look'; st.idleT = st.idle === 'graze' ? 5 + Math.random() * 6 : st.idle === 'shake' ? 0.9 : 1.6 + Math.random() * 3; st.lookG = st.idle === 'look' ? (Math.random() - 0.5) * 1.7 : 0; if (calm && go < 0.05 && !st.act && !st.lie) { const q = Math.random(); if (q < 0.15) { st.lie = true; st.lieT = 14 + Math.random() * 16; } else if (q < 0.28) play(kind === 'fox' ? 'pounce' : kind === 'bear' ? 'stand' : 'paw'); else if (q < 0.35 && K.paw) play('bow'); }   // now and then it lies down, scrapes the ground, hunts a mouse or stretches
      if (Math.random() < 0.4) st.restG = Math.random() < 0.5 ? (Math.random() < 0.5 ? 'HL' : 'HR') : null; }
    const idle = still * (1 - st.sit), sniff = Math.max(o.sniff || 0, st.idle === 'graze' && !o.ridden && !o.alert && !o.near ? idle : 0); st.graze += (sniff - st.graze) * e(sniff > st.graze ? 1.8 : 3); st.look += (st.lookG * idle * (1 - st.graze) - st.look) * e(2.4); st.shake += ((st.idle === 'shake' ? idle : 0) - st.shake) * e(9); st.rest += ((st.restG && idle > 0.9 ? 1 : 0) - st.rest) * e(2);
    { // lying: wished by sleep or a long calm idle; anything that calls for its legs gets it up again
      if (st.lie && !o.sleep && (st.lieT -= dt) < 0) st.lie = false; if (o.sleep && still > 0.9) st.lie = true; if (o.ridden || o.want || o.alert || (o.near && !o.sleep) || o.air || o.speed > 0.3) st.lie = false;
      const go1 = (k, to, d) => { st[k] = clamp(st[k] + Math.sign(to - st[k]) * Math.min(Math.abs(to - st[k]), dt / d), 0, 1); };
      if (st.lie) { go1('lF', 1, K.paw ? 1.0 : 1.4); if (st.lF > (K.paw ? 0.5 : 0.7)) go1('lH', 1, 0.95); } else if (kind === 'deer') { go1('lH', 0, 0.7); if (st.lH < 0.4) go1('lF', 0, 1.1); } else { go1('lF', 0, K.paw ? 0.65 : 1.1); if (st.lF < 0.45) go1('lH', 0, 0.6); }
      const was = st.lieF; st.lieF = sm(0, 1, st.lF); st.lieH = sm(0, 1, st.lH); if (was > 0 && st.lieF === 0 && st.lieH === 0 && !o.want && !o.ridden) { st.idle = 'shake'; st.idleT = 0.9; if (K.paw && !o.near) play('bow'); }
      if (st.act) { st.actT += dt; if (st.actT > ACT[st.act] || (st.act !== 'rear' && (o.ridden || go > 0.5)) || o.air) st.act = null; } }
    const act = st.act, at = st.actT, rear = act === 'rear' ? bell(0.2, 0.62, 1.25, 1.95) : act === 'stand' ? bell(0.25, 1.1, 4.1, 5.1) : 0, bow = act === 'bow' ? bell(0.1, 0.8, 1.7, 2.6) : 0, stare = act === 'pounce' ? bell(0, 0.3, 0.55, 0.68) : 0, hopT = act === 'pounce' ? clamp((at - 0.66) / 0.5, 0, 1) : 0, hop = 4 * hopT * (1 - hopT), hopV = hop > 0 ? (0.5 - hopT) * 7 : 0;
    st.push = hop > 0 ? 2.2 * size / 3.9 : 0; const airU = Math.max(st.air, hop > 0 ? sm(0, 0.35, hop) : 0), vyU = hop > 0 ? hopV : (o.vy || 0), squat = (act === 'rear' || act === 'stand' ? bell(0, 0.2, 0.25, 0.6) * 0.1 : 0) + stare * 0.26;
    const chew = Math.max(st.graze, st.lieF * (kind === 'deer' && !o.sleep ? 0.6 : 0)) * Math.sin(t * 7) * 0.02, br = Math.sin(t * (1.5 + run * 3));
    // the ground under each foot, in the model's units
    if (o.ground) legs.forEach((L, i) => { GY[i] += (clamp(o.ground(L.toe[0], L.z) / size, -0.35, 0.35) - GY[i]) * e(16); }); else GY.fill(0);
    const gH = (GY[0] + GY[2]) / 2, gF = (GY[1] + GY[3]) / 2, sl = Math.atan2(gF - gH, legs[1].toe[0] - legs[0].toe[0]); st.slope += (sl - st.slope) * e(9); const slope = st.slope * (1 - st.air), gMid = mix(gH, gF, clamp((PIV[0] - legs[0].toe[0]) / (legs[1].toe[0] - legs[0].toe[0]), 0, 1)) - Math.abs(slope) * 0.03;
    const midH = duty / 2, rock = K.rock * run, bob = hip * go;
    // lying: how far each end sinks, and the lean while only one end is down
    const eF = legs[1].j[2], eH = legs[0].j[1], TK = THICK[kind], dF = eF[1] - Math.max(hip * (K.paw ? 0.15 : 0.17), TK.F[1] * 1.05), dH = eH[1] - Math.max(hip * (K.paw ? 0.2 : 0.25), TK.H[1] * 1.3), kneelY = clamp((eF[1] - Math.hypot(...legs[1].fo) - TK.F[2] * 1.1) / dF, 0.2, 0.9), dropF = K.paw ? st.lieF : kneelY * sm(0.02, 0.36, st.lF) + (1 - kneelY) * sm(0.5, 1, st.lF), lowF = -dF * Math.max(dropF, bow * 0.56), lowH = -dH * st.lieH, lieP = Math.atan2(lowF - lowH, eF[0] - eH[0]);
    const thR = rear * RMAX * (K.flat && o.ridden ? 0.45 : 1), up2 = K.flat && !o.ridden ? rear : 0, pitch = lieP + thR + hopV * 0.16 * sm(0, 0.3, hop) + slope * 0.92 + rock * cyc(0.2) + clamp(st.acc * 0.006, -0.05, 0.05) * go + airU * clamp(vyU * 0.04, -0.3, 0.32) + 0.012 * walk * go * Math.sin((ph - midH) * 2 * TAU);
    let bx = 0, by = gMid * (1 - st.air) - hip * (0.012 + 0.025 * trot + 0.05 * run) * go + bob * (walk * K.bob[0] * cyc(midH, 2) - trot * K.bob[1] * cyc(midH, 2) + run * K.bob[2] * cyc(0.93)) + br * hip * 0.003 * still - st.sit * hip * (K.flat ? 0.24 : K.paw ? 0.5 : 0.03) - st.land * hip * 0.12 - st.rest * hip * 0.008 - st.graze * hip * 0.02;
    { by += mix(lowH, lowF, clamp((PIV[0] - eH[0]) / (eF[0] - eH[0]), 0, 1)) + hop * hip * 0.95 - squat * hip; if (thR) { const hx = bind.hips[0] - PIV[0], hy = bind.hips[1] - PIV[1]; by += hy - (hx * Math.sin(thR) + hy * Math.cos(thR)) - hip * (up2 ? -0.13 : 0.06) * rear; bx = hx - (hx * Math.cos(thR) - hy * Math.sin(thR)) + hip * (up2 ? -0.26 : 0.1) * rear; } }   // rearing turns round the hips, not the middle
    const gather = K.flex * run * cyc(0.93) + airU * K.flex * (0.25 - 0.15 * clamp(vyU * 0.15, -1, 1));   // + rounded, the hind legs under it
    const sway = (K.sway || 1) * go * (walk + trot * 0.5), rollG = Math.sin((ph - midH + 0.25) * TAU) * 0.022 * sway; st.roll += (clamp(-st.turn * v * 0.05, -0.24, 0.24) - st.roll) * e(4);
    const A = { root: pitch };
    A.back = pitch - gather * 0.15; A.chest = pitch - gather * 0.55 - st.graze * 0.1; A.loin = pitch + gather * 0.7; A.hips = pitch + gather * 1.5 + st.rest * 0.02 - thR * (K.flat ? 0.1 : 0.24);
    // neck and head: the head stays level, nods in the walk, reaches in the gallop, goes down to the grass
    const nod = go * (walk * 0.05 * cyc(0.12, 2) + trot * 0.012 * cyc(0.1, 2) - run * 0.12 * cyc(0.62)), up = st.lieF * (st.lie ? 0 : 0.35) + 0, low = rear * (K.flat ? 0.05 : 0.42) - up + st.sit * (K.paw ? 0.35 : 0.85) * (1 - st.lieF) + (o.sleep ? st.lieH * (K.paw ? 0.9 : 0.75) : -st.lieH * 0.12) + bow * 0.2 + stare * 0.55 + run * (K.paw ? 0.2 : 0.3) + trot * go * 0.03 + (K.flat ? 0.12 * go : 0) - (o.alert || 0) * (kind === 'deer' ? 0.3 : 0.2) - st.air * 0.08, gz = Math.max(st.graze * (1 - st.lieF), act === 'pounce' ? bell(0.95, 1.2, 2.0, 2.35) * 1.3 : act === 'paw' ? bell(0.1, 0.5, 1.8, 2.2) * 0.45 : 0);   // down: how far each part of the neck and the head sink to the grass; the bend is shared by all of them, so no joint folds and the throat keeps its shape
   
    A.neck0 = A.chest + nod * 0.6 - low * 0.5 - gz * K.down[0]; A.neck1 = pitch * 0.8 + nod - low * 0.85 - gz * K.down[1]; A.neck2 = pitch * 0.6 + nod - low - gz * K.down[2]; A.head = slope * 0.4 + nod * 0.35 - low * 0.35 - gz * K.down[3] + chew + br * 0.008 * still + st.sit * 0.1;
    // places: from the middle of the back forward and backward
    const F2 = { root: (() => { const r = rot([-PIV[0], -PIV[1]], pitch); return [r[0] + PIV[0] + bx, r[1] + PIV[1] + by]; })() };
    for (const n of ['back', 'chest', 'neck0', 'loin', 'hips']) { const p = par[n], q = rot([bind[n][0] - bind[p][0], bind[n][1] - bind[p][1]], A[p]); F2[n] = [F2[p][0] + q[0], F2[p][1] + q[1]]; }
    B.root.position.set(F2.root[0], F2.root[1], 0);
    st.beat = 0;
    legs.forEach((L, li) => {
      const bn = L.front ? 'chest' : 'hips', j0 = L.n + 0, bq = rot([bind[j0][0] - bind[bn][0], bind[j0][1] - bind[bn][1]], A[bn]), P0 = [F2[bn][0] + bq[0], F2[bn][1] + bq[1]];
      const p = frac(ph - tri(K.beat[L.n]) + 2), land = p < duty; let dx, ly = 0, kn = 0, pas = 0, hoof = 0, reach = 0, load = 0;
      if (land) { const s = p / duty, off = sm(0.78, 1, s); dx = stride * (0.5 - s); load = Math.sin(Math.PI * clamp(s * 1.05, 0, 1)); hoof = -off * (K.paw ? 0.35 : 0.75) * go; pas = (load * K.sink * (0.55 + 0.6 * run + 0.25 * trot) - off * 0.35) * go; reach = 0.5 - s; }
      else { const s = (p - duty) / (1 - duty), u = Math.min(1, s / 0.86), x = u * u * (3 - 2 * u), over = s > 0.86 ? 0 : 0; dx = stride * (x * 1.07 - 0.5 - sm(0.86, 1, s) * 0.07 + over); reach = x - 0.5;   // out, and a little back before it lands
        const up = Math.sin(Math.PI * Math.pow(s, L.front ? 0.78 : 0.7)); ly = lift * up * (L.front ? 1 : 0.8) + hip * 0.02 * go * (1 - sm(0, 0.25, s)); kn = tri(K.knee) * go * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, s / 0.9), 0.82))), 1.15);
        const fold = Math.sin(Math.PI * Math.pow(Math.min(1, s / 0.92), 0.6)); pas = -(0.35 * (1 - sm(0, 0.2, s)) + (L.front ? 0.95 : 0.8) * fold * (K.paw ? 0.5 : 1)) * go; hoof = -((K.paw ? 0.35 : 0.75) * (1 - sm(0, 0.3, s)) + (L.front ? 1.35 : 1.0) * fold * (K.paw ? 0.6 : 1)) * go + 0.14 * sm(0.8, 0.95, s) * go * (K.paw ? 0 : 1); }
      L.load += (load - L.load) * 0.5; if (li < 4 && land && p / duty < 0.2) st.beat++;
      if (act === 'stamp' && L.n === 'FL') { const u = frac(at / 0.55), k = u < 0.6 ? sm(0, 0.55, u) : 1 - sm(0.6, 0.72, u); ly += hip * 0.3 * k; kn += 1.2 * k; pas -= 0.7 * k; hoof -= 0.8 * k; dx += hip * 0.08 * k; }   // up slowly, down hard, twice
      if (act === 'paw' && L.n === 'FL') { const u = frac(at / 0.72), on = bell(0, 0.2, 2.1, 2.3), f = u < 0.45 ? sm(0, 0.45, u) : 1 - sm(0.45, 1, u); dx += hip * (0.34 * f - 0.12) * on; ly += hip * 0.16 * Math.sin(Math.PI * clamp(u / 0.45, 0, 1)) * on; kn += 0.9 * Math.sin(Math.PI * clamp(u / 0.45, 0, 1)) * on; hoof -= 0.4 * (1 - f) * on; }
      if (rear > 0.01 && !L.front) dx += hip * (up2 ? (L.n === 'HL' ? 0.12 : 0) : 0.16 + (L.n === 'HL' ? 0.09 : -0.05)) * rear;
      if (st.rest > 0.01 && L.n === st.restG && !L.front) { const r = st.rest; dx += hip * 0.07 * r; hoof -= r * (K.paw ? 0.1 : 0.55); pas -= r * 0.25; }   // a hind hoof on its tip
      if (st.graze > 0.01 && L.front && !K.paw) dx += (L.n === 'FL' ? 0.11 : -0.07) * hip * st.graze;
      if (airU > 0.01) { const a = airU, rise = clamp(vyU * 0.2 + 0.2, 0, 1); const lp = K.leap || 0.85; dx = mix(dx, (L.front ? mix(0.34, 0.14, rise) * lp : mix(0.12, K.flat ? -0.4 : -0.55, rise)) * hip, a); ly = mix(ly, (L.front ? mix(0.12, 0.34, rise) * lp : K.flat ? mix(0.04, 0.0, rise) : mix(0.13, 0.02, rise)) * hip, a); kn = mix(kn, L.front ? mix(0.15, 1.25, rise) : 0, a); pas = mix(pas, K.paw ? -0.12 : mix(-0.35, -0.7, rise), a); hoof = mix(hoof, K.paw ? mix(L.front ? 0.12 : -0.05, L.front ? -0.45 : -0.95, rise) : mix(-0.3, -1.2, rise), a); }
      if (st.sit > 0.01 && K.paw) { const a = st.sit; dx = mix(dx, (L.front ? 0.26 : 0.2) * hip, a); kn = mix(kn, 0, a); }
      const grd = GY[li] * (1 - st.air) + slope * dx, foot = [L.toe[0] + dx, L.toe[1] + ly + grd]; hoof += slope * (1 - st.air); pas += slope * 0.7;
      const h2 = rot(L.ho, hoof), cof = [foot[0] - h2[0], foot[1] - h2[1]], p2 = rot(L.pa, pas), fet = [cof[0] - p2[0], cof[1] - p2[1]];
      let R = P0;
      if (L.front) { A[j0] = A.chest + clamp(reach, -0.5, 0.5) * 0.36 * Math.min(1, stride / (hip * 0.6)) + kn * 0.05 + st.air * 0.12; const q = rot(L.scap, A[j0]); R = [P0[0] + q[0], P0[1] + q[1] - L.load * hip * 0.012 * go]; }
      const i = L.o, n1 = L.n + i, n2 = L.n + (i + 1), n3 = L.n + (i + 2);
      if (L.front || K.flat) {   // two parts and a bend that is given: the knee in front, the heel of the bear
        if (L.front && !K.paw && st.lF > 0) { const D0 = Math.hypot(fet[0] - R[0], fet[1] - R[1]) - Math.hypot(...L.up) * 0.93; for (let g = 0; g < 40; g++) { const q = rot(L.ca, -kn); if (Math.hypot(L.fo[0] + q[0], L.fo[1] + q[1]) <= D0) break; kn += 0.05; } }   // the body comes down over a hoof that still stands: the knee gives way
        let c = L.front ? -kn : 0, tgt = fet, lo = L.fo;
        if (L.front) { const q = rot(L.ca, c); lo = [L.fo[0] + q[0], L.fo[1] + q[1]]; } else { const s = land ? p / duty : 1, m = (land ? -sm(0.45, 1, s) * 0.95 : -0.95 * (1 - sm(0.1, 0.75, (p - duty) / (1 - duty))) - 0.25 * Math.sin(Math.PI * (p - duty) / (1 - duty))) * go + slope - st.air * mix(0.12, 0.7, clamp((o.vy || 0) * 0.2 + 0.2, 0, 1)), q = rot(L.ca, m); A[n3] = m; tgt = [fet[0] - q[0], fet[1] - q[1]]; }
        let dv = [tgt[0] - R[0], tgt[1] - R[1]], D = Math.hypot(...dv); const l1 = Math.hypot(...L.up); let l2 = Math.hypot(...lo); const max = (l1 + l2) * 0.998; if (D > max) { dv = [dv[0] * max / D, dv[1] * max / D]; D = max; } D = Math.max(D, Math.abs(l1 - l2) * 1.04);
        const g = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), a1 = ang(dv) - L.side * g, k1 = [Math.cos(a1) * l1, Math.sin(a1) * l1], q2 = wrap(Math.atan2(dv[1] - k1[1], dv[0] - k1[0]) - ang(lo));
        A[n1] = wrap(a1 - ang(L.up)); A[n2] = q2; if (L.front) A[n3] = q2 + c;
      } else {   // stifle and hock bend together: one number for both, found so that the foot is where it should be
        const dv = [fet[0] - R[0], fet[1] - R[1]], D = Math.hypot(...dv), kk = 1.12, sum = (f) => { const a = rot(L.fo, -f), b = rot(L.ca, -f + kk * f); return [L.up[0] + a[0] + b[0], L.up[1] + a[1] + b[1]]; }; let lo = -0.42, hi = 1.5;
        for (let q = 0; q < 14; q++) { const m = (lo + hi) / 2; if (Math.hypot(...sum(m)) > D) lo = m; else hi = m; }
        const f = (lo + hi) / 2, a1 = wrap(ang(dv) - ang(sum(f))); A[n1] = a1; A[n2] = a1 - f; A[n3] = a1 - f + kk * f;
      }
      // a leg that cannot reach lifts its heel: the last bones point at where the foot stands
      let q = R; for (const [n, vv] of [[n1, L.up], [n2, L.fo], [n3, L.ca]]) { const w = rot(vv, A[n]); q = [q[0] + w[0], q[1] + w[1]]; }
      const miss = Math.hypot(q[0] - fet[0], q[1] - fet[1]); if (miss > 0.004) { const w = [cof[0] - q[0], cof[1] - q[1]]; pas = mix(pas, wrap(ang(w) - ang(L.pa)), Math.min(1, miss * 40)); }
      A[L.n + (i + 3)] = pas; A[L.n + (i + 4)] = hoof;
      const pose = (k, ds) => { const vs = [L.up, L.fo, L.ca, L.pa, L.ho]; ds.forEach((d, q) => { const n = L.n + (i + q), g = ang(d) - ang(vs[q]); A[n] = A[n] + wrap(g - A[n]) * k; }); }, kneel = L.front && !K.paw ? (L.n === 'FL' ? sm(0.02, 0.34, st.lF) : sm(0.22, 0.54, st.lF)) : 0, lk = L.front ? K.paw ? st.lieF : sm(0.5, 0.95, st.lF) : st.lieH, off = L.side0 = L.n[1] === 'L' ? 1 : -1;
      if (kneel > 0.001) { const b = Math.sin(Math.PI * kneel); pose(kneel, [[-0.12, -1], [0.06 + b * 1.0, -1], [-0.97, -0.1 - b * 0.25], [-0.93, -0.12 - b * 0.4], [-0.85, -0.2 - b * 0.7]]); }   // the knee comes up and forward, the hoof hangs behind it, then the knee goes down on the grass
      if (lk > 0.001) pose(lk, !L.front ? [[0.72, -0.62], [-0.86, -0.42], [0.97, -0.1], [0.98, -0.16], [0.95, -0.3]] : K.paw ? [[-0.55, -0.8], [0.97, -0.22], [0.99, -0.04], [0.99, -0.08], [0.98, -0.12]] : [[-0.35, -0.9], [0.93, -0.3 + off * 0.03], [-0.98, -0.12], [-0.95, 0.05], [-0.8, 0.1]]);
      if (bow > 0.001 && L.front) pose(bow, [[-0.05, -1], [0.86, -0.51], [0.9, -0.42], [0.97, -0.24], [1, -0.02]]);
      if (rear > 0.001 && L.front) { const w = Math.sin(at * 8.5 + (off > 0 ? 0 : 2.1)) * (act === 'rear' ? 1 : 0.12); pose(Math.min(1, rear * 1.3), K.flat ? [[0.1, -1], [0.8, -0.6 + w * 0.2], [0.62, -0.78], [0.5, -0.87], [0.45, -0.9]] : [[0.28, -0.96], [0.95, -0.12 + w * 0.42], [0.12 + w * 0.3, -1], [-0.35, -0.95], [-0.5, -0.85]]); }
      const gk = clamp(Math.max(lk * 5, sm(0.04, 0.22, kneel), L.front ? bow * 5 : 0), 0, 1);
      if (gk > 0) {   // from the shoulder or the hip down: a part that would end in the ground is turned up until it lies on it
        const vs = [L.up, L.fo, L.ca, L.pa, L.ho], tk = TK[L.front ? 'F' : 'H'], lean = Math.abs(L.z) * 0.09 * st.lieH; let q = R;
        vs.forEach((v0, m) => { const n = L.n + (i + m), len = Math.hypot(...v0), r = (m < 4 ? (tk[m] + tk[m + 1]) / 2 : tk[4]) * gk + lean; let w = rot(v0, A[n]);
          const fl = r + GY[li] + slope * (q[0] + w[0] - L.toe[0]); if (q[1] + w[1] < fl) { const s = clamp((fl - q[1]) / len, -1, 1), c = Math.sqrt(1 - s * s) * (w[0] < 0 ? -1 : 1); w = [c * len, s * len]; A[n] = wrap(ang(w) - ang(v0)); }
          q = [q[0] + w[0], q[1] + w[1]]; });
      }
    });
    const T1 = st.turn, side = st.look + (act === 'stand' ? Math.sin(at * 1.7) * 0.7 * rear : 0) + (o.sleep && K.paw ? st.lieH * 0.75 : 0), shk = st.shake * Math.sin(t * 26);
    for (const n in B) {
      if (n.startsWith('tail') || n.startsWith('mane')) continue; const pa = par[n] ? A[par[n]] ?? 0 : 0; let z = wrap((A[n] ?? pa) - pa), y = 0, x = 0;
      if (n === 'root') x = st.roll + (st.lieH * (K.paw ? 0 : 0.09)) + stare * Math.sin(at * 22) * 0.03; else if (n === 'loin') { y = -T1 * 0.1; x = rollG * 0.6; } else if (n === 'hips') { y = -T1 * 0.12 + Math.sin(ph * TAU) * 0.03 * sway; x = rollG * 1.5 + (st.rest * (st.restG === 'HL' ? 0.05 : -0.05)); } else if (n === 'chest') { y = T1 * 0.12 - Math.sin(ph * TAU) * 0.025 * sway; x = -rollG * 1.2; }
      else if (n.startsWith('neck')) { y = T1 * 0.17 + clamp(side, -1.1, 1.1) * 0.24; x = shk * 0.1; } else if (n === 'head') { y = T1 * 0.1 + side * 0.26; x = side * 0.1 + shk * 0.3 - st.roll * 0.5; }
      else if (n === 'earL' || n === 'earR') { const s = n === 'earL' ? 1 : -1, q = st[n]; z = -q * 0.35 + run * 0.45 + shk * 0.3; y = s * (q * 0.7 - run * 0.2); x = s * run * 0.12; }
      B[n].quaternion.setFromEuler(E.set(x, y, z, 'YXZ'));
    }
    if ((st.earT -= dt) < 0) { st.earT = 0.5 + Math.random() * 2.2; st.earGL = Math.random() < 0.5 ? 0 : Math.random() * 1.2 - 0.4; st.earGR = Math.random() < 0.6 ? st.earGL : Math.random() * 1.2 - 0.4; } st.earL += ((st.earGL || 0) - st.earL) * e(14); st.earR += ((st.earGR || 0) - st.earR) * e(12);
    // tail and mane hang on springs: they answer a moment later, the tip last
    const fly = clamp(v / (3.2 * Math.sqrt(9.8 * H)), 0, 1), wave = Math.sin(t * 0.7), swish = Math.max(0, Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2) - 0.55) * 2.2, hap = o.happy ? 1 : 0, carry = kind === 'horse' ? [0.75, 0.5, 0.28, 0.18, 0.1] : kind === 'fox' ? [0.3, 0.2, 0.08, 0.02, -0.06] : [0.1, 0.05];
    let ta = A.hips, tq = [0, 0]; if (tails.length) { const q = rot([bind[tails[0]][0] - bind.hips[0], bind[tails[0]][1] - bind.hips[1]], A.hips); tq = [F2.hips[0] + q[0], F2.hips[1] + q[1]]; }
    tails.forEach((n, i) => { const q = T[i], lead = i ? T[i - 1] : null, k = 90 - i * 12, c = 9; const gz2 = -(carry[i] || 0) * (0.16 * go * trot + fly * 0.95) - (i ? 0 : A.hips - slope) * 0.8 - by * 0 + Math.sin((ph * (run > 0.5 ? 1 : 2) - i * 0.13) * TAU) * 0.07 * go + st.air * -0.12 + (lead ? lead.z * 0.25 : 0), gy = -T1 * 0.3 + (still * swish * Math.sin(t * 5.2 - i * 0.7) * 0.3 + hap * Math.sin(t * 11 - i * 0.5) * 0.3 + go * Math.sin((ph - i * 0.1) * TAU) * 0.07 + wave * 0.03) + (lead ? lead.y * 0.35 : 0);
      q.vz += (k * (gz2 - q.z) - c * q.vz) * dt; q.z += q.vz * dt; q.vy += (k * (gy - q.y) - c * q.vy) * dt; q.y += q.vy * dt; let z = clamp(q.z, -1.2, 1); const tk = TK.T[i];
      if (tk && st.air < 0.3) { const v0 = tailV[i], len = Math.hypot(...v0), r = (tk + (TK.T[i + 1] ?? tk)) / 2; let w = rot(v0, ta + z); const fl = r + (GY[0] + GY[2]) / 2 + slope * (tq[0] + w[0] - legs[0].toe[0]); if (tq[1] + w[1] < fl) { const s = clamp((fl - tq[1]) / len, -1, 1), c = Math.sqrt(1 - s * s) * (w[0] > 0 ? 1 : -1); w = [c * len, s * len]; z = clamp(wrap(ang(w) - ang(v0) - ta), -1.7, 1.7); w = rot(v0, ta + z); } tq = [tq[0] + w[0], tq[1] + w[1]]; ta += z; }
      B[n].quaternion.setFromEuler(E.set(0, q.y, z, 'YXZ')); });
    manes.forEach((n, i) => { const q = MN[i], g = -(0.1 + 0.25 * fly) * go * (1 + Math.sin((ph * (run > 0.5 ? 1 : 2) - i * 0.12) * TAU)) + shk * 0.7 - st.roll + Math.sin(t * 1.3 + i) * 0.03; q.v += (70 * (g - q.x) - 7 * q.v) * dt; q.x += q.v * dt; B[n].quaternion.setFromEuler(E.set(clamp(q.x, -0.9, 0.5), 0, -fly * 0.35 - (A['neck' + i] || 0) * 0.6, 'YXZ')); });
    const w = rot([seat[0] - bind.back[0], seat[1] - bind.back[1]], A.back); st.seatX = (F2.back[0] + w[0]) * size; st.seatY = (F2.back[1] + w[1]) * size; st.pitch = A.back; st.gallop = run; st.gait = G * go; st.phase = ph; st.vy = 0;
    return st;
  }
  root.scale.setScalar(size); obj.rotation.y = -Math.PI / 2;
  if (saddle) { saddle.visible = false; saddle.material.side = THREE.DoubleSide; }
  update(0, {});
  return { play, root, B, body, saddle, st, update, size, seat0: seat[1] * size, halfWidth: (ex.width || 0.12) * size, seatOff: seat[0] * size };
}
