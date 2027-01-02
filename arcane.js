// Magic (v55). A spell is a row of one to nine runes, in order, repeats allowed. Every row is its own spell:
//  - the first rune gives the blow and the first skill their shape, the second rune the second skill, the last rune the big one and how it all ends
//  - every rune in the row adds what it does (burns, freezes, chains, pulls, repeats...), and a rune written twice does it harder
//  - the row itself is the seed for the numbers: how many, how wide, on what path, in what rhythm; so fire+ice is not ice+fire
// designSpell() is pure and gives the same spell for the same row, always. makeArcane() holds the looks.
import { alloyOf } from './alloys.js';
export const MAXR = 9;
export const EL = {   // look: colours in SK.LOOK; a: adjective (he, she, it, they), p: first half of a double word, g: "of the ..."
  fire: { look: 'fire', c: [0xffb03a, 0xff3d1f], a: ['огнен', 'огнена', 'огнено', 'огнени'], p: 'огнено', g: 'огъня', o: { burn: 3 }, d: 'пали' },
  water: { look: 'water', c: [0x9fe8ff, 0x1f86ff], a: ['воден', 'водна', 'водно', 'водни'], p: 'водно', g: 'водата', o: { slow: 2.5 }, d: 'забавя' },
  growth: { look: 'leaf', c: [0xd8ff8a, 0x35b34a], a: ['горски', 'горска', 'горско', 'горски'], p: 'горско', g: 'гората', o: { root: 0.9 }, d: 'приковава и те лекува' },
  earth: { look: 'earth', c: [0xf0c27a, 0x8a5a2c], a: ['каменен', 'каменна', 'каменно', 'каменни'], p: 'каменно', g: 'планината', o: { stun: 0.7 }, d: 'зашеметява' },
  wind: { look: 'air', c: [0xffffff, 0x8fdcff], a: ['вихрен', 'вихрена', 'вихрено', 'вихрени'], p: 'вихрено', g: 'вятъра', o: { push: 7, up: 4 }, d: 'отхвърля' },
  lightning: { look: 'volt', c: [0xfffbd0, 0xffc81f], a: ['гръмовен', 'гръмовна', 'гръмовно', 'гръмовни'], p: 'гръмовно', g: 'гръма', o: { stun: 0.35 }, d: 'прескача от враг на враг' },
  light: { look: 'holy', c: [0xffffff, 0xffd35a], a: ['светъл', 'светла', 'светло', 'светли'], p: 'светло', g: 'светлината', o: { blind: 1.8 }, d: 'заслепява' },
  space: { look: 'star', c: [0xc9b8ff, 0x4b34d6], a: ['звезден', 'звездна', 'звездно', 'звездни'], p: 'звездно', g: 'звездите', o: {}, d: 'всмуква' },
  ice: { look: 'ice', c: [0xffffff, 0x4fd6e8], a: ['леден', 'ледена', 'ледено', 'ледени'], p: 'ледено', g: 'леда', o: { freeze: 1.1, slow: 2 }, d: 'замразява и се пръска на парчета' },
  shadow: { look: 'dusk', c: [0xb56bff, 0x2a0d57], a: ['сенчест', 'сенчеста', 'сенчесто', 'сенчести'], p: 'сенчесто', g: 'сенките', o: { weak: 4, fear: 1 }, d: 'плаши и отслабва' },
  time: { look: 'clock', c: [0xffd0ea, 0xe23d96], a: ['вечен', 'вечна', 'вечно', 'вечни'], p: 'вечно', g: 'времето', o: { slow: 3, slowK: 0.25 }, d: 'се повтаря още веднъж' },
  summon: { look: 'spirit', c: [0xe2fffb, 0x2fc9dd], a: ['духовен', 'духовна', 'духовно', 'духовни'], p: 'духовно', g: 'духовете', o: {}, d: 'пуска светулки-пазачи' },
  beast: { look: 'claw', c: [0xffe6a0, 0xf0841f], a: ['див', 'дива', 'диво', 'диви'], p: 'диво', g: 'зверовете', o: { burn: 1.5 }, d: 'разкъсва' },
};
for (const k in EL) EL[k].c.el = k;   // v60: the colours know whose they are
// each shape: its word, the word's gender (index in a), a sign, what it does
export const FORM = {
  bolt: ['снаряд', 0, '☄️', 'летят към врага и избухват'], beam: ['лъч', 0, '🔆', 'лъч пробива всичко по пътя си'], whip: ['камшик', 0, '〰️', 'дълги камшици помитат пред теб'], wave: ['вълна', 1, '🌊', 'вълна помита напред'],
  chain: ['верига', 1, '⛓️', 'скача от враг на враг'], seek: ['рояк', 0, '✨', 'сам намира враговете'], blades: ['остриета', 3, '🌙', 'летящи остриета минават през всички'], line: ['шипове', 3, '🔺', 'земята се пука напред'],
  sickle: ['сърп', 0, '🪃', 'лети, сече и се връща при теб'], drill: ['свредел', 0, '🌀', 'преплетени кълба пробиват напред'],
  meteor: ['метеор', 0, '🌠', 'пада от небето'], nova: ['взрив', 0, '💥', 'кръгове избухват около теб'], serpent: ['дракон', 0, '🐉', 'дракон от енергия минава през всички'], rain: ['дъжд', 0, '🌧️', 'сипе се от небето върху врага'],
  vortex: ['водовъртеж', 0, '🕳️', 'засмуква всички и избухва'], domain: ['купол', 0, '🔮', 'твоята земя: всеки враг вътре страда'], prison: ['клетка', 1, '🕸️', 'затваря враговете и се срутва върху тях'], blade: ['меч', 0, '🗡️', 'исполински меч пада отгоре'],
  storm: ['буря', 1, '⛈️', 'удря враг след враг от небето'], lances: ['копия', 3, '🔱', 'строяват се зад теб и летят едно по едно'], legion: ['глутница', 1, '🐺', 'духовни вълци се бият до теб'],
  dash: ['устрем', 0, '💨', 'минаваш през враговете, нищо не те докосва'], slam: ['скок', 0, '⤵️', 'скачаш и удряш земята'], blink: ['стъпка', 1, '🌌', 'изчезваш и се появяваш с взрив'], shield: ['щит', 0, '🛡️', 'поема 3 удара и отблъсква'],
  mirror: ['огледало', 2, '🪞', 'връща удара на този, който те удари'], aura: ['аура', 1, '🔥', 'около теб гори твоята магия'], wall: ['стена', 1, '🧱', 'стена спира враговете'], veil: ['воал', 0, '👻', 'ставаш невидима, следващият удар е много силен'],
};
const POOL = {   // which shapes a rune likes: [first skill], [second skill], [the big one]
  fire: [['bolt', 'line', 'beam'], ['dash', 'aura'], ['meteor', 'nova', 'serpent']], water: [['wave', 'whip', 'drill'], ['shield', 'dash'], ['serpent', 'rain', 'vortex']],
  growth: [['line', 'whip', 'seek'], ['aura', 'shield'], ['domain', 'prison', 'serpent']], earth: [['line', 'bolt', 'wave'], ['wall', 'slam'], ['meteor', 'prison', 'blade']],
  wind: [['blades', 'sickle', 'drill'], ['dash', 'slam'], ['vortex', 'storm', 'nova']], lightning: [['chain', 'beam', 'seek'], ['blink', 'aura'], ['storm', 'rain', 'lances']],
  light: [['beam', 'seek', 'sickle'], ['mirror', 'shield'], ['lances', 'blade', 'domain']], space: [['seek', 'drill', 'bolt'], ['blink', 'mirror'], ['vortex', 'meteor', 'domain']],
  ice: [['bolt', 'blades', 'line'], ['wall', 'shield'], ['prison', 'rain', 'nova']], shadow: [['whip', 'seek', 'blades'], ['veil', 'blink'], ['serpent', 'domain', 'vortex']],
  time: [['sickle', 'beam', 'chain'], ['mirror', 'blink'], ['domain', 'lances', 'nova']], summon: [['seek', 'sickle', 'whip'], ['shield', 'aura'], ['legion', 'serpent', 'storm']],
  beast: [['blades', 'whip', 'sickle'], ['slam', 'dash'], ['serpent', 'legion', 'blade']],
};
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
const RANK = [null, null, null, null, null, ['велик', 'велика', 'велико', 'велики'], ['велик', 'велика', 'велико', 'велики'], ['забранен', 'забранена', 'забранено', 'забранени'], ['забранен', 'забранена', 'забранено', 'забранени'], ['забранен', 'забранена', 'забранено', 'забранени']];
const cap = (s) => s[0].toUpperCase() + s.slice(1), list = (L) => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' и ' + L[L.length - 1];
export const cleanRow = (r) => (Array.isArray(r) ? r : []).filter((x) => typeof x === 'string' && Object.hasOwn(EL, x)).slice(0, MAXR);
export const countSpells = (k, n = MAXR) => { let s = 0; for (let i = 1; i <= n; i++) s += k ** i; return s; };
const WITH = { fire: 'огън', water: 'вода', growth: 'цветя', earth: 'камъни', wind: 'вятър', lightning: 'искри', light: 'светлина', space: 'звезди', ice: 'скреж', shadow: 'сенки', time: 'пясък', summon: 'духове', beast: 'нокти' };
const CACHE = new Map();
export function designSpell(row) {
  const runes = cleanRow(row), key = runes.join('+'); if (!runes.length) return null; if (CACHE.has(key)) return CACHE.get(key);
  const n = runes.length, first = runes[0], last = runes[n - 1], second = runes[1] || first, cnt = {}; for (const r of runes) cnt[r] = (cnt[r] || 0) + 1;
  const uniq = [...new Set(runes)], has = (r) => cnt[r] | 0, seed = hash(key);
  const o = {};   // everything the runes do to an enemy, stronger when written again
  for (const r of uniq) for (const [k, v] of Object.entries(EL[r].o)) { if (k === 'slowK') o.slowK = v; else o[k] = Math.min(k === 'push' ? 13 : 6, Math.max(o[k] || 0, 0) + v * (0.7 + 0.3 * cnt[r])); }
  if (o.burn) o.burnEl = has('beast') && !has('fire') ? 'beast' : 'fire';
  // the colours: the first rune paints the heart, the last one the edge, the others shine through in turn
  const pal = uniq.map((r) => EL[r].c), cols = [EL[first].c[0], n > 1 ? EL[last].c[1] : EL[first].c[1]];
  // two different ends become one material (alloys.js); the same element at both ends: the next one in the row joins it
  const mate = last !== first ? last : uniq.find((r) => r !== first) || null, mix = alloyOf(first, mate); cols.el = first; cols.el2 = mate || first; cols.mid = uniq.filter((r) => r !== first && r !== mate);
  const total = 1 + 0.07 * (n - 1) + 0.04 * (n - uniq.length);
  const S = {};
  for (const [i, slot] of ['q', 'w', 'e'].entries()) {
    const h = hash(slot + '|' + key), R = (k) => ((Math.imul(h ^ (k * 2654435761), 1597334677) >>> 0) % 10007) / 10007, lead = slot === 'q' ? first : slot === 'w' ? second : last, pool = POOL[lead][i], form = pool[h % pool.length];
    S[slot] = { form, h, n: 1 + Math.floor(R(1) * 3) + (n > 3 ? 1 : 0) + (n > 6 ? 1 : 0), spread: 0.1 + R(2) * 0.24, path: ['straight', 'helix', 'weave', 'arc'][has('wind') && R(3) < 0.6 ? 1 : Math.floor(R(3) * 4)], beat: ['all', 'row', 'pairs'][Math.floor(R(4) * 3)], size: (0.85 + R(5) * 0.45) * (has('earth') ? 1.25 : 1) * (1 + 0.03 * n), turn: R(6) < 0.5 ? -1 : 1, speed: 0.85 + R(7) * 0.4, amp: 0.35 + R(8) * 0.75 };
  }
  // the name: rank by length, a double adjective from the first and last rune, the shape, and the rest of the runes as "of the ..."
  const nm = (form) => { const [w, g] = FORM[form], rest = cols.mid, rk = RANK[n], R = rk ? rk[g] + ' ' : '';
    if (!mix) return cap(`${R}${EL[first].a[g]} ${w}`);
    return cap(`${R}${w} от ${mix.n}${rest.length ? (/^[сз]/.test(WITH[rest[0]]) ? ' със ' : ' с ') + list(rest.map((r) => WITH[r])) : ''}`); };   // "вълна от лава", "меч от обсидиан със звезди"
  const does = list(uniq.map((r) => EL[r].d));
  for (const s of ['q', 'w', 'e']) { const f = FORM[S[s].form]; S[s].name = nm(S[s].form); S[s].icon = f[2]; S[s].d = `${f[3]}; ${does}`; }
  const sp = { key, runes, n, first, second, last, uniq, cnt, has, seed, o, pal, cols, power: total, level: n < 2 ? 1 : n < 3 ? 2 : n < 5 ? 3 : n < 7 ? 4 : 5, title: S.e.name, does, ...S };
  if (CACHE.size > 400) CACHE.delete(CACHE.keys().next().value); CACHE.set(key, sp); return sp;
}

