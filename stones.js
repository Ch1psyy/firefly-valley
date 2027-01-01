// The rocks and ores, modelled in Blender (assets/stone/*.bin): ten real stones and ten ores for the lands, strange stones beyond the portals.
// Each file holds the full mesh (24 000 triangles, the same near and far) and the baked pictures (colour, relief, shine, glow). A kind is loaded when the first of it comes near her.
export const STONE = ['', 'Полски камък', 'Варовик', 'Пясъчник', 'Шиста', 'Мрамор', 'Гранит', 'Базалт', 'Розов кварцит', 'Обсидиан', 'Планински кристал'];
export const ORE = ['', 'Медна руда', 'Калаена руда', 'Желязна руда', 'Сребърна руда', 'Златна руда', 'Кобалтова руда', 'Титанова руда', 'Платинена руда', 'Иридиева руда', 'Диамант'];
export const STRANGE = ['', 'Лунен камък', 'Небесен камък', 'Звезден камък', 'Мрамор на боговете', 'Жаров обсидиан'];
const GEM = { clay: 's3', copper: 'o1', silver: 'o4', obsidian: 's9', crystal: 's10', frost: 's10', coal: 'o11', salt: 'o12', seaglass: 'o13', pearl: 'o14', coral: 'o15', amber: 'o16', heartwood: 'o16', jade: 'o17', fireopal: 'o18' };
export const lookOf = (t, ore, isOre, strange) => strange ? 'x' + strange : !isOre ? 's' + t : ore && ore !== 'ore' ? GEM[ore] || 'o' + t : 'o' + t;

