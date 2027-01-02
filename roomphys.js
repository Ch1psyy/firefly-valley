// v81: real things in the hand-made rooms. What stands, lies and hangs there is moved by Rapier (phys.js) and by her hands (paws.js); this file ties them to the game: it reads what the workshop wrote
// down about each thing (assets/rooms/morenia_phys.bin), draws what has moved through HANDROOMS, finds what she can take, and makes the sounds, the shards and the swinging.
// Nothing here runs while she is elsewhere. In the rooms: things that lie still cost almost nothing, because they sleep.
import { makePhysics, CAT } from './phys.js?v=1798883024';
import { makeEye } from './eye.js?v=1798883024';
import { makePaws } from './paws.js?v=1798883024';
import { unpack, layOf } from './things.js?v=1798883024';
import RAPIER from './vendor/rapier/rapier.js?h=795df2406e';

const SPARE = 72, HOLES = 20, PIECES = 46, WALKV = 1.45;   // SPARE: rows for broken pieces
const NAME = { float: 'плавка', shell: 'мида', starfish: 'морска звезда', oar: 'гребло', 'fishing rod': 'въдица', rope: 'въже', braid: 'плитка лук', chilis: 'люти чушки', chandelier: 'полилей', 'crystal ball': 'кристално кълбо', broom: 'метла', poker: 'ръжен', knife: 'нож', mortar: 'хаванче', 'cutting board': 'дъска', table: 'маса', loaf: 'хляб', bread: 'хляб', cheese: 'кашкавал', crock: 'гърне', bottle: 'шише', plate: 'чиния', fish: 'риба', candle: 'свещ', apple: 'ябълка', bench: 'пейка', stool: 'табуретка', pumpkin: 'тиква', sack: 'чувал', jar: 'буркан', scales: 'везни', plant: 'саксия', crate: 'щайга', 'cat bed': 'котешко легло', yarn: 'кълбо', bowl: 'купа', boots: 'ботуши', flask: 'отвара', barrel: 'бъчва', bucket: 'кофа', pan: 'тиган', cauldron: 'котле', log: 'дърво', book: 'книга', kettle: 'чайник', basket: 'кошница', hat: 'шапка', gem: 'кристал', 'ship in a bottle': 'кораб в шише', armchair: 'кресло', sidetable: 'масичка', coat: 'палто', bag: 'торба', chest: 'ракла', pie: 'пай', slice: 'парче пай', chair: 'стол', cup: 'чаша', mug: 'чаша', jug: 'кана', lantern: 'фенер', wheel: 'рул', herbs: 'билки', garlic: 'чесън', chilli: 'люти чушки', sausages: 'наденици' };
const KNOCK = { wood: ['woodtap', 'knock', 1], clay: ['rock', 'rock', 1.5], glass: ['ice', 'ice', 1.9], metal: ['anvil', 'anvil', 1], food: ['punch', 'thud', 1.25], soft: ['cloth', 'cloth', 1], paper: ['cloth', 'woodtap', 1.1] };

