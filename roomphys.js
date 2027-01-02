// v81: real things in the hand-made rooms. What stands, lies and hangs there is moved by Rapier (phys.js) and by her hands (paws.js); this file ties them to the game: it reads what the workshop wrote
// down about each thing (assets/rooms/morenia_phys.bin), draws what has moved through HANDROOMS, finds what she can take, and makes the sounds, the shards and the swinging.
// Nothing here runs while she is elsewhere. In the rooms: things that lie still cost almost nothing, because they sleep.
import { makePhysics, CAT } from './phys.js?v=1798860604';
import { makePaws } from './paws.js?v=1798860604';
import { unpack, layOf } from './things.js?v=1798860604';
import RAPIER from './vendor/rapier/rapier.js?h=795df2406e';

const SPARE = 72, PIECES = 46, WALKV = 1.45;   // SPARE: rows for broken pieces
const NAME = { float: 'плавка', shell: 'мида', starfish: 'морска звезда', oar: 'гребло', 'fishing rod': 'въдица', rope: 'въже', braid: 'плитка лук', chilis: 'люти чушки', chandelier: 'полилей', 'crystal ball': 'кристално кълбо', broom: 'метла', poker: 'ръжен', knife: 'нож', mortar: 'хаванче', 'cutting board': 'дъска', table: 'маса', loaf: 'хляб', bread: 'хляб', cheese: 'кашкавал', crock: 'гърне', bottle: 'шише', plate: 'чиния', fish: 'риба', candle: 'свещ', apple: 'ябълка', bench: 'пейка', stool: 'табуретка', pumpkin: 'тиква', sack: 'чувал', jar: 'буркан', scales: 'везни', plant: 'саксия', crate: 'щайга', 'cat bed': 'котешко легло', yarn: 'кълбо', bowl: 'купа', boots: 'ботуши', flask: 'отвара', barrel: 'бъчва', bucket: 'кофа', pan: 'тиган', cauldron: 'котле', log: 'дърво', book: 'книга', kettle: 'чайник', basket: 'кошница', hat: 'шапка', gem: 'кристал', 'ship in a bottle': 'кораб в шише', armchair: 'кресло', sidetable: 'масичка', coat: 'палто', bag: 'торба', chest: 'ракла', pie: 'пай', slice: 'парче пай', chair: 'стол', cup: 'чаша', mug: 'чаша', jug: 'кана', lantern: 'фенер', wheel: 'рул', herbs: 'билки', garlic: 'чесън', chilli: 'люти чушки', sausages: 'наденици' };
const KNOCK = { wood: ['woodtap', 'knock', 1], clay: ['rock', 'rock', 1.5], glass: ['ice', 'ice', 1.9], metal: ['anvil', 'anvil', 1], food: ['punch', 'thud', 1.25], soft: ['cloth', 'cloth', 1], paper: ['cloth', 'woodtap', 1.1] };

