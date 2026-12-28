// The big land of the valley (v57): rock towers, cliffs, a stone arch, the world tree, boulders, meadow flowers and far snow mountains.
// Tripo models (assets/land/*.bin, front, sides and back), read by stones.js. She can stand on them and cannot walk through them.
export const LANDK = { lt1: 1, lt2: 1, lt3: 1, lc1: 1, lc2: 1, la: 1, tw: 1, lb1: 1, lb2: 1, lm: 1, pl: 1, pa: 1 };
const RAD = { lt1: 55, lt2: 34, lt3: 66, lc1: 14, lc2: 8.5, la: 45, tw: 26, lb1: 2.7, lb2: 6.3 };   // how far each reaches from its middle, at scale 1 (the tree: its roots)
const SEE = { lb1: 230, lb2: 280, lc1: 460, lc2: 460 }, NEAR = { lb1: 20, lb2: 24, lc1: 34, lc2: 34 };
// the hero pieces: kind, x, z, turn (its front looks along it), size
const HERO = [['tw', -195, 255, 3.6, 1], ['la', -247, 182, 0.624, 1],
  ['lt1', -548, -72, 1.6, 1], ['lt2', -474, -14, 1.2, 0.9], ['lt2', -500, 192, 1.9, 0.8], ['lt3', -534, 322, 1.5, 0.95], ['lt1', -432, -436, 0.7, 0.9], ['lt2', -352, -492, 0.4, 0.95], ['lt3', -566, -262, 1.4, 1],
  ['lt2', 330, -474, -0.6, 1], ['lt1', 484, -486, -0.8, 1.1], ['lt3', 548, -326, -1.2, 0.95], ['lt1', 548, -98, -1.5, 0.8], ['lt3', 524, 262, -2, 0.9], ['lt2', 446, 334, -2.2, 1], ['lt1', 482, 430, -2.4, 0.95],
  ['lt3', 408, 566, -2.8, 0.8], ['lt2', -304, 530, 2.6, 0.8], ['lt1', -424, 566, 2.4, 0.9], ['lt2', 102, -332, 2.6, 0.36], ['lt2', 212, -338, -0.4, 0.55]];

