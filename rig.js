// Her body as a rig that can be posed by hand: arms that reach with the palm and not with the wrist, a forearm that turns the hand as a real one does,
// fingers that close until they touch, legs that bend under her, and the small helper joints that keep the skin whole (their rules were read from her recorded moves: rig.json).
export function makeBody(THREE, root, rig, ex) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), angD = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
  const bone = (n) => root.getObjectByName(n), B = {}; root.traverse((o) => { if (o.name) B[o.name] = o; });
  const aQ = (ax, a) => Q().setFromAxisAngle(ax, a), ID = Q();
  const part = (q, t, out = Q()) => { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const s = Math.hypot(q.x, q.y, q.z), a = Math.atan2(s, q.w) * t; return s < 1e-7 ? out.identity() : out.set(q.x / s * Math.sin(a), q.y / s * Math.sin(a), q.z / s * Math.sin(a), Math.cos(a)); };   // a share t of a turn; it may be more than whole or less than nothing
  const twistOf = (q, ax, out = Q()) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; out.set(ax.x * d, ax.y * d, ax.z * d, q.w); const l = Math.hypot(d, q.w); return l < 1e-7 ? out.identity() : out.set(out.x / l, out.y / l, out.z / l, out.w / l); };
  const vecOf = (q, out) => { const s = q.w < 0 ? -1 : 1, n = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(n, q.w * s); return n < 1e-7 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar(s * a / n); };
  // ---- the recorded move does not write a still joint again: what was laid over it is taken off before the next picture
  const kept = new Map(), keep = (o) => { if (!kept.has(o)) kept.set(o, [o.quaternion.clone(), o.position.clone()]); return o; }, putBack = () => { for (const [o, [q, p]] of kept) { o.quaternion.copy(q); o.position.copy(p); } kept.clear(); };
  const wq = (o, out) => out.setFromRotationMatrix(o.matrixWorld), wp = (o, out) => out.setFromMatrixPosition(o.matrixWorld), her = Q(), pq = Q(), t1 = V(), t2 = V(), t3 = V(), q1 = Q(), q2 = Q(), q3 = Q();
  // turn a joint about an axis of her own frame (x to her left, y up, z ahead)
  const turn = (o, axis, a) => { if (Math.abs(a) < 1e-4) return; keep(o); wq(root, her); t1.copy(axis).applyQuaternion(her); q1.setFromAxisAngle(t1, a); o.parent.updateWorldMatrix(true, false); wq(o.parent, pq); q2.copy(pq).invert().multiply(q1).multiply(pq); o.quaternion.premultiply(q2); };
  const settle = (o) => o.updateWorldMatrix(false, true);

  // ---- arms
  const v3 = (a) => V(...a), ARM = {}, restQ = {}; for (const n of Object.keys(ex.fist)) restQ[n] = B[n].quaternion.clone();
  for (const s of ['l', 'r']) {
    const S = s.toUpperCase(), r = rig[s], a = ARM[s] = { s, side: s === 'l' ? 1 : -1, C: B['clavicle_' + s], Sc: B[S + '_Scapula'], U: B['upperarm_' + s], L: B['lowerarm_' + s], R: B[S + '_Radius'], H: B['hand_' + s], Fo: [1, 2, 3].map((i) => B[S + '_FoTw' + i]), Wr: B[S + '_WristH'], El: [1, 2].map((i) => B[S + '_ElbowH' + i]), Up: [0, 1, 2, 3].map((i) => B[S + '_UpTw' + i]), Sh: [1, 2].map((i) => B[S + '_ShoulderH' + i]),
      rad: v3(r.rad), olec: v3(r.olec), off: v3(r.radRest).sub(v3(r.olec)), up: v3(r.up), hin: v3(r.elbow), rest: B['hand_' + s].quaternion.clone(), phi: null, psi: 0 };
    a.f = v3(r.radRest).add(a.H.position);   // the wrist in the forearm's frame: it lies on the axis the forearm turns about, so turning the hand never moves the wrist
    const at = (n) => a.H.worldToLocal(wp(B[n + '_' + s], V())); root.updateWorldMatrix(true, true); a.D = at('middle_01').setZ(0).normalize(); const th = at('index_01').sub(at('pinky_01')); a.T = V(0, 0, Math.sign(th.z)); a.N = V().crossVectors(a.D, V(0, 0, 1)); if (a.N.dot(v3(ex.grip[s])) < 0) a.N.negate(); a.X = V().crossVectors(a.D, a.N);
    a.Mi = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a.D, a.N, a.X)).invert(); a.palm = a.D.clone().multiplyScalar(0.078).addScaledVector(a.N, 0.0205); a.fist = v3(ex.grip[s]);   // the middle of the palm's skin; the middle of a closed fist
    a.flexAx = a.T.clone().applyQuaternion(a.rest); a.devAx = a.N.clone().applyQuaternion(a.rest);
  }
  // the turn of a hand whose fingers point along d and whose palm faces n
  const handQ = (s, d, n, out = Q()) => { const a = ARM[s], D = d.clone().normalize(), N = n.clone().addScaledVector(D, -n.dot(D)).normalize(), X = V().crossVectors(D, N); return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(D, N, X)).multiply(a.Mi); };
  const LIM = { tw: 1.45, flex: 1.3, dev: 0.45 }, S0 = V(), P = V(), dir = V(), pole = V(), side2 = V(), E = V(), w0 = V(), xl = V(), yl = V(), zl = V(), m4 = new THREE.Matrix4(), Uw = Q(), Lw = Q(), Ml = Q(), Rt = Q(), Tq = Q(), Sq = Q(), sv = V(), A1 = V(), A2 = V();
  function solve(a, phi, Rh, out) {   // one place of the elbow on its circle: what it asks of the forearm and the wrist
    A1.copy(pole).multiplyScalar(Math.cos(phi)).addScaledVector(side2, Math.sin(phi)); A2.crossVectors(dir, A1); Uw.setFromRotationMatrix(m4.makeBasis(dir, A1, A2)).multiply(Ml); Lw.copy(Uw).multiply(Rt); q1.copy(Lw).invert().multiply(Rh).multiply(q2.copy(a.rest).invert()); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
    twistOf(q1, a.rad, Tq); const tw = 2 * Math.atan2(Tq.x * a.rad.x + Tq.y * a.rad.y + Tq.z * a.rad.z, Tq.w); Sq.copy(Tq).invert().multiply(q1); vecOf(Sq, sv); out.tw = angD(0, tw); out.flex = sv.dot(a.flexAx); out.dev = sv.dot(a.devAx); return out;
  }
  const cand = {}, chest = V();
  // the palm (or the fist) of hand s goes to p, turned as rot says; k: how much of it, 0 leaves the recorded arm
  function arm(s, p, rot, k, { dt = 1, at = 'palm', roll = 0.95 } = {}) {
    const a = ARM[s]; if (k < 0.004) { a.short = 0; a.phi = null; a.psi = 0; return; } for (const o of [a.C, a.U, a.L, a.R, a.H, ...a.Fo, a.Wr, ...a.El, ...a.Up, ...a.Sh]) keep(o);
    wq(root, her); wp(a.U, S0); wq(a.H, q3); const Rh = q3.clone().slerp(rot, k), hand0 = wp(a.H, V()), local = a[at], goal = t3.copy(local).applyQuaternion(rot).negate().add(p).clone(), reach = a.L.position.length() + a.f.length();
    // the shoulder follows a far hand a little
    const far = clamp((S0.distanceTo(goal) / reach - 0.72) / 0.3, 0, 1) * k; if (far > 0.01) { t2.subVectors(goal, S0).applyQuaternion(q1.copy(her).invert()); turn(a.C, AY, -a.side * clamp(t2.z * 1.2, -0.1, 0.5) * 0.55 * far); turn(a.C, AZ, a.side * clamp(t2.y, -0.3, 0.4) * 0.6 * far); settle(a.C); wp(a.U, S0); }
    // where her elbow is now, on its circle about the line from shoulder to wrist
    wp(a.L, E); const el0 = E.clone(); let phiA = 0;
    for (let pass = 0; pass < 2; pass++) {
      P.copy(hand0).lerp(goal, k); dir.subVectors(P, S0); const b = a.L.position, f = a.f, h = a.hin, hf = h.dot(f); let d = dir.length(); if (!pass) a.short = (t2.subVectors(goal, S0).length() - reach * 0.97) * (k > 0.3); d = clamp(d, 0.13, reach * 0.997); dir.normalize();
      A1.copy(h).multiplyScalar(hf); A2.copy(f).sub(A1); const c0 = b.lengthSq() + f.lengthSq() + 2 * b.dot(A1), cA = 2 * b.dot(A2), cB = 2 * b.dot(sv.crossVectors(h, f)), th = Math.atan2(cB, cA) + Math.acos(clamp((d * d - c0) / Math.hypot(cA, cB), -1, 1)); Rt.setFromAxisAngle(h, th); a.th = th;
      w0.copy(f).applyQuaternion(Rt).add(b); xl.copy(w0).normalize(); yl.copy(b).addScaledVector(xl, -b.dot(xl)).normalize(); zl.crossVectors(xl, yl); Ml.setFromRotationMatrix(m4.makeBasis(xl, yl, zl)).invert();
      // the elbow hangs down and a little out and back; from there it is swung until the wrist is at ease
      pole.set(a.side * 0.42, -1, -0.35).applyQuaternion(her); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 0.02) pole.set(a.side, 0, -0.2).applyQuaternion(her).addScaledVector(dir, -pole.dot(dir)); pole.normalize(); side2.crossVectors(dir, pole);
      if (!pass) { t1.subVectors(el0, S0); t1.addScaledVector(dir, -t1.dot(dir)); phiA = Math.atan2(t1.dot(side2), t1.dot(pole)); wp(B.spine_02, chest); }
      // two things are free: where the elbow hangs, and how the hand lies on the spot it touches (fingers a little more up or down). Both go where the wrist bends least
      const nw = a.N.clone().applyQuaternion(Rh), Rr = Q(), Rf = Q(), cost = (phi, psi) => { Rr.setFromAxisAngle(nw, psi).multiply(Rh); solve(a, phi, Rr, cand); E.copy(b).applyQuaternion(Uw).add(S0); const r = Math.hypot(E.x - chest.x, E.z - chest.z), mid = Math.max(0, 0.19 - r) * 14; return (cand.tw / 1.15) ** 2 * (1 + (cand.tw / 1.3) ** 4) + (cand.flex / 1) ** 2 * (1 + (cand.flex / 1.15) ** 4) + (cand.dev / 0.3) ** 2 + 1.5 * (1 - Math.cos(phi)) + 2.5 * mid * mid + 0.55 * psi * psi + (a.phi === null ? 0 : 0.5 * (phi - a.phi) ** 2 + 0.3 * (psi - a.psi) ** 2); };
      let best = a.phi ?? 0, bp = a.phi === null ? 0 : a.psi;
      if (!pass) { let bc = cost(best, bp); const test = (x, y) => { if (Math.abs(y) > roll || Math.abs(x) > 1.5) return; const c = cost(x, y); if (c < bc) { bc = c; best = x; bp = y; } }; if (a.phi === null) for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) test(i * 0.33, j * roll / 3); for (const st of a.phi === null ? [0.16, 0.08, 0.04] : [0.2, 0.08]) { const x = best, y = bp; for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) test(x + u * st, y + w * st); } }
      if (!pass) { const u = a.phi === null ? 1 : 1 - Math.exp(-14 * dt); a.phi = (a.phi ?? 0) + (best - (a.phi ?? 0)) * u; a.psi += (bp - a.psi) * u; Rf.setFromAxisAngle(nw, a.psi * k).multiply(Rh); Rh.copy(Rf); goal.copy(local).applyQuaternion(Rf).negate().add(p); } const phi = phiA + angD(phiA, a.phi) * k; solve(a, phi, Rh, cand); if (!pass) a.ask0 = { ...cand }; a.ask = { tw: cand.tw, flex: cand.flex, dev: cand.dev, phi };
      // what a wrist cannot do it does not do: the hand then stays a little short of the wanted turn, and the arm is laid again so that the palm still is where it should be
      const tw = clamp(cand.tw, -LIM.tw, LIM.tw), fx = clamp(cand.flex, -LIM.flex, LIM.flex), dv = clamp(cand.dev, -LIM.dev, LIM.dev), cut = Math.abs(tw - cand.tw) + Math.abs(fx - cand.flex) + Math.abs(dv - cand.dev) > 0.01;
      vecOf(Sq, sv); sv.addScaledVector(a.flexAx, fx - cand.flex).addScaledVector(a.devAx, dv - cand.dev); const sl = sv.length(); Sq.setFromAxisAngle(sl > 1e-6 ? sv.divideScalar(sl) : AX, sl); Tq.setFromAxisAngle(a.rad, tw);
      if (!pass) { if (cut) { Rh.copy(Lw).multiply(Tq).multiply(Sq).multiply(a.rest); goal.copy(local).applyQuaternion(Rh).negate().add(p); } continue; }
    }
    wq(a.Sc, pq); a.U.quaternion.copy(pq.invert()).multiply(Uw); a.L.quaternion.copy(Rt); a.R.quaternion.copy(Tq); a.H.quaternion.copy(Sq).multiply(a.rest); helpArm(a); settle(a.C);
  }
  function helpArm(a) {   // the helper joints, from the main ones
    const T = Tq.copy(a.R.quaternion), S = Sq.copy(a.H.quaternion).multiply(q1.copy(a.rest).invert()); a.R.position.copy(a.off).applyQuaternion(T).add(a.olec); for (let i = 0; i < 3; i++) part(q1.copy(T), (i + 1) / 4, a.Fo[i].quaternion); part(q1.copy(S), 0.5, q2); a.Wr.quaternion.copy(T).multiply(q2); for (let i = 0; i < 2; i++) part(q1.copy(a.L.quaternion), (i + 1) / 3, a.El[i].quaternion);
    q3.copy(a.Sc.quaternion).multiply(a.U.quaternion); if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w); const tw = twistOf(q3, a.up, Q()).invert(); for (let i = 0; i < 4; i++) part(q1.copy(tw), 1 - i / 4, a.Up[i].quaternion); q3.multiply(tw); for (let i = 0; i < 2; i++) part(q1.copy(q3), (i + 1) / 3, a.Sh[i].quaternion);
  }
  // ---- fingers: each joint has a share of the way from open to fist; less than nothing bends it back, flat
  const FING = ['thumb', 'index', 'middle', 'ring', 'pinky'], MC = { index: 'Index', middle: 'Mid', ring: 'Ring', pinky: 'Pinky' }, HAND = {};
  for (const s of ['l', 'r']) HAND[s] = FING.map((f) => { const L = (f === 'thumb' ? [] : [`${s.toUpperCase()}_${MC[f]}_metacarpal`]).concat([1, 2, 3].map((i) => `${f}_0${i}_${s}`)); return { f, j: L.map((n) => { const r = restQ[n], F = Q().set(...ex.fist[n]).normalize(), d = r.clone().invert().multiply(F); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); return { o: B[n], r, d, p: B[n].position.clone() }; }) }; });
  const open = () => FING.map(() => [0, 0, 0]), flat = (v = -0.16) => FING.map((f) => (f === 'thumb' ? [-0.25, -0.1, 0] : [v, v * 0.6, v * 0.4])), cv = (c, j, n) => (n === 4 ? [c[0], c[0], c[1], c[2]][j] : c[j]);
  function fingers(s, C, k) { if (k < 0.01) return; HAND[s].forEach((F, i) => F.j.forEach((j, n) => { keep(j.o); q1.copy(j.r).multiply(part(q2.copy(j.d), cv(C[i], n, F.j.length), q3)); j.o.quaternion.slerp(q1, k); })); }
  function bones(F, c) { const p = V(), q = Q(), out = []; F.j.forEach((j, n) => { p.add(t1.copy(j.p).applyQuaternion(q)); q.multiply(j.r).multiply(part(q2.copy(j.d), cv(c, n, F.j.length), q3)); out.push(p.clone()); }); out.push(t1.set(0, 0, -0.02).applyQuaternion(q).add(p).clone()); return out; }
  // closes every finger joint by joint until the skin meets the thing. dist(v): how far a point of the hand's own frame is from it
  function wrap(s, dist, { from = -0.16, most = 1.08, idle = 0.42, r = 0.0085 } = {}) {
    const N = 20, step = (most - from) / N, out = [];
    for (const F of HAND[s]) { let c = [from, from, from]; const stop = [false, false, false], n = F.j.length; let met = false, low = F.f === 'thumb' ? -1 : -0.4;
      const hits = (j) => { const b = bones(F, c), L = []; for (let i = n === 4 ? 1 + j : Math.max(1, j); i < b.length - 1; i++) { L.push(t1.copy(b[i]).lerp(b[i + 1], 0.5).clone(), b[i + 1]); } return L.some((v) => dist(v) < r); };
      while (hits(0) && c[0] > low) c = c.map((v) => v - 0.1);   // too near already: it opens first
      if (!hits(0)) for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { if (stop[j]) continue; c[j] += step; if (hits(j)) { c[j] -= step; stop[j] = true; met = true; } }
      out.push(met || hits(0) ? c : c.map((v, j) => Math.min(v, F.f === 'thumb' ? 0.25 : idle * (1 + j * 0.1)))); }
    return out;
  }
  // ---- legs: the ankle goes to p, the foot keeps the turn rot, the knee points ahead
  const LEG = {}; for (const s of ['l', 'r']) { const S = s.toUpperCase(), r = rig[s]; LEG[s] = { side: s === 'l' ? 1 : -1, T: B['thigh_' + s], K: B['calf_' + s], F: B['foot_' + s], ball: B['ball_' + s], Kn: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => B[`${S}_KneeH${i}`]), Pa: B[S + '_Patella'], Tw: [0, 1, 2, 3].map((i) => B[`${S}_ThTw${i}`]), So: B[S + '_ThighSoft'], Hi: [1, 2].map((i) => B[`${S}_HipH${i}`]), An: B[S + '_AnkleH'], hin: v3(r.knee), ax: v3(r.thigh), fit: r.kneeFit, rest: B['foot_' + s].quaternion.clone() }; }
  function leg(s, p, rot, out = 0.12, high = 0) {   /* high: deep down the knee goes up beside her, not into the floor */
    const a = LEG[s]; for (const o of [a.T, a.K, a.F, ...a.Kn, a.Pa, ...a.Tw, a.So, ...a.Hi, a.An]) keep(o); wq(root, her); wp(a.T, S0); dir.subVectors(p, S0); const b = a.K.position, f = a.F.position, h = a.hin, d = clamp(dir.length(), 0.25, (b.length() + f.length()) * 0.999); dir.normalize();
    A1.copy(h).multiplyScalar(h.dot(f)); A2.copy(f).sub(A1); const c0 = b.lengthSq() + f.lengthSq() + 2 * b.dot(A1), cA = 2 * b.dot(A2), cB = 2 * b.dot(sv.crossVectors(h, f)), th = Math.atan2(cB, cA) + Math.acos(clamp((d * d - c0) / Math.hypot(cA, cB), -1, 1)); Rt.setFromAxisAngle(h, th);
    w0.copy(f).applyQuaternion(Rt).add(b); xl.copy(w0).normalize(); yl.copy(b).addScaledVector(xl, -b.dot(xl)).normalize(); zl.crossVectors(xl, yl); Ml.setFromRotationMatrix(m4.makeBasis(xl, yl, zl)).invert();
    wp(a.K, E); pole.set(a.side * out, high, 1).applyQuaternion(her); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); side2.crossVectors(dir, pole); A1.copy(pole); A2.crossVectors(dir, A1); Uw.setFromRotationMatrix(m4.makeBasis(dir, A1, A2)).multiply(Ml); Lw.copy(Uw).multiply(Rt);
    wq(a.T.parent, pq); a.T.quaternion.copy(pq.invert()).multiply(Uw); a.K.quaternion.copy(Rt); a.F.quaternion.copy(q1.copy(Lw).invert()).multiply(rot); helpLeg(a, th); settle(a.T);
  }
  function helpLeg(a, th) {
    const R = [0.25, 0.5, 0.75, 0, 1, 0.25, 0.5, 0.75], X = [1, Math.cos(th), Math.sin(th), Math.cos(th / 2), Math.sin(th / 2)], fit = (o, W) => o.position.set(...[0, 1, 2].map((c) => X.reduce((t, x, i) => t + x * W[i][c], 0)));
    a.Kn.forEach((o, i) => { o.quaternion.setFromAxisAngle(AY, th * R[i]); if (i > 2) fit(o, a.fit['KneeH' + (i + 1)]); }); a.Pa.quaternion.setFromAxisAngle(a.hin, th * 0.55); fit(a.Pa, a.fit.Patella);
    q3.copy(a.T.quaternion); if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w); const tw = twistOf(q3, a.ax, Q()).invert(); for (let i = 0; i < 4; i++) part(q1.copy(tw), 1 - i / 4, a.Tw[i].quaternion); a.So.quaternion.copy(a.Tw[1].quaternion); q3.multiply(tw); for (let i = 0; i < 2; i++) part(q1.copy(q3), (i + 1) / 3, a.Hi[i].quaternion);
    part(q1.copy(a.F.quaternion).multiply(q2.copy(a.rest).invert()), 0.5, a.An.quaternion);
  }
  const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
  // how well the rules hold: the helper joints worked out against the recorded ones, in degrees
  function check() { const E2 = {}; const cmp = (k, o, f) => { const old = o.map((x) => x.quaternion.clone()), op = o.map((x) => x.position.clone()); f(); o.forEach((x, i) => { E2[k] = Math.max(E2[k] || 0, 2 * Math.acos(Math.min(1, Math.abs(x.quaternion.dot(old[i])))) * 57.3); E2[k + 'mm'] = Math.max(E2[k + 'mm'] || 0, x.position.distanceTo(op[i]) * 1e3); }); };
    for (const s of ['l', 'r']) { const a = ARM[s], g = LEG[s]; const all = { Fo: a.Fo, Wr: [a.Wr], El: a.El, Up: a.Up, Sh: a.Sh, Rad: [a.R], Kn: g.Kn, Pa: [g.Pa], Tw: g.Tw, So: [g.So], Hi: g.Hi, An: [g.An] }; for (const [k, o] of Object.entries(all)) cmp(k, o, () => { /Kn|Pa|Tw|So|Hi|An/.test(k) ? helpLeg(g, vecOf(g.K.quaternion, t1).dot(g.hin)) : helpArm(a); }); } return E2; }
  return { B, ARM, LEG, turn, keep, putBack, settle, arm, fingers, wrap, flat, open, leg, handQ, wq, wp, check, AX, AY, AZ, FING };
}
// how her helper joints follow the main ones, read from her recorded moves
export const RIG = {"l":{"rad":[0.11821,0.48915,-0.86415],"olec":[0.005219,0.006958,-0.003479],"radRest":[0.015656,0.020875,-0.010438],"up":[-0.03076,0.32299,-0.9459],"elbow":[0.19751,-0.92573,-0.32251],"knee":[-0.05054,0.99793,-0.03978],"thigh":[0.06693,-0.08128,-0.99444],"kneeFit":{"Patella":[[0.04864,-0.03126,-0.38948],[0.02152,-0.00055,-0.01679],[0.00326,-0.0007,-0.00748],[-0.00798,0.00315,0.06583],[0.02384,-0.00139,-0.03283]],"KneeH4":[[0.01304,-0.02957,-0.36184],[-0.01366,-0.0,0.0],[0.00919,-0.0,-0.0],[0.02365,0.0,-0.0],[-0.00094,-0.0,0.0]],"KneeH5":[[0.03013,-0.02957,-0.34507],[0.00582,0.0,0.01245],[0.00615,-0.0,-0.00119],[-0.01213,-0.0,-0.02904],[-0.00461,-0.0,0.00166]],"KneeH6":[[0.08657,-0.02957,-0.37546],[0.05153,0.0,-0.0162],[0.01227,0.0,-0.01022],[-0.1148,-0.0,0.03053],[-0.01151,0.0,0.01207]],"KneeH7":[[0.12615,-0.02957,-0.41696],[0.07434,0.0,-0.05477],[0.00668,0.0,-0.02717],[-0.1771,-0.0,0.11193],[-0.00055,0.0,0.02944]],"KneeH8":[[0.08584,-0.02957,-0.43161],[0.0378,0.0,-0.05884],[-0.00681,0.0,-0.02036],[-0.09917,-0.0,0.1304],[0.0137,-0.0,0.01818]]}},"r":{"rad":[0.11821,-0.48914,-0.86416],"olec":[0.005219,-0.006958,-0.003479],"radRest":[0.015656,-0.020875,-0.010438],"up":[-0.03076,-0.32299,-0.9459],"elbow":[-0.19752,-0.92572,0.32252],"knee":[0.04123,0.99837,0.03937],"thigh":[0.06693,0.08128,-0.99444],"kneeFit":{"Patella":[[0.04809,0.02929,-0.38762],[0.02172,-0.00093,-0.01639],[0.00234,0.00028,-0.00633],[-0.00743,0.0005,0.06333],[0.02544,0.00114,-0.03462]],"KneeH4":[[0.00484,0.02957,-0.36184],[-0.0191,0.0,0.0],[0.0075,0.0,0.0],[0.03809,-0.0,-0.0],[-0.00146,-0.0,-0.0]],"KneeH5":[[0.02636,0.02957,-0.34384],[0.00375,0.0,0.01369],[0.00522,0.0,-0.00123],[-0.006,-0.0,-0.03164],[-0.00406,0.0,0.00263]],"KneeH6":[[0.08512,0.02957,-0.37249],[0.05288,0.0,-0.01518],[0.00878,0.0,-0.00848],[-0.11412,-0.0,0.02613],[-0.00554,0.0,0.00996]],"KneeH7":[[0.12704,0.02957,-0.40824],[0.07798,0.0,-0.052],[0.00276,0.0,-0.02187],[-0.18114,-0.0,0.09927],[0.00743,0.0,0.02272]],"KneeH8":[[0.09065,0.02957,-0.42389],[0.04217,0.0,-0.05675],[-0.00769,0.0,-0.01546],[-0.10848,-0.0,0.11959],[0.01738,0.0,0.01151]]}}};