// X: what the game lends: { THREE, getBytes, HR (HANDROOMS), GH (GATEHOUSE), P, scene, root (her model), kit ({ fist, grip }), rest (Map joint: [turn, place]), actions, hear(k, v, o), burst, swing(), ouch(text), first() (through her eyes?), cam, load(), save(text), stop() }
export async function makeRoomPhys(X) {
  const { THREE, HR, GH, P } = X, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = (...a) => new THREE.Quaternion(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)), angD = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; }, UP = V(0, 1, 0);
  // never more than a few thousandths of a second at once: she is still walking while this is built
  let t0 = performance.now(); const rest = async (ms = 5) => { if (performance.now() - t0 > ms) { await new Promise((r) => setTimeout(r, X.fast ? 0 : 24)); t0 = performance.now(); } };
  const raw = await new Response(new Blob([await X.getBytes('assets/rooms/morenia_phys.bin')]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n0 = new Uint32Array(raw, 0, 1)[0], D = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n0))), BUF = {}; for (const [n, ty, len, at] of D.buf) BUF[n] = new ({ int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array })[ty](raw, 4 + n0 + at, len);
  for (const k in D.rooms) if (!HR.rooms[k] || HR.rooms[k].h.n !== D.rooms[k].n || HR.rooms[k].h.objects.length !== D.rooms[k].objects) throw new Error('the rooms and what is written about their things are not of one age: ' + k);
  await rest(0); const ph = await makePhysics(THREE, RAPIER), AT = V(GH.A.x, GH.A.y, GH.A.z), WQ = Q().setFromAxisAngle(UP, GH.S.yaw), IQ = WQ.clone().invert(), all = {}, LAY = {}, FLOOR = {};
  const toWorld = (p, out = V()) => out.copy(p).applyQuaternion(WQ).add(AT), toModel = (p, out = V()) => out.copy(p).sub(AT).applyQuaternion(IQ);
  ph.stat.calm = 3; ph.stat.bottom = AT.y - 1.5;

  // ---- the two rooms, a slice at a time
  const tq = Q(), tq2 = Q(), tv = V(), tv2 = V(), tv3 = V();
  for (const k in D.rooms) {
    const r = D.rooms[k], R = HR.rooms[k], N = r.objects, v16 = BUF[k + 'V'], F = BUF[k + 'F'], CH = 7000 * 3; FLOOR[k] = AT.y + r.floor; await rest(0);
    for (let a = 0; a < F.length; a += CH) { const E = F.subarray(a, a + CH), m = new Map(), ix = new Uint32Array(E.length), P3 = []; for (let i = 0; i < E.length; i++) { let j = m.get(E[i]); if (j === undefined) { j = P3.length / 3; m.set(E[i], j); const q = E[i] * 3; P3.push(v16[q] / 2e3, v16[q + 1] / 2e3, v16[q + 2] / 2e3); } ix[i] = j; } ph.room(new Float32Array(P3), ix, AT, WQ, k); await rest(0); }
    const s = r.slab; ph.slab([s[0], r.floor - 0.15, s[1]], [s[2], 0.15, s[3]], AT, WQ, 'floor'); for (const p of r.rugs || []) ph.mat(new Float32Array(p), AT, WQ, 'rug');
    // more rows in the table of places: one for each thing's shadow, and some for shards
    const rows = 1 + N * 2 + SPARE + HOLES, data = new Float32Array(rows * 12); data.set(R.data.subarray(0, Math.min(R.data.length, (N + 1) * 12))); R.data = data; const old = R.tex; R.tex = new THREE.DataTexture(data, 3, rows, THREE.RGBAFormat, THREE.FloatType); R.tex.needsUpdate = true; for (const m of [R.mesh, R.thin]) m.material.uniforms.uObj.value = R.tex; old.dispose(); R.spare = 1 + N * 2; R.nextRow = 0; R.holes = new Array(HOLES).fill(null); R.pieces = [];
    // small parts that stand in a thing (a cushion, what a jar holds) go where it goes
    const S = BUF[k + 'S'], ob = R.mesh.geometry.attributes.aObj, pos = R.mesh.geometry.attributes.position.array, T = R.thin.geometry.attributes, key = (A, i) => Math.round(A[i * 3] * 2e3) + ',' + Math.round(A[i * 3 + 1] * 2e3) + ',' + Math.round(A[i * 3 + 2] * 2e3), lost = new Map(); for (let i = 0; i < S.length; i += 2) { ob.array[S[i + 1]] = S[i]; lost.set(key(pos, S[i + 1]), S[i]); } ob.needsUpdate = true; await rest();
    // each shadow gets its thing's second row; a flame belongs to its candle
    const TP = T.position.array, TA = T.aA.array, TO = T.aObj.array, wicks = []; R.h.objects.forEach((o, i) => { if (/candle|lantern|lamp/.test(o.name)) wicks.push([i + 1, o]); });
    for (let i = 0; i < TO.length; i++) { const kind = TA[i * 4 + 3]; if (kind === 11 && TO[i]) TO[i] += N; else if (kind === 6 && !TO[i] && lost.size) TO[i] = lost.get(key(TP, i)) || 0; else if (kind >= 12 && !TO[i]) { let b = 0, bd = 0.16; for (const [id, o] of wicks) { const d = Math.hypot(TP[i * 3] - o.base[0], TP[i * 3 + 2] - o.base[2]), y = TP[i * 3 + 1] - o.base[1]; if (d < bd && y > -0.02 && y < (D.rooms[k].D[id - 1]?.h || 0.3) + 0.14) { bd = d; b = id; } } TO[i] = b; } } T.aObj.needsUpdate = true; await rest();
    // where each thing's own faces are in the one big drawing: runs of [from, to)
    const runs = async (I, O) => { const M = []; let id = -1, from = 0; for (let i = 0; i <= I.length; i += 3) { const k = i < I.length ? O[I[i]] : -2; if (k !== id) { if (id > 0) (M[id] ||= []).push(from, i); id = k; from = i; } if (!(i % 90000)) await rest(); } return M; }; R.runs = [await runs(R.mesh.geometry.index.array, ob.array), await runs(R.thin.geometry.index.array, TO)];
    const kept = (() => { try { return JSON.parse(X.load?.() || '{}'); } catch { return {}; } })();
    const lay = (i, d, sv) => { const q = r.rest[i], K = sv && sv.length === 7 && sv.every(Number.isFinite) ? sv : q, HK = r.hang[i], p = toWorld(tv.set(K[0], K[1], K[2]), V()), tu = WQ.clone().multiply(tq.set(K[3], K[4], K[5], K[6]).normalize());
      const t = ph.add(d, p, tu, { asleep: true, lean: K === q && !!r.lean?.includes(i), hang: HK && K === q ? { p: toWorld(tv2.set(...HK.p), V()), q: HK.q && toWorld(tv2.set(...HK.q), V()), n: HK.n && V(...HK.n).applyQuaternion(WQ) } : null }); Object.assign(t, { k, i, R, name: NAME[d.kind] || 'нещо', dp: p.clone(), dq: tu.clone(), turn: Q(...layOf(d).q), off: d.lie ? V(...d.lie.o) : null, shown: false, wasHung: !!HK }); if (K !== q) { t.home = [toWorld(tv.set(q[0], q[1], q[2]), V()), WQ.clone().multiply(tq.set(q[3], q[4], q[5], q[6]))]; t.keep = true; } return t; };
    const L = all[k] = []; for (let i = 0; i < N; i++) { const d = unpack(r.D[i]); L[i] = null; if (!d || !r.rest[i]) continue; L[i] = lay(i, d, kept[k + i + d.kind]); await rest(); } LAY[k] = lay;
  }
  const at = (a) => all[a[0]][+a.slice(1)], ties = (of) => { for (const a of D.nooks || []) { const t = at(a); if (t && !t.keep && (!of || of.has(t))) ph.nook(t); } for (const [a, b] of D.pals) { const t = at(a), o = at(b); if (t && o && (!of || of.has(t) || of.has(o)) && !t.pals?.has(o)) ph.pal(t, o); } }; ties();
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
    const R = t.R, o = R.h.objects[t.i], me = t.hole ? t.hole.row : t.i + 1, mp = toModel(shownAt(t, t.dp, t.dq, tv), tv), mq = tq.copy(IQ).multiply(t.dq), up = 1 - 2 * (mq.x * mq.x + mq.z * mq.z), w = tq2.copy(mq).multiply(t.turn); row(R, me, mp, w, o.base, t.lit === undefined ? 0 : 1 - t.lit);
    if (t.hang) { row(R, t.i + 1 + R.h.objects.length, mp, w, o.base, 1); return; }
    // its shadow stays on what is under it, and fades as it rises
    const h = ph.under(t.dp.x, t.dp.z, t.dp.y + Math.min(0.12, t.def.h * 0.5), 1.6, t.body), dy = h ? t.dp.y - h.y : 1, low = clamp(1 - Math.max(0, dy) / 0.55, 0, 1); yq.set(0, w.y, 0, w.w); if (yq.lengthSq() < 1e-4) yq.identity(); yq.normalize(); if (up > 0.9 && Math.abs(dy) < 0.03) yq.copy(w); tv3.copy(mp); tv3.y = mp.y - Math.max(0, dy) + (yq.y === w.y && yq.x === w.x ? 0 : 0.002);   // at rest the shadow leans with the thing, or it would cut through a plate on a round book
    row(R, t.i + 1 + R.h.objects.length, tv3, yq, o.base, 1 - low * low * (up > 0.6 || t.def.how === 'ball' ? 1 : 0.6));
  }
  function hide(t) { whole(t); row(t.R, t.i + 1, NO, yq.identity(), t.R.h.objects[t.i].base, 1); row(t.R, t.i + 1 + t.R.h.objects.length, NO, yq, t.R.h.objects[t.i].base, 1); }

  // What is in her arms is drawn where her arms have it, from picture to picture, not where the last sixtieth of a second left it: or it trembles against her, and her arms with it.
  // Only when something truly holds it back does the difference show, softly. Let go, it joins its own fall within a tenth of a second
  const eV = V(), eQ = Q(), part_ = (k, dt) => 1 - Math.exp(-k * dt);
  function inHands(t, dt) {
    const H = ph.cat.held, mine = H && H.t === t && !H.drag;
    if (mine) { const h = t.he ||= { p: V(), a: 0, q: Q() }; eV.copy(t.p1).sub(ph.cat.at).sub(H.goal); const l = eV.length(), free = 0.025; eV.multiplyScalar(l > free && !H.light ? Math.min(0.3, l - free) / l : 0); h.p.lerp(eV, part_(11, dt)); t.dp.copy(ph.cat.pos).add(H.goal).add(h.p); eQ.copy(H.goalQ).invert().premultiply(t.q1); /* how it is turned off its place, in the world */ const a = 2 * Math.acos(Math.min(1, Math.abs(eQ.w))), w = a > 0.12 && !H.light ? Math.min(0.55, a - 0.12) / a : 0; h.e ||= Q(); h.q.slerp(h.e.identity().slerp(eQ, w), part_(9, dt)); t.dq.copy(h.q).multiply(H.goalQ); return; }
    if (H && H.t === t && H.drag) { const h = t.he ||= { p: V(), a: 0, q: Q() }; ph.pose(t, kk, t.dp, t.dq); eV.set(t.p1.x - ph.cat.at.x - H.ox, 0, t.p1.z - ph.cat.at.z - H.oz); h.p.lerp(eV, part_(40, dt)); t.dp.x = ph.cat.pos.x + H.ox + h.p.x; t.dp.z = ph.cat.pos.z + H.oz + h.p.z; return; }
    if (t.he) { t.let = { p: t.dp.clone(), q: t.dq.clone(), k: 1, first: true }; t.he = null; } ph.pose(t, kk, t.dp, t.dq);
    if (t.let) { const L = t.let; if (L.first) { L.p.sub(t.dp); L.q.premultiply(eQ.copy(t.dq).invert()); L.first = false; } L.k *= Math.exp(-14 * dt); if (L.k < 0.02) { t.let = null; } else { t.dp.addScaledVector(L.p, L.k); t.dq.multiply(eQ.identity().slerp(L.q, L.k)); } }
  }

  // ---- what stands between the eye and her is drawn with holes, in a cone that is widest at her. Only that one thing is taken out of the big drawing for it
  const uHer = { value: V(0, -99, 0) }, HM = {}, faces = (t, w) => { const M = t.R.runs[w][t.i + 1], I = (w ? t.R.thin : t.R.mesh).geometry.index.array, L = []; if (M) for (let r = 0; r < M.length; r += 2) for (let i = M[r]; i < M[r + 1]; i++) L.push(I[i]); return L; };
  const holed = (R, fade) => (!fade && HM[R.k]) || (() => { const s = R.mesh.material, m = s.clone(); m.uniforms = { ...s.uniforms, uHer, uFade: fade || { value: 1 } }; if (!fade) HM[R.k] = m; m.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 uHer; uniform float uFade; void main() {
      { vec3 ax = uHer - uEye; float L = length(ax); ax /= L; vec3 r = vW - uEye; float t = dot(r, ax), w = length(r - ax * t) / (.10 + .42 * t / L), see = min(max(smoothstep(.75, 1.25, w), smoothstep(L - .62, L - .30, t)), smoothstep(.20, .65, length(r))); vec2 c = floor(mod(gl_FragCoord.xy, 4.)); float b = mod(c.x * 5. + c.y * 7. + floor(c.y * .5) * 3., 16.) / 16.; if (b >= (uFade < 1. ? uFade : min(max(see, .14), smoothstep(.72, 1.1, length(r))))) discard; }`); return m; })();
  function pierce(t) { const R = t.R, i = R.holes.indexOf(null); if (i < 0) return; if (!t.own) { const a = faces(t, 0), b = faces(t, 1); t.own = []; for (const [L, src, m] of [[a, R.mesh, holed(R, t.fade)], [b, R.thin, R.thin.material]]) { if (!L.length) continue; const o = new THREE.Mesh(part(src.geometry, L, 0), m); o.frustumCulled = false; o.renderOrder = src.renderOrder; t.own.push(o); } } R.holes[i] = t; t.hole = { i, row: R.spare + SPARE + i }; for (const o of t.own) { o.geometry.attributes.aObj.array.fill(t.hole.row); o.geometry.attributes.aObj.needsUpdate = true; R.group.add(o); } row(R, t.i + 1, NO, yq.identity(), R.h.objects[t.i].base, 1); if (!t.leaf) draw(t); }
  function whole(t) { if (!t.hole) return; const h = t.hole; t.hole = null; t.R.holes[h.i] = null; for (const o of t.own) t.R.group.remove(o); row(t.R, h.row, NO, yq.identity(), t.R.h.objects[t.i].base, 1); if (!t.gone && !t.leaf) draw(t); }
  const HA = V(), HB = V(), HC = V();
  // the leaves of her own doors stand in the way too, when she has just come in
  const leaves = []; { const R = HR.rooms.g; R?.h.objects.forEach((o, i) => { if (!/^door[12]$/.test(o.name)) return; const t = { R, i, leaf: true, fade: { value: 0.999 }, outer: GH.doors?.find((d) => d.id === o.name.replace('door', 'D')) }, L = faces(t, 0), A = R.mesh.geometry.attributes.position.array, b = new THREE.Box3(); for (const j of L) b.expandByPoint(tv.set(A[j * 3], A[j * 3 + 1], A[j * 3 + 2])); if (!L.length) return; t.mid = b.getCenter(V()).sub(tv.set(...o.base)); t.r = b.getSize(tv).length() / 2; t.base = o.base; leaves.push(t); }); }
  function leafWay(t, on, L, dt) {   /* a leaf fades away whole */
    const D_ = t.R.data, m = (t.i + 1) * 12; if (t.hole && D_[m + 1] > -50) { D_.copyWithin(t.hole.row * 12, m, m + 12); row(t.R, t.i + 1, NO, yq.identity(), t.base, 1); }   /* it swung: the hinge has written its own line again */ const a = (t.hole ? t.hole.row : t.i + 1) * 12, set = D_[a + 3] > 0.5;
    if (set) HC.copy(t.mid).applyQuaternion(tq.set(D_[a + 4], D_[a + 5], D_[a + 6], D_[a + 7])).add(tv.set(D_[a], D_[a + 1], D_[a + 2])); else HC.copy(t.mid).add(tv.set(...t.base)); toWorld(HC, tv2); HC.copy(tv2).sub(HA); const u = HC.dot(HB), near = HC.length() < t.r + 0.35, want = on && (near || u > -t.r && u < L + t.r - 0.3 && HC.addScaledVector(HB, -u).length() < t.r + (t.hole ? 0.4 : 0.25)); t.fade.value = clamp(t.fade.value + (want ? -5 : 5) * dt, 0, 0.999); const way = on && (want || t.fade.value < 0.999);
    if (way && !t.hole && set) { const was = D_.slice(a, a + 12); pierce(t); if (t.hole) { D_.set(was, t.hole.row * 12); dirty.add(t.R); } } else if (!way && t.hole) { const was = D_.slice(a, a + 12); whole(t); D_.set(was, m); dirty.add(t.R); }
    if (t.outer?.g) t.outer.g.visible = !t.hole || t.fade.value > 0.6;   // its outer boards are a model of their own
  }
  function between(on, dt) {   // on: she is seen from outside. Each picture: which things are in the way
    HA.copy(X.cam.position); HB.copy(ph.cat.pos); HB.y += 1; toModel(HB, uHer.value); HB.sub(HA); const L = HB.length(); HB.divideScalar(L || 1);
    for (const t of ph.things) { if (!t.R || t.def.bit) continue; const d = t.def, r = Math.max(d.r, d.h / 2); let way = false; if (on && !t.gone && t !== ph.cat.held?.t) { HC.set(0, d.h / 2, 0).applyQuaternion(t.dq).add(t.dp).sub(HA); const u = HC.dot(HB); if (r > 0.11 && u > -0.1 && HC.length() < r + (t.hole ? 1.2 : 1.08)) way = true; /* right at the lens, a lantern by the door say */ else if (r >= 0.2 || t.hole) if (u > -r && u < L + r - 0.3) way = HC.addScaledVector(HB, -u).length() < r + (t.hole ? 0.62 : 0.45); } if (way && !t.hole) pierce(t); else if (!way && t.hole) whole(t); }
    for (const t of leaves) leafWay(t, on, L, dt);
    flush();
  }
  // where the thing in her hands would stand if she put it down now: its own shape, pale
  const pale = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false })); pale.visible = false; pale.renderOrder = 4; pale.frustumCulled = false; X.scene.add(pale); let paleT = 0, paleOf = null;
  function shade(dt) {
    const J = paws.job, H = ph.cat.held; paleT -= dt; if (!inRoom || !J || !H || J.drag || J.phase !== 'hold') { pale.visible = false; paleT = 0; return; } if (paleT > 0) return; paleT = 0.07; const a = paws.spot(), t = J.t; if (!a) { pale.visible = false; return; }
    if (paleOf !== t) { paleOf = t; pale.geometry.dispose(); const L = faces(t, 0), A = t.R.mesh.geometry.attributes.position.array, b = t.R.h.objects[t.i].base, m = new Map(), P3 = [], ix = []; for (const i of L) { let j = m.get(i); if (j === undefined) { m.set(i, j = m.size); P3.push(A[i * 3] - b[0], A[i * 3 + 1] - b[1], A[i * 3 + 2] - b[2]); } ix.push(j); } const g = pale.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P3), 3)); g.setIndex(ix); pale.visible = false; }
    shownAt(t, tv.set(a.x, a.y + 0.004, a.z), a.q, HC); tq.copy(a.q).multiply(t.turn); const far = !pale.visible || pale.position.distanceTo(HC) > 0.5; pale.position.lerp(HC, far ? 1 : 0.6); pale.quaternion.slerp(tq, far ? 1 : 0.6); pale.visible = true;
  }
  // stars round her head when it hurt
  const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.314, r = i % 2 ? 0.045 : 0.1; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } const m = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: 0xffd34a, toneMapped: false }), 4); m.visible = false; m.frustumCulled = false; X.scene.add(m); return m; })(), SM = new THREE.Matrix4(), SE = new THREE.Euler(), SV = V();
  function stars() { const on = !!paws.hurting && paws.hurtT < 1.5 && !X.first(); star.visible = on; if (!on) return; paws.bones.Head.getWorldPosition(HC); for (let i = 0; i < 4; i++) { const a = clock * 5 + i * 1.571, k = Math.min(1, paws.hurtT * 6, (1.5 - paws.hurtT) * 4) * (i % 2 ? 0.7 : 1); SM.compose(tv.set(HC.x + Math.cos(a) * 0.27, HC.y + 0.22 + 0.03 * Math.sin(a * 2), HC.z + Math.sin(a) * 0.27), tq.setFromEuler(SE.set(0, a * 1.3, clock * 3 + i)), SV.set(k, k, k)); star.setMatrixAt(i, SM); } star.instanceMatrix.needsUpdate = true; }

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
  // walking briskly close past the edge of something heavy or built in: now and then a toe or a knee finds it
  let edgeWas = null; function edge() {
    const v = Math.hypot(P.vel.x, P.vel.z); if (v < 1) return null; const dx = P.vel.x / v, dz = P.vel.z / v, R = 0.235 + 0.07, ok = (nx, nz) => { const into = -(nx * dx + nz * dz), s = Math.abs(nx * dz - nz * dx); return into > 0.05 && s > 0.45; };
    for (const t of ph.things) { if (t.def.mass < 15 || t.hang || t === ph.cat.held?.t || Math.abs(t.p1.y - P.pos.y) > 0.3) continue; const c = ph.brush(t, P.pos, 0.07); if (c && ok(c.nx, c.nz)) return { id: t, top: t.def.h, side: c.nx * Math.cos(P.yaw) - c.nz * Math.sin(P.yaw) }; }
    const [x, z] = GH.LO(P.pos.x, P.pos.z), y = P.pos.y - GH.A.y; for (const b of GH.G.boxes) { if (b[4] > y + 0.35 || b[5] < y + 0.1) continue; const qx = x - clamp(x, b[0], b[2]), qz = z - clamp(z, b[1], b[3]), d = Math.hypot(qx, qz); if (d < 0.02 || d > R) continue; const [ax, az] = GH.W(x, z), [bx, bz] = GH.W(x + qx / d, z + qz / d), nx = bx - ax, nz = bz - az; if (ok(nx, nz)) return { id: b, top: b[5] - y, side: nx * Math.cos(P.yaw) - nz * Math.sin(P.yaw) }; }
    return null;
  }
  function ouch(k, side = 1) { paws.hurt(k, side); sore = 40; X.hear('thud', 1, { r: 1.1 }); X.hear('knock', 0.9, { r: 1.15 }); X.ouch(SAY[k]); }
  paws.on.hop = (a) => { X.hear('wood', 0.5 * a, { r: 0.9 }); X.burst(tv.copy(P.pos).setY(P.pos.y + 0.04), 0xb8a088, 3, { up: 0.4, speed: 0.7, life: 0.45, size: 0.3, g: 1 }); }; paws.on.placed = (t) => { X.hear(t.def.mass > 3 ? 'knock' : 'place', clamp(0.35 + t.def.mass / 20, 0, 0.8), { r: 1 }); settle(t); }; paws.on.thrown = (t) => { X.hear('cloth', 0.6, { r: 1.3 }); settle(t); }; paws.on.turned = () => X.hear('cloth', 0.3, { r: 1.1 });

  // ---- where she has put things is kept (apart from the game's own save), once they have come to rest
  let saveT = 0; const settle = (t) => { t.keep = true; saveT = 4; };
  function keep() { const o = {}; for (const k in all) for (const t of all[k]) if (t && !t.gone && !t.hang && !t.prop && (t.keep || t.wasHung || t.p1.distanceTo(t.home[0]) > 0.03 || t.q1.angleTo(t.home[1]) > 0.2)) { const p = toModel(t.p1, tv), q = tq.copy(IQ).multiply(t.q1); o[t.k + t.i + t.def.kind] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map((x) => +x.toFixed(4)); } X.save?.(JSON.stringify(o)); }

  // ---- what she can take hold of: near, before her, and not behind a wall. Through her own eyes: what she looks at
  const NP = V(), ND = V(), EP = V(), ED = V();
  // can her hand get to it from here: how near, before her, at what height, and not through a wall. Gives its score, the lowest is taken
  const nearBy = (t, p) => { const d = t.def, a = t.p1, h = a.y - p.y; if (d.bit || t.gone || h > 1.98 || h < -0.35) return 9; NP.set(p.x, clamp(p.y + 0.8, a.y + 0.02, a.y + d.h), p.z); return ph.dist(t, NP) - 0.2; };
  function may(t) {
    const d = t.def, p = ph.cat.pos, a = t.p1, h = a.y - p.y; if (d.bit || t.gone || Math.abs(a.x - p.x) > 1.35 + d.r || Math.abs(a.z - p.z) > 1.35 + d.r) return null; const gap = nearBy(t, p); if (gap > 0.82) return null;
    // from the floor to her belly she bends and squats; over a table she leans; up high only the arm is left
    const hk = d.hold?.hang, gy = hk && h + hk[1] < 1.7 ? hk[1] : d.hold?.y ?? 0, top = h + Math.max(Math.min(d.h * 0.5, 0.2), gy > 0.2 ? paws.gripY(t, gy) : 0), most = d.drag ? 0.62 : h < 0.55 ? 0.62 : top < 1.3 ? 0.64 : Math.sqrt(Math.max(0, 0.3 - Math.max(0, top - 1.46) ** 2)) - 0.2 + 0.25 * clamp((1.85 - top) / 0.5, 0, 1); if (gap > most) return null;
    const dx = a.x - p.x, dz = a.z - p.z, l = Math.hypot(dx, dz) || 1, f = (dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / l; if (f < 0.3) return null; ND.set(dx / l, 0, dz / l);
    if (h < 0.55 && !d.drag) { const go = l - Math.min(d.r, 0.2) - 0.36; if (go > 0.1) for (const y of [0.45, 0.95, 1.35]) if (ph.clear({ x: p.x, y: p.y + y, z: p.z }, ND, go + 0.24, 0.1) < go + 0.1) return null; }   // low things: she must be able to step up to it
    const from = (y, u) => { const e = a.y + d.h * u - p.y - y, L = Math.hypot(l, e); return ph.clear({ x: p.x, y: p.y + y, z: p.z }, tv3.set(dx / L, e / L, dz / L), L, 0.03) >= L - 0.12; };
    if (ph.clear({ x: p.x, y: p.y + 0.9, z: p.z }, ND, l, 0.04) < l - 0.05 && !from(1.25, 0.6) && !from(1.6, 0.8) && !from(1.9, 0.9)) return null;   // from her shoulder, from her eyes, or with the arm up and over the edge of a shelf
    if (h < 0.7 && !d.drag) { const go = l - Math.min(ph.extent(d, -ND.x, -ND.z, t.q1), 0.45) - 0.42; if (go > 0.12) { const g = ph.gap(p, p.y, Math.atan2(ND.x, ND.z), go); if (g.t !== t && g.d < go - 0.28) return null; } }   // a bench or a table keeps her from it: from here it is not offered
    return gap + (1 - f) * 0.9 + d.mass * 0.006 - h * 0.12 + (t.hang ? 0.1 : 0);
  }
  function find() {
    const p = ph.cat.pos, reachable = (t) => nearBy(t, p);
    let b = null, bs = 1e9; if (X.first()) { X.cam.getWorldDirection(ED); EP.copy(X.cam.position); const s = ph.sight(EP, ED, 2.6); const hit = s?.t && !s.t.fixed && !s.t.def.bit && reachable(s.t) < 0.8 ? s.t : null; if (hit && !hit.def.drag) b = hit; else { let bd = hit ? (EP.y + ED.y * s.d > hit.p1.y + hit.def.h - 0.05 ? 0.5 : 0.1) : 0.34; /* looking down on a table she wants what is on it; looking at its side, the table */ for (const t of ph.things) { if (t.def.bit || t.def.drag && hit || reachable(t) > 0.62) continue; NP.set(0, t.def.h / 2, 0).applyQuaternion(t.q1).add(t.p1).sub(EP); const l = NP.length(), a = NP.angleTo(ED); if (a < bd && l < 2.2) { const w = ph.sight(EP, ND.copy(NP).divideScalar(l), l); if (!w || w.t === t || w.d > l - 0.06) { bd = a; b = t; } } } b ||= hit; } }
    else for (const t of ph.things) { const s = may(t); if (s !== null && s < bs) { bs = s; b = t; } }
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

  // ---- „Подреди наново“: all of it back where it belongs and whole again. It touches only these things, never the game's own save
  function tidy() {
    paws.drop(); paws.heal(); quiet = 1.2; sore = 0; ph.stat.calm = 1.5; while (bits.length) gone(bits[0]); while (goos.length) dry(goos[0]); pale.visible = false; seen = null; const anew = new Set();
    for (const k in all) for (let i = 0; i < all[k].length; i++) { const t = all[k][i]; if (!t) continue; if (/candle/.test(t.def.kind) && t.lit < 1) { t.lit = 1; t.shown = false; } if (!t.gone && !t.keep && t.wasHung === !!t.hang && t.p1.distanceTo(t.home[0]) < 0.004 && t.q1.angleTo(t.home[1]) < 0.02) continue;
      whole(t); ph.remove(t); const n = all[k][i] = LAY[k](i, t.def); if (t.lit !== undefined) n.lit = 1; anew.add(n); draw(n); n.shown = true; }
    ties(anew); flush();
    // if something now stands where she does, she steps to the nearest free place
    const p = P.pos, FR = V(), free = (x, z) => { for (const t of ph.things) { if (Math.abs(t.p1.x - x) > 1.6 || Math.abs(t.p1.z - z) > 1.6) continue; for (const h of [0.25, 0.7, 1.15]) if (ph.dist(t, FR.set(x, p.y + h, z)) < 0.24) return false; } return true; };
    if (inRoom && !onStair && !free(p.x, p.z)) seek: for (let r = 0.1; r < 2; r += 0.1) for (let a = 0; a < 6.28; a += 0.4) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!free(x, z) || ph.clear({ x: p.x, y: p.y + 0.7, z: p.z }, ND.set(Math.sin(a), 0, Math.cos(a)), r + 0.25, 0.1) < r + 0.24) continue; const g = ph.ground(x, z, p.y); if (g !== null && Math.abs(g - p.y) < 0.1) { p.x = x; p.z = z; break seek; } }
    saveT = 0; keep(); X.hear('place', 0.7, { r: 1.2 }); X.burst(tv.copy(p).setY(p.y + 0.9), 0xffe08a, 18, { up: 1.4, speed: 1.6, life: 0.9, size: 0.4, g: 2 }); api.broken = 0; return anew.size;
  }

  // ---- what the game calls
  const she = { pos: P.pos, vel: P.vel, yaw: 0, here: false }, steer0 = { on: false }; let tick = 0, lastPose = -9, pierced = false, turnV = 0, inRoom = false, onStair = false, kk = 0, posed = false, airT = 0, fallV = 0;
  const api = { ph, paws, all, broken: 0, get live() { return inRoom; }, get busy() { return !!paws.job || !!paws.hurting; }, get full() { return !!ph.cat.held || paws.stuck; }, get stuck() { return paws.stuck || !!paws.hurting; }, find, may, ouch, keep, arms, get seen() { return seen; }, get goos() { return goos; }, bits, toWorld, toModel,
    speed: (v, mag = 1) => (inRoom && !onStair ? Math.min(v, 0.45 + clamp(mag, 0, 1) * (WALKV - 0.45)) : v),   // the whole stick is a brisk walk, a little of it a slow one
    // her wish (m/s) bent round what stands there; while she takes or puts a thing she minds only that
    steer(want, air, dt) {
      if (!inRoom || onStair) return; const J = paws.job, h = paws.hurting, sp = Math.hypot(want.x, want.z); if (h && paws.hurtT < (sp > 0.3 ? 1.25 : 9)) { want.x = want.z = 0; return; }
      if (J?.phase === 'reach') { const k = clamp(J.err === undefined ? 0 : J.err * 5, -1.1, 1.5); want.x = Math.sin(J.face) * k; want.z = Math.cos(J.face) * k; } else if (J?.phase === 'place' && !J.drag) { /* a spot farther off: she steps up to it, and back from one at her toes */ const x = J.to.x - P.pos.x, z = J.to.z - P.pos.z, l = Math.hypot(x, z) || 1, e = l - J.by, k = e > 0.03 ? clamp((e - 0.03) * 5, 0, 1.1) : e < -0.005 ? clamp(e * 6, -0.7, 0) : 0, n = Math.sign(k), g = Math.abs(k) > 0.03 ? Math.min(1, Math.max(0, ph.gap(P.pos, P.pos.y, Math.atan2(x * n, z * n), 0.35).d - 0.02) * 8 / Math.abs(k)) : 0; want.x = x / l * k * g; want.z = z / l * k * g; return; } else if (J && J.phase !== 'hold') want.x = want.z = 0;
      if (J?.phase === 'reach' && Math.hypot(want.x, want.z) < 0.02) return;
      if (J?.phase === 'reach' && !J.drag) { const s = Math.hypot(want.x, want.z), g = ph.gap(P.pos, P.pos.y, Math.atan2(want.x, want.z), 0.35); if (g.t === J.t || g.d > 0.06 || J.err < 0.36) { const k = Math.min(1, Math.max(0, g.d - 0.01) * 8 / s); want.x *= k; want.z *= k; return; } }   /* straight to what she takes, not round it */
      const r = ph.steer(want.x, want.z, P.pos, air); want.x = r.x; want.z = r.z;
    },
    // which way she faces, when her hands decide it. Gives back whether they did
    face(dt) { if (!inRoom) return false; const J = paws.job, C = ph.cat; let to = null, rate = 12; if (paws.hurting) return true; if (J?.phase === 'reach' || J?.phase === 'place') to = J.face; else if (J?.phase === 'throw') return true; else if (C.held?.drag) { const a = J.t.p1; to = Math.atan2(a.x - P.pos.x, a.z - P.pos.z); rate = 8; } if (to === null) return false; const d = angD(P.yaw, to); turnV += (d * rate - turnV) * Math.min(1, dt * 18); P.yaw += clamp(turnV, -rate, rate) * dt; return true; },
    // she turns with her weight, slower with full arms
    turnTo(d, dt) { if (d === null) { turnV *= Math.exp(-dt * 14); return turnV * dt; } const rate = ph.cat.held && ph.cat.held.t.def.mass > 2.5 ? 5 : 8; turnV += (d * rate - turnV) * Math.min(1, dt * 18); return clamp(turnV, -rate, rate) * dt; },
    push(p, vx, vz) { if (inRoom) ph.push(p, vx, vz); },
    ground(x, z, y) { return inRoom ? ph.ground(x, z, y) : null; },
    // the button: what it would do now
    target() { if (!inRoom || paws.hurting) return null; const H = ph.cat.held, J = paws.job; if (H) return { label: H.drag ? 'Пусни' : 'Остави', fn: api.grab }; if (J) return null; if (clock !== seenT) { seenT = clock; seen = find(); } return seen ? { label: (seen.def.drag ? 'Хвани: ' : 'Вземи: ') + seen.name, fn: api.grab } : null; },
    grab() { if (paws.hurting || paws.stuck) return; if (paws.job) { if (!paws.place()) X.ouch('Тук няма място'); return; } const t = find(); if (t) { paws.take(t); X.stop?.(); } },
    fling: () => { if (!ph.cat.held || ph.cat.held.drag) return false; paws.fling(); return true; }, canFling: () => !!ph.cat.held && !ph.cat.held.drag, canTurn: () => !!ph.cat.held && !ph.cat.held.drag && paws.turns(ph.cat.held.t), spin: () => paws.spin(), tidy,
    eye: makeEye(THREE, X.cam, (a, d, most, r) => ph.clear(a, d, most, r)),
    // after the camera stands where it will: what it must see through, where a thing would go, the stars
    after(dt) { const on = inRoom && !X.first(); if (!on && !pierced && !pale.visible && !star.visible) return; between(on, dt); pierced = on; shade(dt); stars(); },
    watch(dt, o) { api.eye.update(dt, { ...o, pos: P.pos, vx: P.vel.x, vz: P.vel.z, air: P.air, low: clamp(paws.st.bend.x, 0, 1), busy: !!paws.job, face: P.yaw, big: ph.cat.held && !paws.job?.drag && !paws.job?.one ? clamp((ph.cat.held.t.def.h - 0.7) / 0.35, 0, 1) : 0, work: !!paws.job && paws.job.phase !== 'hold', spot: paws.job && !paws.job.drag && (paws.job.phase === 'place' || paws.job.phase === 'reach' && Math.abs(paws.job.err ?? 9) < 0.5) ? paws.job.t.dp : null }); },
    get aim() { const J = paws.job; return inRoom && J && J.phase === 'reach' && !J.drag ? J.t.p1 : null; },   // what she bends for: her eyes go with her hand
    get dip() { return inRoom && X.first() ? clamp(paws.st.drop || 0, 0, 0.75) * 0.9 : 0; }, get lean() { return inRoom && X.first() ? clamp(paws.st.see.x || 0, 0, 0.62) : 0; }, drop: () => paws.drop(), gust: (p, r, x, z) => ph.gust(p, r, x, z), element: (e) => inRoom && ph.element(e),
    // after she has moved: her hands, then the things
    step(dt) {
      tick++;
      const r = GH.room(), h = ph.cat.held; inRoom = !!r && /guard|upper|stair|E1|D3/.test(r.id) && !P.ride && P.state === 'play'; onStair = inRoom && r.id === 'stair'; clock += dt; if (!inRoom && !ph.stat.awake && !h && !bits.length && !goos.length && she.here === false) return; quiet -= dt; sore -= dt; if (inRoom && !onStair && sore <= 0 && quiet <= 0 && !h && !paws.job && !paws.hurting && !P.air && !X.first() && tick % 3 === 0) { const e = edge(); if (e && e.id !== edgeWas && Math.random() < 0.3) ouch(e.top < 0.4 || Math.random() < 0.5 ? 'toe' : 'knee', e.side); edgeWas = e?.id || null; } if (!inRoom && paws.job && !GH.on(P.pos.x, P.pos.z, 0.5)) paws.drop();
      she.yaw = P.yaw; she.here = inRoom; paws.work(dt, P.yaw); kk = ph.step(dt, she);
      for (const t of ph.things) { if (!t.R) continue; if (t.awake || t.fresh || !t.shown || t.he || t.let) { inHands(t, dt); t.shown = !(t.awake || t.fresh); if (t.def.bit) { const q = tq.copy(IQ).multiply(t.dq); row(t.R, t.row, toModel(t.dp, tv), q, t.mid); } else { if (t.lit !== undefined) { const u = ph.upOf(t); if (u < 0.75 || t.v.length() > 3.2) t.lit = Math.max(0, t.lit - dt * 4); } draw(t); } } }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.age += dt; if (b.age > 14) gone(b); }
      for (let i = goos.length - 1; i >= 0; i--) { const g = goos[i]; g.t += dt; const u = clamp((g.t - g.wait) / 0.35, 0.01, 1); g.m.scale.setScalar(1 - (1 - u) ** 3 + 0.001); g.m.material.opacity = 0.85 * clamp(24 - g.t, 0, 1); g.m.material.color.copy(g.c).multiplyScalar(0.25 + 0.6 * HR.U.uDay.value); if (g.t > 24) dry(g); }
      // dragged or pushed over the boards it scrapes
      const dt0 = ph.cat.pushing?.t || (h?.drag ? h.t : null), v = dt0?.def.stands ? Math.hypot(ph.speedOf(dt0).x, ph.speedOf(dt0).z) : 0; X.scrape?.(v > 0.03 ? clamp(v * 0.35, 0, 0.5) * clamp(dt0.def.mass / 15, 0.35, 1) : 0, dt0?.def.mass > 12);
      // down from a hop: her knees give, the boards answer
      if (inRoom && P.air) { airT += dt; fallV = Math.max(fallV, -P.vel.y || 0); } else { if (airT > 0.12 && inRoom) { const f = clamp(fallV || 2, 1, 7); paws.st.squash.v += f * 0.45; X.hear('wood', clamp(f / 6, 0.2, 0.9), { r: 0.8 }); if (f > 3) { X.hear('thud', clamp(f / 9, 0.1, 0.6), { r: 1.1 }); X.burst(tv.copy(P.pos).setY(P.pos.y + 0.04), 0xb8a088, 6, { up: 0.4, speed: 0.8, life: 0.45, size: 0.35, g: 1 }); } } airT = fallV = 0; }
      if (ph.cat.aside || ph.cat.held) saveT = 4;
      if (saveT > 0 && (saveT -= dt) <= 0) { if (ph.stat.awake > 1 && !h) saveT = 1.5; else keep(); } flush();
    },
    restore() { if (posed) { paws.restore(); posed = false; } },
    // the mixer has moved her: her hands and feet among the things. eye: { p, q, pitch } through her own eyes
    pose(dt, eye) {
      const busy = !!paws.job || !!paws.hurting || paws.HND.l.k > 0.01 || paws.HND.r.k > 0.01, show = !!eye && busy; for (const a of arms) a.visible = show; if (!inRoom && !busy || P.swim || (eye && !busy)) return;   /* on a doorstep what she carries stays in her hands */ if (P.act && !(paws.job || paws.hurting)) return;
      if (tick !== lastPose + 1) paws.calm(); lastPose = tick; posed = true; paws.pose({ dt, pos: P.pos, yaw: P.yaw, vx: P.vel.x, vz: P.vel.z, air: P.air, pushing: ph.cat.pushing, drawn: (t) => ({ p: t.dp, q: t.dq }), put: (t, p, q) => { t.dp.copy(p); t.dq.copy(q); t.shown = false; draw(t); flush(); }, eye });
    } };
  const flush = () => { for (const R of dirty) R.tex.needsUpdate = true; dirty.clear(); };
  // the first picture: everything where it came to rest
  for (const k in all) { for (const t of all[k]) if (t) { if (/candle/.test(t.def.kind)) t.lit = 1; const o = t.R.h.objects[t.i]; toModel(shownAt(t, t.dp, t.dq, tv), tv); if (t.keep || t.hang || Math.hypot(tv.x - o.base[0], tv.y - o.base[1], tv.z - o.base[2]) > 0.002 || Math.abs(tq.copy(IQ).multiply(t.dq).multiply(t.turn).w) < 0.99999) { draw(t); } t.shown = true; } flush(); await rest(); }
  GH.loose?.(); return api;
}