// ---------------- the looks ----------------
export function makeArcane(A) {   // A: THREE, scene, camera(), addFx, tmpGeo, canvasTex, glyph(rune) -> points, groundY, glowTex
  const { THREE, scene, addFx, tmpGeo, canvasTex, glyph, groundY, glowTex } = A, V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z);
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const TIME = { value: 0 }, raw = (hex) => { const c = new THREE.Color(); c.setHex(hex, THREE.LinearSRGBColorSpace); return c; };
  // one shader for all energy: stepped noise between two colours, like a drawn flame; the paint both covers (so it reads on bright grass) and glows
  const VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
void main(){ vUv = uv; vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`;
  const FS = `precision highp float; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uT; uniform float uF; uniform float uK; uniform float uS; varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vP;
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, w), x1 = mod(i.x + 1.0, w); return mix(mix(h2(vec2(x0, i.y)), h2(vec2(x1, i.y)), f.x), mix(h2(vec2(x0, i.y + 1.0)), h2(vec2(x1, i.y + 1.0)), f.x), f.y); }
float fb(vec2 p, float w){ return ns(p, w) * 0.6 + ns(p * 2.0 + 7.0, w * 2.0) * 0.4; }
void main(){ float t = uT; vec3 col = uB; float a = 0.0, g = 0.0; float fr = 1.0 - abs(dot(normalize(vN), normalize(vE)));
#if MODE == 0
  float n = fb(vec2(vUv.x * 6.0, vUv.y * 3.0 - t * 2.4 + uS), 6.0) + (0.62 - vUv.y) * 0.75; float k = n - (1.0 - uF) * 1.1; a = step(0.42, k); col = k > 0.86 ? vec3(1.0) : k > 0.64 ? uA : k > 0.5 ? mix(uA, uB, 0.55) : uB; g = a * 0.25;
#elif MODE == 1
  float b = fb(vec2(vUv.x * 10.0 + t * 0.25, vUv.y * 5.0 - t * 0.5), 10.0); float rim = pow(fr, 2.2), base = smoothstep(0.24, 0.0, vP.y) * step(-0.01, vP.y); float k = rim + base * 0.8 + step(0.62, b) * 0.22 * (0.4 + fr); k = floor(k * 5.0) / 5.0; col = mix(uB, uA, smoothstep(0.3, 0.9, k)); if (k > 0.95) col = vec3(1.0); a = clamp(k * 0.75 + 0.05, 0.0, 0.9) * uF; g = a * 0.45;
#elif MODE == 2
  float n = fb(vec2(vUv.x * 6.0, vUv.y * uK - t * 5.0 + uS), 6.0); float c = 1.0 - fr; float k = c * 0.9 + n * 0.5; k *= smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.9, vUv.y); k -= (1.0 - uF) * 1.3; a = smoothstep(0.35, 0.42, k); col = k > 1.0 ? vec3(1.0) : k > 0.72 ? uA : uB; g = a * 0.4;
