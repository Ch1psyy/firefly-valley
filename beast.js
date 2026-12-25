// Her mounts (v47): deer, fox, horse and bear, made for the game, each on its own skeleton (spine, neck, head, tail, four legs of four bones).
// Nothing here is a recorded clip. The feet are put on the ground first and the legs follow, so a foot that stands does not slide:
//  - the beat (walk, trot, gallop) comes from the speed measured against the animal's own size, as with real animals
//  - a front leg folds its elbow back and its knee forward, a hind leg its stifle forward and its hock back
//  - back, neck, head and tail move on top of that. Models look along +x, up is y; the game turns them
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export const SIZE = { deer: 2.35, fox: 2.95, horse: 2.5, bear: 2.55 };   // metres for one unit of the model
// when each foot comes down, as a part of the stride: walk, trot, gallop
const BEAT = { HL: [0, 0, 0], FL: [0.25, 0.5, 0.42], HR: [0.5, 0.5, 0.11], FR: [0.75, 1, 0.55] }, DUTY = [0.64, 0.46, 0.3];
export function makeBeast(THREE, gltf, kind, clone) {
  const root = new THREE.Group(), obj = clone(gltf.scene), B = {}, bind = {}, size = SIZE[kind], ex = gltf.parser?.json?.extras || {};
  root.add(obj); let saddle = null, body = null;
  obj.traverse((o) => { if (o.isBone) B[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (o.name === 'saddle') saddle = o; else body = o; } });
  const at = (b) => { let x = 0, y = 0, z = 0; for (let o = b; o && o.isBone; o = o.parent) { x += o.position.x; y += o.position.y; z += o.position.z; } return [x, y, z]; };
  for (const n in B) bind[n] = at(B[n]);
  const legs = ['HL', 'FL', 'HR', 'FR'].map((n) => {
    const p = [0, 1, 2, 3].map((i) => bind[n + i]), d = (a, b) => [b[0] - a[0], b[1] - a[1]], up = d(p[0], p[1]), fo = d(p[1], p[2]), ca = d(p[2], p[3]);
    return { n, front: n[0] === 'F', p, up, fo, ca, l1: Math.hypot(...up), l2: Math.hypot(...fo), a1: Math.atan2(up[1], up[0]), a2: Math.atan2(fo[1], fo[0]), side: Math.sign(up[0] * fo[1] - up[1] * fo[0]) || 1 };
  });
  const seat = ex.seat || [0, 0.6, 0], hip = (bind.HL0[1] + bind.FL0[1]) / 2, tails = Object.keys(B).filter((n) => n.startsWith('tail')).sort(), restY = B.root.position.y;
  const st = { ph: Math.random(), g: 0, sit: 0, air: 0, t: Math.random() * 20, turn: 0, look: 0, lookT: 0, seatY: seat[1] * size, seatX: 0, pitch: 0 };
  const E = new THREE.Euler();
  const heavy = kind === 'bear' ? 1 : 0;
  function update(dt, o = {}) {
    const v = o.speed || 0, H = hip * size, Fr = v / Math.sqrt(9.8 * H); st.t += dt; const t = st.t;
    st.sit += ((o.sit || 0) - st.sit) * Math.min(1, 3 * dt); st.air += ((o.air ? 1 : 0) - st.air) * Math.min(1, 9 * dt); st.turn += ((o.turn || 0) - st.turn) * Math.min(1, 5 * dt);
    // 0 walk, 1 trot, 2 gallop
    const G = sm(0.55, 0.85, Fr) + sm(1.35, 1.8, Fr), gi = Math.min(1, Math.floor(G)), gf = G - gi, three = (a) => mix(a[gi], a[gi + 1], gf), run = clamp(G - 1, 0, 1), trot = 1 - Math.abs(G - 1);
    const go = sm(0.05, 0.6, v), S = H * (0.95 + 1.15 * Math.min(Fr, 2.6)), duty = three(DUTY); st.ph = (st.ph + dt * v / S) % 1; const ph = st.ph;
    const T = Math.min(S * duty / size, hip * 1.12) * go, lift = hip * mix(mix(0.13, 0.2, clamp(G, 0, 1)), 0.3, run) * go * (1 - heavy * 0.25);
    const br = Math.sin(t * 1.7) * (1 - go);
    let by = -hip * (0.02 + 0.035 * run) * go + Math.cos(ph * 2 * TAU) * hip * (0.012 + 0.03 * trot) * go * (1 - run) + Math.sin((ph + 0.1) * TAU) * hip * 0.085 * run + br * hip * 0.004 - st.sit * hip * 0.42;
    const pitch = Math.sin((ph + 0.32) * TAU) * 0.085 * run + st.air * clamp((o.vy || 0) * 0.035, -0.26, 0.26), flex = Math.sin((ph + 0.18) * TAU) * (0.13 + 0.05 * heavy) * run + st.air * 0.05;
    by += st.air * hip * 0.05;
    const roll = Math.sin(ph * TAU) * (0.02 + heavy * 0.02) * go * (1 - run), yaw = Math.sin(ph * TAU) * 0.035 * go * (1 - run);
    // the back: angles in the side plane, each from the ground
    const A = { root: pitch };
    A.hips = pitch - flex; A.spine = pitch; A.chest = pitch + flex * 0.7;
    if ((st.lookT -= dt) < 0) { st.lookT = 2 + Math.random() * 4; st.lookG = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 0.9; } st.look += ((st.lookG || 0) * (1 - go) * (1 - st.sit * 0.6) - st.look) * Math.min(1, 2.2 * dt);
    const nod = (Math.cos(ph * 2 * TAU + 0.8) * 0.045 * (1 - run) + Math.sin((ph + 0.42) * TAU) * 0.13 * run) * go, down = -(o.sniff || 0) * 0.75 - st.sit * 0.5 - run * 0.24 - heavy * 0.06 * go + (o.alert || 0) * 0.12 - st.air * 0.1;
    A.neck0 = pitch + flex * 0.4 + (nod + down) * 0.45; A.neck1 = pitch + (nod + down) * 0.85; A.neck2 = pitch * 0.6 + nod * 0.5 + down * 0.95; A.head = pitch * 0.3 + down * (o.sniff ? 0.75 : 0.35) + run * 0.05 + br * 0.01;
    // where the shoulder and the hip are now
    const R0 = [0, hip * 0.8], pose = (n) => {   // place and angle of a bone, walking down from the root
      const c = []; for (let b = B[n]; b && b.isBone; b = b.parent) c.unshift(b.name); let x = 0, y = 0, a = pitch; const r = rot(-R0[0], -R0[1], pitch); x = r[0] + R0[0]; y = r[1] + R0[1] + by;
      for (let i = 1; i < c.length; i++) { const p = bind[c[i]], q = bind[c[i - 1]], w = rot(p[0] - q[0], p[1] - q[1], a); x += w[0]; y += w[1]; a = A[c[i]] ?? a; } return [x, y, a]; };
    { const r = rot(-R0[0], -R0[1], pitch); B.root.position.set(r[0] + R0[0], r[1] + R0[1] + by, 0); }
    for (const L of legs) {
      const base = B[L.n + 0].parent.name, bp = pose(base), w = rot(bind[L.n + 0][0] - bind[base][0], bind[L.n + 0][1] - bind[base][1], bp[2]), hx = bp[0] + w[0], hy = bp[1] + w[1];
      let p = (ph - three(BEAT[L.n]) + 2) % 1, dx, ly = 0, ca = 0, toe = 0;
      if (p < duty) { const s = p / duty; dx = T * (0.5 - s); ca = (L.front ? 0.28 : 0.2) * dx / hip; toe = -sm(0.72, 1, s) * 0.45 * go; ly = sm(0.75, 1, s) * hip * 0.03 * go; }   // on the ground: it goes back exactly as fast as she rides
      else { const s = (p - duty) / (1 - duty), e = s - Math.sin(s * TAU) / TAU * 0.75, k = Math.sin(Math.PI * Math.pow(s, 0.85)); dx = T * (e - 0.5); ly = lift * k; ca = (L.front ? -(0.75 + 0.45 * run) * k : -(0.45 + 0.35 * run) * Math.sin(Math.PI * Math.pow(s, 0.65))) * go + (L.front ? 0.28 : 0.2) * dx / hip; toe = -(0.45 * (1 - s) + (L.front ? 0.9 : 0.6) * k) * go; }
      if (st.air > 0.01) { const a = st.air; dx = mix(dx, (L.front ? 0.42 : -0.42) * hip, a); ly = mix(ly, (L.front ? 0.34 : 0.2) * hip, a); ca = mix(ca, L.front ? -0.7 : -0.9, a); toe = mix(toe, -0.8, a); }
      if (st.sit > 0.01) { const a = st.sit; dx = mix(dx, (L.front ? 0.2 : 0.16) * hip, a); ca = mix(ca, L.front ? 0.5 : 0.75, a); }
      const tx = L.p[3][0] + dx, ty = L.p[3][1] + ly, c = rot(L.ca[0], L.ca[1], ca); let kx = tx - c[0], ky = ty - c[1];
      let vx = kx - hx, vy = ky - hy, D = Math.hypot(vx, vy); const lim = (L.l1 + L.l2) * 0.995; if (D > lim) { vx *= lim / D; vy *= lim / D; D = lim; } D = Math.max(D, Math.abs(L.l1 - L.l2) * 1.05);
      const g = Math.acos(clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1)), a1 = Math.atan2(vy, vx) - L.side * g, ex_ = Math.cos(a1) * L.l1, ey = Math.sin(a1) * L.l1, a2 = Math.atan2(vy - ey, vx - ex_);
      const q1 = a1 - L.a1, q2 = a2 - L.a2; kx = hx + vx; ky = hy + vy; const far = Math.hypot(tx - kx, ty - ky) > 1e-6 ? Math.atan2(ty - ky, tx - kx) - Math.atan2(L.ca[1], L.ca[0]) : ca;   // out of reach: the cannon points at the foot
      A[L.n + 0] = q1; A[L.n + 1] = q2; A[L.n + 2] = far; A[L.n + 3] = toe + st.sit * (L.front ? 0.2 : 0.1);
    }
    for (const n in B) { if (n.startsWith('tail')) continue; const pa = B[n].parent?.isBone ? A[B[n].parent.name] || 0 : 0; let z = (A[n] ?? pa) - pa, y = 0, x = 0; z = Math.atan2(Math.sin(z), Math.cos(z));
      if (n === 'hips') { y = yaw; x = roll; } else if (n === 'chest') { y = -yaw * 1.6 + st.turn * 0.1; x = -roll * 1.6; } else if (n === 'neck0' || n === 'neck1' || n === 'neck2') y = st.turn * 0.16 + st.look * 0.28; else if (n === 'head') { y = st.look * 0.3 + st.turn * 0.1; x = st.look * 0.12; }
      B[n].quaternion.setFromEuler(E.set(x, y, z, 'YXZ')); }
    tails.forEach((n, i) => { const k = (i + 1) / tails.length, hap = o.happy ? 1 : 0; B[n].quaternion.setFromEuler(E.set(0, Math.sin(t * (hap ? 9 : 1.6 + go * 3) - i * 0.8) * (0.09 + hap * 0.2 + go * 0.03) + st.turn * 0.12, (i ? 0 : -(A.hips || 0)) + Math.sin(ph * 2 * TAU - i * 0.9) * 0.05 * go - run * (kind === 'fox' ? 0.13 : kind === 'horse' ? 0.24 : 0.1) * (i < 2 ? 1 : 0.3) - st.air * 0.1 + Math.sin(t * 0.9 - i) * 0.03, 'YXZ')); });
    const s = pose('spine'), w = rot(seat[0] - bind.spine[0], seat[1] - bind.spine[1], s[2]); st.seatX = (s[0] + w[0]) * size; st.seatY = (s[1] + w[1]) * size; st.pitch = s[2]; st.gallop = run;
    return st;
  }
  root.scale.setScalar(size); obj.rotation.y = -Math.PI / 2;
  if (saddle) { saddle.visible = false; saddle.material.side = THREE.DoubleSide; }
  update(0, {});
  return { root, B, body, saddle, st, update, size, seat0: seat[1] * size, halfWidth: (ex.width || 0.12) * size, seatOff: seat[0] * size };
}
