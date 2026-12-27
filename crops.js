// v29: the plants in her beds, made the way the foliage guides teach: real leaf shapes on bent pieces, one soft light over the whole plant,
// colour from dark at the foot to bright at the top, wind that moves the tips and leaves the roots still. Four stages each: seed, sprout, growing (in flower), ripe.
// One picture (crops.webp, 4 x 2: carrot frond, tomato leaf, potato leaf, pepper leaf, pumpkin leaf, four small flowers, pumpkin blossom, plain), one material.
export function makeCrops({ THREE, AV, clouds, grad, ART, mulberry }) {
  const V3 = THREE.Vector3, Y = 0.16, UP = new V3(0, 1, 0), C = new THREE.Color(), mix = (a, b, t) => a + (b - a) * t;
  const F = { carrot: 0, tomato: 1, potato: 2, pepper: 3, pumpkin: 4, fl: 5, blossom: 6, plain: 7 };
  // ---- one material for all of it ----
  let mat = null;
  function material() {
    if (mat) return mat;
    const blank = new THREE.DataTexture(new Uint8Array([90, 150, 70, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
    mat = clouds(new THREE.MeshToonMaterial({ map: blank, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, gradientMap: grad }));
    new THREE.TextureLoader().load(AV('assets/tex/crops.webp'), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; mat.map = t; mat.needsUpdate = true; });
    const ob = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, ART.GR);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uT; uniform vec3 uPl;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz; const vec2 wd = vec2(0.94, 0.33);
            float gust = sin(dot(wp.xz, wd) * 0.16 - uT * 1.6) * 0.5 + 0.5; gust *= gust;   // the same gusts that cross the meadow and the wheat
            vec2 w = (wd * (0.02 + 0.11 * gust) + vec2(-wd.y, wd.x) * sin(uT * 2.1 + wp.x * 3.1 + wp.z * 2.3) * 0.03) * sway;
            vec2 dp = wp.xz - uPl.xz; float pr = (1.0 - smoothstep(0.25, 0.8, length(dp))) * step(abs(wp.y - uPl.y), 1.5); w += normalize(dp + 1e-4) * pr * 0.3 * sway;   // leaves give way as she steps by
            vec3 lw = transpose(mat3(modelMatrix)) * vec3(w.x, 0.0, w.y); transformed += lw; transformed.y -= length(w) * 0.25 + sin(uT * 3.7 + wp.x * 7.0 + wp.z * 5.0) * 0.010 * sway; }`);
      sh.fragmentShader = ART.shadeOnce(sh.fragmentShader.replace('#include <common>', `#include <common>\n${ART.MEADOW}`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;   // a leaf from behind keeps the light of its plant\n#endif')
        .replace('#include <aomap_fragment>', ART.SHADE)); };
    mat.customProgramCacheKey = () => 'crops-1';
    return mat;
  }
  // ---- the building set ----
  function kit(seed, wet) {
    const P = [], N = [], T = [], K = [], S = [], I = [], r = mulberry(seed);
    let O = new V3(), H = 0.5;   // the plant being made: its foot and height, for the soft light and the dark foot
    const uv = (c, u, v) => T.push((c % 4 + 0.008 + u * 0.984) / 4, 1 - (Math.floor(c / 4) + 1 - (0.008 + v * 0.984)) / 2);
    const vert = (p, n, c, u, v, col, k, sw) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); uv(c, u, v); K.push(col.r * k, col.g * k, col.b * k); S.push(sw); return P.length / 3 - 1; };
    const foot = (y) => mix(0.5, 1, Math.min(1, Math.max(0, (y - Y) / (H * 0.62))));   // dark between the plants, bright on top
    const bend = (y) => Math.pow(Math.max(0, y - Y), 1.3);
    const soft = (p) => new V3(p.x - O.x, (p.y - Y) * 0.55 + H * 0.5, p.z - O.z).normalize().lerp(UP, 0.35).normalize();   // out from the middle of the plant and up: one round light over all its leaves
    const api = { r, P, N, T, K, S, I,
      at(x, z, h) { O = new V3(x, Y, z); H = h; },
      // a leaf: from its foot, turned to yaw, rising at pitch and bowing by droop; its halves fold up along the vein
      leaf(c, p0, yaw, pitch, len, wid, { droop = 0.9, fold = 0.25, tint = 0xffffff, k = 1, segs = 5, twist = 0, u0 = 0, u1 = 1, v0 = 0, v1 = 1, sw = 1 } = {}) {
        const o = new V3(Math.cos(yaw), 0, Math.sin(yaw)), p = p0.clone(), col = new THREE.Color(tint), b0 = P.length / 3, st = len / segs;
        for (let s = 0; s <= segs; s++) { const t = s / segs, a = pitch - droop * t * (0.4 + 0.6 * t), d = o.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a)), n = o.clone().multiplyScalar(-Math.sin(a)).addScaledVector(UP, Math.cos(a)), sd = new V3().crossVectors(d, n);
          if (twist) { sd.applyAxisAngle(d, twist * t); n.applyAxisAngle(d, twist * t); }
          for (const q of [-1, 0, 1]) { const e = p.clone().addScaledVector(sd, q * wid / 2).addScaledVector(n, q ? fold * wid * 0.5 : 0); vert(e, soft(e).lerp(n, 0.22).normalize(), c, mix(u0, u1, (q + 1) / 2), mix(v0, v1, t), col, foot(e.y) * k * (1 + 0.06 * t), (bend(e.y) + 0.10 * t * len) * sw); }
          p.addScaledVector(d, st); }
        for (let s = 0; s < segs; s++) for (let q = 0; q < 2; q++) { const a = b0 + s * 3 + q; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } },
      // a stalk or a vine along points
      tube(pts, r0, r1, c0, c1, { sides = 5, sw = 1, lit = 1, rib = 0 } = {}) {
        const cv = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : new THREE.LineCurve3(pts[0], pts[1]), n = pts.length > 2 ? pts.length * 3 : 2, fr = cv.computeFrenetFrames(n, false), b0 = P.length / 3, A = new THREE.Color(c0), B = new THREE.Color(c1);
        for (let s = 0; s <= n; s++) { const t = s / n, p = cv.getPointAt(t), R = mix(r0, r1, t); C.copy(A).lerp(B, t);
          for (let k = 0; k <= sides; k++) { const a = k / sides * 6.2832, d = fr.normals[s].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[s], Math.sin(a)), e = p.clone().addScaledVector(d, R * (1 + (rib && k % 2 ? rib : 0))); vert(e, d.clone().lerp(UP, 0.3).normalize(), F.plain, 0.5, 0.5, C, foot(e.y) * lit, bend(e.y) * sw); } }
        for (let s = 0; s < n; s++) for (let k = 0; k < sides; k++) { const a = b0 + s * (sides + 1) + k; I.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1); } },
      // a round fruit: f(angle, height 0..1) gives [radius, y, shade, colour?]; centre, tilt
      fruit(c, f, col, { nu = 14, nv = 9, tilt = 0, yaw = 0, sw = 0, k = 1, shine = 0.4 } = {}) {
        const b0 = P.length / 3, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * Math.sin(yaw), 0, tilt * Math.cos(yaw))), base = new THREE.Color(col), E = [];
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * 6.2832, [R, y, sh, c2] = f(a, j / nv); E.push([new V3(Math.cos(a) * R, y, Math.sin(a) * R).applyQuaternion(q).add(c), sh, c2]); }
        const W = nu + 1, g = (i, j) => E[Math.min(nv, Math.max(0, j)) * W + (i + nu) % nu][0];
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, sh, c2] = E[j * W + i], n = new V3().crossVectors(g(i, j + 1).clone().sub(g(i, j - 1)), g(i + 1, j).clone().sub(g(i - 1, j))); if (n.lengthSq() < 1e-12) n.copy(p).sub(c); n.normalize(); if (n.dot(p.clone().sub(c)) < 0) n.negate();
          C.copy(base); if (c2 !== undefined) C.setHex(c2); const kk = sh * k * (0.72 + 0.28 * Math.min(1, 0.5 + n.y * 0.7 + 0.25)) ; { const hl = Math.pow(Math.max(0, n.x * 0.43 + n.y * 0.78 + n.z * 0.45), 14) * shine; C.r += (1 - C.r) * hl; C.g += (0.95 - C.g) * hl; C.b += (0.8 - C.b) * hl; } vert(p, n, F.plain, 0.5, 0.5, C, kk, bend(c.y) * sw); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * W + i; I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } },
      // a flat flower or the tomato's star, facing n; q = quarter: 0 potato, 1 tomato, 2 pepper, 3 star
      flower(p, n, size, q, cup = 0.3, sw = 1, k = 1) {
        const u = new V3().crossVectors(n, Math.abs(n.y) > 0.9 ? new V3(1, 0, 0) : UP).normalize(), v = new V3().crossVectors(n, u), b0 = P.length / 3, cu = q % 2 ? 0.75 : 0.25, cv = q < 2 ? 0.744 : 0.244, W = new THREE.Color(1, 1, 1), a0 = r() * 6;
        vert(p, n, F.fl, cu, cv, W, k, bend(p.y) * sw);
        for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.2832, e = p.clone().addScaledVector(u, Math.cos(a + a0) * size).addScaledVector(v, Math.sin(a + a0) * size).addScaledVector(n, cup * size); vert(e, n, F.fl, cu + Math.cos(a) * 0.236, cv + Math.sin(a) * 0.236, W, k, bend(e.y) * sw); }
        for (let i = 1; i <= 8; i++) I.push(b0, b0 + i, b0 + i + 1); },
      // earth drawn up round the foot
      mound(x, z, R, h) { const b0 = P.length / 3, col = new THREE.Color(0x7a5236), rim = new THREE.Color(0x68432b), wk = wet ? 0.36 : 1, n = 12;
        for (let j = 0; j <= 4; j++) for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, t = j / 4, w = R * t * (1 + 0.16 * Math.sin(a * 3 + x * 9) + 0.1 * Math.sin(a * 5 + z * 7)), y = Y - 0.012 + h * Math.pow(Math.max(0, Math.cos(t * 1.5708)), 1.2) * (1 + 0.1 * Math.sin(a * 4 + t * 5)); const nn = new V3(Math.cos(a) * t * h / R * 1.8, 1, Math.sin(a) * t * h / R * 1.8).normalize(); vert(new V3(x + Math.cos(a) * w, y, z + Math.sin(a) * w), nn, F.plain, 0.5, 0.5, C.copy(col).lerp(rim, t * t), wk * (0.92 + 0.2 * (1 - t)) * (0.93 + 0.14 * r()), 0); }
        for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) { const a = b0 + j * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } },
      geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeBoundingSphere(); g.boundingSphere.radius += 0.3; return g; } };
    return api;
  }
  // ---- fruits ----
  const tomatoF = (R) => (a, t) => { const v = t * Math.PI, dip = 0.16 * Math.exp(-Math.pow(v / 0.5, 2)); return [R * Math.sin(v) * (1 + 0.035 * Math.cos(a * 5) * (1 - t)), R * (0.86 * Math.cos(v) - dip), 1.0 + 0.1 * (1 - t)]; };
  const hang = (k, p, R, col) => { k.fruit(p, tomatoF(R), col, { nu: 13, nv: 8, sw: 1, shine: 0.6 }); k.flower(p.clone().add(new V3(0, R * 0.80, 0)), UP, R * 0.95, 3, -0.16, 1); k.tube([p.clone().add(new V3(0, R * 0.68, 0)), p.clone().add(new V3(0.01, R * 1.5, 0))], 0.010, 0.008, 0x76a84a, 0x76a84a, { sides: 4 }); };
  const pumpkin = (k, x, z, R, col, groove, lean) => { const n = 9, c = new V3(x, Y + R * 0.70, z), yaw = k.r() * 6.28;
    k.fruit(c, (a, t) => { const v = t * Math.PI, rb = Math.abs(Math.sin((a + yaw) * n / 2)), rib = Math.pow(rb, 0.55), dip = Math.exp(-Math.pow(v / 0.42, 2)) * 0.24 + Math.exp(-Math.pow((Math.PI - v) / 0.45, 2)) * -0.1; return [R * Math.pow(Math.sin(v), 0.8) * (0.86 + 0.14 * rib), R * (0.74 * Math.cos(v) - dip), 0.72 + 0.34 * Math.pow(rb, 0.8) + 0.08 * (1 - t), rb < 0.16 ? groove : col]; }, col, { nu: n * 6, nv: 14, tilt: lean, yaw, shine: 0.28 });
    const top = c.clone().add(new V3(0, R * 0.46, 0)); k.tube([top, top.clone().add(new V3(R * 0.04, R * 0.2, 0)), top.clone().add(new V3(R * 0.2, R * 0.38, R * 0.05))], R * 0.15, R * 0.095, 0x7f9a45, 0xa9a860, { sides: 10, rib: 0.22, sw: 0 }); return top; };
  const pepperF = (L, R) => (a, t) => { const w = Math.pow(Math.sin(Math.min(1, t * 1.9 + 0.12) * 1.5708), 0.7) * Math.pow(1 - t, 0.62) * 1.12, tw = Math.sin(t * 3) * 0.02; return [Math.max(0.001, R * w * (1 + 0.07 * Math.cos(a * 3 + t * 1.5))) + tw * 0, -L * t + (t < 0.1 ? -0.004 : 0), 1.02 - 0.12 * t]; };
  const sprout = (k, kind, x, z, s = 1) => { const a = k.r() * 6.28, h = 0.09 * s, top = new V3(x, Y + h, z), tint = kind === 'pumpkin' ? 0xf2ffd8 : 0xf6ffe4; k.at(x, z, 0.22 * s); k.tube([new V3(x, Y - 0.02, z), top], 0.011, 0.009, 0xb9d98a, 0x9fd066, { sides: 5 });
    const w = kind === 'carrot' ? 0.045 : kind === 'pumpkin' ? 0.16 : 0.09, L = kind === 'carrot' ? 0.13 : kind === 'pumpkin' ? 0.15 : 0.12;
    for (const q of [0, Math.PI]) k.leaf(F.pepper, top, a + q, 0.75, L * s, w * s, { droop: 0.8, fold: 0.2, tint, segs: 4, k: 1.18, v0: 0.12 });   // the two seed leaves
    if (kind !== 'pumpkin') for (const q of [1.57, 4.2]) k.leaf(F[kind], top, a + q, 1.15, (kind === 'carrot' ? 0.2 : 0.17) * s, (kind === 'carrot' ? 0.14 : 0.12) * s, { droop: 0.7, tint, segs: 4, k: 1.12 }); else k.leaf(F.pumpkin, top, a + 1.57, 1.0, 0.17 * s, 0.16 * s, { droop: 0.6, tint, segs: 4, k: 1.12 }); };
  // ---- the five plants, growing (s 2) and ripe (s 3) ----
  const GROW = {
    carrot(k, s) { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = -0.6 + i * 0.4 + (k.r() - 0.5) * 0.09, z = -0.6 + j * 0.4 + (k.r() - 0.5) * 0.07, h = (s === 3 ? 0.46 : 0.30) * (0.88 + k.r() * 0.26), n = s === 3 ? 8 : 5; k.at(x, z, h); k.mound(x, z, 0.15, 0.035);
      if (s === 3) { const R = 0.052 + k.r() * 0.012; k.fruit(new V3(x, Y + 0.045, z), (a, t) => { const rg = 1 + 0.035 * Math.sin(t * 34); return [R * Math.pow(Math.sin(Math.min(1, t * 1.7 + 0.04) * 1.5708), 0.55) * (1 - 0.25 * t) * rg, 0.03 - t * 0.13, (t < 0.18 ? 0.8 : 1.0) * (rg > 1.02 ? 1.05 : 0.95), t < 0.12 ? 0xc98f3a : 0xff8a2a]; }, 0xff8a2a, { nu: 10, nv: 9, tilt: (k.r() - 0.5) * 0.2 }); }   // the orange shoulder looks out of the earth
      const a0 = k.r() * 6.28; for (let q = 0; q < n; q++) { const inn = q >= n * 0.6, a = a0 + q * 2.4; k.leaf(F.carrot, new V3(x + Math.cos(a) * 0.012, Y + (s === 3 ? 0.06 : 0.02), z + Math.sin(a) * 0.012), a, inn ? 1.42 : 1.16 + k.r() * 0.15, h * (inn ? 1.12 : 1.02) * (0.9 + k.r() * 0.2), h * 0.58, { droop: inn ? 0.55 : 1.15, fold: 0.12, tint: [0xffffff, 0xeaf6d2, 0xf8ffdc][q % 3], twist: (k.r() - 0.5) * 0.9, k: 1.1 }); } } },
    tomato(k, s) { for (const [x0, z0] of [[-0.42, -0.42], [0.42, -0.4], [-0.4, 0.42], [0.42, 0.42]]) { const x = x0 + (k.r() - 0.5) * 0.06, z = z0 + (k.r() - 0.5) * 0.06, h = (s === 3 ? 1.02 : 0.62) * (0.94 + k.r() * 0.12); k.at(x, z, h); k.mound(x, z, 0.24, 0.05);
      k.tube([new V3(x + 0.03, Y - 0.05, z), new V3(x + 0.035, Y + (s === 3 ? 1.14 : 0.82), z + 0.01)], 0.018, 0.015, 0xb98a56, 0xd9ac70, { sides: 6, sw: 0 });   // the stake; a string holds the stem to it
      const ph = k.r() * 6, st = (t) => new V3(x - 0.012 + Math.sin(t * 5 + ph) * 0.022, Y + h * 0.95 * t, z + Math.cos(t * 4 + ph) * 0.022); k.tube([st(0), st(0.25), st(0.5), st(0.75), st(1)], 0.019, 0.009, 0x5f8a3c, 0x8cbf55, { sides: 6, sw: 0.5 });
      for (const t of s === 3 ? [0.42, 0.78] : [0.6]) { const p = st(t); k.fruit(p.clone().add(new V3(0.022, 0, 0)), (a, u) => [0.034 * (0.9 + 0.1 * Math.sin(u * 3.14)), 0.022 - u * 0.044, 1], 0xe9d8ae, { nu: 8, nv: 2 }); }
      const n = s === 3 ? 22 : 13, a0 = k.r() * 6; for (let q = 0; q < n; q++) { const t = 0.10 + 0.88 * q / (n - 1), a = a0 + q * 2.4, L = (s === 3 ? 0.42 : 0.33) * (1.12 - 0.5 * t) * (0.9 + k.r() * 0.2); k.leaf(F.tomato, st(t), a, mix(0.45, 1.05, t), L, L * 1.02, { droop: 1.15, fold: 0.12, twist: (k.r() - 0.5) * 0.4, tint: [0xffffff, 0xeef8dc, 0xfaffe6][q % 3] }); }
      if (s === 2) for (let q = 0; q < 4; q++) { const t = 0.5 + q * 0.13, a = a0 + 1.2 + q * 2.4, d = new V3(Math.cos(a), 0.25, Math.sin(a)).normalize(); k.flower(st(t).addScaledVector(d, 0.13), d, 0.048, 1, 0.1); }
      else for (let q = 0; q < 4; q++) { const t = 0.28 + q * 0.17, a = a0 + 1.2 + q * 2.4, d = new V3(Math.cos(a), 0, Math.sin(a)), sd = new V3(-d.z, 0, d.x), b = st(t).addScaledVector(d, 0.125);   // trusses: ripe below, still turning at the top
        k.tube([st(t + 0.04), st(t + 0.05).addScaledVector(d, 0.08), b.clone().add(new V3(0, 0.05, 0))], 0.009, 0.007, 0x7fae4c, 0x7fae4c, { sides: 4 }); const cs = q < 2 ? [0xe8321f, 0xf0452a, 0xe8321f] : q === 2 ? [0xf0532a, 0xf5842c, 0xe8321f] : [0xf0a23a, 0x9cc24a, 0xc8c04a];
        for (let m = 0; m < 3; m++) hang(k, b.clone().addScaledVector(sd, (m - 1) * 0.074).add(new V3(0, -0.02 - (m === 1 ? 0.06 : 0) - k.r() * 0.01, 0)).addScaledVector(d, m === 1 ? 0.03 : 0), 0.058 * (0.9 + k.r() * 0.2) * (q === 3 ? 0.8 : 1), cs[m]); } } },
    potato(k, s) { for (const [x0, z0] of [[-0.45, -0.45], [0.42, -0.42], [-0.42, 0.42], [0.45, 0.45], [0, 0]]) { const x = x0 + (k.r() - 0.5) * 0.08, z = z0 + (k.r() - 0.5) * 0.08, h = (s === 3 ? 0.48 : 0.34) * (0.9 + k.r() * 0.2); k.at(x, z, h); k.mound(x, z, 0.31, 0.10);
      const a0 = k.r() * 6, m = s === 3 ? 6 : 4; for (let q = 0; q < m; q++) { const a = a0 + q * 6.283 / m, lean = q ? 0.42 : 0.05, tp = (t) => new V3(x + Math.cos(a) * lean * h * t * 0.9, Y + 0.05 + h * 0.8 * t * (1 - 0.08 * t), z + Math.sin(a) * lean * h * t * 0.9); k.tube([tp(0), tp(0.5), tp(1)], 0.014, 0.009, 0x7a9a4a, 0x93bf5c, { sides: 5 });
        for (let i = 0; i < 4; i++) { const t = 0.32 + i * 0.22, b = a + (i - 1.5) * 1.5 + k.r() * 0.4, L = h * (0.72 - 0.08 * i); k.leaf(F.potato, tp(t), b, mix(0.35, 0.85, t), L, L * 1.02, { droop: 0.95, fold: 0.12, tint: [0xffffff, 0xeaf5dc, 0xfaffea, 0xf0f8d8][(i + q) % 4] }); }
        if (q < 3 || s === 2) { const tip = tp(1), n = new V3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(); k.tube([tip, tip.clone().add(new V3(0, 0.075, 0))], 0.007, 0.006, 0x93bf5c, 0x93bf5c, { sides: 4 }); for (let i = 0; i < (s === 3 ? 3 : 2); i++) k.flower(tip.clone().add(new V3(Math.cos(i * 2.1 + a) * 0.034, 0.08 + i * 0.008, Math.sin(i * 2.1 + a) * 0.034)), n.clone().add(new V3(Math.cos(i * 2.1 + a) * 0.5, 0, Math.sin(i * 2.1 + a) * 0.5)).normalize(), 0.044, 0, 0.12, 1, 1.08); } }
      if (s === 3) for (let i = 0; i < 3; i++) { const a = a0 + 0.6 + i * 2.2, R = 0.062 + k.r() * 0.02; k.fruit(new V3(x + Math.cos(a) * 0.25, Y + 0.030, z + Math.sin(a) * 0.25), (b, t) => { const v = t * Math.PI; return [R * Math.sin(v) * (1.12 + 0.2 * Math.cos(b * 2) + 0.06 * Math.sin(b * 3 + i)), R * 0.72 * Math.cos(v), 1 + 0.06 * Math.sin(b * 5 + t * 9)]; }, [0xd9ac68, 0xe2b876, 0xcf9f5c][i], { nu: 12, nv: 8, shine: 0.15 }); } } },   // potatoes push out of the hill
    pepper(k, s) { for (const [x0, z0] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) { const x = x0 + (k.r() - 0.5) * 0.06, z = z0 + (k.r() - 0.5) * 0.06, h = (s === 3 ? 0.68 : 0.44) * (0.93 + k.r() * 0.14); k.at(x, z, h); k.mound(x, z, 0.24, 0.05); const a0 = k.r() * 6, m = s === 3 ? 4 : 3, fork = new V3(x, Y + h * 0.4, z); k.tube([new V3(x, Y - 0.02, z), fork], 0.022, 0.016, 0x6f9445, 0x7fae4c, { sides: 6, sw: 0.4 });
      for (let q = 0; q < m; q++) { const a = a0 + q * 6.283 / m, tp = (t) => new V3(x + Math.cos(a) * h * 0.30 * t, fork.y + h * 0.5 * t * (1.1 - 0.1 * t), z + Math.sin(a) * h * 0.30 * t); k.tube([tp(0), tp(0.5), tp(1)], 0.014, 0.008, 0x7fae4c, 0x93c65c, { sides: 5 });
        for (let i = 0; i < (s === 3 ? 9 : 6); i++) { const t = 0.05 + i * (s === 3 ? 0.12 : 0.18), b = a + i * 2.4 + k.r() * 0.3, L = h * (0.46 - 0.022 * i) * (0.9 + k.r() * 0.2); k.leaf(F.pepper, tp(Math.min(1, t)), b, mix(0.3, 0.85, t), L, L * 0.98, { droop: 1.25, fold: 0.22, tint: [0xffffff, 0xeefadc, 0xf8ffe0][i % 3], k: 1.03 }); }
        if (s === 2) { const d = new V3(Math.cos(a), -0.15, Math.sin(a)).normalize(); k.flower(tp(0.7).addScaledVector(d, 0.10), d, 0.055, 2, 0.1, 1, 1.35); } else for (let i = 0; i < 2; i++) { const b = a + 0.5 + i * 1.0, d = new V3(Math.cos(b), 0, Math.sin(b)), top = tp(0.35 + i * 0.35).addScaledVector(d, 0.13), L = 0.21 + k.r() * 0.05, col = (q + i) % 5 === 3 ? 0x8fc040 : [0xe02a1c, 0xec3a20, 0xd8241c][(q + i) % 3];
          k.tube([tp(0.35 + i * 0.35), top.clone().add(new V3(0, 0.055, 0)), top.clone().add(new V3(0, -0.004, 0))], 0.009, 0.012, 0x7fae4c, 0x6f9c40, { sides: 5 }); k.fruit(top, pepperF(L, 0.054), col, { nu: 12, nv: 9, tilt: 0.16, yaw: b, sw: 1, shine: 0.6 }); k.flower(top.clone().add(new V3(0, 0.006, 0)), UP, 0.045, 3, -0.3); } } } },
    pumpkin(k, s) { const fr = s === 3 ? [[-0.34, 0.26, 0.33], [0.38, -0.34, 0.27]] : [[-0.34, 0.26, 0.10], [0.38, -0.34, 0.08]]; k.at(0, 0, 0.42);
      const vine = [new V3(-0.62, Y + 0.02, -0.62), new V3(-0.2, Y + 0.05, -0.5), new V3(0.02, Y + 0.04, -0.05), new V3(0.12, Y + 0.05, 0.35), new V3(0.6, Y + 0.03, 0.62)], v2 = [new V3(-0.2, Y + 0.05, -0.5), new V3(0.15, Y + 0.05, -0.72), new V3(0.72, Y + 0.03, -0.62)], v3 = [new V3(0.02, Y + 0.04, -0.05), new V3(-0.3, Y + 0.04, -0.12), new V3(-0.76, Y + 0.03, 0.02)];
      for (const v of [vine, v2, v3]) k.tube(v, 0.019, 0.011, 0x6f9a40, 0x93c052, { sides: 6, sw: 0, lit: 1.25 });
      for (const [x, z, R] of fr) { const top = pumpkin(k, x, z, R, s === 3 ? 0xf58a1f : 0x9fc04a, s === 3 ? 0xd9661a : 0x7ba23a, (k.r() - 0.5) * 0.24); if (s === 3) k.tube([top.clone().add(new V3(R * 0.18, R * 0.36, 0)), new V3(x * 0.5 + 0.02, Y + R * 0.9, z * 0.4), new V3(0.03, Y + 0.05, 0.02)], 0.014, 0.014, 0x9aa858, 0x7ba446, { sides: 5, sw: 0, lit: 1.1 }); }
      const cs = [vine, v2, v3].map((v) => new THREE.CatmullRomCurve3(v)), n = s === 3 ? 27 : 24; let put = 0;
      for (let q = 0; q < 110 && put < n; q++) { const c = cs[q % 3], p = c.getPointAt((q * 0.381966) % 1), a = k.r() * 6.283, st = 0.15 + k.r() * 0.15, tp = new V3(p.x + Math.cos(a) * 0.16, Y + st, p.z + Math.sin(a) * 0.16), size = (s === 3 ? 0.36 : 0.30) * (0.8 + k.r() * 0.4), mx = tp.x + Math.cos(a) * size * 0.4, mz = tp.z + Math.sin(a) * size * 0.4;
        if (Math.max(Math.abs(mx), Math.abs(mz)) > 0.98 || fr.some(([x, z, R]) => Math.hypot(mx - x, mz - z) < R * 0.90)) continue; put++;   // the leaves leave the fruit to be seen
        k.tube([p, new V3((p.x + tp.x) / 2 - Math.cos(a) * 0.02, Y + st * 0.62, (p.z + tp.z) / 2 - Math.sin(a) * 0.02), tp], 0.013, 0.009, 0x7ba446, 0x9ccb62, { sides: 5 }); k.leaf(F.pumpkin, tp, a, 0.42 + k.r() * 0.25, size, size * 0.98, { droop: 0.95, fold: 0.16, v0: 0.2, tint: [0xffffff, 0xf0fae0, 0xfaffe8][q % 3], k: 1.02 }); }
      for (let q = 0; q < (s === 3 ? 2 : 5); q++) { const p = cs[q % 3].getPointAt(0.32 + q * 0.13), a = k.r() * 6.28, tp = new V3(p.x, Y + 0.24 + k.r() * 0.05, p.z); k.tube([p, tp], 0.009, 0.010, 0x8dbb55, 0x9ccb62, { sides: 5 }); for (let i = 0; i < 5; i++) k.leaf(F.blossom, tp, a + i * 1.2566, 1.05, 0.15, 0.10, { droop: 1.0, fold: 0.25, segs: 4, u0: 0.31, u1: 0.69, v0: 0.12, v1: 0.90, k: 1.15 }); }
      for (let q = 0; q < 5; q++) { const p = cs[q % 3].getPointAt(0.2 + q * 0.17), a = k.r() * 6.28, L = []; for (let i = 0; i <= 9; i++) { const t = i / 9, w = 0.028 * (1 - 0.5 * t); L.push(new V3(p.x + Math.cos(a) * 0.16 * t + Math.cos(i * 1.9) * w * t, p.y + 0.10 * t + Math.sin(i * 1.9) * w * t, p.z + Math.sin(a) * 0.16 * t)); } k.tube(L, 0.005, 0.003, 0xa5cf66, 0xc2e080, { sides: 3 }); } },   // curling tendrils
  };
  const SPOT = { carrot: 4, tomato: 2, potato: 2, pepper: 2, pumpkin: 2 };
  const GEO = {};
  function geo(kind, stage, v, wet) {
    const key = kind + stage + v + (wet ? 'w' : ''); if (GEO[key]) return GEO[key];
    const k = kit(9001 + v * 131 + stage * 17 + kind.length * 7 + kind.charCodeAt(0), wet);
    if (stage >= 2) GROW[kind](k, stage);
    else { const n = SPOT[kind], st = n === 4 ? 0.4 : 0.84, q0 = -st * (n - 1) / 2, spots = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) spots.push([q0 + i * st + (k.r() - 0.5) * 0.07, q0 + j * st + (k.r() - 0.5) * 0.07]); if (kind === 'potato') spots.push([0, 0]);
      for (const [x, z] of spots) { const R = n === 4 ? 0.13 : 0.2; k.at(x, z, 0.2); k.mound(x, z, R, kind === 'potato' ? 0.09 : 0.045);
        if (stage === 0) for (let i = 0; i < 3; i++) { const a = i * 2.1 + k.r(), w = R * 0.42; k.fruit(new V3(x + Math.cos(a) * w, Y + (kind === 'potato' ? 0.085 : 0.042), z + Math.sin(a) * w), (b, t) => { const u = t * Math.PI, L = kind === 'carrot' ? 0.012 : kind === 'potato' ? 0.03 : 0.018; return [L * Math.sin(u) * (1 + 0.35 * Math.cos(b * 2)), L * 0.55 * Math.cos(u), 1]; }, { carrot: 0xb99a62, tomato: 0xeed9a0, potato: 0xd9b074, pepper: 0xf3e2b0, pumpkin: 0xfbf3da }[kind], { nu: 7, nv: 4 }); }   // the seeds lie in their little hill
        else sprout(k, kind, x, z, kind === 'carrot' ? 0.85 : kind === 'pumpkin' ? 1.35 : 1.15); } }
    return GEO[key] = k.geo();
  }
  // ---- the earth in the bed: raked rows, crumbs and small stones ----
  let SO = null; const soilM = [];
  function soil(wet) {
    if (!SO) { const n = 34, w = 1.7, P = [], K = [], I = [], r = mulberry(77), c = new THREE.Color(0x7a5236), d = new THREE.Color(0x553621);
      const h = (x, z) => 0.026 * Math.cos((z - 0.2) * 15.708) + 0.012 * Math.sin(x * 9 + Math.sin(z * 7) * 2) * Math.sin(z * 11 + x * 3);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w, z = (j / n - 0.5) * w, cr = (r() - 0.5) * 0.018, y = h(x, z) + cr; P.push(x, Y - 0.012 + y, z); C.copy(d).lerp(c, Math.min(1, Math.max(0, 0.55 + y * 13 + (r() - 0.5) * 0.22))); K.push(C.r, C.g, C.b); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
      for (let q = 0; q < 46; q++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, s = 0.010 + r() * r() * 0.024, y = Y - 0.01 + h(x, z), b = P.length / 3; C.setHex(q % 6 === 0 ? 0xa89a86 : q % 2 ? 0x855b3c : 0x64412a); for (const [a, e, f] of [[1, 0, 0], [-1, 0, 0.2], [0, 1, 0], [0, -1, 0], [0.1, 0, 1], [0, 0, -1]]) { P.push(x + a * s, y + e * s * 0.7, z + f * s * 0.9); const k = e > 0 ? 1.18 : 0.95; K.push(C.r * k, C.g * k, C.b * k); } for (const t of [[0, 2, 4], [0, 5, 2], [1, 4, 2], [1, 2, 5], [0, 4, 3], [0, 3, 5], [1, 3, 4], [1, 5, 3]]) I.push(...t.map((u) => (u) + b)); }
      SO = new THREE.BufferGeometry(); SO.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); SO.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); SO.setIndex(I); SO.computeVertexNormals(); }
    const i = wet ? 1 : 0; return soilM[i] || (soilM[i] = clouds(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide, color: wet ? 0x9a8478 : 0xffffff })));
  }
  return {
    KINDS: Object.keys(GROW), geo, material,
    mesh(kind, stage, x = 0, z = 0, wet = false) { const v = Math.abs(Math.round(x * 3.1 + z * 7.7)) % 3, m = new THREE.Mesh(geo(kind, stage, v, wet), material()); m.castShadow = stage >= 1; m.receiveShadow = true; m.name = 'crop'; const g = new THREE.Group(); g.add(m); return g; },
    soilMesh() { const m = soil(false), o = new THREE.Mesh(SO, m); o.receiveShadow = true; o.name = 'soil'; return o; }, soil,
  };
}
