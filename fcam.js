// The camera of a sword game: close behind her, she stands a little left of the middle. In a fight it holds her and the one she fights
// in one picture from the side behind her, comes closer when they are close, and on the last blow of a combo it drops low and swings round.
export function makeFightCam(THREE, { clamp, lerp, angDiff, glowTex }) {
  const V3 = THREE.Vector3, ease = (r, dt) => 1 - Math.exp(-r * dt);
  const F = { foe: null, k: 0, side: 1, fin: 0, finT: 0, finD: 1, off: new V3(), pitch: 0, fov: 0, was: false };
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7ff5e6, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })); dot.renderOrder = 50; dot.visible = false; F.dot = dot;
  const goal = new V3(), R = new V3();
  F.blow = (last, dur) => { if (last) { F.finT = 0; F.finD = Math.max(0.9, dur + 0.45); F.fin = 1; } };
  // who the picture is about: the one she strikes; else a shadow that comes at her. It stays with him until he is gone or far
  F.choose = (P, foes, clock, lastBlow) => {
    const D = (e) => Math.hypot(e.x - P.pos.x, e.z - P.pos.z), L = P.act?.atk && P.act.lock;
    if (L && !L.gone) F.foe = L;
    let e = F.foe; if (e && (e.gone || D(e) > (L === e ? 20 : 11) || ((e.dummy || e.sleep > 0) && clock - lastBlow > 3.5))) e = F.foe = null;
    if (!e) { let b = 8; for (const q of foes) if (!q.gone && !q.dummy && q.chased && !(q.sleep > 0)) { const d = D(q); if (d < b) { b = d; e = q; } } F.foe = e; }
    return e;
  };
  // o: { P, on, free (seconds since she turned the camera herself), yaw, pitch, zoom, aim (his middle), plain (no shoulder: rooms, building, riding) } → the new yaw and pitch
  F.update = (dt, o) => {
    const { P } = o, e = o.on ? F.foe : null; let { yaw, pitch } = o;
    if (o.mg && o.on && !o.plain) return F.magic(dt, o);
    F.k += ((e ? 1 : 0) - F.k) * ease(e ? 5 : 2.2, dt); if (F.k < 0.002) F.k = 0;
    if (F.fin) { F.finT += dt; if (F.finT > F.finD) F.fin = 0; }
    const u = F.fin && o.on ? F.finT / F.finD : 1, dip = u < 1 ? Math.min(1, Math.sin(Math.PI * Math.pow(u, 0.7)) * 1.25) : 0;
    let want = o.zoom, h = 1.42; goal.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(o.plain ? 0 : 0.38 * clamp(o.zoom / 3.6, 0.6, 1.3));
    if (e) {
      const dx = e.x - P.pos.x, dz = e.z - P.pos.z, d = Math.max(0.01, Math.hypot(dx, dz)), base = Math.atan2(-dx, -dz);
      if (!F.was) F.side = o.touch || angDiff(yaw, base) >= 0 ? 1 : -1;   // on the phone she stands on the left, clear of the buttons; else on the side the lens already is
      if (o.free < 0.25) { const a = angDiff(yaw, base); if (Math.abs(a) > 0.25 && Math.abs(a) < 2.6) F.side = Math.sign(a); }   // her thumb chooses the side
      const a = lerp(1.0, 0.42, clamp((d - 1.2) / 4.5, 0, 1)) + 0.45 * dip, turn = angDiff(base + F.side * a, yaw);
      if (o.free > 0.9) { const s = turn * ease(3.4 * clamp(d / 1.1, 0.25, 1), dt), m = 2.8 * dt; yaw += clamp(s, -m, m); pitch = lerp(pitch, 0.15, ease(2.5, dt)); }
      const w = clamp(0.42 * d, 0, 2.1) / d; goal.set(dx * w, 0, dz * w).addScaledVector(R.set(Math.cos(yaw), 0, -Math.sin(yaw)), o.touch ? 0.35 : 0); h = 1.12; goal.y = (o.aim.y - P.pos.y - 0.6) * 0.18;
      want = (2.15 + 0.42 * Math.min(d, 8)) * clamp(o.zoom / 3.6, 0.75, 1.8);
    }
    F.was = !!e;
    F.off.lerp(goal, ease(e ? 5 : 4, dt)); F.h = lerp(F.h ?? h, h, ease(4, dt));
    F.pitch = lerp(F.pitch, -0.24 * dip, ease(9, dt)); F.want = want * (1 - 0.16 * dip); F.fov = lerp(F.fov, -5 * F.k - 5 * dip, ease(7, dt));
    dot.visible = F.k > 0.05 && !!e; if (dot.visible) { dot.position.copy(o.aim); dot.material.opacity = 0.9 * F.k; dot.scale.setScalar(0.07 * o.far); }
    return [yaw, pitch];
  };
  // With magic in her hands the lens looks over her right shoulder: she stands on the left third, the one she means and the whole spell on the free side.
  // mg: { e: whom she means, hold: she keeps that one, cast: a spell is leaving her hands, aim: { yaw, d } while the thumb aims, big: how far to step back for a great spell }
  F.mg = 0;
  F.magic = (dt, o) => {
    const { P, mg } = o, e = mg.e; let { yaw, pitch } = o; F.mg = Math.min(1, F.mg + dt * 3); F.k += (0 - F.k) * ease(4, dt); F.fin = 0; F.foe = null; dot.visible = false;
    const R0 = R.set(Math.cos(yaw), 0, -Math.sin(yaw)), t = mg.aim || (e ? { yaw: Math.atan2(e.x - P.pos.x, e.z - P.pos.z), d: Math.hypot(e.x - P.pos.x, e.z - P.pos.z) } : null), busy = mg.cast || mg.hold || mg.aim, zk = clamp(o.zoom / 3.6, 0.7, 1.8);
    goal.copy(R0).multiplyScalar(1.0 * clamp(zk, 0.8, 1.3)); if (t) { const w = clamp((busy ? 0.16 : 0.08) * t.d, 0, 1.3); goal.x += Math.sin(t.yaw) * w; goal.z += Math.cos(t.yaw) * w; }
    if (t && busy && !mg.aim && o.free > 0.7) { const turn = angDiff(t.yaw + Math.PI + 0.10, yaw), s = turn * ease(mg.cast ? 3.2 : 2.2, dt), m = 2.6 * dt; yaw += clamp(s, -m, m); pitch = lerp(pitch, 0.13, ease(1.6, dt)); }
    F.big = lerp(F.big || 0, mg.big || 0, ease(mg.big ? 4 : 1.6, dt));
    F.was = !!e; F.off.lerp(goal, ease(4.5, dt)); F.h = lerp(F.h ?? 1.3, 1.3, ease(4, dt)); F.pitch = lerp(F.pitch, 0, ease(9, dt));
    F.want = (3.3 + (t ? 0.05 * Math.min(t.d, 12) : 0) + 0.45 * F.big) * zk; F.fov = lerp(F.fov, 2.2 * F.big - (mg.aim ? 2.5 : 0), ease(6, dt)); return [yaw, pitch];
  };
  return F;
}
