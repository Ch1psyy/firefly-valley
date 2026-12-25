// The villagers' heads (v54): hair, beard, hat and a face made to measure on the head they really have.
// The hair is grown from the skull itself: the skin above the hairline is copied and lifted, so it can never sit beside the head again.
// Bone space of 'Head': +y up, +z out of the face, metres.
export function makeFolk(THREE, { toon, grad, merge }) {
  const V3 = THREE.Vector3, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const INK = new THREE.MeshBasicMaterial({ color: 0x3a2430, side: THREE.BackSide });
  let SK = null; const GEO = {};
  function skull(m) {   // the head's own triangles, once: every villager wears the same body
    if (SK) return SK; const pos = [], idx = [], key = new Map(), v = new V3(), skins = []; m.updateMatrixWorld(true);
    m.traverse((o) => { if (o.isSkinnedMesh && !o.material.isMeshBasicMaterial) skins.push(o); });
    for (const s of skins) {
      const bi = s.skeleton.bones.findIndex((b) => b.name === 'Head'); if (bi < 0) continue; const inv = s.skeleton.boneInverses[bi], P = s.geometry.attributes.position, J = s.geometry.attributes.skinIndex, W = s.geometry.attributes.skinWeight, I = s.geometry.index, map = new Map();
      const at = (i) => { if (map.has(i)) return map.get(i); let w = 0; for (let k = 0; k < 4; k++) if (J.getComponent(i, k) === bi) w += W.getComponent(i, k); let r = -1;
        if (w > 0.5) { v.fromBufferAttribute(P, i).applyMatrix4(s.bindMatrix).applyMatrix4(inv); const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`; r = key.get(k); if (r === undefined) { r = pos.length / 3; pos.push(v.x, v.y, v.z); key.set(k, r); } } map.set(i, r); return r; };
      const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const a = at(I ? I.getX(i) : i), b = at(I ? I.getX(i + 1) : i + 1), c = at(I ? I.getX(i + 2) : i + 2); if (a >= 0 && b >= 0 && c >= 0 && a !== b && b !== c && a !== c) idx.push(a, b, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return SK = { pos, idx, nor: g.attributes.normal.array };
  }
  function shell(m, edge, lift, sink = 0.005) {   // the part of the skull where edge(x, y, z, angle) > 0, raised by lift; its rim dives under the skin, so it has a clean line
    const { pos, idx, nor } = skull(m), n = pos.length / 3, e = new Float32Array(n), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = Math.atan2(Math.abs(x), z), s = e[i] = edge(x, y, z, a), h = mix(-sink, lift(x, y, z, a, s), sm(-0.006, 0.02, s)); for (let k = 0; k < 3; k++) p[i * 3 + k] = pos[i * 3 + k] + nor[i * 3 + k] * h; }
    const id = []; for (let i = 0; i < idx.length; i += 3) if (Math.max(e[idx[i]], e[idx[i + 1]], e[idx[i + 2]]) > -0.008) id.push(idx[i], idx[i + 1], idx[i + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(id); return g;
  }
  const curve = (a, P) => { for (let i = 1; i < P.length; i++) if (a <= P[i][0]) return mix(P[i - 1][1], P[i][1], sm(P[i - 1][0], P[i][0], a)); return P[P.length - 1][1]; };
  const clean = (g) => { const q = g.index ? g : g, o = new THREE.BufferGeometry(); o.setAttribute('position', q.attributes.position); if (q.index) o.setIndex(q.index); else o.setIndex([...Array(q.attributes.position.count).keys()]); return o; };
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => clean(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z));
  const lock = (a, y, k) => Math.sin(a * 17 + y * 60 + k) * 0.0022 + Math.sin(a * 7 - y * 35) * 0.002;   // soft strands
  function hairGeo(m, st) {
    const line = st === 'bald' ? [[0, 0.3], [1.0, 0.24], [1.35, 0.13], [1.75, 0.13], [2.2, 0.045], [3.2, 0.03]] : [[0, 0.186], [0.35, 0.19], [0.75, 0.172], [1.12, 0.12], [1.35, 0.085], [1.6, 0.112], [1.9, 0.1], [2.3, 0.035], [3.2, 0.018]];
    const L = [shell(m, (x, y, z, a) => { const d = y - curve(a, line) - (st === 'bald' ? 0 : 0.006 * Math.sin(x * 95 + 1)); return st === 'bald' ? Math.min(d, 0.175 - y) : d; }, (x, y, z, a) => (st === 'bald' ? 0.011 : 0.015 + 0.009 * sm(0.13, 0.22, y)) + lock(Math.atan2(x, z), y, 0))];
    if (st === 'bun') L.push(ball(0.052, 0, 0.225, -0.088, 1, 0.92, 1), ball(0.03, 0, 0.198, -0.07, 1.15, 0.8, 1));
    if (st === 'bob') {   // to the jaw, open in front of the face
      const P = [[0.078, 0.175], [0.095, 0.13], [0.1, 0.08], [0.103, 0.035], [0.098, -0.005], [0.082, -0.022], [0.07, -0.012]].map((q) => new THREE.Vector2(...q)), a0 = 1.2, g = new THREE.LatheGeometry(P, 44, a0, Math.PI * 2 - a0 * 2), A = g.attributes.position;
      for (let i = 0; i < A.count; i++) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i), a = Math.atan2(x, z), r = 1 + lock(a, y, 2) * 6 * sm(0.17, 0.09, y); A.setXYZ(i, x * r, y + 0.006 * Math.sin(a * 9) * sm(0.05, -0.02, y), z * r * 1.1 + 0.004); } L.push(clean(g));
    }
    const g = L.length > 1 ? merge(L) : L[0]; g.computeVertexNormals(); return g;
  }
  function beardGeo(m) {
    const g = shell(m, (x, y, z, a) => { const top = curve(a, [[0, 0.079], [0.3, 0.078], [0.75, 0.062], [1.25, 0.1], [1.5, 0.12]]), mouth = Math.hypot(x / 0.026, (y - 0.058) / 0.0085) - 1; return Math.min(top - y, (1.52 - a) * 0.08, mouth * 0.012, y + 0.004); }, (x, y, z, a) => 0.011 + 0.02 * sm(0.055, 0.01, y) * sm(1.1, 0.2, a) + lock(Math.atan2(x, z) * 1.4, y, 1)); g.computeVertexNormals(); return g;
  }
  function frontZ(m, x, y) { const { pos } = skull(m); let b = 0.1, bd = 1e9; for (let i = 0; i < pos.length; i += 3) { if (pos[i + 2] < 0.02) continue; const d = Math.hypot(pos[i] - x, pos[i + 1] - y); if (d < bd) { bd = d; b = pos[i + 2]; } } return b; }
  function faceGeo(m, brow, woman, old) {
    const L = [], put = (g, c, x, y, out, turn = true) => { const z = frontZ(m, x, y); if (turn) g.rotateY(Math.atan2(frontZ(m, x - 0.012, y) - frontZ(m, x + 0.012, y), 0.024)); g.translate(x, y, z + out); g = clean(g); g.computeVertexNormals(); const n = g.attributes.position.count, C = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); };
    const S = (r, x, y, z) => new THREE.SphereGeometry(r, 16, 12).scale(x, y, z);
    for (const s of [-1, 1]) {
      put(S(0.0125, 0.95, 1.3, 0.3), 0x33222c, s * 0.034, 0.118, 0.0006); put(S(0.0095, 0.95, 1.2, 0.3), 0x6a4432, s * 0.034, 0.1155, 0.0022); put(S(0.0042, 1, 1.1, 0.4), 0xffffff, s * 0.034 + 0.004, 0.1245, 0.005);
      put(new THREE.CapsuleGeometry(0.0028, 0.02, 4, 8).rotateZ(Math.PI / 2 + s * (old ? 0.22 : -0.14)), brow, s * 0.035, 0.1455, 0.002);
      if (woman) put(new THREE.CapsuleGeometry(0.0018, 0.008, 3, 6).rotateZ(-s * 0.95), 0x33222c, s * 0.0475, 0.1295, 0.001);
      put(S(0.0125, 1.15, 0.7, 0.16), 0xf29a92, s * 0.047, 0.088, 0.0002);
    }
    put(new THREE.TorusGeometry(0.0135, 0.0021, 6, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1), 0x7a3238, 0, 0.069, 0.001, false);
    return merge(L);
  }
  const skinM = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
  // o: hair colour, style ('short', 'bun', 'bob', 'bald'), beard colour, hat, old, woman
  function dress(m, o) {
    const head = m.getObjectByName('Head'); if (!head) return null; const G = new THREE.Group(); G.name = 'folkhead';
    const add = (key, make, mat, ink) => { const g = GEO[key] ||= make(), q = new THREE.Mesh(g, mat); q.castShadow = !!ink; G.add(q); if (ink) { const k = GEO[key + '|ink'] ||= swell(g, 0.0055); G.add(new THREE.Mesh(k, INK)); } return q; };
    const st = o.style || 'short'; if (o.hair !== undefined) add('h_' + st, () => hairGeo(m, st), toon(o.hair), true);
    if (o.beard !== undefined) add('beard', () => beardGeo(m), toon(o.beard), true);
    const brow = o.brow ?? o.hair ?? o.beard ?? 0x4a3020; add(`f_${brow}_${!!o.woman}_${!!o.old}`, () => faceGeo(m, brow, o.woman, o.old), skinM);
    if (o.hat) for (const [k, c, f] of [['brim', 0xe8c56a, () => ring([[0.0, 0.196], [0.105, 0.196], [0.19, 0.186], [0.225, 0.192], [0.225, 0.199], [0.19, 0.196], [0.108, 0.208]])], ['crown', 0xe8c56a, () => ring([[0.108, 0.196], [0.106, 0.25], [0.094, 0.288], [0.06, 0.3], [0, 0.302]])], ['band', 0xc0503a, () => ring([[0.111, 0.204], [0.111, 0.228], [0.106, 0.23]])]]) add('hat_' + k, f, toon(c, { side: THREE.DoubleSide }), k === 'crown');
    head.add(G); return G;
  }
  const ring = (P) => { const g = new THREE.LatheGeometry(P.map((q) => new THREE.Vector2(...q)), 32); g.scale(0.94, 1, 1.12); g.rotateX(-0.12); g.translate(0, 0.004, 0.026); g.computeVertexNormals(); return g; };
  function swell(g, d) { const o = g.clone(), P = o.attributes.position, N = o.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * d, P.getY(i) + N.getY(i) * d, P.getZ(i) + N.getZ(i) * d); return o; }
  function scarf(m, col) {   // round the neck, not round the shoulders
    const n = m.getObjectByName('neck_01'); if (!n) return; const g = GEO.scarf ||= (() => { const t = new THREE.TorusGeometry(0.082, 0.03, 10, 28); t.scale(1.05, 1.12, 1.15); const P = t.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getY(i)); P.setZ(i, P.getZ(i) + 0.006 * Math.sin(a * 5)); } t.rotateX(Math.PI / 2 + 0.22); t.computeVertexNormals(); return t; })();
    const s = new THREE.Mesh(g, toon(col)); s.position.set(0, 0.012, 0.005); s.castShadow = true; n.add(s); const k = new THREE.Mesh(GEO.scarfink ||= swell(g, 0.0055), INK); k.position.copy(s.position); n.add(k); return s;
  }
  const isWoman = (name) => /([ая]|Радост|Любов|Нели|Деси)$/.test(String(name).trim()) && !/(Никола|Илия|Сава|Коста|Тома|Лука|Дядо|Чичо|Бай)/.test(name);
  return { dress, scarf, isWoman, skull };
}