// X: what the game lends: { THREE, getBytes, HR (HANDROOMS), GH (GATEHOUSE), P, scene, root (her model), kit ({ fist, grip }), rest (Map joint: [turn, place]), actions, hear(k, v, o), burst, swing(), ouch(text), first() (through her eyes?), cam, load(), save(text), stop() }
export async function makeRoomPhys(X) {
  const { THREE, HR, GH, P } = X, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = (...a) => new THREE.Quaternion(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)), angD = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; }, UP = V(0, 1, 0);
  // never more than a few thousandths of a second at once: she is still walking while this is built
  let t0 = performance.now(); const rest = async (ms = 5) => { if (performance.now() - t0 > ms) { await new Promise((r) => setTimeout(r, X.fast ? 0 : 24)); t0 = performance.now(); } };
  const raw = await new Response(new Blob([await X.getBytes('assets/rooms/morenia_phys.bin')]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n0 = new Uint32Array(raw, 0, 1)[0], D = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n0))), BUF = {}; for (const [n, ty, len, at] of D.buf) BUF[n] = new ({ int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array })[ty](raw, 4 + n0 + at, len);
  for (const k in D.rooms) if (!HR.rooms[k] || HR.rooms[k].h.n !== D.rooms[k].n || HR.rooms[k].h.objects.length !== D.rooms[k].objects) throw new Error('the rooms and what is written about their things are not of one age: ' + k);
  await rest(0); const ph = await makePhysics(THREE, RAPIER), AT = V(GH.A.x, GH.A.y, GH.A.z), WQ = Q().setFromAxisAngle(UP, GH.S.yaw), IQ = WQ.clone().invert(), all = {}, FLOOR = {};
  const toWorld = (p, out = V()) => out.copy(p).applyQuaternion(WQ).add(AT), toModel = (p, out = V()) => out.copy(p).sub(AT).applyQuaternion(IQ);
  ph.stat.calm = 3; ph.stat.bottom = AT.y - 1.5;

  // ---- the two rooms, a slice at a time
  const tq = Q(), tq2 = Q(), tv = V(), tv2 = V(), tv3 = V();
  for (const k in D.rooms) {
    const r = D.rooms[k], R = HR.rooms[k], N = r.objects, v16 = BUF[k + 'V'], F = BUF[k + 'F'], CH = 7000 * 3; FLOOR[k] = AT.y + r.floor; await rest(0);
    for (let a = 0; a < F.length; a += CH) { const E = F.subarray(a, a + CH), m = new Map(), ix = new Uint32Array(E.length), P3 = []; for (let i = 0; i < E.length; i++) { let j = m.get(E[i]); if (j === undefined) { j = P3.length / 3; m.set(E[i], j); const q = E[i] * 3; P3.push(v16[q] / 2e3, v16[q + 1] / 2e3, v16[q + 2] / 2e3); } ix[i] = j; } ph.room(new Float32Array(P3), ix, AT, WQ, k); await rest(0); }
    const s = r.slab; ph.slab([s[0], r.floor - 0.15, s[1]], [s[2], 0.15, s[3]], AT, WQ, 'floor'); for (const p of r.rugs || []) ph.mat(new Float32Array(p), AT, WQ, 'rug');
    // more rows in the table of places: one for each thing's shadow, and some for shards
    const rows = 1 + N * 2 + SPARE, data = new Float32Array(rows * 12); data.set(R.data.subarray(0, Math.min(R.data.length, (N + 1) * 12))); R.data = data; const old = R.tex; R.tex = new THREE.DataTexture(data, 3, rows, THREE.RGBAFormat, THREE.FloatType); R.tex.needsUpdate = true; for (const m of [R.mesh, R.thin]) m.material.uniforms.uObj.value = R.tex; old.dispose(); R.spare = 1 + N * 2; R.nextRow = 0; R.pieces = [];
    // small parts that stand in a thing (a cushion, what a jar holds) go where it goes
    const S = BUF[k + 'S'], ob = R.mesh.geometry.attributes.aObj, pos = R.mesh.geometry.attributes.position.array, T = R.thin.geometry.attributes, key = (A, i) => Math.round(A[i * 3] * 2e3) + ',' + Math.round(A[i * 3 + 1] * 2e3) + ',' + Math.round(A[i * 3 + 2] * 2e3), lost = new Map(); for (let i = 0; i < S.length; i += 2) { ob.array[S[i + 1]] = S[i]; lost.set(key(pos, S[i + 1]), S[i]); } ob.needsUpdate = true; await rest();
    // each shadow gets its thing's second row; a flame belongs to its candle
    const TP = T.position.array, TA = T.aA.array, TO = T.aObj.array, wicks = []; R.h.objects.forEach((o, i) => { if (/candle|lantern|lamp/.test(o.name)) wicks.push([i + 1, o]); });
    for (let i = 0; i < TO.length; i++) { const kind = TA[i * 4 + 3]; if (kind === 11 && TO[i]) TO[i] += N; else if (kind === 6 && !TO[i] && lost.size) TO[i] = lost.get(key(TP, i)) || 0; else if (kind >= 12 && !TO[i]) { let b = 0, bd = 0.16; for (const [id, o] of wicks) { const d = Math.hypot(TP[i * 3] - o.base[0], TP[i * 3 + 2] - o.base[2]), y = TP[i * 3 + 1] - o.base[1]; if (d < bd && y > -0.02 && y < (D.rooms[k].D[id - 1]?.h || 0.3) + 0.14) { bd = d; b = id; } } TO[i] = b; } } T.aObj.needsUpdate = true; await rest();
    const kept = (() => { try { return JSON.parse(X.load?.() || '{}'); } catch { return {}; } })();
    const L = all[k] = []; for (let i = 0; i < N; i++) { const d = unpack(r.D[i]), q = r.rest[i], o = R.h.objects[i]; L[i] = null; if (!d || !q) continue; const sv = kept[k + i + d.kind], K = sv && sv.length === 7 && sv.every(Number.isFinite) ? sv : q, HK = r.hang[i], p = toWorld(tv.set(K[0], K[1], K[2]), V()), tu = WQ.clone().multiply(tq.set(K[3], K[4], K[5], K[6]).normalize());
      const t = ph.add(d, p, tu, { asleep: true, lean: K === q && !!r.lean?.includes(i), hang: HK && K === q ? { p: toWorld(tv2.set(...HK.p), V()), q: HK.q && toWorld(tv2.set(...HK.q), V()), n: HK.n && V(...HK.n).applyQuaternion(WQ) } : null }); Object.assign(t, { k, i, R, name: NAME[d.kind] || 'нещо', dp: p.clone(), dq: tu.clone(), turn: Q(...layOf(d).q), off: d.lie ? V(...d.lie.o) : null, shown: false, wasHung: !!HK }); if (K !== q) { t.home = [toWorld(tv.set(q[0], q[1], q[2]), V()), WQ.clone().multiply(tq.set(q[3], q[4], q[5], q[6]))]; t.keep = true; } L[i] = t; await rest(); }
  }
  for (const a of D.nooks || []) { const t = all[a[0]][+a.slice(1)]; if (t && !t.keep) ph.nook(t); }
  for (const [a, b] of D.pals) { const t = all[a[0]][+a.slice(1)], o = all[b[0]][+b.slice(1)]; if (t && o) ph.pal(t, o); }
  // the doorways to the stair let her through, not what rolls
  for (const d of GH.G?.stair?.doors || []) { const [tc, , fl] = d; if (fl > 6) continue; const a = tc * Math.PI / 180, r = GH.G.stair.rS + 0.06, c = GH.G.stair.c, qd = WQ.clone().multiply(Q().setFromAxisAngle(UP, a)); ph.slab([0, 0, 0], [0.03, 0.2, 0.6], toWorld(V(c[0] + r * Math.cos(a), fl + 0.1, c[1] - r * Math.sin(a))), qd, 'sill'); }
  await rest(0);
  const paws = makePaws(THREE, X.root, X.kit, X.rest, X.actions, ph, CAT, { swing: X.swing }); await rest(0);

  // ---- drawing: what moved is written into the room's table of places
  const dirty = new Set();
  function row(R, i, p, q, B, gone = 0) { const a = i * 12, D_ = R.data; D_[a] = p.x; D_[a + 1] = p.y; D_[a + 2] = p.z; D_[a + 3] = 1; D_[a + 4] = q.x; D_[a + 5] = q.y; D_[a + 6] = q.z; D_[a + 7] = q.w; D_[a + 8] = B[0]; D_[a + 9] = B[1]; D_[a + 10] = B[2]; D_[a + 11] = gone; dirty.add(R); }
  const NO = V(0, -60, 0), yq = Q();
  const shownAt = (t, p, q, o) => (t.off ? o.copy(t.off).applyQuaternion(q).negate().add(p) : o.copy(p));   // the drawing's own middle, for what has its frame another way up
  function draw(t) {   // t.dp, t.dq: its place in this picture (world)
    const R = t.R, o = R.h.objects[t.i], mp = toModel(shownAt(t, t.dp, t.dq, tv), tv), mq = tq.copy(IQ).multiply(t.dq), up = 1 - 2 * (mq.x * mq.x + mq.z * mq.z), w = tq2.copy(mq).multiply(t.turn); row(R, t.i + 1, mp, w, o.base, t.lit === undefined ? 0 : 1 - t.lit);
    if (t.hang) { row(R, t.i + 1 + R.h.objects.length, mp, w, o.base, 1); return; }
    // its shadow stays on what is under it, and fades as it rises
    const h = ph.under(t.dp.x, t.dp.z, t.dp.y + Math.min(0.12, t.def.h * 0.5), 1.6, t.body), dy = h ? t.dp.y - h.y : 1, low = clamp(1 - Math.max(0, dy) / 0.55, 0, 1); yq.set(0, w.y, 0, w.w); if (yq.lengthSq() < 1e-4) yq.identity(); yq.normalize(); if (up > 0.9 && Math.abs(dy) < 0.03) yq.copy(w); tv3.copy(mp); tv3.y = mp.y - Math.max(0, dy) + (yq.y === w.y && yq.x === w.x ? 0 : 0.002);   // at rest the shadow leans with the thing, or it would cut through a plate on a round book
    row(R, t.i + 1 + R.h.objects.length, tv3, yq, o.base, 1 - low * low * (up > 0.6 || t.def.how === 'ball' ? 1 : 0.6));
  }
  function hide(t) { row(t.R, t.i + 1, NO, yq.identity(), t.R.h.objects[t.i].base, 1); row(t.R, t.i + 1 + t.R.h.objects.length, NO, yq, t.R.h.objects[t.i].base, 1); }

  // ---- broken: its own surface, parted into pieces that fall on their own; what was in it runs over the floor
  const bits = [], goos = []; let quiet = 1.5, sore = 6, clock = 0;
  function cut(R, id, sh) {   // the faces of one thing, in a few heaps
    const G = R.mesh.geometry, ob = G.attributes.aObj.array, ix = G.index.array, P3 = G.attributes.position.array, out = sh.map(() => []), thin = sh.map(() => []), near = (x, y, z) => { let b = 0, bd = 1e9; for (let i = 0; i < sh.length; i++) { const s = sh[i], d = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
    const go = (I, O, A, to) => { for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (O[a] !== id) continue; to[near((A[a * 3] + A[b * 3] + A[c * 3]) / 3, (A[a * 3 + 1] + A[b * 3 + 1] + A[c * 3 + 1]) / 3, (A[a * 3 + 2] + A[b * 3 + 2] + A[c * 3 + 2]) / 3)].push(a, b, c); } };
    go(ix, ob, P3, out); const T = R.thin.geometry; go(T.index.array, T.attributes.aObj.array, T.attributes.position.array, thin); return { out, thin };
  }
  function part(src, tris, id) { const m = new Map(), ix = []; for (const i of tris) { let j = m.get(i); if (j === undefined) m.set(i, j = m.size); ix.push(j); } const g = new THREE.BufferGeometry(); for (const k in src.attributes) { const A = src.attributes[k], il = A.isInterleavedBufferAttribute, w = A.itemSize, sa = il ? A.data.array : A.array, st = il ? A.data.stride : w, off = il ? A.offset : 0, a = new sa.constructor(m.size * w); for (const [i, j] of m) for (let c = 0; c < w; c++) a[j * w + c] = k === 'aObj' ? id : sa[i * st + off + c]; g.setAttribute(k, new THREE.BufferAttribute(a, w, A.normalized)); } g.setIndex(ix); g.boundingSphere = new THREE.Sphere(V(), 1e4); return g; }
  function inside(R, id) {   // the colour of what is in it: the strongest colour it is painted with
    const c = [0, 0, 0]; let w = 1e-4; for (const [A, O, sq] of [[R.mesh.geometry.attributes.aCol, R.mesh.geometry.attributes.aObj.array, 0], [R.thin.geometry.attributes.aC, R.thin.geometry.attributes.aObj.array, 1]]) for (let i = 0; i < O.length; i++) { if (O[i] !== id) continue; let r = A.getX(i), g = A.getY(i), b = A.getZ(i); if (sq) { r = Math.sqrt(r); g = Math.sqrt(g); b = Math.sqrt(b); } const m = Math.max(r, g, b), s = m > 0.02 ? ((m - Math.min(r, g, b)) / m) ** 2 * m : 0; c[0] += r * s; c[1] += g * s; c[2] += b * s; w += s; } return new THREE.Color().setRGB(c[0] / w, c[1] / w, c[2] / w, THREE.SRGBColorSpace).getHex();
  }
  function smash(e) {
    const t = e.t, R = t.R, id = t.i + 1, d = t.def, base = R.h.objects[t.i].base; hide(t); const n = clamp(Math.round(4 + d.r * 24), 5, 9), G = R.mesh.geometry, ids = []; { const ob = G.attributes.aObj.array; for (let i = 0; i < ob.length; i += 3) if (ob[i] === id) ids.push(i); } if (!ids.length) return; const A = G.attributes.position.array, seeds = Array.from({ length: n }, () => { const i = ids[Math.floor(rnd(ids.length))]; return [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]]; }), { out, thin } = cut(R, id, seeds), q0 = e.q.clone().multiply(t.turn);
    for (let c = 0; c < n; c++) { if (out[c].length + thin[c].length < 6) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], see = (A_, L) => { for (const i of L) for (let a = 0; a < 3; a++) { const v = A_[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; } }; see(A, out[c]); see(R.thin.geometry.attributes.position.array, thin[c]); const mid = lo.map((v, a) => (v + hi[a]) / 2), sz = lo.map((v, a) => hi[a] - v), rowI = R.spare + R.nextRow; R.nextRow = (R.nextRow + 1) % SPARE; for (const b of bits) if (b.R === R && b.row === rowI) gone(b);
      const grp = []; for (const [L, src] of [[out[c], R.mesh], [thin[c], R.thin]]) { if (!L.length) continue; const m = new THREE.Mesh(part(src.geometry, L, rowI), src.material); m.frustumCulled = false; m.renderOrder = src.renderOrder; R.group.add(m); grp.push(m); }
      const at = tv.set(mid[0] - base[0], mid[1] - base[1], mid[2] - base[2]).applyQuaternion(q0).add(shownAt(t, e.p, e.q, tv2)).clone(), def = { kind: 'bit', bit: true, stuff: d.stuff, mass: Math.max(0.02, d.mass / n), h: sz[1], r: Math.max(sz[0], sz[2]) / 2, parts: [{ k: 'box', c: [0, 0, 0], h: sz.map((v) => Math.max(0.008, v * 0.38)) }] }, b = ph.add(def, at, q0), to = at.clone().sub(e.p).setY(0).normalize().multiplyScalar(rnd(0.5, 1.7));
      b.body.setLinvel({ x: to.x + e.vel.x * 0.35, y: rnd(0.6, 2), z: to.z + e.vel.z * 0.35 }, true); b.body.setAngvel({ x: rnd(-9, 9), y: rnd(-9, 9), z: rnd(-9, 9) }, true); Object.assign(b, { R, row: rowI, mid, grp, age: 0, dp: at.clone(), dq: q0.clone() }); bits.push(b); }
    while (bits.length > PIECES) gone(bits[0]);
    const floor = FLOOR[t.k], goo = d.goo === 1 ? inside(R, id) : d.goo; if (d.goo) { X.burst(tv.copy(e.p).setY(e.p.y + 0.06), goo, 12, { up: 2, speed: 1.4, life: 0.8, size: 0.35, g: 9 }); puddle(t, e.p, floor, goo); }
    X.hear(d.stuff === 'food' ? 'pluck' : 'ice', 0.9, { r: d.stuff === 'food' || d.stuff === 'clay' ? 0.8 : 1.15 }); X.hear(d.stuff === 'food' ? 'punch' : 'rock', 0.6, { r: 1.3 }); if (d.goo) X.hear('plop', 0.5, { r: 0.9 }); api.broken++;
  }
  function gone(b) { const i = bits.indexOf(b); if (i >= 0) bits.splice(i, 1); if (!b.gone) ph.remove(b); for (const m of b.grp) { b.R.group.remove(m); m.geometry.dispose(); } row(b.R, b.row, NO, yq.identity(), b.mid, 1); }
  function puddle(t, p, floor, color) { const k = 15, pts = [0, 0, 0], id = [], r0 = t.def.r * rnd(2, 2.6), h = ph.under(p.x, p.z, p.y + 0.05, 2.6), y = h ? h.y : floor; for (let i = 0; i < k * 2; i++) { const a = i / k * Math.PI, r = r0 * (1 + 0.22 * Math.sin(a * 3 + p.x * 9) + 0.16 * Math.sin(a * 5 + p.z * 7)); pts.push(Math.cos(a) * r, 0, Math.sin(a) * r); id.push(0, 1 + (i + 1) % (k * 2), 1 + i); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3)); g.setIndex(id); const c = new THREE.Color(color), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); m.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = mvPosition; q.xyz *= 1. - .07 / max(.3, length(q.xyz)); vec4 g = projectionMatrix * q; gl_Position.z = g.z / g.w * gl_Position.w; }'); };   /* it lies on the rug too, whose threads stand a few centimetres high */ m.position.set(p.x, Math.max(y, floor) + 0.006 + goos.length * 0.0006, p.z); m.scale.setScalar(0.01); m.renderOrder = 2; X.scene.add(m); goos.push({ m, c, t: 0, wait: Math.sqrt(Math.max(0, p.y - y) / 4.9) }); if (goos.length > 8) dry(goos[0]); }
  const dry = (g) => { X.scene.remove(g.m); g.m.geometry.dispose(); g.m.material.dispose(); goos.splice(goos.indexOf(g), 1); };

  // ---- what is heard, and the small comedy of a house
  let said = {}; const hear = (k, v, r, gap = 0.05) => { if (quiet > 0 || v < 0.03) return; if (clock - (said[k] ?? -1) < gap) return; said[k] = clock; X.hear(k, Math.min(1, v), { r }); };
  ph.on.hit = (e) => { const d = e.t.def, v = e.v; if (v < 0.9 && !(e.t.hang && v > 0.5)) return; const k = KNOCK[d.stuff] || KNOCK.wood, big = d.mass > 2.5; if (d.bit) { if (v > 1.5) hear(k[0], 0.1 * Math.min(v / 4, 1), k[2] * 1.35, 0.04); return; } if (e.t.hang) { hear(k[0], clamp(v / 8, 0.05, 0.4), k[2]); return; } hear(big ? k[1] : k[0], clamp(v / 6, 0.06, 1) * (big ? 1 : 0.7), k[2] * clamp(1.25 - d.mass / 45, 0.6, 1.25)); if (d.mass > 12 && v > 2) hear('thud', clamp(v / 6, 0.2, 1), 0.85); if (v > 2.4 && d.mass > 1 && quiet <= 0) X.burst(tv.set(e.x, e.y + 0.03, e.z), 0xb8a088, 3, { up: 0.5, speed: 0.8, life: 0.5, size: 0.3, g: 1 }); };
  ph.on.smash = smash; ph.on.back = (e) => { if (e.t.def.bit) gone(e.t); }; ph.on.aside = () => hear('leather', 0.35, 0.9); ph.on.slip = () => hear('cloth', 0.4, 0.9);
  const SAY = { toe: 'Ох, пръстчето!', knee: 'Ай, коляното!' };
  ph.on.bump = (e) => { if (e.t.def.mass < 6) return; if (quiet > 0 || sore > 0 || ph.cat.held || paws.job || paws.hurting || X.first()) return; const d = e.t.def, side = Math.abs(e.side); if (d.mass < 15 || e.v < 0.75 || side < 0.45 || side > 0.93 || Math.random() > 0.4) return; ouch(e.top < 0.4 || Math.random() < 0.5 ? 'toe' : 'knee', e.side); };
  function ouch(k, side = 1) { paws.hurt(k, side); sore = 40; X.hear('thud', 1, { r: 1.1 }); X.hear('knock', 0.9, { r: 1.15 }); X.ouch(SAY[k]); }
  paws.on.hop = (a) => X.hear('wood', 0.5 * a, { r: 0.9 }); paws.on.placed = (t) => { X.hear(t.def.mass > 3 ? 'knock' : 'place', clamp(0.35 + t.def.mass / 20, 0, 0.8), { r: 1 }); settle(t); }; paws.on.thrown = (t) => { X.hear('cloth', 0.6, { r: 1.3 }); settle(t); }; paws.on.turned = () => X.hear('cloth', 0.3, { r: 1.1 });

  // ---- where she has put things is kept (apart from the game's own save), once they have come to rest
  let saveT = 0; const settle = (t) => { t.keep = true; saveT = 4; };
  function keep() { const o = {}; for (const k in all) for (const t of all[k]) if (t && !t.gone && !t.hang && !t.prop && (t.keep || t.wasHung || t.p1.distanceTo(t.home[0]) > 0.03 || t.q1.angleTo(t.home[1]) > 0.2)) { const p = toModel(t.p1, tv), q = tq.copy(IQ).multiply(t.q1); o[t.k + t.i + t.def.kind] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map((x) => +x.toFixed(4)); } X.save?.(JSON.stringify(o)); }

  // ---- what she can take hold of: near, before her, and not behind a wall. Through her own eyes: what she looks at
  const NP = V(), ND = V(), EP = V(), ED = V();
  function find() {
    const p = ph.cat.pos, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), reachable = (t) => { const d = t.def, a = t.p1, h = a.y - p.y; if (d.bit || t.gone || h > 1.75 || h < -0.35) return 9; NP.set(p.x, clamp(p.y + 0.8, a.y + 0.02, a.y + d.h), p.z); return ph.dist(t, NP) - 0.2; };
    let b = null, bs = 1e9; if (X.first()) { X.cam.getWorldDirection(ED); EP.copy(X.cam.position); const s = ph.sight(EP, ED, 2.6); const hit = s?.t && !s.t.fixed && !s.t.def.bit && reachable(s.t) < 0.8 ? s.t : null; if (hit && !hit.def.drag) b = hit; else { let bd = hit ? (EP.y + ED.y * s.d > hit.p1.y + hit.def.h - 0.05 ? 0.5 : 0.1) : 0.34; /* looking down on a table she wants what is on it; looking at its side, the table */ for (const t of ph.things) { if (t.def.bit || t.def.drag && hit || reachable(t) > 0.62) continue; NP.set(0, t.def.h / 2, 0).applyQuaternion(t.q1).add(t.p1).sub(EP); const l = NP.length(), a = NP.angleTo(ED); if (a < bd && l < 2.2) { const w = ph.sight(EP, ND.copy(NP).divideScalar(l), l); if (!w || w.t === t || w.d > l - 0.06) { bd = a; b = t; } } } b ||= hit; } }
    else for (const t of ph.things) { const d = t.def; if (d.bit || t.gone) continue; const a = t.p1, h = a.y - p.y; if (h > 1.6 || h < -0.35 || Math.abs(a.x - p.x) > 1.15 + d.r || Math.abs(a.z - p.z) > 1.15 + d.r) continue; const gap = reachable(t); if (gap > 0.62) continue; const dx = a.x - p.x, dz = a.z - p.z, l = Math.hypot(dx, dz) || 1, f = (dx * fx + dz * fz) / l; if (f < 0.3) continue; ND.set(dx / l, 0, dz / l); if (ph.clear({ x: p.x, y: p.y + 0.9, z: p.z }, ND, l, 0.04) < l - 0.05 && ph.clear({ x: p.x, y: p.y + 1.25, z: p.z }, tv3.set(dx, clamp(a.y + d.h * 0.6, p.y + 0.3, p.y + 2) - p.y - 1.25, dz).normalize(), l, 0.03) < l - 0.12) continue; const s = gap + (1 - f) * 0.9 + d.mass * 0.006 - h * 0.12 + (t.hang ? 0.1 : 0); if (s < bs) { bs = s; b = t; } }
    if (b && !b.def.drag) for (let i = 0; i < 4; i++) { const r = ph.riders(b)[0]; if (!r || r.def.drag) break; b = r; }   // what stands on it is taken first
    return b;
  }
  let seen = null, seenT = 0;

  // ---- arms of her own, for looking through her eyes: the same skin, only what hangs on her arms
  const arms = []; for (const m of X.skins || []) {
    const g = m.geometry, A = g.attributes, I = g.index?.array; if (!I || !A.skinIndex) continue; const J = m.skeleton.bones.map((b) => { for (let o = b; o; o = o.parent) if (/^upperarm_[lr]$/.test(o.name)) return 1; return 0; }), on = new Uint8Array(A.skinIndex.count), F = [], sum = (i, a, b) => { let w = 0, n = 0; for (let c = 0; c < 4; c++) { const q = b.getComponent(i, c); n += q; if (J[a.getComponent(i, c)]) w += q; } return [w, n]; };
    for (let i = 0; i < on.length; i++) { const [w, n] = sum(i, A.skinIndex, A.skinWeight); let k = w / (n || 1); if (A._weights1 && A._weights1.getX(i) > 0) { const [w1, n1] = sum(i, A._joints1, A._weights1); k = k * (1 - n1) + w1; } on[i] = k > 0.5 ? 1 : 0; if (!(i % 20000)) await rest(); }
    for (let t = 0; t < I.length; t += 3) if (on[I[t]] && on[I[t + 1]] && on[I[t + 2]]) F.push(I[t], I[t + 1], I[t + 2]); if (!F.length) continue;
    const g2 = new THREE.BufferGeometry(); for (const k in A) g2.setAttribute(k, A[k]); g2.setIndex(F); const a = new THREE.SkinnedMesh(g2, m.material); a.bind(m.skeleton, m.bindMatrix); a.bindMode = m.bindMode; a.frustumCulled = false; a.visible = a.castShadow = false; a.name = 'her_arms'; a.position.copy(m.position); a.quaternion.copy(m.quaternion); a.scale.copy(m.scale); m.parent.add(a); arms.push(a); await rest(); }

  // ---- what the game calls
  const she = { pos: P.pos, vel: P.vel, yaw: 0, here: false }, steer0 = { on: false }; let turnV = 0, inRoom = false, onStair = false, kk = 0, posed = false, dragS = 0, dragT = 0;
  const api = { ph, paws, all, broken: 0, get live() { return inRoom; }, get busy() { return !!paws.job || !!paws.hurting; }, get full() { return !!ph.cat.held || paws.stuck; }, get stuck() { return paws.stuck || !!paws.hurting; }, find, ouch, keep, arms, get seen() { return seen; }, get goos() { return goos; }, bits, toWorld, toModel,
    speed: (v) => (inRoom && !onStair ? Math.min(v, WALKV) : v),
    // her wish (m/s) bent round what stands there; while she takes or puts a thing she minds only that
    steer(want, air, dt) {
      if (!inRoom || onStair) return; const J = paws.job, h = paws.hurting, sp = Math.hypot(want.x, want.z); if (h && paws.hurtT < (sp > 0.3 ? 1.25 : 9)) { want.x = want.z = 0; return; }
      if (J?.phase === 'reach') { const k = clamp(J.err === undefined ? 0 : J.err * 5, -1.1, 1.5); want.x = Math.sin(J.face) * k; want.z = Math.cos(J.face) * k; } else if (J && J.phase !== 'hold') want.x = want.z = 0;
      if (J?.phase === 'reach' && Math.hypot(want.x, want.z) < 0.02) return; const r = ph.steer(want.x, want.z, P.pos, air); want.x = r.x; want.z = r.z;
    },
    // which way she faces, when her hands decide it. Gives back whether they did
    face(dt) { if (!inRoom) return false; const J = paws.job, C = ph.cat; let to = null, rate = 12; if (paws.hurting) return true; if (J?.phase === 'reach' || J?.phase === 'place') to = J.face; else if (J?.phase === 'throw') return true; else if (C.held?.drag) { const a = J.t.p1; to = Math.atan2(a.x - P.pos.x, a.z - P.pos.z); rate = 8; } if (to === null) { turnV = 0; return false; } const d = angD(P.yaw, to); turnV += (d * rate - turnV) * Math.min(1, dt * 18); P.yaw += clamp(turnV, -rate, rate) * dt; return true; },
    turnRate: () => (inRoom && ph.cat.held && ph.cat.held.t.def.mass > 2.5 ? 5 : inRoom ? 8 : 12),
    push(p, vx, vz) { if (inRoom) ph.push(p, vx, vz); },
    ground(x, z, y) { return inRoom ? ph.ground(x, z, y) : null; },
    // the button: what it would do now
    target() { if (!inRoom || paws.hurting) return null; const H = ph.cat.held, J = paws.job; if (H) return { label: H.drag ? 'Пусни' : 'Остави', fn: api.grab }; if (J) return null; if (clock !== seenT) { seenT = clock; seen = find(); } return seen ? { label: (seen.def.drag ? 'Хвани: ' : 'Вземи: ') + seen.name, fn: api.grab } : null; },
    grab() { if (paws.hurting || paws.stuck) return; if (paws.job) { if (!paws.place()) X.ouch('Тук няма място'); return; } const t = find(); if (t) { paws.take(t); X.stop?.(); } },
    fling: () => { if (!ph.cat.held || ph.cat.held.drag) return false; paws.fling(); return true; }, canFling: () => !!ph.cat.held && !ph.cat.held.drag, canTurn: () => !!ph.cat.held && !ph.cat.held.drag && paws.turns(ph.cat.held.t), spin: () => paws.spin(),
    get dip() { return inRoom && X.first() ? clamp(paws.st.drop || 0, 0, 0.75) * 0.9 : 0; }, get lean() { return inRoom && X.first() ? clamp(paws.st.see.x || 0, 0, 0.62) : 0; }, drop: () => paws.drop(), gust: (p, r, x, z) => ph.gust(p, r, x, z), element: (e) => inRoom && ph.element(e),
    // after she has moved: her hands, then the things
    step(dt) {
      const r = GH.room(), h = ph.cat.held; inRoom = !!r && /guard|upper|stair|E1|D3/.test(r.id) && !P.ride && P.state === 'play'; onStair = inRoom && r.id === 'stair'; clock += dt; if (!inRoom && !ph.stat.awake && !h && !bits.length && !goos.length && she.here === false) return; quiet -= dt; sore -= dt; if (!inRoom && paws.job && !GH.on(P.pos.x, P.pos.z, 0.5)) paws.drop();
      she.yaw = P.yaw; she.here = inRoom; paws.work(dt); kk = ph.step(dt, she);
      for (const t of ph.things) { if (!t.R) continue; if (t.awake || t.fresh || !t.shown) { ph.pose(t, kk, t.dp, t.dq); t.shown = !(t.awake || t.fresh); if (t.def.bit) { const q = tq.copy(IQ).multiply(t.dq); row(t.R, t.row, toModel(t.dp, tv), q, t.mid); } else { if (t.lit !== undefined) { const u = ph.upOf(t); if (u < 0.75 || t.v.length() > 3.2) t.lit = Math.max(0, t.lit - dt * 4); } draw(t); } } }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.age += dt; if (b.age > 14) gone(b); }
      for (let i = goos.length - 1; i >= 0; i--) { const g = goos[i]; g.t += dt; const u = clamp((g.t - g.wait) / 0.35, 0.01, 1); g.m.scale.setScalar(1 - (1 - u) ** 3 + 0.001); g.m.material.opacity = 0.85 * clamp(24 - g.t, 0, 1); g.m.material.color.copy(g.c).multiplyScalar(0.25 + 0.6 * HR.U.uDay.value); if (g.t > 24) dry(g); }
      // dragged or pushed over the boards it scrapes
      const dt0 = ph.cat.pushing?.t || (h?.drag ? h.t : null), v = dt0 ? Math.hypot(ph.speedOf(dt0).x, ph.speedOf(dt0).z) : 0; if (dt0 && (dragS += Math.max(v, dt0.def.drag ? 0 : 0.4) * dt) > 0.2) { dragS = 0; hear('woodtap', 0.25, 0.55, 0.1); hear('dirt', 0.3, 0.7, 0.1); }
      if (ph.cat.aside || ph.cat.held) saveT = 4;
      if (saveT > 0 && (saveT -= dt) <= 0) { if (ph.stat.awake > 1 && !h) saveT = 1.5; else keep(); } flush();
    },
    restore() { if (posed) { paws.restore(); posed = false; } },
    // the mixer has moved her: her hands and feet among the things. eye: { p, q, pitch } through her own eyes
    pose(dt, eye) {
      const busy = !!paws.job || !!paws.hurting || paws.HND.l.k > 0.01 || paws.HND.r.k > 0.01, show = !!eye && busy; for (const a of arms) a.visible = show; if (!inRoom || P.swim || (eye && !busy)) return; if (P.act && !(paws.job || paws.hurting)) return;
      posed = true; paws.pose({ dt, pos: P.pos, yaw: P.yaw, vx: P.vel.x, vz: P.vel.z, air: P.air, pushing: ph.cat.pushing, drawn: (t) => ({ p: t.dp, q: t.dq }), put: (t, p, q) => { t.dp.copy(p); t.dq.copy(q); t.shown = false; draw(t); flush(); }, eye });
    } };
  const flush = () => { for (const R of dirty) R.tex.needsUpdate = true; dirty.clear(); };
  // the first picture: everything where it came to rest
  for (const k in all) { for (const t of all[k]) if (t) { if (/candle/.test(t.def.kind)) t.lit = 1; const o = t.R.h.objects[t.i]; toModel(shownAt(t, t.dp, t.dq, tv), tv); if (t.keep || t.hang || Math.hypot(tv.x - o.base[0], tv.y - o.base[1], tv.z - o.base[2]) > 0.002 || Math.abs(tq.copy(IQ).multiply(t.dq).multiply(t.turn).w) < 0.99999) { draw(t); } t.shown = true; } flush(); await rest(); }
  GH.loose?.(); return api;
}