import { LANDK } from './land.js?v=1798744452';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
export function makeStones({ THREE, renderer, clouds, cloudsV, url, warm, snow = 0, low = false, workers = 4 }) {
  const U = { uSnow: { value: snow } }, mats = [], jobs = {}, ready = {}, again = {}; let frames = Promise.resolve(); const frame = () => frames = frames.then(() => new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(t); ok(); }); })); let env = null, rockT = null, ktx = null, busy = 0; const line = [];
  const turn = () => new Promise((ok) => { if (busy < 4) { busy++; ok(); } else line.push(ok); }), done = () => { const n = line.shift(); if (n) n(); else busy--; };   // four at a time
  // v63: the unpackers (each a program of its own with its own memory) are started when a picture comes and sent home when none has come for a while
  let kN = 0, kT = 0;
  const K2 = (d = 1) => { kN = Math.max(0, kN + d); clearTimeout(kT); if (!kN) kT = setTimeout(() => { if (kN || !ktx) return; ktx.dispose(); ktx = null; }, 12000); return ktx ||= new KTX2Loader().setTranscoderPath('./vendor/three/examples/jsm/libs/basis/').setWorkerLimit(workers).detectSupport(renderer); };
  const lean = (t) => { if (low && t.mipmaps.length > 6 && t.mipmaps[0].width >= 1024) t.mipmaps.splice(0, 1); };   // the light mode after a crash: every big picture at half its size, a quarter of the memory
  const sky = () => {   // a small soft sky for the metals and the glass to mirror
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    for (const [k, v] of [[0, '#7fb0ea'], [0.42, '#e8f2ff'], [0.5, '#fff3da'], [0.54, '#8a9a72'], [1, '#4c5640']]) g.addColorStop(k, v); x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    const s = x.createRadialGradient(38, 16, 0, 38, 16, 12); s.addColorStop(0, '#fff'); s.addColorStop(1, 'rgba(255,250,230,0)'); x.fillStyle = s; x.fillRect(20, 0, 40, 34);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose(); return rt.texture;
  };
  async function load(k) {
    const b = await fetch(url(`assets/${LANDK[k] ? 'land' : /^[typqv]/.test(k) ? 'tree' : 'stone'}/${k}.bin`), again[k] ? { cache: 'force-cache' } : undefined).then((r) => { if (!r.ok) throw new Error(k + ' ' + r.status); return r.arrayBuffer(); });
    const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)).trim()), o = 4 + n;
    const geo = H.g.map(([p, q, u, i]) => { const g = new THREE.BufferGeometry(), P = new Int16Array(b, o + p[0], p[1] / 2), F = new Float32Array(P.length); for (let j = 0; j < P.length; j++) F[j] = P[j] / 32767 * H.s;
      g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + q[0], q[1]).slice(), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, o + u[0], u[1] / 2).slice(), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + i[0], i[1] / 2).slice(), 1)); g.computeBoundingSphere(); return g; });
    const T = {}; if (H.x) {   // the trees' pictures stay packed in the graphics memory (an eighth of the room, the same size)
      K2();
      await Promise.all(Object.entries(H.t).map(([c, [a, l]]) => new Promise((ok, no) => K2().parse(b.slice(o + a, o + a + l), (t) => { K2(-1); lean(t); t.anisotropy = c === 'c' ? 4 : 1; t.colorSpace = c === 'c' || c === 'e' ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (k[0] === 'v') t.mipmaps.splice(4); t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; t.onUpdate = null; }; t.needsUpdate = true; T[c] = t; ok(); }, no))));
    } else await Promise.all(Object.entries(H.t).map(async ([c, [a, l]]) => {
      const src = URL.createObjectURL(new Blob([new Uint8Array(b, o + a, l)], { type: 'image/webp' })), im = new Image(); im.src = src; try { await im.decode(); } catch (e) { await new Promise((ok, no) => { if (im.complete && im.naturalWidth) ok(); else { im.onload = ok; im.onerror = no; } }); }
      const t = T[c] = new THREE.Texture(im); t.flipY = false; t.anisotropy = c === 'c' ? 4 : 1; if (c === 'c' || c === 'e') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }));
    env ||= sky();
    const m = clouds(new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, roughnessMap: T.m, metalnessMap: T.m, roughness: 1, metalness: 0.85, envMap: env, envMapIntensity: 0.4 })); { const ob = m.onBeforeCompile; m.onBeforeCompile = (sh) => { ob(sh); cloudsV(sh); }; } const live = /^[typqv]/.test(k), sort = !live ? '' : /^[ty]/.test(k) ? 'tree' : k[0] === 'v' ? 'crop' : 'plant';
    if (T.e) { m.emissiveMap = T.e; m.emissive.set(0xffffff); m.emissiveIntensity = 1.1; }
    if (live) { m.emissiveMap = T.c; m.emissive.set(0xffffff); m.userData.em = /^[yq]/.test(k) ? 0.42 : 0.3; m.userData.min = /^[yq]/.test(k) ? 0.14 : 0; m.emissiveIntensity = m.userData.em; m.envMapIntensity = 0.7; }   // light through the leaves, by day; the strange ones shine a little at night too
    if (LANDK[k] && !live) { m.emissiveMap = T.c; m.emissive.set(0xffffff); m.userData.em = 0.26; m.userData.min = 0; m.emissiveIntensity = 0.26; m.metalness = 0; m.envMapIntensity = 0.7; }   // the great rocks: soft light in the shade
    if (live) { const ob = m.onBeforeCompile, h = { value: H.h * 0.9 }, tree = /^[ty]/.test(k), a = tree ? 0.11 : 0.05; m.onBeforeCompile = (sh) => { ob(sh); sh.uniforms.uWh = h;   // wind (its height is a uniform, so every kind shares one shader): the foot stands still, the crown moves, the leaves tremble
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uWh;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float wph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
        #else
          float wph = modelMatrix[3].x * 0.9 + modelMatrix[3].z * 0.7;
        #endif
        float wu = clamp(position.y / uWh, 0.0, 1.2), wk = wu * wu * ${a.toFixed(2)}, wl = smoothstep(${tree ? '0.38, 0.6' : '0.1, 0.7'}, wu) * ${tree ? '0.022' : '0.006'};
        transformed.x += sin(uT * 1.3 + wph) * wk + sin(uT * 3.1 + position.y * 2.7 + position.z * 3.3 + wph) * wl;
        transformed.z += cos(uT * 1.05 + wph) * wk * 0.7 + sin(uT * 2.7 + position.x * 3.1 + wph) * wl;`); }; }
    if (sort === 'crop') { m.metalness = 0; const ob = m.onBeforeCompile; m.onBeforeCompile = (sh) => { ob(sh);   // her vegetables: a watered bed (its colour a hair under white) has dark, wet earth round the foot
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y / uWh;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <color_fragment>', `#include <color_fragment>
        { float wet = 1.0 - step(0.998, vColor.r), e = (1.0 - smoothstep(0.26, 0.42, vUp)) * step(diffuseColor.g, diffuseColor.r) * (1.0 - smoothstep(0.16, 0.36, diffuseColor.r)); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.75, 1.6, 1.45), vec3(0.62, 0.58, 0.6), wet), e); totalEmissiveRadiance *= mix(1.0, 0.6, wet * e); }`); }; }
    if (snow) { const ob = m.onBeforeCompile; m.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float up = inverseTransformDirection(normal, viewMatrix).y, sn = smoothstep(0.5, 0.72, up) * uSnow; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), sn); metalnessFactor *= 1.0 - sn; roughnessFactor = mix(roughnessFactor, 0.85, sn); }`); }; m.customProgramCacheKey = () => 'stonesnow' + sort; }
    else m.customProgramCacheKey = () => 'stone' + sort;
    if (LANDK[k] && k !== 'lm' && !/^p/.test(k)) {   // the great rocks and the world tree: painted planes and cracks close by (three-sided, by place in the world), not on the leaves
      rockT ||= new Promise((ok) => new THREE.TextureLoader().load(url('assets/tex/rock.jpg'), (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; ok(t); }, undefined, () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; ok(t); }));
      const rk = { value: await rockT }, ob = m.onBeforeCompile, ck = m.customProgramCacheKey(), bark = k === 'tw'; m.customProgramCacheKey = () => ck + 'land' + (bark ? 'b' : ''); m.onBeforeCompile = (sh) => { ob(sh); sh.uniforms.uRk = rk;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLw, vLn;').replace('#include <project_vertex>', '#include <project_vertex>\nvLw = (modelMatrix * vec4(transformed, 1.0)).xyz; vLn = mat3(modelMatrix) * objectNormal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRk; varying vec3 vLw, vLn;').replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 w = pow(abs(normalize(vLn)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = vLw * ${bark ? 'vec3(0.22, 0.05, 0.22)' : 'vec3(0.105)'};
            float a = texture2D(uRk, q.zy).r * w.x + texture2D(uRk, q.xz).r * w.y + texture2D(uRk, q.xy).r * w.z, b = texture2D(uRk, q.zy * 4.3).r * w.x + texture2D(uRk, q.xz * 4.3).r * w.y + texture2D(uRk, q.xy * 4.3).r * w.z;
            float lf = smoothstep(0.0, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)), nr = 1.0 - smoothstep(18.0, 60.0, length(vViewPosition));
            diffuseColor.rgb *= 1.0 + ((a - 0.5) * 1.5 + (b - 0.5) * 1.1 * nr) * (1.0 - 0.75 * lf) * (0.35 + 0.65 * nr); }`); }; }
    for (const t of Object.values(T)) { await frame(); renderer.initTexture(t); }   // not all in the frame that first shows it
    if (warm) { await frame(); try { await warm(geo, m, sort); } catch (e) { console.warn('warm', k, e); } }
    mats.push(m); return ready[k] = { geo, mat: m, tex: Object.values(T), h: H.h, w: H.w };
  }
  const PIC = {};   // a ground picture, packed for the graphics chip
  const pic = (k) => PIC[k] ||= (async () => { const b = await fetch(url(`assets/tex/${k}.ktx2`)).then((r) => { if (!r.ok) throw new Error(k + ' ' + r.status); return r.arrayBuffer(); });
    return new Promise((ok, no) => K2().parse(b, (t) => { K2(-1); lean(t); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; t.onUpdate = null; }; ok(t); }, no)); })().catch((e) => { console.warn('pic', k, e); PIC[k] = null; return null; });
  const lazy = (k, rep = 1) => { const t = new THREE.CompressedTexture([], 4, 4, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;   // stands in its materials at once, filled when the picture has come
    pic(k).then((s) => { if (!s) return; t.mipmaps = s.mipmaps; t.image = s.image; t.format = s.format; t.type = s.type; t.minFilter = s.minFilter; t.magFilter = s.magFilter; s.onUpdate = null; t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; t.onUpdate = null; }; t.needsUpdate = true; }); return t; };
  return { pic, lazy, k2: K2, get: (k) => jobs[k] ||= turn().then(() => load(k)).finally(done).catch((e) => { console.warn('stone', k, e); setTimeout(() => delete jobs[k], 20000); return null; }), have: () => Object.keys(ready),
    drop(k) { const d = ready[k]; if (!d) return; delete ready[k]; delete jobs[k]; again[k] = 1; mats.splice(mats.indexOf(d.mat), 1); for (const o of [...d.geo, ...d.tex, d.mat]) o.dispose(); },   // its room in the graphics memory goes back; get() brings it again
    light: (v) => { for (const m of mats) { m.envMapIntensity = (m.userData.em ? 0.7 : 0.4) * v; if (m.userData.em) m.emissiveIntensity = Math.max(m.userData.min, m.userData.em * Math.min(1.1, v)); } }, mats };
}
