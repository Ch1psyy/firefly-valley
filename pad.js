// The touch joystick's rules (as in Minecraft on the phone: a square frame with a square knob), apart from their looks.
//  - it stands in its place; a finger that lands on it moves the knob, a finger anywhere else turns the view
//  - the knob moves in a square, so the corners are reached too; how far it is pushed is how fast she goes
//  - pushed all the way to the top she runs, and keeps running while the knob stays at the rim; let it come back and she jogs
//  - a finger that slides far off takes the frame along a little, so turning back answers at once; let go and it goes home
//  - every border has a different way in and out: a trembling thumb never flickers between two gaits
// For the design: #joy is the frame, #knob the knob. #joy gets the classes live, walk, jog, run.
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.max(a, Math.min(b, v));
export function makePad() {
  const S = { id: null, hx: 0, hy: 0, ox: 0, oy: 0, T: 46, kx: 0, ky: 0, x: 0, y: 0, k: 0, mag: 0, gait: 0, run: false };   // hx, hy its home; ox, oy how far the frame went along; kx, ky the knob -1..1; gait 0 still, 1 walk, 2 jog, 3 run
  const zero = () => { S.kx = S.ky = S.x = S.y = S.k = S.mag = S.gait = 0; S.run = false; };
  S.hit = (x, y, b, pad = 20) => b.width > 0 && x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad;
  S.start = (id, x, y, b) => { zero(); S.id = id; S.ox = S.oy = 0; S.hx = (b.left + b.right) / 2; S.hy = (b.top + b.bottom) / 2; S.T = b.width * 0.36; S.move(x, y); };
  S.move = (x, y) => {
    const T = S.T, far = T * 1.6;
    let dx = x - S.hx - S.ox, dy = y - S.hy - S.oy;
    if (Math.abs(dx) > far) { S.ox += dx - Math.sign(dx) * far; dx = Math.sign(dx) * far; }
    if (Math.abs(dy) > far) { S.oy += dy - Math.sign(dy) * far; dy = Math.sign(dy) * far; }
    const kx = S.kx = cl(dx / T, -1, 1), ky = S.ky = cl(dy / T, -1, 1), k = S.k = Math.max(Math.abs(kx), Math.abs(ky)), m = Math.hypot(kx, ky);
    if (k < (S.gait ? 0.15 : 0.22)) { S.gait = S.mag = S.x = S.y = 0; S.run = false; return; }
    S.x = kx / m; S.y = ky / m; S.mag = 1;
    S.run = S.run ? k > 0.84 : ky < -0.94;
    S.gait = S.run ? 3 : k >= (S.gait >= 2 ? 0.47 : 0.55) ? 2 : 1;
  };
  S.end = () => { S.id = null; S.ox = S.oy = 0; zero(); };
  S.speed = () => S.gait === 3 ? 7 : S.gait === 2 ? lerp(3.6, 4.8, cl((S.k - 0.47) / 0.5, 0, 1)) : S.gait === 1 ? lerp(1.1, 2.3, cl((S.k - 0.15) / 0.4, 0, 1)) : 0;
  return S;
}

// The other way to move, Minecraft's arrows: four square buttons round a middle one.
//  - hold an arrow to go that way; the finger slides from arrow to arrow, and the two corners next to the held arrow appear
//  - forward twice quickly and hold: she runs until the finger lifts or turns away from forward
//  - the middle, tapped twice: she sneaks (and twice again: she stands up). Running ends it
// For the design: each .dp gets on while held and show while its corner is offered; #dpad gets live, run, sneak.
const Q = Math.PI / 4;
export const DIRS = ['r', 'dr', 'd', 'dl', 'l', 'ul', 'u', 'ur'];   // clockwise from the right, y grows downwards
export function makeArrows(now = () => performance.now() / 1000) {
  const S = { id: null, cx: 0, cy: 0, half: 80, dir: -1, x: 0, y: 0, mag: 0, gait: 0, run: false, dbl: false, sneak: false, up: -9, mid: -9, onMid: false };
  const fwd = (d) => d >= 5 && d <= 7, zero = () => { S.dir = -1; S.x = S.y = S.mag = S.gait = 0; S.run = S.dbl = false; };
  S.hit = (x, y, b, pad = 14) => b.width > 0 && x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad;
  S.start = (id, x, y, b) => {
    zero(); S.id = id; S.cx = (b.left + b.right) / 2; S.cy = (b.top + b.bottom) / 2; S.half = b.width / 2; const t = now();
    S.onMid = Math.max(Math.abs(x - S.cx), Math.abs(y - S.cy)) < S.half * 0.34;
    if (S.onMid) { if (t - S.mid < 0.4) { S.sneak = !S.sneak; S.mid = -9; } else S.mid = t; return; }
    S.move(x, y); if (fwd(S.dir) && t - S.up < 0.32) { S.dbl = true; S.sneak = false; S.move(x, y); }
  };
  S.move = (x, y) => {
    const dx = x - S.cx, dy = y - S.cy, m = Math.hypot(dx, dy), h = S.half;
    if (m < h * (S.dir < 0 ? 0.36 : 0.24)) { zero(); return; }
    S.onMid = false; const a = Math.atan2(dy, dx), n = ((Math.round(a / Q) % 8) + 8) % 8;
    if (S.dir < 0) S.dir = n;
    else if (n !== S.dir) { let d = Math.abs(a - S.dir * Q) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; if (d > Q / 2 + 0.1) S.dir = n; }
    if (!fwd(S.dir)) S.dbl = false;
    S.run = S.dbl; S.mag = 1; S.gait = S.run ? 3 : 2;
    S.x = Math.round(Math.cos(S.dir * Q) * 1e4) / 1e4; S.y = Math.round(Math.sin(S.dir * Q) * 1e4) / 1e4;
  };
  S.end = (lifted) => { S.up = lifted && fwd(S.dir) && !S.onMid ? now() : -9; S.id = null; S.onMid = false; zero(); };
  S.speed = () => S.run ? 7 : S.sneak ? 1.98 : S.gait ? 4.4 : 0;
  return S;
}
