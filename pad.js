// How she moves, one system for every way to steer. The joystick, the arrows and the keyboard only say WHERE and HOW HARD (a source:
// x, y, mag, tier); makeMove turns that into the one movement state (direction, tier, stance) and SPEED has the only speeds.
// tier 0 still, 1 walk, 2 run, 3 sprint; the stance crouch goes over the tiers.
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), sec = () => performance.now() / 1000;
export const SPEED = { walk: 2.3, run: 4.4, sprint: 7, crouch: 1.98 };   // the speeds the game always had: the joystick's walk, the keyboard's and arrows' run, the fastest run, the sneak
export const GRACE = 0.25;   // a thumb that lifts this shortly (to change direction) keeps its tier

// The joystick: the base never moves; the knob follows the finger inside it and goes home when let go.
// For the design: #joy is the frame, #knob the knob. #joy gets the classes live, walk, jog, run.
export function makePad() {
  const S = { id: null, hx: 0, hy: 0, T: 36, kx: 0, ky: 0, x: 0, y: 0, k: 0, mag: 0, tier: 0 };   // hx, hy the middle of the base; T how far the knob goes; kx, ky the knob, never further than 1 from the middle
  const zero = () => { S.kx = S.ky = S.x = S.y = S.k = S.mag = S.tier = 0; };
  S.hit = (x, y, b, pad = 20) => b.width > 0 && x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad;
  S.has = (id) => S.id !== null && S.id === id; S.live = () => S.id !== null; S.ids = () => S.id === null ? [] : [S.id];
  S.start = (id, x, y, b) => { if (S.id !== null) return false; zero(); S.id = id; S.hx = (b.left + b.right) / 2; S.hy = (b.top + b.bottom) / 2; S.T = b.width * 0.29; S.move(id, x, y); return true; };
  S.move = (id, x, y) => {
    if (id !== S.id) return;
    let kx = (x - S.hx) / S.T, ky = (y - S.hy) / S.T; const m = Math.hypot(kx, ky); if (m > 1) { kx /= m; ky /= m; }
    S.kx = kx; S.ky = ky; const k = S.k = Math.min(1, m);
    if (k < (S.tier ? 0.12 : 0.15)) { S.x = S.y = S.mag = S.tier = 0; return; }   // the dead zone
    S.x = kx / k; S.y = ky / k; S.mag = 1; S.tier = k >= (S.tier === 2 ? 0.54 : 0.66) ? 2 : 1;   // a little push walks, a big one runs; the way back is a bit further, so it never flickers
  };
  S.end = (id) => { if (id !== undefined && id !== S.id) return; S.id = null; zero(); };
  S.tick = () => {};
  return S;
}

// The arrows: four square buttons round an empty middle.
//  - hold one to walk that way; two at once (or the corner that appears between them) go slantwise; a finger may slide from arrow to arrow
//  - a quick tap and then hold: she runs, whichever way she turns, until every finger is up for longer than GRACE
// For the design: each .dp gets on while held and show while its corner is offered; #dpad gets live, walk, jog, run.
const Q = Math.PI / 4;
export const DIRS = ['r', 'dr', 'd', 'dl', 'l', 'ul', 'u', 'ur'];   // clockwise from the right, y grows downwards
export function makeArrows(now = sec) {
  const F = new Map(), S = { cx: 0, cy: 0, half: 80, dir: -1, x: 0, y: 0, k: 0, mag: 0, tier: 0, run: false }; let tapT = -9, tapD = -1, still = -9;
  S.hit = (x, y, b, pad = 14) => b.width > 0 && x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad;
  S.has = (id) => F.has(id); S.live = () => F.size > 0; S.ids = () => [...F.keys()];
  const aim = (f, x, y) => {
    const dx = x - S.cx, dy = y - S.cy; if (Math.hypot(dx, dy) < S.half * (f.d < 0 ? 0.36 : 0.24)) { f.d = -1; return; }
    const a = Math.atan2(dy, dx), n = ((Math.round(a / Q) % 8) + 8) % 8;
    if (f.d < 0) f.d = n; else if (n !== f.d) { let d = Math.abs(a - f.d * Q) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; if (d > Q / 2 + 0.1) f.d = n; }
  };
  const sum = () => {
    let x = 0, y = 0; for (const f of F.values()) if (f.d >= 0) { x += Math.cos(f.d * Q); y += Math.sin(f.d * Q); }
    const m = Math.hypot(x, y), was = S.mag;
    if (m < 0.3) { if (was) still = now(); S.dir = -1; S.x = S.y = S.k = S.mag = S.tier = 0; return; }
    S.x = x / m; S.y = y / m; S.k = S.mag = 1; S.dir = ((Math.round(Math.atan2(y, x) / Q) % 8) + 8) % 8; S.tier = S.run ? 2 : 1;   // always length 1: slantwise is not faster
  };
  S.start = (id, x, y, b) => {
    const t = now(); S.cx = (b.left + b.right) / 2; S.cy = (b.top + b.bottom) / 2; S.half = b.width / 2;
    if (!S.mag && t - still > GRACE) S.run = false;
    const f = { d: -1, t }; aim(f, x, y); f.d0 = f.d;
    if (f.d >= 0 && t - tapT < 0.3) { const q = Math.abs(f.d - tapD) % 8; if (Math.min(q, 8 - q) <= 1) S.run = true; }   // the second press on the same arrow
    F.set(id, f); sum(); return true;
  };
  S.move = (id, x, y) => { const f = F.get(id); if (f) { aim(f, x, y); sum(); } };
  S.end = (id, lifted) => {
    if (id === undefined) { F.clear(); S.run = false; tapT = -9; sum(); return; }
    const f = F.get(id); if (!f) return; F.delete(id); const t = now();
    if (lifted && f.d >= 0 && f.d === f.d0 && t - f.t < 0.3) { tapT = t; tapD = f.d; } else tapT = -9;
    sum();
  };
  S.tick = () => { if (S.run && !S.mag && now() - still > GRACE) S.run = false; };
  return S;
}

// The one movement state. step() once a frame with the source in use; the buttons „Спринт“ and „Пълзене“ call sprintOn and crouchOn.
export function makeMove(now = sec) {
  const M = { x: 0, y: 0, mag: 0, tier: 0, src: 0, sprint: false, crouch: false, low: false }; let good = -9;   // src: the tier the hand asks for; low: crouching now (the button, or a held key)
  M.step = (s, o = {}) => {   // o.sprint, o.low: keys that work only while they are held
    const t = now(); M.x = s.x; M.y = s.y; M.mag = s.mag; M.src = s.mag ? s.tier : 0;
    if (M.src >= 2) good = t;
    if (M.sprint && t - good > GRACE) M.sprint = false;   // let go, stopped, or eased back to a walk
    M.low = M.crouch || (!!o.low && !M.sprint);
    M.tier = !M.mag ? 0 : M.low ? 1 : M.sprint || o.sprint ? 3 : M.src;
    return M;
  };
  M.sprintOn = () => { M.sprint = true; M.crouch = false; good = now(); };
  M.stand = () => { M.crouch = M.low = false; };
  M.reset = () => { M.mag = M.tier = M.src = 0; M.sprint = false; };
  M.speed = () => M.low ? SPEED.crouch : M.tier === 3 ? SPEED.sprint : M.tier === 1 ? SPEED.walk : SPEED.run;
  return M;
}