export function makeLand(G) {
  const { THREE, scene, STN, terrainH, slopeAt, roadD, riverD, mulberry, hash2, REG, keep, taken, clear, camera, hero, WATER } = G;
  const items = [], GRID = 32, cells = new Map(), COL = {}, D = {};
  const near = (x, z) => cells.get(Math.floor(x / GRID) + ',' + Math.floor(z / GRID));
  const put = (k, x, z, yaw, s, y) => {
    const r = RAD[k] * s; if (taken(x, z, r)) return null;   // what she has built stays: the rock is simply not there
    const it = { k, x, z, y, yaw, s, r, c: Math.cos(yaw), n: Math.sin(yaw), m: null }; items.push(it);
    const R = k === 'tw' ? 44 * s : r; it.R = R; for (let i = Math.floor((x - R) / GRID); i <= Math.floor((x + R) / GRID); i++) for (let j = Math.floor((z - R) / GRID); j <= Math.floor((z + R) / GRID); j++) { const q = i + ',' + j; if (!cells.has(q)) cells.set(q, []); cells.get(q).push(it); }
    return it; };
  const foot = (x, z, r, q = 0.2) => { const h = [terrainH(x, z)]; for (let i = 0; i < 12; i++) for (const f of [0.55, 0.95]) h.push(terrainH(x + Math.cos(i * 0.5236) * r * f, z + Math.sin(i * 0.5236) * r * f)); h.sort((a, b) => a - b); return h[Math.floor(h.length * q)]; };
  const spots = [];   // [x, z, r]: where the next one may not stand
  const road = (x, z, r, m) => { for (let f = 0; f <= 1.001; f += 8 / Math.max(8, r)) for (let i = 0, n = Math.max(6, Math.ceil(r * f)); i < n; i++) if (roadD(x + Math.cos(i * 6.2832 / n) * r * f, z + Math.sin(i * 6.2832 / n) * r * f) < m) return true; return false; };   // is a road under it
  const free = (x, z, r) => !spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r) && !keep(x, z, r);
  for (let [k, x, z, yaw, s] of HERO) { const r = RAD[k] * s, big = k !== 'la' && k !== 'tw', base = (a, b) => foot(a, b, r * 0.9, 0);
    if (big && s > 0.7) { const l = Math.hypot(x, z), ux = -x / l, uz = -z / l, ring = (a, b) => { let m = -1e9; for (let i = 0; i < 12; i++) m = Math.max(m, terrainH(a + Math.cos(i * 0.5236) * r * 0.5, b + Math.sin(i * 0.5236) * r * 0.5)); return m; };   // a tower stands at the foot of its hill, never hangs on its side
      let bx = x, bz = z, bd = 1e9; for (let t = 0; t <= 150; t += 5) { const a = x + ux * t, b = z + uz * t; if (roadD(a, b) < 12 || riverD(a, b) < r * 0.7 + 8 || keep(a, b, r * 0.8) || !free(a, b, r * 0.7)) continue; if (road(a, b, r, 5)) continue;
        const d = Math.max(0, ring(a, b) - base(a, b) - 14) * 4 + t * 0.35; if (d < bd) { bd = d; bx = a; bz = b; } } x = bx; z = bz; }
    put(k, x, z, yaw, s, big ? base(x, z) - 1 : foot(x, z, r * 0.8, 0.12) - 0.5); spots.push([x, z, k === 'tw' ? 46 : r + 3]); }
  { const rnd = mulberry(57031);   // the cliffs: on steep slopes, their faces downhill
    let n = 0; for (let t = 0; t < 26000 && n < 40; t++) { const x = (rnd() - 0.5) * 1230, z = (rnd() - 0.5) * 1230, k = rnd() < 0.62 ? 'lc1' : 'lc2', s = k === 'lc1' ? 1.7 + rnd() * 1.5 : 1.3 + rnd() * 1.1, d = 5, h = terrainH(x, z);
      if (h < 1.5 || h > 105) continue; const gx = terrainH(x + d, z) - terrainH(x - d, z), gz = terrainH(x, z + d) - terrainH(x, z - d), sl = Math.hypot(gx, gz) / (2 * d); if (sl < 0.5) continue;
      const r = RAD[k] * s; if (Math.hypot(x, z) < 130 || riverD(x, z) < r + 3 || !free(x, z, r)) continue;
      const yaw = Math.atan2(-gx, -gz), fx = Math.sin(yaw), fz = Math.cos(yaw), q = (k === 'lc1' ? 4.3 : 7) * s, f0 = terrainH(x + fx * q, z + fz * q), w = (k === 'lc1' ? 11 : 5) * s; if (f0 < 0.8 || f0 - terrainH(x + fx * (q + 7), z + fz * (q + 7)) > 2.4) continue;   // at the foot of the slope
      const y = Math.min(f0, terrainH(x + fx * q + fz * w, z + fz * q - fx * w), terrainH(x + fx * q - fz * w, z + fz * q + fx * w)) - 0.8; if (f0 - y > 5 || road(x, z, r, 4)) continue; put(k, x, z, yaw, s, y); spots.push([x, z, r + 7]); n++; } }
  { const rnd = mulberry(57032);   // boulders and low outcrops in the meadows
    let n = 0; for (let t = 0; t < 6000 && n < 90; t++) { const x = (rnd() - 0.5) * 1080, z = (rnd() - 0.5) * 1080, k = rnd() < 0.6 ? 'lb1' : 'lb2', s = k === 'lb1' ? 0.7 + rnd() * rnd() * 1.7 : 0.7 + rnd() * 0.75, r = RAD[k] * s, h = terrainH(x, z);
      if (h < 1.2 || h > 70 || slopeAt(x, z) > 0.45 || Math.hypot(x, z) < 105 || roadD(x, z) < r + 2.5 || riverD(x, z) < 8 + r || REG.fields(x, z) > 0.1 || !free(x, z, r + 2)) continue;
      put(k, x, z, rnd() * 6.283, s, foot(x, z, r * 0.8, 0.15) - 0.25 * s); spots.push([x, z, r + 22 * rnd()]); n++; } }

  // ---- what is solid: the lighter mesh of each kind, its triangles sorted into squares seen from above ----
  function collider(g) {
    const P = g.attributes.position.array, I = g.index.array; let m = 0; for (let i = 0; i < P.length; i += 3) m = Math.max(m, Math.abs(P[i]), Math.abs(P[i + 2]));
    const N = 56, C = m * 2.002 / N, T = new Float32Array(I.length / 3 * 13), B = Array.from({ length: N * N }, () => []); let n = 0;
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
      let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
      T.set([ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, 0], n * 13);
      const e = 0.9, q = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + m) / C))); for (let u = q(Math.min(ax, bx, cx) - e); u <= q(Math.max(ax, bx, cx) + e); u++) for (let v = q(Math.min(az, bz, cz) - e); v <= q(Math.max(az, bz, cz) + e); v++) B[u + v * N].push(n);
      n++; }
    return { T, B: B.map((b) => b.length ? Uint16Array.from(b) : null), N, C, m };
  }
  const at = (K, x, z) => { const u = Math.floor((x + K.m) / K.C), v = Math.floor((z + K.m) / K.C); return u < 0 || v < 0 || u >= K.N || v >= K.N ? null : K.B[u + v * K.N]; };
  const loc = (it, x, z) => { const dx = x - it.x, dz = z - it.z; return [(dx * it.c - dz * it.n) / it.s, (dx * it.n + dz * it.c) / it.s]; };
  function top(x, z, y) {   // the highest place under (x, z) not above y; null: nothing
    const L = near(x, z); if (!L) return null; let g = null;
    for (const it of L) { const K = COL[it.k]; if (!K || Math.hypot(x - it.x, z - it.z) > it.R) continue; const [px, pz] = loc(it, x, z), b = at(K, px, pz); if (!b) continue; const T = K.T;
      for (const t of b) { const o = t * 13; if (T[o + 10] < 0.5) continue; const ax = T[o], az = T[o + 2], ux = T[o + 3] - ax, uz = T[o + 5] - az, vx = T[o + 6] - ax, vz = T[o + 8] - az, d = ux * vz - uz * vx; if (Math.abs(d) < 1e-9) continue;
        const u = ((px - ax) * vz - (pz - az) * vx) / d, v = (ux * (pz - az) - uz * (px - ax)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
        const h = it.y + it.s * (T[o + 1] + u * (T[o + 4] - T[o + 1]) + v * (T[o + 7] - T[o + 1])); if (h <= y && (g === null || h > g)) g = h; } }
    return g;
  }
  function push(p, R) {   // p out of the rock: at three heights of her body the rock is cut into lines, she is kept R from each
    const L = near(p.x, p.z); if (!L) return false; let hit = false;
    for (const it of L) { const K = COL[it.k]; if (!K || Math.hypot(p.x - it.x, p.z - it.z) > it.R + 1) continue; const T = K.T, s = it.s;
      if (it.k === 'tw') { const dx = p.x - it.x, dz = p.z - it.z, d = Math.hypot(dx, dz), m = 7.2 * s + R; if (d < m && p.y < it.y + 30 * s) { p.x = it.x + (d > 1e-4 ? dx / d : 1) * m; p.z = it.z + (d > 1e-4 ? dz / d : 0) * m; hit = true; } }   // the heart of the trunk, also where the roots leave a gap
      for (let pass = 0; pass < 2; pass++) { let [px, pz] = loc(it, p.x, p.z); const b = at(K, px, pz); if (!b) break; let mv = false;
        for (const t of b) { const o = t * 13; if (T[o + 10] > 0.5) continue; const nx = T[o + 9], nz = T[o + 11], nl = Math.hypot(nx, nz); if (nl < 0.2) continue;
          for (const up of [0.62, 1.05, 1.5]) { const h = (p.y + up - it.y) / s, y0 = T[o + 1], y1 = T[o + 4], y2 = T[o + 7]; if ((y0 > h && y1 > h && y2 > h) || (y0 < h && y1 < h && y2 < h)) continue;
            let n = 0, ex = 0, ez = 0, fx = 0, fz = 0; for (let e = 0; e < 3; e++) { const i = o + e * 3, j = o + (e + 1) % 3 * 3, a = T[i + 1], c = T[j + 1]; if ((a > h) === (c > h)) continue; const k = (h - a) / (c - a), x = T[i] + (T[j] - T[i]) * k, z = T[i + 2] + (T[j + 2] - T[i + 2]) * k; if (n++) { fx = x; fz = z; } else { ex = x; ez = z; } }
            if (n < 2) continue; const lx = fx - ex, lz = fz - ez, l2 = lx * lx + lz * lz, k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ex) * lx + (pz - ez) * lz) / l2)) : 0, qx = ex + lx * k, qz = ez + lz * k, dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz) * s, side = dx * nx + dz * nz;
            if (side >= 0 ? d >= R : (d > 0.9 || k <= 0 || k >= 1)) continue;
            if (side >= 0 && d > 1e-4) { px = qx + dx * s / d * R / s; pz = qz + dz * s / d * R / s; } else { px = qx + nx / nl * R / s; pz = qz + nz / nl * R / s; } mv = true; } }
        if (!mv) break; hit = true; const X = px * s, Z = pz * s; p.x = it.x + X * it.c + Z * it.n; p.z = it.z - X * it.n + Z * it.c; } }
    return hit;
  }
  const blocked = (x, z, m = 0) => { const y = terrainH(x, z); for (const [a, b] of m > 0.6 ? [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]] : [[0, 0]]) { const X = x + a, Z = z + b; if (!near(X, Z)) continue; const t = top(X, Z, y + 14); if (t !== null && t > y + 0.45) return true; const p = { x: X, y, z: Z }; if (push(p, 0.35) && Math.hypot(p.x - X, p.z - Z) > 0.02) return true; } return false; };

  // ---- drawing: each stands as its own mesh, the full one near her, the lighter one farther off ----
  const g = new THREE.Group(); g.name = 'land'; scene.add(g);
  function arrive(k, d) {
    D[k] = d; if (k === 'lm') { far(d); return; } if (k === 'pl' || k === 'pa') { flowers(k, d); return; }
    COL[k] = collider(d.geo[1]);
    for (const it of items) if (it.k === k) { const m = it.m = new THREE.Mesh(d.geo[1], d.mat); m.position.set(it.x, it.y, it.z); m.rotation.y = it.yaw; m.scale.setScalar(it.s); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.receiveShadow = true; g.add(m); clear(it, (x, z, y) => { const t = top(x, z, 1e9); return (k === 'tw' && Math.hypot(x - it.x, z - it.z) < 32) || (t !== null && t > y - 0.1); }); }
    tick(1, true);
  }
  let T = 0; const FL = {};
  function tick(dt, now) {
    if ((T -= dt) > 0 && !now) return; T = 0.25; const p = hero();
    for (const it of items) if (it.m) { const d = Math.hypot(p.x - it.x, p.z - it.z) - it.R, hi = d < (NEAR[it.k] || 60) + (it.hi ? 6 : 0); it.m.visible = d < (SEE[it.k] || 2000); it.m.castShadow = d < 45; if (hi !== it.hi) { it.hi = hi; it.m.geometry = D[it.k].geo[hi ? 0 : 1]; } }
    bloom(p);
  }
  // ---- lupins and blue flowers in patches; only the ones round her are drawn ----
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
  function card(d) {   // far off a flower is its own picture on two crossed cards: a few triangles, the same colours (a simplified model lost its petals)
    const W = d.w * 0.56, H = d.h * 1.02, rt = new THREE.WebGLRenderTarget(256, 256), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-W, W, H, -0.02 * H, 0.1, 40), R = G.renderer;
    rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.anisotropy = 4; const o = new THREE.Mesh(d.geo[0], new THREE.MeshBasicMaterial({ map: d.mat.map, side: d.mat.side })); sc.add(o); cam.position.z = 20;
    const p0 = R.getRenderTarget(), pc = R.getClearColor(new THREE.Color()), pa = R.getClearAlpha(), au = R.shadowMap.autoUpdate, tm = R.toneMapping; try { R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false; R.setClearColor(0x3f6a34, 0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); } finally { R.setRenderTarget(p0); R.setClearColor(pc, pa); R.shadowMap.autoUpdate = au; R.toneMapping = tm; o.material.dispose(); }
    const P = [], N = [], U = [], I = []; for (let q = 0; q < 2; q++) { const c = q ? 0 : 1, s = q ? 1 : 0, b = q * 4; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x * W * c, (y * 1.02 - 0.02) * H, x * W * s); N.push(0, 1, 0); U.push((x + 1) / 2, y); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g2.setIndex(I);
    const m = d.mat.clone(); m.map = m.emissiveMap = rt.texture; m.normalMap = m.roughnessMap = m.metalnessMap = null; m.metalness = 0; m.roughness = 1; m.alphaTest = 0.45; m.side = THREE.DoubleSide; m.onBeforeCompile = d.mat.onBeforeCompile; m.customProgramCacheKey = () => 'flowercard'; STN.mats.push(m); return [g2, m];
  }
  function flowers(k, d) { const far = card(d); FL[k] = [[d.geo[0], d.mat, 14], [d.geo[1], d.mat, 50], [far[0], far[1], 330]].map(([geo, mat, n]) => { const m = new THREE.InstancedMesh(geo, mat, n); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); m.count = 0; m.cap = n; m.frustumCulled = false; m.receiveShadow = true; g.add(m); return m; }); fx = 1e9; }
  let fx = 1e9, fz = 0, fa = 0; const SP = 1.7, memo = new Map(), dir = new THREE.Vector3();
  function bed(i, j) {   // one square of the meadow: its flower, or null
    const q = i * 8192 + j; let r = memo.get(q); if (r !== undefined) return r; r = null; if (memo.size > 9000) memo.clear();
    const h1 = hash2(i * 1.37 + 5, j * 2.11 - 9), x = (i + 0.15 + h1 * 0.7) * SP, z = (j + 0.15 + hash2(i * 3.1, j * 1.7 + 4) * 0.7) * SP, C = 34; let w = 0, kd = 'pl';
    const ci = Math.floor(x / C), cj = Math.floor(z / C); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = ci + a, v = cj + b; if (hash2(u * 5.3 + 1, v * 7.7 + 2) > 0.36 + 0.4 * REG.meadow(x, z)) continue; const cx = (u + 0.2 + hash2(u, v + 31) * 0.6) * C, cz = (v + 0.2 + hash2(u + 17, v) * 0.6) * C, R = 6 + hash2(u + 3, v + 5) * 11, f = 1 - Math.hypot(x - cx, z - cz) / R; if (f > w) { w = f; kd = hash2(u + 8, v + 8) < 0.5 ? 'pl' : 'pa'; } }
    if (w > 0 && hash2(i + 0.5, j + 0.5) < Math.min(0.92, w * 2.4)) { const y = terrainH(x, z); if (y > 1 && y < 62 && slopeAt(x, z) < 0.55 && roadD(x, z) > 1.2 && Math.hypot(x, z) > 78 && REG.fields(x, z) < 0.05 && riverD(x, z) > 7 && !taken(x, z, 1) && !blocked(x, z)) r = { k: kd, x, y: y - 0.04, z, a: h1 * 6.283, s: (kd === 'pa' ? 1.45 : 1.1) * (0.8 + hash2(i + 9, j) * 0.5) }; }
    memo.set(q, r); return r;
  }
  function bloom(p) {
    if (!FL.pl && !FL.pa) return; camera.getWorldDirection(dir); const a = Math.atan2(dir.x, dir.z), da = Math.abs(((a - fa + 9.4248) % 6.2832) - 3.1416); if (Math.hypot(p.x - fx, p.z - fz) < 4 && da < 0.35) return; fx = p.x; fz = p.z; fa = a;
    const R = 62, L = [], sx = Math.sin(a), sz = Math.cos(a), ci = Math.floor(p.x / SP), cj = Math.floor(p.z / SP), n = Math.ceil(R / SP);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const x = i * SP, z = j * SP, d = Math.hypot(x, z); if (d > R || (d > 14 && x * sx + z * sz < d * 0.35)) continue; const f = bed(ci + i, cj + j); if (f) L.push([d, f]); }
    L.sort((q, w) => q[0] - w[0]); const c = { pl: [0, 0, 0], pa: [0, 0, 0] };
    for (const [d, f] of L) { const ms = FL[f.k]; if (!ms) continue; const w = d < 5.5 && c[f.k][0] < ms[0].cap ? 0 : d < 13 && c[f.k][1] < ms[1].cap ? 1 : 2; if (c[f.k][w] >= ms[w].cap) continue; const e = Math.min(1, (R - d) / 12); M.compose(V.set(f.x, f.y, f.z), Q.setFromAxisAngle(UP, f.a), S.setScalar(f.s * (0.25 + 0.75 * e))); ms[w].setMatrixAt(c[f.k][w]++, M); }
    for (const k in FL) FL[k].forEach((m, i) => { m.count = c[k][i]; m.instanceMatrix.needsUpdate = true; });
  }
  // ---- the snow mountains on the horizon: with the painted range, under the same haze ----
  function far(d) { const map = d.mat.map, back = G.back(); if (!back) return; const m = new THREE.ShaderMaterial({ fog: false, uniforms: { ...G.skyU, map: { value: map } },
      vertexShader: 'varying vec2 vU; varying vec3 vN; varying float vY; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 top,hor,sunDir,sunCol; uniform float night; uniform sampler2D map; varying vec2 vU; varying vec3 vN; varying float vY;
        void main(){ float l = 0.5 + 0.8 * max(dot(normalize(vN), normalize(sunDir + vec3(0., .2, 0.))), 0.0); vec3 t = texture2D(map, vU).rgb; t = pow(t, vec3(0.8)) * 1.15; vec3 c = t * mix(vec3(1.), sunCol, 0.35) * l * (1.0 - night * 0.72);
          float haze = 0.58 + 0.26 * (1.0 - smoothstep(-20.0, 130.0, vY)); gl_FragColor = vec4(mix(c, mix(hor, hor * vec3(0.72, 0.85, 1.05), 0.55 * (1.0 - night)), haze), 1.0); }` });
    for (const [a, r, s, yaw] of [[-0.62, 760, 1.05, 0.5], [0.72, 740, 0.95, 2.4], [1.32, 790, 0.85, 4.1], [-1.28, 800, 0.8, 5.2]]) { const q = new THREE.Mesh(d.geo[0], m); q.position.set(Math.sin(a) * r, -46, -Math.cos(a) * r); q.rotation.y = yaw; q.scale.setScalar(s); q.renderOrder = -6; d.geo[0].computeBoundingSphere(); back.add(q); } }
  (async () => { for (const k of ['tw', 'la', 'lt1', 'lt2', 'lt3', 'lm', 'lc1', 'lb1', 'lc2', 'pl', 'lb2', 'pa']) for (let i = 0; i < 6; i++) { const d = await STN.get(k); if (d) { try { arrive(k, d); } catch (e) { console.warn('land', k, e); } break; } await new Promise((ok) => setTimeout(ok, 21000)); } })();
  return { items, top, push, blocked, tick, COL, FL, bed, has: (k) => !!D[k] };
}