#elif MODE == 3
  float y = abs(vUv.y - 0.5) * 2.0; float n = fb(vec2(vUv.x * uK - t * 2.5 + uS, vUv.y * 2.0), 64.0); float k = 1.0 - y - (1.0 - vUv.x) * 0.0 - n * 0.55 * y - (1.0 - uF); k *= smoothstep(0.0, 0.12, 1.0 - vUv.x); a = smoothstep(0.12, 0.2, k); col = k > 0.72 ? vec3(1.0) : k > 0.42 ? uA : uB; g = a * 0.35;
#elif MODE == 4
  vec2 q = vUv * 2.0 - 1.0; float r = length(q), an = atan(q.y, q.x) / 6.28318; float n = fb(vec2(an * 6.0 + log(r + 0.05) * 3.0 * uS + t * 0.9, r * 3.0 + t * 0.7), 6.0); float ring = smoothstep(0.30, 0.42, r) * smoothstep(1.0, 0.62, r); float k = ring * (0.45 + n * 0.9); float hole = smoothstep(0.46, 0.36, r); col = k > 0.82 ? vec3(1.0) : k > 0.58 ? uA : uB; a = max(hole * 0.96, step(0.34, k)); col = mix(col, uC, hole); g = (1.0 - hole) * step(0.34, k) * 0.4; a *= uF; g *= uF;
