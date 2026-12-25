// The rocks and ores, modelled in Blender (assets/stone/*.bin): ten real stones and ten ores for the lands, strange stones beyond the portals.
// Each file holds the full mesh (24 000 triangles, the same near and far) and the baked pictures (colour, relief, shine, glow). A kind is loaded when the first of it comes near her.
export const STONE = ['', 'Полски камък', 'Варовик', 'Пясъчник', 'Шиста', 'Мрамор', 'Гранит', 'Базалт', 'Розов кварцит', 'Обсидиан', 'Планински кристал'];
export const ORE = ['', 'Медна руда', 'Калаена руда', 'Желязна руда', 'Сребърна руда', 'Златна руда', 'Кобалтова руда', 'Титанова руда', 'Платинена руда', 'Иридиева руда', 'Диамант'];
export const STRANGE = ['', 'Лунен камък', 'Небесен камък', 'Звезден камък', 'Мрамор на боговете', 'Жаров обсидиан'];
const GEM = { clay: 's3', copper: 'o1', silver: 'o4', obsidian: 's9', crystal: 's10', frost: 's10', coal: 'o11', salt: 'o12', seaglass: 'o13', pearl: 'o14', coral: 'o15', amber: 'o16', heartwood: 'o16', jade: 'o17', fireopal: 'o18' };
export const lookOf = (t, ore, isOre, strange) => strange ? 'x' + strange : !isOre ? 's' + t : ore && ore !== 'ore' ? GEM[ore] || 'o' + t : 'o' + t;

export function makeStones({ THREE, renderer, clouds, url, snow = 0 }) {
  const U = { uSnow: { value: snow } }, mats = [], jobs = {}; let env = null;
  const sky = () => {   // a small soft sky for the metals and the glass to mirror
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    for (const [k, v] of [[0, '#7fb0ea'], [0.42, '#e8f2ff'], [0.5, '#fff3da'], [0.54, '#8a9a72'], [1, '#4c5640']]) g.addColorStop(k, v); x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    const s = x.createRadialGradient(38, 16, 0, 38, 16, 12); s.addColorStop(0, '#fff'); s.addColorStop(1, 'rgba(255,250,230,0)'); x.fillStyle = s; x.fillRect(20, 0, 40, 34);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose(); return rt.texture;
  };
  async function load(k) {
    const b = await fetch(url(`assets/${/^[ty]/.test(k) ? 'tree' : 'stone'}/${k}.bin`)).then((r) => { if (!r.ok) throw new Error(k + ' ' + r.status); return r.arrayBuffer(); });
    const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)).trim()), o = 4 + n;
    const geo = H.g.map(([p, q, u, i]) => { const g = new THREE.BufferGeometry(), P = new Int16Array(b, o + p[0], p[1] / 2), F = new Float32Array(P.length); for (let j = 0; j < P.length; j++) F[j] = P[j] / 32767 * H.s;
      g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + q[0], q[1]), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, o + u[0], u[1] / 2), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + i[0], i[1] / 2), 1)); g.computeBoundingSphere(); return g; });
    const T = {}; await Promise.all(Object.entries(H.t).map(async ([c, [a, l]]) => {
      const src = URL.createObjectURL(new Blob([new Uint8Array(b, o + a, l)], { type: 'image/webp' })), im = new Image(); im.src = src; try { await im.decode(); } catch (e) { await new Promise((ok, no) => { if (im.complete && im.naturalWidth) ok(); else { im.onload = ok; im.onerror = no; } }); }
      const t = T[c] = new THREE.Texture(im); t.flipY = false; t.anisotropy = c === 'c' ? 4 : 1; if (c === 'c' || c === 'e') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }));
    env ||= sky();
    const m = clouds(new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, roughnessMap: T.m, metalnessMap: T.m, roughness: 1, metalness: 0.85, envMap: env, envMapIntensity: 0.4 }));
    if (T.e) { m.emissiveMap = T.e; m.emissive.set(0xffffff); m.emissiveIntensity = 1.1; }
    if (snow) { const ob = m.onBeforeCompile; m.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float up = inverseTransformDirection(normal, viewMatrix).y, sn = smoothstep(0.5, 0.72, up) * uSnow; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), sn); metalnessFactor *= 1.0 - sn; roughnessFactor = mix(roughnessFactor, 0.85, sn); }`); }; m.customProgramCacheKey = () => 'stonesnow'; }
    else m.customProgramCacheKey = () => 'stone';
    mats.push(m); return { geo, mat: m, h: H.h, w: H.w };
  }
  return { get: (k) => jobs[k] ||= load(k).catch((e) => { console.warn('stone', k, e); setTimeout(() => delete jobs[k], 20000); return null; }), light: (v) => { for (const m of mats) m.envMapIntensity = 0.4 * v; }, mats };
}
