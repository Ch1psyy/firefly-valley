// The eye behind her inside a house. Made in the trial room first. What the lessons say, in the order it matters:
// 1 the player's thumb always wins; 2 the eye is on an arm behind her shoulder and never goes through a wall: in at once, out slowly;
// 3 feelers to both sides turn it away from a wall before the wall is in the way; 4 when she walks sideways it swings round behind her by itself, and when she walks toward it, it lets her;
// 5 she is always whole in the picture; how high it is, how far and how wide go together; 6 nothing jumps: everything is a spring that never overshoots.
export function makeEye(THREE, cam, clear) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, angD = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
  const UP = V(0, 1, 0), near = (dt, half) => 1 - Math.pow(2, -dt / half);   // the share of the way closed in dt, if half of it is closed in half
  const spring = (s, goal, half, dt) => { const y = 1.38629 / half, e = Math.exp(-y * dt), j0 = s.x - goal, j1 = s.v + j0 * y; s.x = e * (j0 + j1 * dt) + goal; s.v = e * (s.v - j1 * y * dt); return s.x; };
  const E = { yaw: Math.PI, pitch: 0.17, far: 3.25, dist: 3.25, lift: { x: 0, v: 0 }, sk: { x: 1, v: 0 }, sunk: { x: 0, v: 0 }, free: 9, home: 0.17, fov: 45, vy: 0, vp: 0, turnV: { x: 0, v: 0 }, hx: { x: 0, v: 0 }, hy: { x: 1.2, v: 0 }, hz: { x: 0, v: 0 }, low: { x: 0, v: 0 }, side: 0.16, hold: 0, tip: { x: 0, v: 0 }, over: { x: 0, v: 0 }, need: 0, focus: V(), dir: V(), fade: 1, f: 45, gave: 0 }, p = V(), d = V(), pv = V(), look = V(), ahead = V(), way = V();
  // it begins where the other camera stands
  E.start = (o) => { E.hx.x = o.pos.x; E.hy.x = o.pos.y + 1.2; E.hz.x = o.pos.z; E.hx.v = E.hy.v = E.hz.v = 0; E.yaw = E.gave = o.yaw; E.pitch = o.pitch; E.dist = clamp(o.dist || E.far, 0.6, E.far); E.lift.x = E.lift.v = E.turnV.x = E.turnV.v = E.tip.x = E.tip.v = E.over.x = E.over.v = 0; E.f = cam.fov; E.vy = 0; };
  // o: { yaw, pitch, far (as the player has turned and drawn it), free (seconds since a finger was on the view), pos, vx, vz (her speed), air, low (0..1: she bends to the floor), busy (her hands are full or at work), work (she is just taking or putting down: the eye keeps still), spot (where the thing is that she bends for: it stays in the picture too), touch (a finger is on the view), big (0..1: she carries something as tall as a chair), face (which way she looks) }
  E.update = (dt, o) => {
    E.vy = o.touch ? angD(E.gave, o.yaw) : E.vy * Math.pow(0.5, dt / 0.06); E.yaw = o.yaw; E.pitch = clamp(o.pitch, -0.32, 1.15); E.far = o.far || E.far; E.free = o.free;
    const sp = Math.hypot(o.vx, o.vz);
    // it swings behind her: fastest when she walks across the view, not at all when she walks straight at the eye or away from it
    let turn = 0; const rest = clamp((E.free - 0.9) / 0.8, 0, 1);
    if (sp > 0.5 && rest > 0) { const a = angD(E.yaw + Math.PI, Math.atan2(o.vx, o.vz)); turn += Math.sin(a) * (Math.abs(a) > 2.2 ? clamp((Math.PI - Math.abs(a)) / 0.94, 0, 1) : 1) * 1.35 * clamp(sp / 3, 0.25, 1) * rest; }
    // where she is, a little ahead of her, smoothly; up and down slower, so stairs and hops do not shake the picture
    spring(E.low, o.low || 0, 0.16, dt); const ah = o.busy ? 0.05 : 0.1; spring(E.hx, o.pos.x + o.vx * ah, 0.085, dt); spring(E.hz, o.pos.z + o.vz * ah, 0.085, dt); spring(E.hy, o.pos.y + 1.2 - 0.42 * E.low.x, o.air ? 0.3 : 0.14, dt);
    // feelers: how much room there is at each side behind her
    const cp = Math.cos(E.pitch), want0 = E.far * (1 - 0.2 * E.low.x) * lerp(lerp(0.62, 1, clamp((E.pitch + 0.32) / 0.45, 0, 1)), 1.16, clamp((E.pitch - 0.3) / 0.8, 0, 1)); pv.set(E.hx.x, E.hy.x, E.hz.x);
    // with a wall close behind her there is no room back, but there is room up: the eye climbs and looks down over her head
    { const flat = clear(pv, d.set(Math.sin(E.yaw), 0.12, Math.cos(E.yaw)).normalize(), Math.min(2.2, o.most ?? 9), 0.17); spring(E.lift, clamp((1.75 - flat) / 1.35, 0, 1) * clamp(1.2 - E.pitch, 0, 1.05), 0.16, dt); }
    const ray = (a) => clear(pv, d.set(Math.sin(E.yaw + a) * cp, Math.sin(E.pitch), Math.cos(E.yaw + a) * cp), want0, 0.14) / want0;
    if (rest > 0) { const mid = ray(0); let l = 0, r = 0; for (const a of [0.32, 0.64]) { l += ray(a); r += ray(-a); } const room = 1 - Math.min(mid, l / 2, r / 2); if (room > 0.06) turn += clamp((l - r) * 1.5, -1, 1) * room * 1.5 * rest * (sp > 0.3 ? 1 : 0.35) * (o.work ? 0.3 : 1); if (sp > 0.5) E.pitch += (E.home - E.pitch) * near(dt, 1.6) * rest; }
    // no room behind her at all: it looks for the nearest side where there is some, and goes round to it
    if (rest > 0 && ((E.seek = (E.seek || 0) - dt) < 0)) { E.seek = 0.12; const room = (a) => Math.min(2.2, clear(pv, d.set(Math.sin(E.yaw + a) * cp, Math.sin(E.pitch), Math.cos(E.yaw + a) * cp), 2.4, 0.18)), now = room(0); let best = now + 0.45, to = 0; if (now < (o.work ? 0.95 : 1.5)) for (let i = 1; i <= 7; i++) for (const a of [i * 0.4, -i * 0.4]) { const s = Math.min(room(a), room(a + 0.15), room(a - 0.15)) - i * 0.13 + (E.esc && a * E.esc > 0 ? 0.25 : 0); if (s > best) { best = s; to = a; } } E.esc = to; } if (rest <= 0) E.esc = 0;
    if (E.esc) turn = clamp(E.esc * 2.2, -1.7, 1.7) * rest * (sp > 0.5 ? 0.6 : 1);
    // a doorway between her and the eye: it looks through its middle
    const g = o.gate && !o.touch ? o.gate.k * clamp((E.free - 0.15) / 0.3, 0, 1) : 0; if (g > 0) { turn *= 1 - g; E.yaw += clamp(angD(E.yaw, o.gate.yaw) * near(dt, 0.14), -2.6 * dt, 2.6 * dt) * g; }
    spring(E.turnV, clamp(turn, -1.7, 1.7), 0.2, dt); if (!o.touch) E.yaw += E.turnV.x * dt; else E.turnV.x = E.turnV.v = 0;
    // the arm: first a little to her right shoulder, then back
    // with a chair in her hands and her face to the eye one would see only the chair: the eye rises slowly and looks over it
    spring(E.over, (o.big || 0) * clamp((Math.cos(angD(E.yaw, o.face || 0)) - 0.25) / 0.45, 0, 1) * clamp((0.62 - E.pitch) / 0.42, 0, 1) * 0.4 * (1 - clamp(E.lift.x / 0.4, 0, 1)), 0.4, dt);
    const up = E.pitch + E.lift.x + E.over.x, c2 = Math.cos(up); p.copy(pv); p.y += Math.min(0.78 * E.lift.x, Math.max(0, clear(pv, UP, 1, 0.18) - 0.03));   // under a low ceiling only as far as there is room
    const sx = Math.cos(E.yaw), sz = -Math.sin(E.yaw), sd = Math.min(Math.max(0, clear(p, d.set(sx, 0, sz), E.side + 0.05, 0.18) - 0.05), E.side * E.sk.x); p.x += sx * sd; p.z += sz * sd; d.set(Math.sin(E.yaw) * c2, Math.sin(up), Math.cos(E.yaw) * c2); const open = E.open = Math.min(clear(p, d, want0, 0.17), g > 0.3 && o.gate.far < 9 ? o.gate.far / c2 : 9, (o.most ?? 9) / c2);   // and short of the stair's post
    { way.copy(pv); way.y = p.y; const a = clear(way, d, want0, 0.17); way.x += sx * E.side; way.z += sz * E.side; spring(E.sk, g > 0.4 || clear(way, d, want0, 0.17) < a - 0.4 ? 0 : 1, 0.1, dt); }   // beside a door post the shoulder would be in the wall: then straight behind her
    // and where it will be in a moment, the way she goes and the way it turns: if a wall comes there, it starts in early and gently
    const ty = E.yaw + clamp(E.turnV.x + E.vy * 60, -3, 3) * 0.22, go = sp > 0.05 ? Math.max(0, clear(p, way.set(o.vx / sp, 0, o.vz / sp), sp * 0.2 + 0.05, 0.19) - 0.05) / sp : 0, then = clear(ahead.set(p.x + o.vx * go, p.y, p.z + o.vz * go), way.set(Math.sin(ty) * c2, Math.sin(up), Math.cos(ty) * c2), want0, 0.19), soon = then < 0.03 ? open : Math.min(open, Math.max(then, 1.5));   // from inside a wall nothing can be told; and what only may come never brings it closer than this
    if (open < E.dist) { E.dist = Math.max(open, E.dist - Math.min((E.dist - open) * near(dt, 0.03) + 0.4 * dt, 12 * dt)); E.hold = 0.35; } else if (soon < E.dist) { E.dist -= Math.min((E.dist - soon) * near(dt, 0.09), 7 * dt); E.hold = Math.max(E.hold, 0.2); } /* in within a tenth of a second, not in one picture: what stands between is drawn with a hole meanwhile */ else if ((E.hold -= dt) < 0) E.dist += (open - E.dist) * near(dt, 0.28);
    cam.position.copy(p).addScaledVector(d, E.dist); { way.copy(pv); const roof = pv.y + clear(way, UP, 2.2, 0.12); if (cam.position.y > roof) cam.position.y = roof; } E.dir.copy(d); E.focus.copy(pv);
    // close to her the lens opens, so she still fits; running opens it a little too
    const close = clamp((2.3 - E.dist) / 1.6, 0, 1), fov = Math.max((o.tall ? 58 : E.fov) + close * 13, Math.min(74, E.need)); E.f += (fov - E.f) * near(dt, 0.14); if (Math.abs(E.f - cam.fov) > 0.01) { cam.fov = E.f; cam.updateProjectionMatrix(); }
    look.copy(p).addScaledVector(d, -1); look.y += -0.17 + 0.2 * close * (1 - E.lift.x) - 0.1 * E.lift.x; if (E.lift.x > 0.01) { const t = clamp(E.lift.x / 0.9, 0, 1); pv.x -= Math.sin(E.yaw) * 0.5; pv.z -= Math.cos(E.yaw) * 0.5; pv.y -= 0.3; look.lerp(pv, t * t * (3 - 2 * t)); } cam.lookAt(look);
    // all of her is always in the picture, from her ears to her toes: if the head or the feet would be cut off, the eye tips until they are not; if she is too near for that, the lens opens
    { const c = cam.position, hx = c.x - E.hx.x, hz = c.z - E.hz.x, h = Math.max(0.35, Math.hypot(hx, hz)), y = E.hy.x - 1.2 + 0.42 * E.low.x, top = Math.atan2(y + 1.79 - 0.5 * E.low.x - c.y, h), bot = Math.min(Math.atan2(y - 0.05 - c.y, h - 0.12), o.spot ? Math.max(-1.25, Math.atan2(o.spot.y - 0.06 - c.y, Math.max(0.3, ((c.x - o.spot.x) * hx + (c.z - o.spot.z) * hz) / h))) : 9), H = cam.fov * Math.PI / 360, l = look.clone().sub(c), v0 = Math.atan2(l.y, Math.hypot(l.x, l.z)), a = top - 0.93 * H, b = bot + 0.9 * H, v = a > b ? (a + b) / 2 : clamp(v0, a, b); E.need = (top - bot) / 0.9 * 57.3; spring(E.tip, v - v0, 0.1, dt); if (Math.abs(E.tip.x) > 1e-4) cam.rotateX(E.tip.x); cam.updateMatrixWorld(); }
    { const hx = cam.position.x - E.hx.x, hz = cam.position.z - E.hz.x, hy = cam.position.y - E.hy.x, dy = hy - clamp(hy, -1, 0.42); E.fade = clamp((Math.hypot(hx, hz, dy) - 0.3) / 0.3, 0, 1); }
    E.gave = E.yaw;
  };
  return E;
}