#else
  vec3 fN = normalize(cross(dFdx(vE), dFdy(vE))); float l = 0.5 + 0.5 * dot(normalize(vN), normalize(vec3(0.35, 0.8, 0.45))); float k = floor((l + fr * 0.5) * 4.0) / 4.0; col = mix(uB, uA, clamp(k, 0.0, 1.0)); if (fr > 0.72) col = mix(col, vec3(1.0), 0.75); float n = fb(vP.xy * 5.0 + uS, 64.0); a = step(1.0 - uF, n + 0.001) * 0.94; if (uF < 0.999 && a > 0.0 && n - (1.0 - uF) < 0.08) col = vec3(1.0); g = fr * 0.35 * a;
#endif
  if (a + g < 0.01) discard; gl_FragColor = vec4(col * a + col * g, a); }`;
  const base = {}; const keep = [];
  function mat(mode, c1, c2, o = {}) {
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, defines: { MODE: mode }, transparent: true, depthWrite: false, side: o.side ?? THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uA: { value: raw(c1) }, uB: { value: raw(c2) }, uC: { value: raw(o.c3 ?? 0x07041a) }, uT: TIME, uF: { value: o.f ?? 1 }, uK: { value: o.k ?? 4 }, uS: { value: o.s ?? Math.random() * 20 } } });
    m.userData.temp = true; return m;
  }
  const mesh = (g, m, ro = 4) => { const q = new THREE.Mesh(g, m); q.renderOrder = ro; q.frustumCulled = false; return q; };
  // shared shapes, never disposed
  const G = { ball: new THREE.SphereGeometry(1, 20, 14), shell: new THREE.SphereGeometry(1, 20, 16), dome: new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), tube: new THREE.CylinderGeometry(1, 1, 1, 14, 6, true).translate(0, 0.5, 0), cone: new THREE.CylinderGeometry(0.55, 1, 1, 18, 6, true).translate(0, 0.5, 0), quad: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    shard: new THREE.OctahedronGeometry(1, 0).scale(0.28, 1, 0.28), rock: new THREE.IcosahedronGeometry(1, 0), moon: (() => { const s = new THREE.Shape(); s.absarc(0, 0, 1, -0.35, Math.PI + 0.35, false); s.absarc(0, -0.42, 1.06, Math.PI + 0.02, -0.02, true); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -0.03).rotateX(Math.PI / 2); })(),
    sword: (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.17, 0.35); s.lineTo(0.15, 2.5); s.lineTo(0.52, 2.62); s.lineTo(0.5, 2.8); s.lineTo(0.08, 2.76); s.lineTo(0.08, 3.4); s.lineTo(0, 3.58); s.lineTo(-0.08, 3.4); s.lineTo(-0.08, 2.76); s.lineTo(-0.5, 2.8); s.lineTo(-0.52, 2.62); s.lineTo(-0.15, 2.5); s.lineTo(-0.17, 0.35); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 1 }).translate(0, 0, -0.02); })(), ring: new THREE.TorusGeometry(1, 0.045, 6, 48).rotateX(Math.PI / 2) };
  for (const g of [G.shard, G.rock]) g.computeVertexNormals();
  const dragonG = (() => {   // a horned head, snout along +z, built from a few plates
    const P = [], put = (g) => { const q = g.index ? g.toNonIndexed() : g; P.push(q.attributes.position.array); };
    put(new THREE.ConeGeometry(0.34, 1.05, 5).rotateX(Math.PI / 2).translate(0, 0.06, 0.45)); put(new THREE.ConeGeometry(0.24, 0.8, 4).rotateX(Math.PI / 2 + 0.28).translate(0, -0.2, 0.3)); put(new THREE.IcosahedronGeometry(0.36, 0).translate(0, 0.08, -0.1));
    for (const s of [-1, 1]) { put(new THREE.ConeGeometry(0.075, 0.95, 4).rotateX(-1.95).rotateY(s * 0.3).translate(s * 0.24, 0.42, -0.48)); put(new THREE.ConeGeometry(0.06, 0.5, 4).rotateX(-1.8).rotateY(s * 0.7).translate(s * 0.36, 0.12, -0.34)); }
    let n = 0; for (const a of P) n += a.length; const f = new Float32Array(n); let k = 0; for (const a of P) { f.set(a, k); k += a.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n / 3 * 2), 2)); g.computeVertexNormals(); return g; })();
  // keep every shader built for good: a first cast must not stutter
  function warm(renderer, cam) { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { base[i] = mat(i, 0xffffff, 0xffffff); base[i].userData.temp = false; const m = new THREE.Mesh(G.quad, base[i]); m.position.set(0, -50, 0); m.frustumCulled = false; m.scale.setScalar(0.001); g.add(m); } keep.push(g); scene.add(g); try { renderer.compile(g, cam, scene); } catch { /* compiled on first use then */ } g.visible = false; }

  // ---- ribbons: a strip through moving points that always faces her eyes ----
  const RB = [], _t = V(), _c = V(), _q = V();
  function strip(n, m) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 6), u = new Float32Array(n * 4), id = []; for (let i = 0; i < n; i++) { u.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); if (i < n - 1) { const k = i * 2; id.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6).fill(0.57), 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(id); const q = mesh(tmpGeo(g), m, 5); q.userData.n = n; return q; }
  function lay(q, pts, w) {   // w: width or width along the strip (0..1, head to tail)
    const n = q.userData.n, a = q.geometry.attributes.position.array, eye = A.camera().position;
    for (let i = 0; i < n; i++) { const f = i / (n - 1) * (pts.length - 1), k = Math.min(pts.length - 1, Math.floor(f)), r = f - k, p = pts[k], b = pts[Math.min(pts.length - 1, k + 1)]; const x = p.x + (b.x - p.x) * r, y = p.y + (b.y - p.y) * r, z = p.z + (b.z - p.z) * r, s = pts[Math.max(0, k - (r < 0.01 ? 1 : 0))], e = pts[Math.min(pts.length - 1, k + 1)];
      _t.set(e.x - s.x, e.y - s.y, e.z - s.z); _c.set(eye.x - x, eye.y - y, eye.z - z); _q.crossVectors(_t, _c); if (_q.lengthSq() < 1e-9) _q.set(1, 0, 0); const ww = (typeof w === 'function' ? w(i / (n - 1)) : w) * 0.5; _q.normalize().multiplyScalar(ww); a.set([x + _q.x, y + _q.y, z + _q.z, x - _q.x, y - _q.y, z - _q.z], i * 6); }
    q.geometry.attributes.position.needsUpdate = true;
  }
  function trail(obj, c1, c2, w = 0.3, len = 12) {   // follows an object and fades when the object is gone
    const n = Math.max(12, len >> 1), m = mat(3, c1, c2, { k: Math.max(3, len / 5) }), q = strip(n, m); scene.add(q); const pts = Array.from({ length: len }, () => obj.position.clone()); RB.push({ q, m, obj, pts, w, t: 0, dead: 0 }); if (RB.length > 60) killR(0); return q;
  }
  function killR(i) { const r = RB[i]; scene.remove(r.q); r.q.geometry.dispose(); r.m.dispose(); RB.splice(i, 1); }
  let acc = 0;
  function tick(dt) {
    TIME.value = (TIME.value + dt) % 1000; acc += dt; const step = acc >= 1 / 62; if (step) acc = 0;
    for (let i = RB.length - 1; i >= 0; i--) { const r = RB[i]; if (!r.obj.parent) r.dead += dt; if (r.dead > 0.22) { killR(i); continue; }
      if (step) { if (r.dead) { r.pts.pop(); r.pts.push(r.pts[r.pts.length - 1]); } else { r.pts.pop(); r.pts.unshift(r.obj.position.clone()); } } r.m.uniforms.uF.value = 1 - r.dead / 0.22; lay(r.q, r.pts, (u) => r.w * (1 - u * 0.85)); }
  }

  // ---- the rune circle: drawn for this very spell, its runes stand around it ----
  const SG = new Map();
  function sigilTex(runes) {
    const key = runes.join('+'); if (SG.has(key)) { const t = SG.get(key); SG.delete(key); SG.set(key, t); return t; }
    const n = runes.length, lv = n < 2 ? 1 : n < 3 ? 2 : n < 5 ? 3 : n < 7 ? 4 : 5, sd = hash(key);
    const draw = (inner) => canvasTex(512, 512, (x, S) => {
      x.translate(S / 2, S / 2); x.strokeStyle = x.fillStyle = '#fff'; x.lineJoin = x.lineCap = 'round'; x.shadowColor = '#fff'; x.shadowBlur = 9;
      const ring = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 6.2832); x.stroke(); }, poly = (r, k, st, a0, w) => { x.lineWidth = w; const g = (a, b) => b ? g(b, a % b) : a, loops = g(k, st); for (let L = 0; L < loops; L++) { x.beginPath(); for (let i = 0; i <= k / loops; i++) { const a = a0 + (L + i * st) / k * 6.2832; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } x.stroke(); } };
      const glyphAt = (r, a, s, rune, w) => { const p = glyph(rune); if (!p) return; x.save(); x.rotate(a); x.translate(0, -r); x.lineWidth = w; x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q[0] * s, q[1] * s)); x.stroke(); x.restore(); };
      if (!inner) {
        ring(246, 5); ring(236, 1.5); ring(190, 3); const ticks = 24 + (sd % 5) * 12; for (let i = 0; i < ticks; i++) { x.save(); x.rotate(i / ticks * 6.2832); x.fillRect(-1.2, -235, 2.4, i % 4 ? 5 : 11); x.restore(); }
        const m = Math.max(n * Math.ceil(6 / n), 6); for (let i = 0; i < m; i++) glyphAt(213, i / m * 6.2832, m > 10 ? 11 : 15, runes[i % n], 3.4);
      } else {
        const k = Math.max(3, Math.min(12, n + 3 + sd % 3)), st = Math.max(1, Math.min(Math.floor((k - 1) / 2), 1 + (sd >> 3) % 4)); ring(184, 2.5); poly(182, k, st, -Math.PI / 2, 3.4); if (lv > 1) ring(122, 3); if (lv > 2) poly(120, k, Math.max(1, st - 1), Math.PI / k, 2.4);
        if (lv > 3) for (let i = 0; i < k; i++) { const a = i / k * 6.2832 - Math.PI / 2; x.lineWidth = 2.6; x.beginPath(); x.arc(Math.cos(a) * 152, Math.sin(a) * 152, 17, 0, 6.2832); x.stroke(); x.save(); x.translate(Math.cos(a) * 152, Math.sin(a) * 152); x.lineWidth = 2; const p = glyph(runes[i % n]); if (p) { x.beginPath(); p.forEach((q, j) => x[j ? 'lineTo' : 'moveTo'](q[0] * 9, q[1] * 9)); x.stroke(); } x.restore(); }
        if (lv > 4) { x.lineWidth = 2; for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832; x.beginPath(); x.moveTo(Math.cos(a) * 124, Math.sin(a) * 124); x.lineTo(Math.cos(a) * (i % 2 ? 132 : 138), Math.sin(a) * (i % 2 ? 132 : 138)); x.stroke(); } }
        ring(70, 2.4); glyphAt(0, 0, 40, runes[0], 6);
      }
    });
    const t = { out: draw(false), inn: draw(true) }; SG.set(key, t); if (SG.size > 8) { const k = SG.keys().next().value, o = SG.get(k); if (!o.use) { o.out.dispose(); o.inn.dispose(); SG.delete(k); } } return t;
  }
  function sigil(p, runes, c, r = 2.4, life = 1.1, o = {}) {   // flat on the ground, or standing in front of her (o.yaw)
    const T = sigilTex(runes); T.use = (T.use || 0) + 1; const g = new THREE.Group(), b = (map, col, add, y) => { const m = new THREE.MeshBasicMaterial({ map, color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }); const q = new THREE.Mesh(G.quad, m); q.position.y = y; q.renderOrder = 3; g.add(q); return q; };
    const d1 = b(T.out, c[1], 0, 0), d2 = b(T.inn, c[1], 0, 0.004), a1 = b(T.out, c[0], 1, 0.01), a2 = b(T.inn, c[0], 1, 0.014), all = [d1, d2, a1, a2];
    if (o.yaw !== undefined) { g.position.copy(p); g.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(g); g.position.set(0, 0, 0); h.position.copy(p); h.rotation.y = o.yaw; g.userData.h = h; } else g.position.set(p.x, groundY(p.x, p.z) + 0.42, p.z);
    const top = g.userData.h || g;
    return addFx(top, life, (ob, u, dt) => { const s = r * (u < 0.16 ? smooth(u / 0.16) * 1.08 : 1.08 - 0.08 * Math.min(1, (u - 0.16) / 0.1) + (u > 0.8 ? (u - 0.8) * 0.5 : 0)); g.scale.set(s, 1, s); d1.rotation.y = a1.rotation.y += dt * 1.1; d2.rotation.y = a2.rotation.y -= dt * 1.9; const k = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1; for (const q of all) q.material.opacity = k * (q === d1 || q === d2 ? 0.85 : 0.9); if (o.follow && g === ob) { const f = o.follow(); g.position.set(f.x, groundY(f.x, f.z) + 0.42, f.z); } if (u >= 1 && !ob.userData.off) { ob.userData.off = 1; T.use--; for (const q of all) q.material.dispose(); } }, o.delay || 0);
  }

  // ---- bodies of energy ----
  const glow = (c, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.material.userData.temp = true; m.scale.setScalar(s); return m; };
  function orb(c, s = 0.3) { const g = new THREE.Group(), a = mesh(G.shell, mat(0, c[0], c[1])), k = new THREE.Mesh(G.ball, new THREE.MeshBasicMaterial({ color: 0xffffff })); k.material.userData.temp = true; a.scale.set(s * 1.25, s * 1.25, s * 1.9); a.geometry = G.shell; a.rotation.x = -Math.PI / 2; a.scale.set(s * 1.2, s * 2.1, s * 1.2); a.position.z = -s * 0.7; k.scale.setScalar(s * 0.62); g.add(a, k, glow(c[1], s * 4.6)); g.userData.face = true; return g; }
  function shard(c, s = 0.4, kind = 'shard') { const g = new THREE.Group(), a = mesh(G[kind], mat(5, c[0], c[1])); a.scale.setScalar(s); if (kind === 'shard') a.rotation.x = Math.PI / 2; g.add(a, glow(c[1], s * 2.6)); g.userData.face = true; return g; }
  const moon = (c, s = 0.6) => { const g = new THREE.Group(), a = mesh(G.moon, mat(5, c[0], c[1])); a.scale.setScalar(s); g.add(a, glow(c[1], s * 2)); g.userData.face = true; return g; };
  function meteor(c, s = 1) { const g = new THREE.Group(), r = mesh(G.rock, mat(5, c[0], c[1])), f = mesh(G.shell, mat(0, c[0], c[1])); r.scale.setScalar(s * 0.75); f.rotation.x = -Math.PI / 2; f.scale.set(s * 1.15, s * 2.6, s * 1.15); f.position.z = -s * 1.3; g.add(r, f, glow(c[1], s * 6)); g.userData.face = true; return g; }
  function dome(p, c, r, life, o = {}) { const g = new THREE.Group(), d = mesh(o.ball ? G.ball : G.dome, mat(1, c[0], c[1]), 6); g.add(d); g.position.set(p.x, o.y ?? groundY(p.x, p.z), p.z); return addFx(g, life, (ob, u) => { const k = r * (u < 0.12 ? smooth(u / 0.12) * 1.06 : 1.06 - 0.06 * Math.min(1, (u - 0.12) / 0.08)); ob.scale.set(k, k * (o.flat ?? 0.8), k); d.material.uniforms.uF.value = u > 0.85 ? (1 - u) / 0.15 : 1; if (o.follow) { const f = o.follow(); ob.position.set(f.x, f.y + (o.dy || 0), f.z); } }, o.delay || 0); }
  function beam(a, b, c, w = 0.4, life = 0.5, delay = 0) { const L = a.distanceTo(b), m = mat(2, c[0], c[1], { k: Math.max(2, L * 0.6) }), q = mesh(G.tube, m, 5), g = new THREE.Group(); q.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.position.copy(a); const e = glow(c[1], w * 7), e2 = glow(c[1], w * 9); e2.position.copy(b).sub(a); g.add(q, e, e2); return addFx(g, life, (ob, u) => { const k = w * (u < 0.12 ? u / 0.12 : u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1 + 0.12 * Math.sin(u * 60)); q.scale.set(Math.max(0.001, k), L * Math.min(1, u * 9 + 0.1), Math.max(0.001, k)); m.uniforms.uF.value = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1; e.material.opacity = e2.material.opacity = u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1; }, delay); }
  function plume(p, c, h = 3, r = 0.8, life = 0.7, delay = 0) { const m = mat(0, c[0], c[1]), q = mesh(G.cone, m, 5); q.position.set(p.x, groundY(p.x, p.z) - 0.05, p.z); return addFx(q, life, (ob, u) => { const k = smooth(Math.min(1, u * 5)); ob.scale.set(r * (0.7 + 0.5 * u), h * k, r * (0.7 + 0.5 * u)); m.uniforms.uF.value = 1 - smooth((u - 0.35) / 0.65); }, delay); }
  function whip(from, yaw, len, side, c, w = 0.3, life = 0.45) {   // thrown from the shoulder: the bend runs out to the tip and cracks
    const m = mat(3, c[0], c[1], { k: 5 }), q = strip(22, m), f = V(Math.sin(yaw), 0, Math.cos(yaw)), s = V(f.z, 0, -f.x), pts = Array.from({ length: 22 }, () => V());
    return addFx(q, life, (ob, u) => { const o = from(), k = smooth(Math.min(1, u * 1.7)), sw = (1 - 2 * smooth(Math.min(1, u * 1.35))) * side; pts.forEach((p, i) => { const v = i / 21, a = sw * 1.25 * (1 - 0.15 * v) + Math.sin(v * 5 - u * 13) * 0.22 * (1 - u) * side, L = len * v * (0.25 + 0.75 * k); p.copy(o).addScaledVector(f, Math.cos(a) * L).addScaledVector(s, Math.sin(a) * L); p.y += Math.sin(v * Math.PI) * 0.5 * (1 - k) - v * 0.35; }); lay(q, pts, (v) => w * (1.15 - v * 0.8)); m.uniforms.uF.value = u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1; });
  }
  function wave(c, r = 2.2, h = 1.5) { const g = new THREE.Group(), geo = tmpGeo(new THREE.CylinderGeometry(r, r * 1.12, h, 24, 5, true, -0.8, 1.6).translate(0, h / 2, -r)), a = mesh(geo, mat(0, c[0], c[1])), b = mesh(geo, mat(0, 0xffffff, c[0])); b.scale.set(0.94, 0.62, 0.94); g.add(a, b); g.userData.temp = true; return g; }
  function vortex(p, c, r = 3, life = 2.5, turn = 1) {
    const g = new THREE.Group(), d = mesh(G.quad, mat(4, c[0], c[1], { s: turn }), 3), up = mesh(G.cone, mat(0, c[0], c[1])), rocks = []; g.position.set(p.x, groundY(p.x, p.z) + 0.5, p.z); g.add(d, up);   // over the grass, not in it
    for (let i = 0; i < 7; i++) { const k = mesh(i % 2 ? G.rock : G.shard, mat(5, c[0], c[1])); k.userData = { a: i * 0.9, r: 0.5 + (i % 3) * 0.24, y: 0.4 + (i * 0.37) % 1.5, s: 0.09 + (i % 3) * 0.05 }; rocks.push(k); g.add(k); }
    return addFx(g, life, (ob, u, dt) => { const k = r * (u < 0.1 ? smooth(u / 0.1) : u > 0.9 ? 1 - smooth((u - 0.9) / 0.1) : 1); d.scale.set(k, 1, k); up.scale.set(k * 0.42, 1.8 * k / r + 0.01, k * 0.42); up.material.uniforms.uF.value = 0.62; for (const q of rocks) { const e = q.userData; e.a += dt * turn * (3.2 / e.r); const rr = k * e.r * (1 - u * 0.35); q.position.set(Math.cos(e.a) * rr, e.y + Math.sin(e.a * 2) * 0.15, Math.sin(e.a) * rr); q.rotation.x += dt * 4; q.scale.setScalar(e.s * r * 0.5 * k / r + 0.001); } });
  }
  function erupt(p, c, n = 5, r = 1, life = 1.3, h = 1.5, delay = 0) {   // crystal teeth break out of the ground
    const g = new THREE.Group(), m = mat(5, c[0], c[1]); g.position.set(p.x, groundY(p.x, p.z) - 0.1, p.z); for (let i = 0; i < n; i++) { const a = i * 2.4 + Math.random(), rr = i ? r * (0.45 + Math.random() * 0.55) : 0, q = mesh(G.shard, m); q.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); q.rotation.set(Math.sin(a) * 0.4 * (i ? 1 : 0), a, -Math.cos(a) * 0.4 * (i ? 1 : 0)); q.userData.h = h * (i ? 0.45 + Math.random() * 0.45 : 1); q.userData.d = i * 0.012; g.add(q); }
    return addFx(g, life, (ob, u) => { for (const q of ob.children) { const v = clamp((u - q.userData.d) * life / 0.12, 0, 1), e = v < 1 ? v * (1 + 0.5 * Math.sin(v * Math.PI)) : 1, s = q.userData.h; q.scale.set(s * 0.9, Math.max(0.001, s * e), s * 0.9); } m.uniforms.uF.value = u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1; }, delay);
  }
  function sword(p, c, yaw, s = 2, fall = 0.28, life = 1.3) { const m = mat(5, c[0], c[1]), q = mesh(G.sword, m), g = new THREE.Group(), y = groundY(p.x, p.z); g.add(q, glow(c[1], s * 2.4)); g.children[1].position.y = s * 1.2; g.position.set(p.x, y, p.z); g.rotation.y = yaw; return addFx(g, life, (ob, u) => { const t = u * life, k = Math.min(1, t / fall); q.scale.setScalar(s * Math.min(1, 0.4 + k)); ob.position.y = y - 0.5 * s * 0.3 + (1 - k * k) * 11; m.uniforms.uF.value = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1; ob.children[1].material.opacity = m.uniforms.uF.value; }); }
  function cage(p, c, r = 2.4, life = 2) {
    const g = new THREE.Group(), m = mat(3, c[0], c[1], { k: 4 }), bars = [], rings = []; for (let i = 0; i < 8; i++) { const q = strip(14, m); bars.push(q); g.add(q); } for (let i = 0; i < 3; i++) { const q = mesh(G.ring, mat(5, c[0], c[1])); rings.push(q); g.add(q); } const y = groundY(p.x, p.z), pts = Array.from({ length: 10 }, () => V());
    g.position.set(0, 0, 0); return addFx(g, life, (ob, u) => { const k = smooth(Math.min(1, u * 6)), cl = u > 0.86 ? 1 - smooth((u - 0.86) / 0.14) * 0.75 : 1; bars.forEach((q, i) => { const a = i / 8 * 6.2832 + u * 1.2; pts.forEach((v, j) => { const w = j / 9 * k, rr = r * cl * Math.cos(w * 1.45), aa = a + w * 0.7; v.set(p.x + Math.cos(aa) * rr, y + Math.sin(w * 1.5) * r * 1.15 * cl, p.z + Math.sin(aa) * rr); }); lay(q, pts, 0.2); }); rings.forEach((q, i) => { const w = (i + 0.4) / 3.4, rr = r * cl * Math.cos(w * 1.45) * k; q.position.set(p.x, y + Math.sin(w * 1.5) * r * 1.15 * cl, p.z); q.scale.set(rr, 1, rr); }); });
  }
  function dragon(c, s = 1) { const g = new THREE.Group(), h = mesh(dragonG, mat(5, c[0], c[1])); h.scale.setScalar(s); g.add(h, glow(c[1], s * 3)); for (const k of [-1, 1]) { const e = glow(0xffffff, 0.26 * s); e.position.set(k * 0.2 * s, 0.2 * s, 0.32 * s); g.add(e); } g.userData.face = true; return g; }
  function wings(at, c, life = 1.2, s = 1) {   // six feathers of light on each side
    const g = new THREE.Group(), m = mat(3, c[0], c[1], { k: 2 }), F = []; for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const q = strip(8, m); F.push([q, k, i]); g.add(q); } const pts = Array.from({ length: 6 }, () => V());
    return addFx(g, life, (ob, u) => { const o = at(), op = smooth(Math.min(1, u * 5)) * (1 + 0.1 * Math.sin(u * 14)); for (const [q, k, i] of F) { const a = (1.15 - i * 0.3) * op, L = (1.9 - i * 0.2) * s * op; pts.forEach((v, j) => { const w = j / 5; const sx = k * (0.12 + Math.cos(a) * L * w), sy = 1.35 + Math.sin(a) * L * w - w * w * 0.35 * s, b = -0.28 - 0.25 * w; v.set(o.x + Math.cos(o.yaw) * sx + Math.sin(o.yaw) * b, o.y + sy, o.z - Math.sin(o.yaw) * sx + Math.cos(o.yaw) * b); }); lay(q, pts, (v) => 0.34 * s * Math.sin(Math.PI * (0.18 + v * 0.8))); } m.uniforms.uF.value = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1; });
  }
  return { tick, warm, mat, mesh, G, sigil, sigilTex, trail, orb, shard, moon, meteor, dome, beam, plume, whip, wave, vortex, erupt, sword, cage, dragon, wings, glow, strip, lay, get live() { return RB.length; }, TIME };
}
