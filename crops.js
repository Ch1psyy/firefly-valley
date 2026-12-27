// v59: the earth of her beds and the seeds in their little hills. The plants themselves are models (CROP3 in game.js, assets/tree/v*.bin).
export function makeCrops({ THREE, clouds, grad, mulberry }) {
  const V3 = THREE.Vector3, Y = 0.16, C = new THREE.Color(), M = [];
  const paint = (wet) => M[+!!wet] ||= clouds(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide, color: wet ? 0x9a8478 : 0xffffff }));   // watered earth is dark
  // ---- the seeds: how many hills (n x n), how high, the seed's size and colour ----
  const SEED = { carrot: [4, 0.045, 0.012, 0xb99a62], onion: [4, 0.045, 0.022, 0xd99a52], tomato: [2, 0.045, 0.018, 0xeed9a0], potato: [2, 0.09, 0.03, 0xd9b074], corn: [2, 0.05, 0.022, 0xffc93a], pepper: [2, 0.045, 0.018, 0xf3e2b0], pumpkin: [2, 0.045, 0.022, 0xfbf3da], wheat: [4, 0.04, 0.02, 0xe9bd5e] }, GEO = {};
  function geo(kind, v) {
    const key = kind + v; if (GEO[key]) return GEO[key];
    const [n, up, L, seed] = SEED[kind], r = mulberry(9001 + v * 131 + kind.length * 7 + kind.charCodeAt(0)), P = [], K = [], I = [], st = n === 4 ? 0.4 : 0.84, q0 = -st * (n - 1) / 2, R = n === 4 ? 0.13 : 0.2, W = 12, spots = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) spots.push([q0 + i * st + (r() - 0.5) * 0.07, q0 + j * st + (r() - 0.5) * 0.07]); if (kind === 'potato') spots.push([0, 0]);
    const put = (x, y, z, k) => { P.push(x, y, z); K.push(C.r * k, C.g * k, C.b * k); }, net = (b, nu, nv) => { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; I.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } };
    for (const [x, z] of spots) { let b = P.length / 3;
      for (let j = 0; j <= 4; j++) for (let i = 0; i <= W; i++) { const a = i / W * 6.2832, t = j / 4, w = R * t * (1 + 0.16 * Math.sin(a * 3 + x * 9) + 0.1 * Math.sin(a * 5 + z * 7)); C.setHex(0x7a5236).lerp(new THREE.Color(0x68432b), t * t); put(x + Math.cos(a) * w, Y - 0.012 + up * Math.pow(Math.max(0, Math.cos(t * 1.5708)), 1.2) * (1 + 0.1 * Math.sin(a * 4 + t * 5)), z + Math.sin(a) * w, (0.92 + 0.2 * (1 - t)) * (0.93 + 0.14 * r())); }
      net(b, W, 4);
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(), c = new V3(x + Math.cos(a) * R * 0.42, Y + up - 0.004, z + Math.sin(a) * R * 0.42); b = P.length / 3;   // three seeds lie in each little hill
        for (let j = 0; j <= 4; j++) for (let k = 0; k <= 7; k++) { const e = k / 7 * 6.2832, u = j / 4 * Math.PI, w = L * Math.sin(u) * (1 + 0.35 * Math.cos(e * 2)); C.setHex(seed); put(c.x + Math.cos(e) * w, c.y + L * 0.55 * Math.cos(u), c.z + Math.sin(e) * w, 0.86 + 0.14 * Math.cos(u)); } net(b, 7, 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); return GEO[key] = g;
  }
  // ---- the earth in the bed: raked rows, crumbs and small stones ----
  let SO = null;
  function soil(wet) {
    if (!SO) { const n = 34, w = 1.7, P = [], K = [], I = [], r = mulberry(77), c = new THREE.Color(0x7a5236), d = new THREE.Color(0x553621);
      const h = (x, z) => 0.026 * Math.cos((z - 0.2) * 15.708) + 0.012 * Math.sin(x * 9 + Math.sin(z * 7) * 2) * Math.sin(z * 11 + x * 3);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w, z = (j / n - 0.5) * w, cr = (r() - 0.5) * 0.018, y = h(x, z) + cr; P.push(x, Y - 0.012 + y, z); C.copy(d).lerp(c, Math.min(1, Math.max(0, 0.55 + y * 13 + (r() - 0.5) * 0.22))); K.push(C.r, C.g, C.b); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
      for (let q = 0; q < 46; q++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, s = 0.010 + r() * r() * 0.024, y = Y - 0.01 + h(x, z), b = P.length / 3; C.setHex(q % 6 === 0 ? 0xa89a86 : q % 2 ? 0x855b3c : 0x64412a); for (const [a, e, f] of [[1, 0, 0], [-1, 0, 0.2], [0, 1, 0], [0, -1, 0], [0.1, 0, 1], [0, 0, -1]]) { P.push(x + a * s, y + e * s * 0.7, z + f * s * 0.9); const k = e > 0 ? 1.18 : 0.95; K.push(C.r * k, C.g * k, C.b * k); } for (const t of [[0, 2, 4], [0, 5, 2], [1, 4, 2], [1, 2, 5], [0, 4, 3], [0, 3, 5], [1, 3, 4], [1, 5, 3]]) I.push(...t.map((u) => (u) + b)); }
      SO = new THREE.BufferGeometry(); SO.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); SO.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); SO.setIndex(I); SO.computeVertexNormals(); }
    return paint(wet);
  }
  return { soil, soilMesh() { const m = soil(false), o = new THREE.Mesh(SO, m); o.receiveShadow = true; o.name = 'soil'; return o; },
    seeds(kind, x, z, wet) { const m = new THREE.Mesh(geo(kind, Math.abs(Math.round(x * 3.1 + z * 7.7)) % 3), paint(wet)), g = new THREE.Group(); m.receiveShadow = true; m.name = 'crop'; g.add(m); return g; } };
}
