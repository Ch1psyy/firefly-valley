// v76: the light that lies on the whole land, worked out once: where the ground is shaded by what stands on it, which slopes the low sun leaves in the shade, and the slow change of the meadow's colour from place to place.
// (Large soft light and shade is what gives a painted landscape its depth; small things only dress it.) It is one picture of the valley, two metres a dot, that the ground reads once for every dot of the screen
export function makeLand(THREE, { HG, G1, STEP, WORLD }) {
  const N = 640, WH = WORLD / 2, d = new Uint8Array(N * N * 4), K = N / WORLD, base = new Uint8Array(N * N);
  const tex = new THREE.DataTexture(d, N, N); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, H = (i, j) => HG[clamp(i, 0, G1 - 1) + clamp(j, 0, G1 - 1) * G1];
  // how high the land stands before the sun, in the morning (it comes from +x) and in the evening (from -x): the steepness of the line to the highest edge on the way
  const hz = [new Float32Array(G1 * G1), new Float32Array(G1 * G1)], st = []; for (let s = 1.5, k = 0; k < 20; k++) { st.push(s); s = s * 1.22 + 0.5; }
  const az = [[0.944, 0.330], [-0.944, 0.330]];
  function horizon(row) { for (let q = 0; q < 2; q++) { const [ax, az_] = az[q], o = hz[q]; for (let i = 0; i < G1; i++) { const h = HG[i + row * G1]; let m = 0; for (const s of st) { const x = i + ax * s, z = row + az_ * s; if (x < 0 || z < 0 || x > G1 - 1 || z > G1 - 1) break; const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, hh = (H(a, b) * (1 - u) + H(a + 1, b) * u) * (1 - v) + (H(a, b + 1) * (1 - u) + H(a + 1, b + 1) * u) * v, t = (hh - h - 0.5) / (s * STEP); if (t > m) m = t; } o[i + row * G1] = m; } } }
  // hollows are a little darker, backs a little lighter: the height against the height round it
  const blur = (r) => { const t = new Float32Array(G1 * G1), o = new Float32Array(G1 * G1); for (let j = 0; j < G1; j++) { let s = 0; for (let k = -r; k <= r; k++) s += H(k, j); for (let i = 0; i < G1; i++) { t[i + j * G1] = s / (2 * r + 1); s += H(i + r + 1, j) - H(i - r, j); } }
    const T = (i, j) => t[i + clamp(j, 0, G1 - 1) * G1]; for (let i = 0; i < G1; i++) { let s = 0; for (let k = -r; k <= r; k++) s += T(i, k); for (let j = 0; j < G1; j++) { o[i + j * G1] = s / (2 * r + 1); s += T(i, j + r + 1) - T(i, j - r); } } return o; };
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < G1; j++) horizon(j);
  { const b1 = blur(4), b2 = blur(12), F = [0, 1, 2, 3].map(() => new Float32Array(G1 * G1));   // on the land's own 4 m grid, then drawn out smoothly
    for (let j = 0; j < G1; j++) for (let i = 0; i < G1; i++) { const o = i + j * G1, x = i * STEP - WH, z = j * STEP - WH, h = HG[o], w = (vn(x * 0.012 + 3, z * 0.012) - 0.5) * 24, n = vn((x + w) * 0.011 + 40, (z - w) * 0.016 + 7) * 0.55 + vn(x * 0.031 + 9, z * 0.027 + 70) * 0.3 + vn(x * 0.083, z * 0.083 + 31) * 0.15;
      F[0][o] = clamp((b1[o] - h) * 0.05 + (b2[o] - h) * 0.018, 0, 0.3) * 255; F[1][o] = clamp(hz[0][o], 0, 1) * 255; F[2][o] = clamp((n - 0.5) * 1.9 + 0.5, 0, 1) * 255; F[3][o] = clamp(hz[1][o], 0, 1) * 255; }
    for (let j = 0; j < N; j++) { const gz = clamp((j + 0.5) / K / STEP, 0, G1 - 1.001), b = Math.floor(gz), v = gz - b; for (let i = 0; i < N; i++) { const gx = clamp((i + 0.5) / K / STEP, 0, G1 - 1.001), a = Math.floor(gx), u = gx - a, q = a + b * G1, o = (i + j * N) * 4, k0 = (1 - u) * (1 - v), k1 = u * (1 - v), k2 = (1 - u) * v, k3 = u * v;
      for (let c = 0; c < 4; c++) { const f = F[c]; d[o + c] = f[q] * k0 + f[q + 1] * k1 + f[q + G1] * k2 + f[q + G1 + 1] * k3; } base[o / 4] = d[o]; } } }
  const self = { tex, N,
    // what stands there: [x, z, how far its shade reaches, how deep]
    put(list) { const A = new Float32Array(N * N); for (const [x, z, r, k] of list) { const u = (x + WH) * K - 0.5, v = (z + WH) * K - 0.5, R = r * K; for (let j = Math.max(0, Math.ceil(v - R)); j <= Math.min(N - 1, v + R); j++) for (let i = Math.max(0, Math.ceil(u - R)); i <= Math.min(N - 1, u + R); i++) { const q = ((i - u) ** 2 + (j - v) ** 2) / (R * R); if (q < 1) { const o = i + j * N, w = k * (1 - q) * (1 - q); A[o] = A[o] + w - A[o] * w; } } }
      for (let o = 0; o < N * N; o++) { const b = base[o] / 255; d[o * 4] = (b + A[o] - b * A[o]) * 255; } tex.needsUpdate = true; },
    shade(x, z) { const u = clamp((x + WH) * K - 0.5, 0, N - 1.001), v = clamp((z + WH) * K - 0.5, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = (i + j * N) * 4, n = N * 4; return ((d[o] * (1 - a) + d[o + 4] * a) * (1 - b) + (d[o + n] * (1 - a) + d[o + n + 4] * a) * b) / 255; } };
  return self;
}
