// Долината на светулките: a cozy gather, craft, build and farm game with magic you discover by experimenting.
// Heroine and animations: Quaternius Universal Animation Library 2 (CC0). Everything else is made here in code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { icon } from './icons.js?v=1797390001';

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const sstep = (a, b, x) => smooth((x - a) / (b - a));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const fwdOf = (yaw) => new V3(Math.sin(yaw), 0, Math.cos(yaw));
let seed = 20261213;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---------------- noise ----------------
const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // its own dice, so the backdrop never shifts the world's rolls
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
const fbm = (x, z) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s / 0.9375; };

// ---------------- renderer ----------------
const WEAK = (navigator.hardwareConcurrency || 4) <= 2 || (navigator.deviceMemory || 8) <= 2;
let TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;   // "she is playing with touch right now": setTouch flips it when a finger, a mouse or a key shows up
const TEST = new URLSearchParams(location.search).get('test') === '1';   // ?test=1: a separate save with every rune and plenty of everything
const VER = (() => { try { return new URL(import.meta.url).searchParams.get('v') || 'dev'; } catch (e) { return 'dev'; } })();   // the site build stamps game.js?v=
const AV = (u) => { const h = window.FVH && window.FVH[u]; return h ? u + '?h=' + h : u; };   // the site build gives each asset a content hash, so the offline copy is never an old file
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked or full: play on without it */ } };
// a crash log on the phone: one broken part no longer freezes the whole valley, and Статус can copy a short report
const DIAG = { c: new Array(12).fill(''), ci: 0, errs: new Map(), shown: false };
const crumb = (x) => { DIAG.c[DIAG.ci++ % 12] = x; };
function czErr(e, where) {
  const m = String(e?.message || e), f = where + '|' + m.replace(/\d+/g, '#') + '|' + (String(e?.stack || '').split('\n')[1] || '').trim(), r = DIAG.errs.get(f);
  if (r) { r.n++; if (!(r.n & (r.n - 1))) lsSet('ff-diag', JSON.stringify([...DIAG.errs.values()].slice(-10))); return; }   // the count is written at 2, 4, 8, 16…
  const cr = []; for (let k = 1; k <= 8; k++) { const v = DIAG.c[(DIAG.ci - k + 1200) % 12]; if (v) cr.push(v); }
  DIAG.errs.set(f, { n: 1, where, m: m.slice(0, 160), at: String(e?.stack || '').split('\n').slice(0, 3).join(' / ').slice(0, 300), ver: VER, crumbs: cr });
  console.error(where, e);
  lsSet('ff-diag', JSON.stringify([...DIAG.errs.values()].slice(-10)));
  if (!DIAG.shown && document.body) { DIAG.shown = true; const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:4px;bottom:4px;max-width:50vw;font:10px sans-serif;color:#fff;background:rgba(120,30,60,.75);padding:3px 6px;border-radius:6px;z-index:99;pointer-events:none'; d.textContent = '⚠️ Нещо се счупи, играта продължава. Доклад: Статус'; document.body.appendChild(d); setTimeout(() => d.remove(), 6000); }
}
function guard(where, fn, a, b) { try { fn(a, b); } catch (e) { czErr(e, where); } }
addEventListener('error', (e) => czErr(e.error || e.message, 'js'));
addEventListener('unhandledrejection', (e) => czErr(e.reason, 'promise'));
function GUIDED() { return TEST || ADV.S.mode === 'guided'; }   // the test world and an old world keep the free helpers; a new world makes her find things herself
const LS = (k) => TEST ? k + '_test' : k;   // the test world keeps its own tutorial, lesson, auto and camera memory too
const renderer = new THREE.WebGLRenderer({ antialias: !WEAK, powerPreference: 'high-performance' });
let pixScale = Math.min(devicePixelRatio, WEAK ? 1 : (matchMedia('(pointer: coarse)').matches ? 2 : 1.5));
const pixMax = pixScale;
renderer.setPixelRatio(pixScale);
renderer.debug.onShaderError = (gl, prog, vs, fs) => {   // a phone that cannot draw something says so on screen, so a screenshot tells what broke
  const t = (gl.getShaderInfoLog(fs) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getProgramInfoLog(prog) || '');
  console.error('shader', t); let d = document.getElementById('shaderr'); if (!d) { d = document.createElement('div'); d.id = 'shaderr'; d.style.cssText = 'position:fixed;left:4px;bottom:4px;max-width:60vw;font:10px monospace;color:#fff;background:rgba(160,0,40,.8);padding:4px;z-index:99;pointer-events:none;white-space:pre-wrap'; document.body.appendChild(d); }
  d.textContent = ('Грешка в рисуването: ' + t).slice(0, 400);
};
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !WEAK;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;   // keeps the pastel colours clean instead of washing them to orange
$('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe6f5, 40, 200);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1400);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------------- sky, light, day timetable ----------------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new V3() }, sunCol: { value: new THREE.Color() }, night: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(690, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); vec4 q = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*q; }',
  fragmentShader: `uniform vec3 top,hor,sunDir,sunCol; uniform float night; varying vec3 p;
    float h(vec3 q){ return fract(sin(dot(q, vec3(12.9898,78.233,45.164)))*43758.5453); }
    void main(){
      float y = clamp(p.y, -0.2, 1.0);
      vec3 c = mix(hor, top, smoothstep(0.0, 0.55, y));
      c = mix(c, mix(hor, vec3(1.0, 0.985, 0.95), 0.55), exp(-abs(y) * 11.0) * 0.4 * (1.0 - night));   // a milky band along the horizon
      float s = max(dot(p, sunDir), 0.0);
      c += sunCol * (pow(s, 900.0) * 1.6 + pow(s, 12.0) * 0.25) * (1.0 - night);
      c += vec3(0.85,0.9,1.0) * pow(max(dot(p, -sunDir), 0.0), 1400.0) * night * 1.4;
      vec3 g = floor(p * 260.0);
      float st = step(0.9975, h(g)) * smoothstep(0.05, 0.4, y) * night;
      c += vec3(st);
      gl_FragColor = vec4(c, 1.0);
    }`,
}));
scene.add(sky); sky.renderOrder = -10;
// ---------------- the far painted backdrop: snowy peaks across the sea and big cumulus clouds ----------------
// it follows the camera, so it never comes closer: the angles are what count, not the distance
const BACK = (() => {
  const g = new THREE.Group(); g.name = 'backdrop'; scene.add(g);
  const rnd = mulberry(7177);
  // peaks: faceted cones with ridges, rock below, snow on the upper faces, hazy at the foot
  const pos = [], col = [], cA = new THREE.Color(), rock = new THREE.Color(0x8d8aa6), rock2 = new THREE.Color(0x6f7c9a), snow = new THREE.Color(0xf6f8ff), green = new THREE.Color(0x6f9a7a);
  function peak(ang, dist, hgt, rad, seg = 9) {
    const cx = Math.sin(ang) * dist, cz = -Math.cos(ang) * dist, base = -40, top = new V3(cx + (rnd() - 0.5) * rad * 0.2, hgt, cz + (rnd() - 0.5) * rad * 0.2);
    const ring = (k, r, y) => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2 + k * 0.3, rr = r * (0.75 + rnd() * 0.5); return new V3(cx + Math.cos(a) * rr, y + (rnd() - 0.5) * hgt * 0.08, cz + Math.sin(a) * rr); });
    const r0 = ring(0, rad, base), r1 = ring(1, rad * 0.62, hgt * 0.38), r2 = ring(2, rad * 0.3, hgt * 0.72);
    const put = (v) => { pos.push(v.x, v.y, v.z); const u = clamp((v.y - base) / (hgt - base), 0, 1), sn = u > 0.58 + rnd() * 0.12 ? 1 : 0;
      cA.copy(rock2).lerp(rock, u).lerp(green, clamp(0.35 - u, 0, 0.35) * 2); if (sn) cA.copy(snow); col.push(cA.r, cA.g, cA.b); };
    const band = (a, b) => { for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; [a[i], b[i], a[j], a[j], b[i], b[j]].forEach(put); } };
    band(r0, r1); band(r1, r2); for (let i = 0; i < seg; i++) [r2[i], top, r2[(i + 1) % seg]].forEach(put);
  }
  peak(0.12, 600, 235, 190, 11);   // the hero peak, north
  for (let i = 0; i < 26; i++) { const a = -1.5 + i * 0.12 + (rnd() - 0.5) * 0.08; if (Math.abs(a - 0.12) < 0.18) continue; peak(a, 630 + rnd() * 40, 60 + rnd() * 110 * (1 - Math.abs(a) / 2), 70 + rnd() * 60, 7); }   // the range on both sides
  for (let i = 0; i < 9; i++) { const a = 1.9 + i * 0.34 + rnd() * 0.1; peak(a, 650, 28 + rnd() * 40, 70 + rnd() * 50, 6); }   // low far islands to the south
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mg.computeVertexNormals();
  const mm = new THREE.ShaderMaterial({ fog: false, vertexColors: true, uniforms: skyU,
    vertexShader: 'varying vec3 vC, vN; varying float vY; void main(){ vC = color; vN = normalize(normal); vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top,hor,sunDir,sunCol; uniform float night; varying vec3 vC, vN; varying float vY;
      void main(){ float l = 0.55 + 0.65 * max(dot(vN, normalize(sunDir + vec3(0., .2, 0.))), 0.0);
        vec3 c = vC * mix(vec3(1.), sunCol, 0.35) * l * (1.0 - night * 0.72);
        c = mix(c, mix(c * vec3(.75,.8,1.05), vec3(.62,.66,.86), .4), (1.0 - step(0.98, vC.b)) * (1.0 - l) * 0.6);   // cool violet in the shade
        float haze = 0.38 + 0.55 * (1.0 - smoothstep(-30.0, 90.0, vY));
        gl_FragColor = vec4(mix(c, hor, haze), 1.0); }` });
  const mtn = new THREE.Mesh(mg, mm); mtn.renderOrder = -6; mtn.frustumCulled = false; g.add(mtn);
  // clouds: painted cumulus on a canvas atlas, all quads in one mesh
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d');
  function cloud(ox, oy, w, h, sd) {
    const r = mulberry(sd), puffs = [];
    for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, pr = h * (0.18 + 0.3 * Math.sin(u * Math.PI) * (0.7 + r() * 0.5)); puffs.push([ox + w * (0.08 + u * 0.84), oy + h * 0.78 - pr * 0.75, pr]); }
    for (let i = 0; i < 5; i++) { const u = 0.25 + r() * 0.5, pr = h * (0.2 + r() * 0.16); puffs.push([ox + w * u, oy + h * (0.4 + r() * 0.15), pr]); }
    x.save(); x.beginPath(); x.rect(ox, oy, w, h * 0.8); x.clip();
    for (const [px, py, pr] of puffs) { const gr = x.createRadialGradient(px - pr * 0.3, py - pr * 0.45, pr * 0.1, px, py, pr);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#f7f6fb'); gr.addColorStop(0.85, '#d9dcef'); gr.addColorStop(1, 'rgba(205,210,235,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(px, py, pr, 0, Math.PI * 2); x.fill(); }
    const fb = x.createLinearGradient(0, oy + h * 0.55, 0, oy + h * 0.8); fb.addColorStop(0, 'rgba(190,196,228,0)'); fb.addColorStop(1, 'rgba(176,182,220,0.75)');   // flat, shaded underside
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = fb; x.fillRect(ox, oy, w, h); x.restore(); x.globalCompositeOperation = 'source-over';
  }
  for (let k = 0; k < 4; k++) cloud((k % 2) * 512, (k >> 1) * 256, 512, 256, 31 + k * 17);
  const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
  const cp = [], cu = [], ci = [];
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2 + rnd() * 0.2, d = 470 + rnd() * 140, w = 130 + rnd() * 170, h = w * 0.5, y = 70 + rnd() * 190, k = i % 4;
    const cx = Math.sin(a) * d, cz = -Math.cos(a) * d, tx = Math.cos(a), tz = Math.sin(a), n = cp.length / 3;
    for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) cp.push(cx + tx * sx * w / 2, y + sy * h, cz + tz * sx * w / 2);
    const u0 = (k % 2) * 0.5, v0 = 1 - (k >> 1) * 0.5;
    cu.push(u0, v0 - 0.5 * 0.8 + 0.0, u0 + 0.5, v0 - 0.5 * 0.8, u0 + 0.5, v0, u0, v0);
    ci.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setIndex(ci);
  const cmat = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const cl = new THREE.Mesh(cg, cmat); cl.renderOrder = -5; cl.frustumCulled = false; g.add(cl);
  const tint = new THREE.Color();
  return {
    update(dt) { g.position.set(camera.position.x, 0, camera.position.z); cl.rotation.y += dt * 0.0035; },
    look() { tint.copy(skyU.sunCol.value).lerp(new THREE.Color(1, 1, 1), 0.55).multiplyScalar(1 - skyU.night.value * 0.75); cmat.color.copy(tint); cmat.opacity = 1 - skyU.night.value * 0.55; },
  };
})();
const hemi = new THREE.HemisphereLight(0xdff0ff, 0x6a7a5a, 1.1); scene.add(hemi);
const sunL = new THREE.DirectionalLight(0xffffff, 2.4);
sunL.castShadow = renderer.shadowMap.enabled;
sunL.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
const SBOX = TOUCH ? 22 : 26;
Object.assign(sunL.shadow.camera, { left: -SBOX, right: SBOX, top: SBOX, bottom: -SBOX, near: 1, far: 200 });
sunL.shadow.bias = -0.0006; sunL.shadow.normalBias = 0.04; sunL.shadow.intensity = 0.62; sunL.shadow.radius = 2.5;   // soft cosy shade, not black holes
scene.add(sunL, sunL.target);

// a timetable of looks for the day, blended from one to the next (0 = midnight)
const NIGHT = { top: 0x0d1738, hor: 0x2a3a6a, fog: 0x1e2c52, sun: 0xa8bcff, si: 0.65, hs: 0x6a7ac0, hg: 0x222a48, hi: 0.85, exp: 0.95, near: 25, far: 150, clouds: 0.15 };
const LOOKS = [
  { t: 0.0, ...NIGHT },
  { t: 0.2, ...NIGHT },
  { t: 0.26, top: 0x7f8fd4, hor: 0xffc8a6, fog: 0xead6cc, sun: 0xffb48c, si: 1.1, hs: 0xffd6c8, hg: 0x5c4c6c, hi: 0.95, exp: 1.0, near: 28, far: 130, clouds: 0.2 },   // clear golden dawn
  { t: 0.34, top: 0x4f9be8, hor: 0xcfe6f8, fog: 0xd2e6f4, sun: 0xfff0d2, si: 2.4, hs: 0xdcefff, hg: 0x66789a, hi: 1.05, exp: 1.0, near: 45, far: 210, clouds: 0.45 },
  { t: 0.55, top: 0x3f8ee6, hor: 0xc6e2f8, fog: 0xcfe2f4, sun: 0xfff1d8, si: 2.6, hs: 0xd8ecff, hg: 0x627a8e, hi: 1.12, exp: 1.0, near: 60, far: 240, clouds: 0.5 },
  { t: 0.71, top: 0x6a8de0, hor: 0xffd18e, fog: 0xffd9ab, sun: 0xffc272, si: 2.3, hs: 0xffe3b4, hg: 0x6c5c48, hi: 1.0, exp: 1.02, near: 40, far: 190, clouds: 0.45 },  // golden hour
  { t: 0.79, top: 0x3c3b84, hor: 0xff8c9c, fog: 0xd88ca4, sun: 0xff7c6c, si: 1.3, hs: 0xb48cc4, hg: 0x42324c, hi: 0.8, exp: 1.0, near: 30, far: 160, clouds: 0.3 },  // dusk
  { t: 0.86, ...NIGHT },
  { t: 1.0, ...NIGHT },
];
const DAY_LEN = 480;
const W = { t: 0.3, day: 1, night: 0 };
const cA = new THREE.Color(), cB = new THREE.Color();
const mixC = (out, a, b, u) => out.copy(cA.setHex(a)).lerp(cB.setHex(b), u);
let mistBoost = 0;
function applyLook() {
  let i = 0; while (LOOKS[i + 1].t < W.t) i++;
  const a = LOOKS[i], b = LOOKS[i + 1], u = smooth((W.t - a.t) / (b.t - a.t));
  mixC(skyU.top.value, a.top, b.top, u); mixC(skyU.hor.value, a.hor, b.hor, u);
  mixC(scene.fog.color, a.fog, b.fog, u);
  mixC(sunL.color, a.sun, b.sun, u); sunL.intensity = lerp(a.si, b.si, u);
  mixC(hemi.color, a.hs, b.hs, u); mixC(hemi.groundColor, a.hg, b.hg, u); hemi.intensity = lerp(a.hi, b.hi, u);
  renderer.toneMappingExposure = lerp(a.exp, b.exp, u);
  const fk = TOUCH ? 1.7 : 2.4; scene.fog.near = lerp(lerp(a.near, b.near, u) * fk, 4, mistBoost); scene.fog.far = lerp(lerp(a.far, b.far, u) * fk, 45, mistBoost);
  cloudU.uK.value = lerp(a.clouds, b.clouds, u);
  const ang = (W.t - 0.25) * Math.PI * 2;
  const sd = new V3(Math.cos(ang), Math.sin(ang), 0.35).normalize();
  skyU.sunDir.value.copy(sd); skyU.sunCol.value.copy(sunL.color);
  W.night = 1 - sstep(-0.12, 0.12, sd.y);
  skyU.night.value = W.night;
  ART.GR.uSunRad.value.set(sunL.color.r, sunL.color.g, sunL.color.b).multiplyScalar(sunL.intensity / Math.PI);   // what full sun gives
  ART.GR.uShade.value.set(lerp(0.34, 1, W.night), lerp(0.7, 1, W.night), lerp(1.55, 1, W.night));
  { const e = Math.PI * renderer.toneMappingExposure, T = ART.TUT;   // the grass tutorial's two flat colours: lit = full sun + sky, shadow = cool blue
    ART.GR.uLitK.value.set((sunL.color.r * sunL.intensity + hemi.color.r * hemi.intensity) / T.NOON[0], (sunL.color.g * sunL.intensity + hemi.color.g * hemi.intensity) / T.NOON[1], (sunL.color.b * sunL.intensity + hemi.color.b * hemi.intensity) / T.NOON[2]).multiplyScalar(1 / e);   // noon is white: mornings and evenings tint it
    const lo = 1 - sstep(0.12, 0.45, sd.y);   // shade is the same grass, darker and a little cooler, lit only by the sky; at a low sun the sky is dimmer
    ART.GR.uShdK.value.set(lerp(T.shade[0], 0.5, lo), lerp(T.shade[1], 0.52, lo), lerp(T.shade[2], 0.6, lo)).multiplyScalar(T.K * hemi.intensity / 1.12 / renderer.toneMappingExposure);
    ART.GR.uDay.value = 1 - W.night; }
  W.lightDir = sd.y > -0.05 ? sd : sd.clone().negate();   // the moon lights the night from the other side
  BACK.look();
}

// ---------------- materials with moving cloud shadows ----------------
const cloudU = { uT: { value: 0 }, uK: { value: 0.45 } };
function clouds(m) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, cloudU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vCWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vCWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCWP; uniform float uT, uK;
        float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float cn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(ch(i),ch(i+vec2(1,0)),f.x), mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec2 q = vCWP.xz;
          float cl = cn(q*0.03 + uT*vec2(0.018,0.011))*0.65 + cn(q*0.075 + uT*vec2(0.03,0.012))*0.35;
          reflectedLight.directDiffuse *= 1.0 - smoothstep(0.5, 0.64, cl) * uK; }`);
  };
  return m;
}
const grad = (() => { const d = new Uint8Array([122, 146, 172, 198, 224, 244, 255]); const t = new THREE.DataTexture(d, 7, 1, THREE.RedFormat); t.needsUpdate = true; return t; })();
const matCache = {};
const toon = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = clouds(new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o }))); };

// ---------------- painted look: textures and plant shapes, all drawn here in code ----------------
const ART = (() => {
  const ar = mulberry(7771);
  const paint = (w, h, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  };
  // ground detail: neutral grey brush strokes (x2 in the shader = 1.0), warm light strokes, cool dark ones
  const det = paint(256, 256, (x, w, h) => {
    x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); const dark = ar() < 0.5; g.addColorStop(0, dark ? 'rgba(80,96,104,.6)' : 'rgba(168,160,118,.5)'); g.addColorStop(1, 'rgba(128,128,128,0)'); const cx = ar() * w, cy = ar() * h, r = 18 + ar() * 34; for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { x.save(); x.translate(cx + dx, cy + dy); x.scale(r, r * 0.7); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 6.3); x.fill(); x.restore(); } }
    const cols = ['rgb(70,88,96)', 'rgb(98,110,108)', 'rgb(160,156,118)', 'rgb(186,176,120)'];
    for (let i = 0; i < 1400; i++) {
      const cx = ar() * w, cy = ar() * h, L = 5 + ar() * 10, a = (ar() - 0.5) * 0.9, k = ar(); x.fillStyle = cols[k < 0.3 ? 0 : k < 0.6 ? 1 : k < 0.9 ? 2 : 3]; x.globalAlpha = 0.8;
      for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { x.save(); x.translate(cx + dx, cy + dy); x.rotate(a); x.beginPath(); x.moveTo(-1.4, 0); x.lineTo(1.4, 0); x.lineTo(0, -L); x.closePath(); x.fill(); x.restore(); }
    }
    x.globalAlpha = 1;
  }, false);
  const dirt = paint(256, 256, (x, w, h) => {
    x.fillStyle = '#d39458'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { x.globalAlpha = 0.25 + ar() * 0.2; x.fillStyle = ar() < 0.5 ? '#e8b878' : '#b06e3c'; const cx = ar() * w, cy = ar() * h, rx = 6 + ar() * 22, ry = rx * (0.35 + ar() * 0.3); for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { x.beginPath(); x.ellipse(cx + dx, cy + dy, rx, ry, 0, 0, 6.3); x.fill(); } }
    x.globalAlpha = 1;
    for (let i = 0; i < 34; i++) { const cx = 8 + ar() * (w - 16), cy = 8 + ar() * (h - 16), r = 2 + ar() * 4; x.fillStyle = '#7d6a5a'; x.beginPath(); x.ellipse(cx, cy + 1, r, r * 0.7, 0, 0, 6.3); x.fill(); x.fillStyle = '#a7a9b2'; x.beginPath(); x.ellipse(cx, cy, r, r * 0.65, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(cx - r * 0.3, cy - r * 0.3, r * 0.35, r * 0.22, 0, 0, 6.3); x.fill(); }
  });
  // leaf clumps on top, solid white strip at the bottom (the blobs sample it)
  const leaf = paint(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(0, 200, w, 56);
    const clump = (ox, oy, s) => { for (let k = 0; k < 9; k++) { x.save(); const a = ar() * 6.28, d = ar() * 36 * s; x.translate(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.8); x.rotate(ar() * 6.28); const g = x.createLinearGradient(0, -22 * s, 0, 22 * s); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b4b4b4'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 13 * s, 22 * s, 0, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(60,70,60,.28)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -17 * s); x.lineTo(0, 17 * s); x.stroke(); x.restore(); } };
    clump(64, 64, 0.95); clump(192, 64, 0.95); clump(64, 150, 0.8); clump(192, 150, 0.8); clump(128, 100, 1);
  }, false);   // plain (linear) data: iPhones break on see-through sRGB mipmaps
  // pine strands hanging down from the top, solid strip at the bottom
  const strand = paint(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(0, 200, w, 56);
    for (let s = 0; s < 52; s++) { const x0 = s * 5 + ar() * 3, sw = 6 + ar() * 7, sh = 110 + ar() * 70; const g = x.createLinearGradient(0, 0, 0, sh); g.addColorStop(0, '#d6d6d6'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.beginPath(); x.moveTo(x0, 0); x.lineTo(x0 + sw, 0); x.lineTo(x0 + sw * 0.75, sh); x.lineTo(x0 + sw * 0.35, sh - 8 - ar() * 14); x.lineTo(x0, sh * 0.88); x.closePath(); x.fill(); }
  }, false);   // plain (linear) data: iPhones break on see-through sRGB mipmaps
  const blades = paint(128, 64, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let b = 0; b < 40; b++) { const bx = 4 + ar() * (w - 8), bh = 20 + ar() * 40, bw = 4 + ar() * 5, lean = (ar() - 0.5) * 0.6; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(bx - bw / 2, h); x.lineTo(bx + bw / 2, h); x.lineTo(bx + Math.sin(lean) * bh, h - bh); x.closePath(); x.fill(); }
  }, false);   // plain (linear) data: iPhones break on see-through sRGB mipmaps
  for (const t of [leaf, strand, blades]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  // painted sheets drawn over the sketches once they arrive: leaves, pine fringe and grass from Higgsfield,
  // ground and dirt from freestylized.com (free licence, no attribution needed; credited here anyway)
  const sheet = (tex, url, fit) => { const im = new Image(); im.onload = () => { try { const cv = tex.image; fit(cv.getContext('2d', { willReadFrequently: true }), im, cv.width, cv.height); tex.needsUpdate = true; } catch (e) { console.warn('sheet', url, e); } }; im.src = AV(url); };
  const grey = (x, w, y0, y1, gain) => { const d = x.getImageData(0, y0, w, y1 - y0), q = d.data; for (let i = 0; i < q.length; i += 4) { const l = q[i + 3] < 128 ? 255 : Math.min(255, 70 + (q[i] * 0.3 + q[i + 1] * 0.59 + q[i + 2] * 0.11) * gain); q[i] = q[i + 1] = q[i + 2] = l; if (q[i + 3] < 2) q[i + 3] = 2; } x.putImageData(d, 0, y0); };   // see-through pixels kept faintly white (a canvas forgets the colour of fully clear pixels): far mipmaps would otherwise draw a black rim
  sheet(leaf, 'assets/tex/leaf.png', (x, im, w) => { x.clearRect(0, 0, w, 200); x.drawImage(im, 0, 0, w, 192); grey(x, w, 0, 200, 1.6); });
  sheet(strand, 'assets/tex/pine.png', (x, im, w) => { x.clearRect(0, 0, w, 200); x.drawImage(im, 0, 0, w, 192); grey(x, w, 0, 200, 1.7); });
  sheet(blades, 'assets/tex/blades.png', (x, im, w, h) => { x.clearRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h); grey(x, w, 0, h, 1.7); });
  sheet(det, 'assets/tex/grass.jpg', (x, im, w, h) => {   // neutral around 128 (x2 in the shader = 1.0): the painted strokes, the hue stays the world's
    x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), q = d.data, m = [0, 0, 0];
    for (let i = 0; i < q.length; i += 4) for (let c = 0; c < 3; c++) m[c] += q[i + c];
    for (let c = 0; c < 3; c++) m[c] /= q.length / 4;
    for (let i = 0; i < q.length; i += 4) { const l = (q[i] / m[0] + q[i + 1] / m[1] + q[i + 2] / m[2]) / 3; for (let c = 0; c < 3; c++) q[i + c] = clamp(128 + ((q[i + c] / m[c]) * 0.35 + l * 0.65 - 1) * 128 * 0.85, 0, 255); }
    x.putImageData(d, 0, 0); });
  sheet(dirt, 'assets/tex/dirt.jpg', (x, im, w, h) => x.drawImage(im, 0, 0, w, h));
  // ---- the meadow look from the grass tutorial she loved: one palette, one patch map, one shade, shared by the ground and the grass ----
  const PAL = { deep: 0x347a5c, dark: 0x4a8c68, mid: 0x5fa36c, light: 0x8fc777, root: 0x2b5a48, tip: 0xc4e47e, pathD: 0x9a8475, pathL: 0xcdbfa9 };
  const v3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
  // the tutorial's own colours, measured off its finished frame: what she sees on lit grass at midday (K = what midday light multiplies by)
  const TUT = { ga: 0x5c9f6e, gb: 0x92c595, pd: 0xb8ad90, pl: 0xd2c8ab, orange: 0xe8834a, blue: 0x3f68b0, heart: 0xf2c94c, bot: [0.2, 0.26, 0.25], shade: [0.5, 0.58, 0.76], K: 1.02, NOON: [1.043, 0.998, 0.895] };
  const v3k = (c) => { const k = new THREE.Color(c); return v3(k.setRGB((k.r + 0.04) / TUT.K, (k.g + 0.04) / TUT.K, (k.b + 0.04) / TUT.K)); };   // + what the tone mapping takes off the darks
  const kOf = (a, b) => { const A = new THREE.Color(a), B = new THREE.Color(b); return v3(new THREE.Color(A.r / B.r, A.g / B.g, A.b / B.b)); };   // linear ratio
  const pr = mulberry(5151);   // own dice: the other ART textures keep their rolls
  const patch = paint(256, 256, (x, w, h) => {   // soft blobs, then 5 flat tones: big painted patches across the meadow
    x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      const v = pr() < 0.5 ? 0 : 255, g = x.createRadialGradient(0, 0, 0, 0, 0, 1), cx = pr() * w, cy = pr() * h, r = 14 + pr() * 42, a = pr() * 3;
      g.addColorStop(0, `rgba(${v},${v},${v},.5)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h], [w, h], [-w, -h], [w, -h], [-w, h]]) { x.save(); x.translate(cx + dx, cy + dy); x.rotate(a); x.scale(r, r * 0.75); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 6.3); x.fill(); x.restore(); }
    }
    const d = x.getImageData(0, 0, w, h), q = d.data;
    for (let i = 0; i < q.length; i += 4) q[i] = q[i + 1] = q[i + 2] = Math.min(4, Math.max(0, Math.round((q[i] / 255 - 0.5) * 4.6 + 2))) * 63.75;
    x.putImageData(d, 0, 0);
  }, false);
  const GR = { uPatch: { value: patch }, uSunRad: { value: new V3(1, 1, 1) }, uShade: { value: new V3(1, 1, 1) }, uPl: { value: new V3(0, -999, 0) }, uGF: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLitK: { value: new V3(1, 1, 1) }, uShdK: { value: new V3(0.15, 0.26, 1) }, uDay: { value: 1 } };
  const MEADOW = `uniform sampler2D uPatch; uniform vec3 uSunRad, uShade, uPl, uLitK, uShdK; uniform float uDay; uniform vec4 uGF;
    float meadowW(vec3 vc) { return smoothstep(0.02, 0.09, vc.g - max(vc.r, vc.b)); }   // only green land: not sand, wheat, rock, snow, paths
    vec3 meadowTone(vec2 wq, vec3 vc) {
      float t = texture2D(uPatch, wq * 0.035).r;   // one tile = 28 m
      vec3 k = t < 0.5 ? mix(${kOf(PAL.dark, PAL.mid)}, vec3(1.0), t * 2.0) : mix(vec3(1.0), ${kOf(PAL.light, PAL.mid)}, t * 2.0 - 1.0);
      return mix(vec3(1.0), k, meadowW(vc));
    }
    vec3 tutGrass(vec2 wq) { return mix(${v3k(TUT.ga)}, ${v3k(TUT.gb)}, texture2D(uPatch, wq * 0.035).r); }   // step 3: the "Grass" mix, dark to bright green by the patch image
    vec3 pathTone(vec2 wq) { return mix(${v3k(TUT.pd)}, ${v3k(TUT.pl)}, texture2D(uPatch, wq * 0.035).r); }   // step 3: the "Path" mix off the same image
    const vec3 TUT_BOT = vec3(${TUT.bot.join(', ')});   // step 7: the bottom colour, as a share of the top`;
  // the sun's shadow is looked up once per pixel: three's light loop already samples it (17 taps), so keep that value (czSun) for SHADE
  // instead of sampling again. If a future three changes the chunk text, it falls back to the second lookup and nothing breaks.
  const LOOP_SH = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const ONE_SH = '{ float czS = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0; if ( UNROLLED_LOOP_INDEX == 0 ) czSun = czS; directLight.color *= mix( 1.0, czS, directionalLightShadow.shadowIntensity ); }';
  const shadeOnce = (fs) => { const src = THREE.ShaderChunk.lights_fragment_begin; if (!src.includes(LOOP_SH)) { console.warn('shadeOnce: chunk changed'); return fs; }
    return fs.replace('#include <common>', '#include <common>\nfloat czSun = 1.0;\n#define CZ_ONE_SHADOW').replace('#include <lights_fragment_begin>', src.replace(LOOP_SH, ONE_SH)); };
  const SHADE = `{ float sunSh = 1.0, ndl = 1.0;   // step 6 of the tutorial: in the sun or in a shadow, and one flat colour for each
      #if NUM_DIR_LIGHTS > 0
        ndl = dot(normal, directionalLights[0].direction);
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          if (receiveShadow) { DirectionalLightShadow s0 = directionalLightShadows[0];
            #ifdef CZ_ONE_SHADOW
            sunSh = czSun;
            #else
            sunSh = getShadow(directionalShadowMap[0], s0.shadowMapSize, 1.0, s0.shadowBias, s0.shadowRadius, vDirectionalShadowCoord[0]);
            #endif
            vec2 sq = vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w;   // the shadow map ends: let shadows thin out before its edge, no hard line
            sunSh = mix(sunSh, 1.0, smoothstep(0.8, 0.97, max(abs(sq.x - 0.5), abs(sq.y - 0.5)) * 2.0)); }
        #endif
      #endif
      vec2 cq = vCWP.xz; float cs = smoothstep(0.5, 0.64, cn(cq * 0.03 + uT * vec2(0.018, 0.011)) * 0.65 + cn(cq * 0.075 + uT * vec2(0.03, 0.012)) * 0.35) * uK;
      float lit = smoothstep(0.1, 0.9, sunSh) * smoothstep(-0.05, 0.25, ndl);   // soft-edged like real shade; hills turning away darken gradually
      vec3 sunK = uLitK * (1.0 - 0.25 * cs) * mix(0.84, 1.0, smoothstep(0.1, 0.7, ndl));   // lit takes the sun's colour; drifting clouds and hills facing away dim it a little
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * mix(uShdK, sunK, lit), uDay);   // shadow = the same colour, darker and slightly cool
      reflectedLight.indirectDiffuse *= 1.0 - uDay; }   // nights keep the moon and the lamps as they were
    #include <aomap_fragment>`;
  // wind: the leaves move a little, more at the top
  const windy = (m, amp) => { const ob = m.onBeforeCompile; m.onBeforeCompile = (sh) => { ob(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float wph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
      #else
        float wph = 0.0;
      #endif
      float wk = ${amp.toFixed(3)} * max(position.y - 1.6, 0.0);
      transformed.x += sin(uT * 1.7 + wph) * wk; transformed.z += cos(uT * 1.3 + wph * 1.3) * wk * 0.8;`); }; return m; };
  // two materials per plant: a solid body that always shows, and the see-through leaf cards around it
  const solidOf = (side) => clouds(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side }));
  const leafMat = [windy(solidOf(THREE.FrontSide), 0.022), windy(clouds(new THREE.MeshToonMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, gradientMap: grad })), 0.022)];
  const pineMat = [windy(solidOf(THREE.DoubleSide), 0.012), windy(clouds(new THREE.MeshToonMaterial({ map: strand, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, gradientMap: grad })), 0.012)];
  const bushMat = [solidOf(THREE.FrontSide), clouds(new THREE.MeshToonMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, gradientMap: grad }))];
  const V = new V3(), N = new V3(), SUN = new V3(0.45, 0.8, 0.35).normalize(), cc = new THREE.Color();
  const SOLID = [0.5, 0.11];
  const ramp = (l, stops) => { for (let i = 1; i < stops.length; i++) if (l <= stops[i][0] || i === stops.length - 1) { const [a0, c0] = stops[i - 1], [a1, c1] = stops[i], t = clamp((l - a0) / (a1 - a0), 0, 1); return cc.setRGB(c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t); } };
  // colours are near-grey with warm tops and cool bellies: the per-tree colour gives the hue
  const CROWNRAMP = [[0, [0.36, 0.46, 0.52]], [0.35, [0.6, 0.68, 0.62]], [0.65, [0.86, 0.9, 0.78]], [0.86, [1.0, 1.0, 0.82]], [1, [1.12, 1.08, 0.72]]];
  function card(size, cx, cy, cz, dir, rr) {
    const g = new THREE.PlaneGeometry(size, size).toNonIndexed(), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.25 + uv.getY(i) * 0.75);
    const o = new THREE.Object3D(); o.position.set(cx, cy, cz); o.lookAt(cx + dir.x * 2 + (rr() - 0.5), cy + dir.y * 2 + 0.6, cz + dir.z * 2 + (rr() - 0.5)); o.rotateZ(rr() * 6.28); o.updateMatrix(); g.applyMatrix4(o.matrix);
    const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, dir.x, dir.y, dir.z);
    return g;
  }
  function blobsGeo(blobs, nCards, cardSize, seed) {
    const rr = mulberry(seed), solid = [], cards = [];
    let minY = 1e9, maxY = -1e9; for (const [, cy, , r] of blobs) { minY = Math.min(minY, cy - r); maxY = Math.max(maxY, cy + r); }
    for (const [cx, cy, cz, r] of blobs) {
      const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); N.copy(V).normalize(); const k = 1 + (hash2(V.x * 1.7 + cx * 3, V.z * 1.7 + V.y * 2 + cz * 3) - 0.5) * 0.18; p.setXYZ(i, cx + V.x * k, cy + V.y * k * 0.86, cz + V.z * k); nn.setXYZ(i, N.x, N.y, N.z); uv.setXY(i, SOLID[0], SOLID[1]); }
      solid.push(g);
      for (let c = 0; c < nCards; c++) {
        const a = rr() * 6.28, y = -0.35 + rr() * 1.3, q = Math.sqrt(Math.max(0, 1 - y * y)), d = N.set(Math.cos(a) * q, clamp(y, -1, 1), Math.sin(a) * q).normalize().clone();
        cards.push(card(cardSize * (0.8 + rr() * 0.5), cx + d.x * r * 0.92, cy + d.y * r * 0.8, cz + d.z * r * 0.92, d, rr));
      }
    }
    const g = mergeGeometries([mergeGeometries(solid), mergeGeometries(cards)], true), p = g.attributes.position, nn = g.attributes.normal, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = (p.getY(i) - minY) / (maxY - minY); N.fromBufferAttribute(nn, i);
      const l = clamp(0.55 * y + 0.45 * (N.dot(SUN) * 0.5 + 0.5) + (hash2(p.getX(i) * 3.1, p.getZ(i) * 2.7) - 0.5) * 0.14, 0, 1);
      ramp(l, CROWNRAMP); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  function crown(seed, H, R) {
    const rr = mulberry(seed), b = [[0, H, 0, R]], ring = 4;
    for (let k = 0; k < ring; k++) { const a = k / ring * 6.283 + rr() * 0.6, d = R * (0.72 + rr() * 0.3); b.push([Math.cos(a) * d, H - R * (0.3 + rr() * 0.35), Math.sin(a) * d, R * (0.62 + rr() * 0.22)]); }
    for (let k = 0; k < 1; k++) { const a = rr() * 6.28, d = R * 0.35 * rr(); b.push([Math.cos(a) * d, H + R * (0.55 + rr() * 0.25), Math.sin(a) * d, R * (0.5 + rr() * 0.16)]); }
    b.push([(rr() - 0.5) * R, H - R * 0.85, (rr() - 0.5) * R, R * 0.45]);
    return blobsGeo(b, 12, R * 1.05, seed + 1);
  }
  const crownGeo = crown(11, 4.7, 1.75);
  const bushGeo = blobsGeo([[0, 0.5, 0, 0.62], [0.45, 0.38, 0.15, 0.42], [-0.4, 0.4, -0.2, 0.45], [0.05, 0.85, -0.05, 0.4]], 7, 0.55, 33);
  // a slightly bent trunk with a root flare
  const trunkGeo = (() => { const g = new THREE.CylinderGeometry(0.17, 0.32, 3.4, 8, 5).translate(0, 1.7, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = y / 3.4, fl = 1 + Math.max(0, 0.25 - t) * 2.6; p.setX(i, p.getX(i) * fl + Math.sin(y * 1.1) * 0.16 * t); p.setZ(i, p.getZ(i) * fl + Math.cos(y * 0.9) * 0.1 * t); } g.computeVertexNormals(); return g; })();
  // pine made only of needle sprigs (her wish, v22): every tier is rings of painted sprigs hanging out and down from the trunk,
  // a small dark heart inside each tier gives depth through the gaps; no flat cone shows
  const pineGeo = (() => {
    const rr = mulberry(91), solid = [], tiers = 5, pos = [], uvs = [], nor = []; let minY = 1e9, maxY = -1e9;
    const quad = (T, B, wd, sprig, lift) => {   // a sprig card: stem end T, needle tips B, width along wd
      const u0 = sprig * 0.25 + 0.01, u1 = u0 + 0.23, hw = wd.clone().multiplyScalar(0.5);
      const a = T.clone().sub(hw), b = T.clone().add(hw), c = B.clone().add(hw.clone().multiplyScalar(1.25)), d = B.clone().sub(hw.clone().multiplyScalar(1.25));
      for (const [P, u, v] of [[a, u0, 1], [d, u0, 0.25], [c, u1, 0.25], [a, u0, 1], [c, u1, 0.25], [b, u1, 1]]) {
        pos.push(P.x, P.y, P.z); uvs.push(u, v); N.set(P.x, Math.hypot(P.x, P.z) * 0.9 + lift, P.z).normalize(); nor.push(N.x, N.y, N.z);
      }
    };
    for (let i = 0; i < tiers; i++) {
      const R = 2.05 * (1 - i * 0.17), H = 1.9, y0 = 2.0 + i * 1.12, base = y0 - H / 2;
      // rings from the rim inward: long sprigs hang over the edge, shorter ones fill the top of the tier
      for (const [f, L, drop] of [[1.0, 1.35, 0.35], [0.74, 1.15, 0.05], [0.48, 0.95, -0.25], [0.22, 0.8, -0.55]]) {
        const rb = R * f + 0.12, yb = base + (1 - f) * H * 0.92 - drop * 0.4, n = Math.max(5, Math.round(Math.PI * 2 * rb / 0.48)), off = rr() * 6.28;
        for (let k = 0; k < n; k++) {
          const a = off + (k + rr() * 0.5) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), Lk = L * (0.85 + rr() * 0.3);
          const rt = Math.max(0.08, rb - Lk * 0.72), B = new V3(ca * rb, yb - rr() * 0.15, sa * rb), T = new V3(ca * rt, yb + Lk * 0.62, sa * rt);
          quad(T, B, new V3(-sa, 0, ca).multiplyScalar(0.62 + rr() * 0.18), Math.floor(rr() * 4), 0.25);
        }
      }
      // the fringe: sprigs hanging almost straight down under the rim
      { const rb = R + 0.18, n = Math.max(6, Math.round(Math.PI * 2 * rb / 0.55)), off = rr() * 6.28;
        for (let k = 0; k < n; k++) { const a = off + (k + 0.5) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          quad(new V3(ca * (rb - 0.25), base + 0.25, sa * (rb - 0.25)), new V3(ca * (rb + 0.05), base - 0.75 - rr() * 0.25, sa * (rb + 0.05)), new V3(-sa, 0, ca).multiplyScalar(0.7), Math.floor(rr() * 4), 0.1); } }
      const core = new THREE.ConeGeometry(R * 0.5, H * 0.85, 8, 1).toNonIndexed(); core.translate(0, y0 + 0.05, 0); solid.push(core);   // the dark heart
    }
    // the top: a bunch of sprigs pointing up
    { const ty = 2.0 + tiers * 1.12 - 0.2;
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        quad(new V3(ca * 0.05, ty + 1.25, sa * 0.05), new V3(ca * 0.45, ty - 0.1, sa * 0.45), new V3(-sa, 0, ca).multiplyScalar(0.55), k % 4, 0.4); } }
    const cards = new THREE.BufferGeometry();
    cards.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cards.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); cards.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const sm = mergeGeometries(solid); { const uv = sm.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, SOLID[0], SOLID[1]); }
    const g = mergeGeometries([sm, cards], true), p = g.attributes.position, nn = g.attributes.normal, col = new Float32Array(p.count * 3), nSolid = sm.attributes.position.count;
    for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
    for (let i = 0; i < p.count; i++) {
      const y = (p.getY(i) - minY) / (maxY - minY), rim = clamp(Math.hypot(p.getX(i), p.getZ(i)) / (2.05 * (1 - y * 0.8)), 0, 1); N.fromBufferAttribute(nn, i);
      ramp(clamp(0.2 + 0.45 * y + rim * 0.3 + (N.dot(SUN) * 0.5 + 0.5) * 0.15, 0, 1), [[0, [0.42, 0.5, 0.56]], [0.5, [0.7, 0.76, 0.7]], [0.8, [0.95, 0.96, 0.8]], [1, [1.15, 1.08, 0.72]]]);
      const k = i < nSolid ? 0.38 : 1.14;   // the heart stays in shadow; the sprigs a touch brighter
      col[i * 3] = cc.r * k; col[i * 3 + 1] = cc.g * k; col[i * 3 + 2] = cc.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  })();
  // rocks: lumpy, faceted, pale top with a mossy cap
  const rockGeo = (() => {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 1 + (hash2(V.x * 2.3 + 1, V.z * 2.1 + V.y * 1.7) - 0.5) * 0.36; p.setXYZ(i, V.x * k * 1.15, V.y * k * 0.72, V.z * k); }
    g.computeVertexNormals(); const nn = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), top = new THREE.Color(0xe6e8ee), side = new THREE.Color(0xaeb2c0), low = new THREE.Color(0x6e6c84), moss = new THREE.Color(0x8db450);
    for (let i = 0; i < p.count; i += 3) { const ny = nn.getY(i); c.copy(side).lerp(top, sstep(0.1, 0.7, ny)).lerp(low, sstep(-0.1, -0.7, ny)); if (ny > 0.72 && hash2(p.getX(i) * 4, p.getZ(i) * 4) > 0.35) c.lerp(moss, 0.75); for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  })();
  const rockMat = clouds(new THREE.MeshToonMaterial({ vertexColors: true, flatShading: true, gradientMap: grad }));
  // grass cards: two crossed quads, dark at the root, light at the tip, lit like the ground under them
  const grassGeo = (() => {
    const a = new THREE.PlaneGeometry(1.1, 0.5).translate(0, 0.25, 0).toNonIndexed(), b = a.clone().rotateY(Math.PI / 2), g = mergeGeometries([a, b]), uv = g.attributes.uv, nn = g.attributes.normal, col = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) { nn.setXYZ(i, 0, 1, 0); const t = uv.getY(i); col.set([0.78 + t * 0.62, 0.8 + t * 0.56, 0.72 + t * 0.16], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  })();
  const grassMat = (() => {
    const m = clouds(new THREE.MeshToonMaterial({ map: blades, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, gradientMap: grad })), ob = m.onBeforeCompile;
    const VAR = 'varying vec3 vGC, vPT; varying float vH, vSeed; varying vec4 vFl;';
    m.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, GR);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT; attribute vec3 gN; attribute vec4 aFl;\n${MEADOW}\n${VAR}`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(mat3(viewMatrix) * gN);   // the terrain normal under the tuft: shaded exactly like the ground')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 root = instanceMatrix[3].xyz; float bend = uv.y * uv.y; const vec2 wd = vec2(0.94, 0.33);
          float gust = sin(dot(root.xz, wd) * 0.21 - uT * 1.9) * 0.5 + 0.5;   // gusts roll across the whole field
          vec2 sway = wd * (0.04 + 0.14 * gust) * bend + vec2(-wd.y, wd.x) * sin(uT * 3.1 + root.x * 1.7 + root.z * 1.3) * 0.02 * bend;
          vec2 dp = root.xz - uPl.xz; float pr = (1.0 - smoothstep(0.3, 1.1, length(dp))) * step(abs(root.y - uPl.y), 1.2);
          sway += normalize(dp + 1e-4) * pr * 0.3 * uv.y;   // she parts the grass
          mat3 im3 = mat3(instanceMatrix); transformed += transpose(im3) * vec3(sway.x, -pr * 0.1 * uv.y, sway.y) / max(dot(im3[0], im3[0]), 1e-4);
          #ifdef USE_INSTANCING_COLOR
            vGC = instanceColor;
          #else
            vGC = vec3(1.0);
          #endif
          vPT = meadowTone(root.xz, vGC); vH = uv.y; vFl = aFl; vSeed = fract(root.x * 0.37 + root.z * 0.71);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${MEADOW}\n${VAR}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float fdot = 0.0;   // flower heads: a few round dots between the blades of tufts in a flower patch
          if (vFl.a > 0.0) { float ci = floor(vMapUv.x * 9.0), hr = fract(sin(ci * 12.9898 + vSeed * 78.233) * 43758.5453);
            vec2 cen = vec2((ci + 0.3 + 0.4 * fract(hr * 7.0)) / 9.0, 0.62 + 0.3 * fract(hr * 13.0));   // heads near the blade tips
            fdot = step(hr, vFl.a) * (1.0 - smoothstep(0.018, 0.026, length((vMapUv - cen) * vec2(1.1, 0.5))));
            diffuseColor.a = max(diffuseColor.a, fdot); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 col = vGC * vPT * mix(${kOf(PAL.root, PAL.mid)}, vec3(1.0), smoothstep(0.0, 0.6, vH));   // ground colour, dark root
            col = mix(col, col * ${kOf(PAL.tip, PAL.light)}, smoothstep(0.45, 1.0, vH));                   // warm yellow-green tips
            diffuseColor.rgb = mix(col * mix(vec3(1.0), sampledDiffuseColor.rgb * 1.3, 0.3), vFl.rgb, fdot); }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;   // undo the back-face flip: both sides keep the ground normal\n#endif')
        .replace('#include <aomap_fragment>', SHADE);
      sh.fragmentShader = shadeOnce(sh.fragmentShader);
    };
    m.customProgramCacheKey = () => 'grass-reel-1';
    return m;
  })();
  // the ground: brush detail everywhere, dirt where the path mask says so, a damp darker rim along it
  let pathTex = null, pathData = null;
  function makePaths(roads, extra) {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), k = S / WORLD;
    x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
    const line = (pts, w, a) => { x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = Math.max(1.5, w * 2 * k); x.beginPath(); pts.forEach(([px, pz], i) => { const X = (px + WORLD / 2) * k, Z = (pz + WORLD / 2) * k; i ? x.lineTo(X, Z) : x.moveTo(X, Z); }); x.stroke(); };
    x.shadowColor = '#fff'; x.shadowBlur = 5;
    for (const r of roads) for (const q of r.paint || [r.p]) line(q, r.w, 1);   // a road's pieces: none under its bridges
    for (const e of extra) line(e.p, e.w, 1);
    x.shadowBlur = 0;
    pathData = x.getImageData(0, 0, S, S).data;
    pathTex = new THREE.CanvasTexture(c); pathTex.colorSpace = THREE.NoColorSpace; pathTex.minFilter = THREE.LinearFilter; pathTex.generateMipmaps = false;
    pathTex.flipY = false;   // canvas rows run with z: unflipped, the ground shows each road where the map does (flipped, every road lay mirrored north-south)
    return pathTex;
  }
  const pathAt = (x, z) => { if (!pathData) return 0; const S = 1024, i = clamp(Math.floor((x + WORLD / 2) / WORLD * S), 0, S - 1), j = clamp(Math.floor((z + WORLD / 2) / WORLD * S), 0, S - 1); return pathData[(i + j * S) * 4] / 255; };
  function groundShader(sh) {
    sh.uniforms.uPath = { value: pathTex }; sh.uniforms.uDet = { value: det }; sh.uniforms.uDirt = { value: dirt }; Object.assign(sh.uniforms, GR);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uPath, uDet, uDirt;\n' + MEADOW)
      .replace('#include <common>', '#include <common>\nuniform vec4 uWF;\n' + WHEATW)   // v24: the wheat field
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 wq = vCWP.xz;
        float pm = texture2D(uPath, (wq + ${(WORLD / 2).toFixed(1)}) / ${WORLD.toFixed(1)}).r;
        float dn = texture2D(uDet, wq * 0.043).r;
        vec3 dt = texture2D(uDet, wq * 0.16).rgb * 2.0;
        float land = smoothstep(0.4, 1.4, vCWP.y);
        float mw = meadowW(vColor);
        diffuseColor.rgb = mix(diffuseColor.rgb, tutGrass(wq), mw);   // step 3: green land is the tutorial's grass colour, in its flat patches
        float gp = meadowW(vColor) * smoothstep(0.9, 1.6, vCWP.y) * (1.0 - smoothstep(0.12, 0.3, pm)) * (1.0 - smoothstep(uGF.z * 0.66, uGF.z, length(wq - uGF.xy)));
        diffuseColor.rgb *= mix(vec3(1.0), mix(TUT_BOT, vec3(1.0), 0.62), gp);   // step 7: down between the leaves the ground is the bottom colour
        diffuseColor.rgb *= mix(vec3(1.0), dt, 0.3 * land * (1.0 - 0.7 * mw));     // a hint of brush left, barely any on the meadow
        float wwg = wheatW(vColor) * land * (1.0 - smoothstep(150.0, 165.0, length(wq - vec2(200.0, 120.0)))), wrq = wq.y / uWF.w, wnr = step(1.0, uWF.z) * (1.0 - smoothstep(uWF.z * 0.75, uWF.z, length(wq - uWF.xy)));   // v24: wheat land
        diffuseColor.rgb *= 1.0 + wwg * 0.035 * sin(wq.y * 1.96) * (1.0 - smoothstep(0.3, 1.0, fwidth(wq.y * 1.96)));   // faint broad stripes along the rows, far off too
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.7, 0.55) * (1.0 - 0.12 * (1.0 - smoothstep(0.25, 0.6, fwidth(wrq))) * (0.5 + 0.5 * cos(wrq * 6.2832))), wwg * wnr);   // near her: soil between the stalks, darker between two rows
        float e = smoothstep(0.34, 0.6, pm + (dn - 0.5) * 0.55) * land;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.78, 0.7), smoothstep(0.12, 0.3, pm) * (1.0 - e) * 0.7 * land);
        vec3 dc = pathTone(wq);   // pink-tan path in the patch's flat tones
        diffuseColor.rgb = mix(diffuseColor.rgb, dc, e); }`)
      .replace('#include <aomap_fragment>', SHADE)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (vCWP.y < -0.15) {   // under the water: drifting light patches; the floor cooler and bluer with depth
        vec2 cq = vCWP.xz * 0.3; float dp = clamp(-vCWP.y / 5.0, 0.0, 1.0);
        float c = cn(cq + uT * vec2(0.09, 0.05)) * cn(cq * 1.7 - uT * vec2(0.06, 0.11));
        totalEmissiveRadiance += vec3(0.45, 0.7, 0.55) * smoothstep(0.32, 0.52, c) * (1.0 - dp * 0.5) * 0.55;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.82, 0.92), dp); }`);
    sh.fragmentShader = shadeOnce(sh.fragmentShader);
  }
  return { shadeOnce, TUT, det, dirt, leaf, strand, blades, leafMat, pineMat, bushMat, crownGeo, bushGeo, trunkGeo, pineGeo, rockGeo, rockMat, grassGeo, grassMat, makePaths, pathAt, groundShader, GR, PAL, MEADOW, SHADE, kOf, v3k, pathTex: () => pathTex };
})();

// ---------------- terrain: a big painted valley, 1280 m across ----------------
// one height grid for the whole world (2 m apart: physics, the map and the AI never wait), the ground drawn in 64 m chunks near her
// and one coarse mesh for everything far away
const WORLD = 1280, WH = WORLD / 2, STEP = 4, SEG = WORLD / STEP, G1 = SEG + 1, SIZE = WORLD;
const WATER = 0;
const LAKE = { x: 40, z: -300, rx: 130, rz: 90 };
// v24: her own plot, 30 x 30 m outside the south-east of the village (cell edges at odd metres); the gate looks at the south street
const PLOT = { x0: 11, z0: 33, x1: 41, z1: 63, gx: 11, gz: 48 };
const TOWN_LANES = [{ w: 2.6, p: [[2, -11], [2, -64]] }, { w: 2.6, p: [[2, 15], [2, 64]] }, { w: 2.6, p: [[-11, 2], [-64, 2]] }, { w: 2.6, p: [[15, 2], [64, 2]] }, { w: 1.2, p: [[5, PLOT.gz], [PLOT.gx + 1, PLOT.gz]] },   // four streets to the gates, a lane to her plot
  ...[-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10, 12, 14].map((z) => ({ w: 1.4, p: [[-10, z], [14, z]] }))];   // the paved square: no grass comes through
const SHADOWZ = { x: -420, z: 380, r: 60 };
const RIVER = [[60, -210], [140, -120], [260, -40], [400, 20], [580, 40]];
// the roads (v24): smooth curves through control points planned over the ground (gentle grades, hairpins up the mountain, square
// to the river at the bridge). Each starts at a village gate or on another road and ends at a place; `to` and `from` (default
// "Селото") are the names its two ends get on the fingerposts. `p` is the curve sampled every ~4 m: painting, roadD, the graph
const GATES = [[2, -64], [64, 2], [2, 64], [-64, 2]];   // N E S W: the village's own paths end here and the roads begin
const ROADS = [
  { w: 3, to: 'Езерото', c: [[2, -64], [36, -124], [36, -144], [24, -170], [32, -196], [44, -209]] },   // north road down to the lake pier
  { w: 2, g: 0.36, to: 'Връх Снежанка', c: [[24, -170], [0, -192], [-44, -192], [-70, -205], [-80, -216], [-108, -272], [-108, -360], [-128, -400], [-128, -436], [-108, -436], [-92, -428], [-52, -428], [0, -404], [20, -404], [36, -412], [48, -412], [58, -414], [67, -422], [66, -436], [50, -440], [32, -438], [16, -444], [-8, -468], [-16, -472], [4, -472], [20, -464], [32, -464], [40, -470]] },   // round the lake's west shore and up the mountain
  { w: 3, to: 'Вятърната могила', c: [[64, 2], [100, 40], [148, 64], [160, 88], [240, 166]] },   // east road to the windmill hill
  { w: 2.5, to: 'Руините на вятъра', c: [[148, 64], [280.5, -5], [284.7, -14.7], [295.3, -39.5], [299.5, -49.2], [336, -48], [424, -96], [472, -152], [464, -164], [436, -136], [400, -124], [380, -140], [364, -171]] },   // over the bridge and up round the ruins hill
  { w: 2, to: 'Източните скали', c: [[240, 166], [256, 176], [428, 176], [440, 168], [480, 76], [492, 68], [528, 66]] },   // on from the windmill to the cliffs
  { w: 3, to: 'Цветните ливади', c: [[-64, 2], [-118, 30], [-148, 32], [-172, 24], [-188, 32], [-212, 64], [-276, 88], [-284, 136]] },   // west road to the meadows
  { w: 2.5, to: 'Сенчестите хълмове', c: [[-284, 136], [-376, 312], [-406, 356]] },   // on from the meadows to the shadow hills
  { w: 2.5, to: 'Боровата гора', c: [[-118, 30], [-116, -4], [-128, -28], [-168, -52], [-190, -84], [-196, -136], [-204, -176], [-220, -208], [-272, -236], [-280, -252], [-300, -264], [-326, -252]] },   // past the fire stone into the pine forest
  { w: 2, from: 'Боровата гора', to: 'Езерото', c: [[-190, -84], [-168, -112], [-136, -128], [-124, -144], [-124, -158], [-108, -184], [-70, -205]] },   // from the forest road past the light stone to the lake road
  { w: 3, to: 'Южният плаж', c: [[2, 64], [-16, 104], [-16, 172], [48, 304], [48, 412], [2, 474]] },   // south road to the beach
];
const PIERS = [{ a: [44, -209], b: [44, -252], w: 2.6 }];   // the north road ends on a pier out into the lake (its tip is 48 m from the middle)
function crPath(P, ds = 4) {   // a centripetal Catmull-Rom curve through P, a point about every ds metres; every control point is kept exactly
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p1 = P[i], p2 = P[i + 1], p0 = i ? P[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = i + 2 < P.length ? P[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const tj = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]))), t1 = tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3);
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / ds));
    for (let k = 0; k < n; k++) {
      const t = t1 + (t2 - t1) * k / n, q = [0, 0];
      for (let c = 0; c < 2; c++) {
        const A1 = ((t1 - t) * p0[c] + t * p1[c]) / t1, A2 = ((t2 - t) * p1[c] + (t - t1) * p2[c]) / (t2 - t1), A3 = ((t3 - t) * p2[c] + (t - t2) * p3[c]) / (t3 - t2);
        q[c] = ((t2 - t) * ((t2 - t) * A1 + t * A2) / t2 + (t - t1) * ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1)) / (t2 - t1);
      }
      out.push(q);
    }
  }
  out.push(P[P.length - 1].slice()); return out;
}
for (const r of ROADS) {
  r.p = crPath(r.c); r.from = r.from || 'Селото';
  // where the curve dips into the river's channel (13.4 m from its middle line) a bridge carries it from bank top to bank top: not painted, not graded
  r.br = []; r.bs = new Uint8Array(r.p.length); let i0 = -1;
  for (let i = 0; i < r.p.length; i++) { const wet = polyD(r.p[i][0], r.p[i][1], RIVER) < 13.4; if (wet && i0 < 0) i0 = Math.max(0, i - 1); if (!wet && i0 >= 0) { r.br.push([i0, i]); r.bs.fill(1, i0, i); i0 = -1; } }
  r.paint = []; let s = 0; for (const [a, b] of r.br) { r.paint.push(r.p.slice(s, a + 1)); s = b; } r.paint.push(r.p.slice(s));
}
ART.makePaths(ROADS, TOWN_LANES);   // v24: the village's streets, its square and the lane to her plot
// every road piece listed in the 16 m cells it passes near (its width + 12 m; a piece in a deep cut also where its wider banks reach): roadD and the grading look only there
const RG = { S: 16, N: WORLD / 16, cells: new Array((WORLD / 16) ** 2).fill(null) };
ROADS.forEach((r, ri) => { for (let i = 0; i < r.p.length - 1; i++) {
  const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], m = r.w + 12, c0 = (v) => clamp(Math.floor((v + WH) / RG.S), 0, RG.N - 1);
  for (let cz = c0(Math.min(az, bz) - m); cz <= c0(Math.max(az, bz) + m); cz++) for (let cx = c0(Math.min(ax, bx) - m); cx <= c0(Math.max(ax, bx) + m); cx++) (RG.cells[cx + cz * RG.N] ||= []).push(ri * 4096 + i);
} });
const GRADE = { on: false, ms: 0 };   // on once each road knows its own smoothed level (heightFn then cuts and fills the ground to it)
function polyD(x, z, pts) {
  let b = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < b) b = d;
  }
  return b;
}
function roadD(x, z) {   // metres from the nearest road's edge (negative on it); 99 when no road is within 12 m (sqrt, not hypot: this runs a lot)
  const L = RG.cells[clamp(Math.floor((x + WH) / RG.S), 0, RG.N - 1) + clamp(Math.floor((z + WH) / RG.S), 0, RG.N - 1) * RG.N]; if (!L) return 99;
  let b = 99;
  for (const k of L) {
    const r = ROADS[k >> 12], i = k & 4095, ax = r.p[i][0], az = r.p[i][1], dx = r.p[i + 1][0] - ax, dz = r.p[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, e = b + r.w;
    if (e > 0 && ex * ex + ez * ez < e * e) b = Math.sqrt(ex * ex + ez * ez) - r.w;
  }
  return b;
}
function roadGrade(x, z, h) {   // the ground under a road and a few metres beside it moves to the road's own smooth level (a cut of at most 9 m, a bank of 4)
  const L = RG.cells[clamp(Math.floor((x + WH) / RG.S), 0, RG.N - 1) + clamp(Math.floor((z + WH) / RG.S), 0, RG.N - 1) * RG.N]; if (!L) return h;
  let s = 0, ws = 0, m = 0;
  for (const k of L) {
    const r = ROADS[k >> 12], i = k & 4095; if (!r.ph || r.bs[i]) continue;
    const ax = r.p[i][0], az = r.p[i][1], dx = r.p[i + 1][0] - ax, dz = r.p[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d2 = ex * ex + ez * ez, wo = r.wb[i] + (r.wb[i + 1] - r.wb[i]) * t;
    if (d2 >= wo * wo) continue;   // most pieces in a cell are too far to matter
    const d = Math.sqrt(d2); let g = 1 - sstep(r.w + 0.6, wo, d); if (g <= 0) continue; if (g > m) m = g;
    g /= 1 + (d / (r.w + 1)) ** 3;   // the nearest road decides: at a hairpin the leg above does not lift the one below
    s += g * (r.ph[i] + (r.ph[i + 1] - r.ph[i]) * t); ws += g;
  }
  if (!ws) return h;
  return h + clamp(s / ws - h, -9, 4) * m * sstep(8.5, 13, riverD(x, z)) * sstep(60, 68, Math.sqrt(x * x + z * z));   // never in the river's channel, never inside the village (its gates stand at 64 m)
}
// the roads as a graph (v22): a mount carries her along them to a place she picks
const ROADNET = (() => {
  const N = [];
  const node = (x, z) => { for (let i = 0; i < N.length; i++) if (Math.abs(N[i].x - x) < 3 && Math.abs(N[i].z - z) < 3) return i; N.push({ x, z, adj: [] }); return N.length - 1; };
  const link = (a, b) => { if (a === b || N[a].adj.some((q) => q[0] === b)) return; const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z); N[a].adj.push([b, d]); N[b].adj.push([a, d]); };
  const line = (pts) => { let prev = null; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6)); for (let k = i ? 1 : 0; k <= n; k++) { const id = node(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (prev !== null) link(prev, id); prev = id; } } };
  line([[-64, 2], [64, 2]]); line([[2, -64], [2, 64]]); line([[2, PLOT.gz], [PLOT.gx + 2, PLOT.gz]]);   // v24: the two streets through the village, gate to gate, and the lane to her plot
  for (const r of ROADS) line(r.p);
  for (const pr of PIERS) { const L = Math.hypot(pr.b[0] - pr.a[0], pr.b[1] - pr.a[1]); line([pr.a, [pr.b[0] + (pr.a[0] - pr.b[0]) * 2 / L, pr.b[1] + (pr.a[1] - pr.b[1]) * 2 / L]]); }   // v24: a trip to the lake ends near the pier's tip, still on its boards
  for (const r of ROADS) for (const q of [r.p[0], r.p[r.p.length - 1]]) {   // a road that starts beside a lane joins it
    const a = node(q[0], q[1]); let b = -1, bd = 9; for (let i = 0; i < N.length; i++) { if (i === a) continue; const d = Math.hypot(N[i].x - q[0], N[i].z - q[1]); if (d < bd && !N[a].adj.some((e) => e[0] === i)) { bd = d; b = i; } } if (b >= 0) link(a, b);
  }
  for (let pass = 0; pass < 8; pass++) {   // every road joins the rest: a piece left apart is tied to its nearest neighbour
    const comp = new Int32Array(N.length).fill(-1); let nc = 0;
    for (let i = 0; i < N.length; i++) if (comp[i] < 0) { const st = [i]; comp[i] = nc; while (st.length) { const u = st.pop(); for (const [v] of N[u].adj) if (comp[v] < 0) { comp[v] = nc; st.push(v); } } nc++; }
    if (nc < 2) break;
    let ba = -1, bb = -1, bd = 60; for (let i = 0; i < N.length; i++) if (comp[i] !== 0) for (let j = 0; j < N.length; j++) if (comp[j] === 0) { const d = Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z); if (d < bd) { bd = d; ba = i; bb = j; } }
    if (ba < 0) break; link(ba, bb);
  }
  const nearest = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < N.length; i++) { const d = Math.hypot(N[i].x - x, N[i].z - z); if (d < bd) { bd = d; b = i; } } return [b, bd]; };
  function route(sx, sz, gx, gz) {   // points from her to the goal: onto the nearest road, along the roads, off at the road nearest the goal
    const [a] = nearest(sx, sz), [b, bd] = nearest(gx, gz);
    const dist = new Float64Array(N.length).fill(Infinity), from = new Int32Array(N.length).fill(-1), done = new Uint8Array(N.length); dist[a] = 0;
    const hp = [[0, a]], up = (k) => { while (k) { const q = (k - 1) >> 1; if (hp[q][0] <= hp[k][0]) break; [hp[q], hp[k]] = [hp[k], hp[q]]; k = q; } }, down = () => { let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === k) return; [hp[m], hp[k]] = [hp[k], hp[m]]; k = m; } };
    while (hp.length) { const [ud, u] = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; down(); } if (done[u]) continue; if (u === b) break; done[u] = 1; for (const [v, w] of N[u].adj) if (ud + w < dist[v]) { dist[v] = ud + w; from[v] = u; hp.push([dist[v], v]); up(hp.length - 1); } }   // v24: a heap, the network has ~900 points now
    const out = []; for (let k = b; k >= 0; k = from[k]) out.push({ x: N[k].x, z: N[k].z }); out.reverse();
    if (!isFinite(dist[b]) || Math.hypot(sx - gx, sz - gz) < bd + 10) return [{ x: gx, z: gz }];   // no road helps: straight there
    while (out.length > 1 && Math.hypot(out[1].x - sx, out[1].z - sz) < Math.hypot(out[0].x - sx, out[0].z - sz) + 2 && Math.hypot(out[1].x - out[0].x, out[1].z - out[0].z) < 8) out.shift();
    if (terrainH(gx, gz) > WATER || bridgeAt(gx, gz) !== null) out.push({ x: gx, z: gz });   // v24: a goal out in the water (the lake's middle): the trip ends where the road does, on the pier
    return out;
  }
  return { N, route, nearest };
})();
// bridges (v22): wherever a road meets the river a wooden bridge carries it over; you walk and ride across it
const BRIDGES = [];
function bridgeAt(x, z) {   // the deck height here, or null
  for (const b of BRIDGES) { const dx = x - b.x, dz = z - b.z, a = dx * b.d.x + dz * b.d.z, sd = Math.abs(dx * b.d.z - dz * b.d.x); if (sd < b.w / 2 && a > -b.L / 2 && a < b.L / 2) return b.y(a); }
  return null;
}
function makeBridges() {   // v24: a bridge for every river crossing (straight, bank top to bank top, the road's own line) and the lake pier
  const wood = toon(0x9a6a3e), dark = toon(0x6e4a2a), stone = toon(0xa9aeb8), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const deck = (B) => {   // planks, rail posts and rails, legs down to the bed where the deck stands high, stone feet at a bridge's ends
    const { x: cx, z: cz, d, L: BL, w, y } = B, yaw = Math.atan2(d.x, d.z), n = Math.ceil(BL / 0.55), g = new THREE.Group(), legs = [];
    const side = (a, sd, o = 0.1) => [cx + d.x * a + d.z * sd * (w / 2 - o), cz + d.z * a - d.x * sd * (w / 2 - o)];
    const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(w, 0.16, 0.5), wood, n);
    for (let k = 0; k < n; k++) {
      const a = -BL / 2 + (k + 0.5) * BL / n, y0 = y(a), sl = Math.atan2(y(a + 0.25) - y(a - 0.25), 0.5);
      q.setFromEuler(new THREE.Euler(-sl, yaw, ((k * 7) % 5 - 2) * 0.01, 'YXZ')); m.compose(new V3(cx + d.x * a, y0 - 0.08, cz + d.z * a), q, new V3(1, 1, 1)); planks.setMatrixAt(k, m);
    }
    const np = Math.max(2, Math.round(BL / 1.6));
    for (let k = 0; k <= np; k++) { const a = -BL / 2 + 0.3 + (BL - 0.6) * k / np; for (const sd of [-1, 1]) { const [px, pz] = side(a, sd); legs.push([px, y(a) - 0.05, y(a) + 0.98, pz, 0.16]); } }
    for (let a = -BL / 2 + 2.5; a < BL / 2 - 2; a += B.pier ? 3.2 : 4.4) for (const sd of [-1, 1]) {   // trestles: where the deck stands more than a metre over the ground or the bed
      const [px, pz] = side(a, sd, 0.25), gy = terrainH(px, pz); if (y(a) - gy > 0.9) legs.push([px, gy - 0.6, y(a) - 0.14, pz, 0.26]);
    }
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, legs.length); q.setFromEuler(new THREE.Euler(0, yaw, 0));
    legs.forEach(([px, y0, y1, pz, t], i) => { m.compose(new V3(px, (y0 + y1) / 2, pz), q, new V3(t, y1 - y0, t)); posts.setMatrixAt(i, m); });
    planks.castShadow = posts.castShadow = true; planks.receiveShadow = true; g.add(planks, posts);
    for (const sd of [-1, 1]) {   // a hand rail on each side that follows the deck
      const pts = []; for (let k = 0; k <= 16; k++) { const a = -BL / 2 + 0.3 + (BL - 0.6) * k / 16, [px, pz] = side(a, sd); pts.push(new V3(px, y(a) + 0.92, pz)); }
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.06, 5), dark); rail.castShadow = true; g.add(rail);
    }
    if (!B.pier) for (const sd of [-1, 1]) { const a = sd * (BL / 2 - 0.9), f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.8, 1.8), stone); f.position.set(cx + d.x * a, y(a) - 1.0, cz + d.z * a); f.rotation.y = yaw; f.castShadow = f.receiveShadow = true; g.add(f); }
    scene.add(g);
  };
  for (const r of ROADS) for (const [ia, ib] of r.br) {   // the deck runs on 1.2 m into each bank, so its ends meet the road
    const A = r.p[ia], E = r.p[ib], L0 = Math.hypot(E[0] - A[0], E[1] - A[1]), d = { x: (E[0] - A[0]) / L0, z: (E[1] - A[1]) / L0 };
    const BL = L0 + 2.4, h0 = terrainH(A[0] - d.x * 1.2, A[1] - d.z * 1.2), h1 = terrainH(E[0] + d.x * 1.2, E[1] + d.z * 1.2), arch = Math.min(1.2, L0 * 0.04);   // its ends rest on the ground at its tips
    const y = (a) => { const t = clamp(a / BL + 0.5, 0, 1); return lerp(h0, h1, t) + 0.1 + arch * Math.sin(Math.PI * t); };
    const B = { x: (A[0] + E[0]) / 2, z: (A[1] + E[1]) / 2, d, L: BL, w: Math.min(1.4 * r.w + 0.7, 4.6), y }; BRIDGES.push(B); deck(B);
  }
  for (const pr of PIERS) {   // on the bank the boards lie on the ground, over the water they stand level a metre up
    const L0 = Math.hypot(pr.b[0] - pr.a[0], pr.b[1] - pr.a[1]), d = { x: (pr.b[0] - pr.a[0]) / L0, z: (pr.b[1] - pr.a[1]) / L0 }, cx = (pr.a[0] + pr.b[0]) / 2, cz = (pr.a[1] + pr.b[1]) / 2;
    const B = { x: cx, z: cz, d, L: L0, w: pr.w, pier: true, y: (a) => Math.max(WATER + 1.0, terrainH(cx + d.x * a, cz + d.z * a) + 0.1) }; BRIDGES.push(B); deck(B);
  }
  makeSigns();
}
// fingerposts (v24): at every gate and junction a post with a board for each way, the name of the place that road leads to on it
const SIGNS = [];
function makeSigns() {
  const real = ROADS.filter((r) => !r.stub), J = [];
  const idx = (r, q) => { let b = -1, bd = 1.5; r.p.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; b = i; } }); return b; };
  const way = (r, i, s) => { const k = clamp(i + s * 3, 0, r.p.length - 1), dx = r.p[k][0] - r.p[i][0], dz = r.p[k][1] - r.p[i][1], L = Math.hypot(dx, dz) || 1; return [dx / L, dz / L]; };
  const add = (j, dir, names) => { let b = j.b.find((o) => o.dir[0] * dir[0] + o.dir[1] * dir[1] > 0.9); if (!b) j.b.push(b = { dir, names: [] }); for (const n of names) if (!b.names.includes(n) && b.names.length < 3) b.names.push(n); };
  const branches = (r) => real.filter((o) => o !== r && idx(r, o.c[0]) > 0).map((o) => o.to);   // from a gate: the roads that leave this one further on
  for (const r of real) for (const end of [0, 1]) {
    const q = end ? r.c[r.c.length - 1] : r.c[0], gate = GATES.find((g) => Math.hypot(g[0] - q[0], g[1] - q[1]) < 1.5), hosts = real.filter((o) => o !== r && idx(o, q) >= 0);
    if (!gate && !hosts.length) continue;   // a road's own end at its place
    let j = J.find((k) => Math.hypot(k.x - q[0], k.z - q[1]) < 1.5); if (!j) J.push(j = { x: q[0], z: q[1], b: [], w: 0 });
    j.w = Math.max(j.w, r.w); add(j, way(r, end ? r.p.length - 1 : 0, end ? -1 : 1), end ? [r.from] : gate ? [r.to, ...branches(r)] : [r.to]);
    if (gate) { const L = Math.hypot(q[0], q[1]); add(j, [-q[0] / L, -q[1] / L], ['Площада']); }
    for (const o of hosts) { const i = idx(o, q); j.w = Math.max(j.w, o.w); if (i < o.p.length - 1) add(j, way(o, i, 1), [o.to]); if (i > 0) add(j, way(o, i, -1), [o.from]); }
  }
  // one atlas: a row of wood with the name for each place; the arrow shape is the board's own outline
  const names = [...new Set(J.flatMap((j) => j.b.flatMap((b) => b.names)))], CW = 512, CHh = 104, cv = document.createElement('canvas'); cv.width = CW; cv.height = CHh * names.length;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const x = cv.getContext('2d'), F = (s) => `900 ${s}px Nunito, 'Arial Rounded MT Bold', system-ui, sans-serif`;
  names.forEach((n, i) => { const y0 = i * CHh; x.fillStyle = '#9a6a3e'; x.fillRect(0, y0, CW, CHh); x.fillStyle = 'rgba(60,34,14,0.2)'; for (let k = 0; k < 4; k++) x.fillRect(0, y0 + 12 + k * 22 + (k * 7) % 5, CW, 3);
    x.fillStyle = 'rgba(50,28,12,0.6)'; x.fillRect(0, y0, CW, 6); x.fillRect(0, y0 + CHh - 6, CW, 6); });
  // the names come a few seconds in, one board a frame: canvas text is the slow part (80+ ms at once at start-up), plain wood is not
  const letter = () => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.fillStyle = '#fff1d2';
    const lines = names.map((n) => { const w = n.split(' '); let b = [n]; for (let k = 1; k < w.length; k++) { const p = [w.slice(0, k).join(' '), w.slice(k).join(' ')]; if (b.length < 2 || Math.max(...p.map((t) => t.length)) < Math.max(...b.map((t) => t.length))) b = p; } return b; });   // two words, two lines: the letters can be bigger
    x.font = F(44); const fs = Math.min(44, Math.floor(44 * 370 / Math.max(...lines.flat().map((t) => x.measureText(t).width)))); x.font = F(fs);   // one size for all: each new size costs the phone its own glyphs
    let i = 0; const one = () => { if (i >= names.length) { tex.needsUpdate = true; return; } const L = lines[i], cy = i * CHh + CHh / 2 + 3; L.forEach((t, j) => { const ty = cy + (j - (L.length - 1) / 2) * fs * 0.9; x.lineWidth = 10; x.strokeStyle = 'rgba(46,24,8,0.9)'; x.strokeText(t, CW / 2, ty); x.lineWidth = 3.5; x.strokeStyle = '#fff1d2'; x.strokeText(t, CW / 2, ty); x.fillText(t, CW / 2, ty); }); i++; requestAnimationFrame(one); };   // light letters, dark edge, a light stroke for thick letters whatever weight the font gives: they still read when the board is small
    one();
  };
  setTimeout(() => (document.fonts ? document.fonts.ready : Promise.resolve()).then(letter), 2500);
  const BLn = 2.5, TIP = 0.32, BH = BLn * CHh / CW, pos = [], nor = [], uv = [], posts = [];
  for (const j of J) {
    const ang = j.b.map((b) => Math.atan2(b.dir[1], b.dir[0])).sort((a, b) => a - b); let gap = -1, mid = 0;
    ang.forEach((a, i) => { const nx = i + 1 < ang.length ? ang[i + 1] : ang[0] + Math.PI * 2; if (nx - a > gap) { gap = nx - a; mid = a + (nx - a) / 2; } });
    const px = j.x + Math.cos(mid) * (j.w + 1.6), pz = j.z + Math.sin(mid) * (j.w + 1.6), gy = terrainH(px, pz), boards = j.b.flatMap((b) => b.names.map((n) => [b.dir, n]));
    const top = 1.3 + boards.length * 0.56, pg = new THREE.BoxGeometry(0.16, top + 0.5, 0.16); pg.translate(px, gy + (top + 0.5) / 2 - 0.3, pz); posts.push(pg);
    SIGNS.push({ x: px, z: pz, names: boards.map((b) => b[1]) });
    boards.forEach(([dir, n], k) => {
      const X = [dir[0], 0, dir[1]], Z = [-dir[1], 0, dir[0]], y = gy + top - 0.32 - k * 0.56, row = names.indexOf(n), v1 = 1 - row * CHh / cv.height, v0 = 1 - (row + 1) * CHh / cv.height;
      const P = [[0.1, -BH / 2], [0.1 + BLn - TIP, -BH / 2], [0.1 + BLn, 0], [0.1 + BLn - TIP, BH / 2], [0.1, BH / 2]];
      for (const s of [1, -1]) {   // the front, then the back: both read left to right
        const tri = s > 0 ? [0, 1, 2, 0, 2, 4, 2, 3, 4] : [0, 2, 1, 0, 4, 2, 2, 4, 3];
        for (const t of tri) { const [lx, ly] = P[t], u = (lx - 0.1) / BLn; pos.push(px + X[0] * lx + Z[0] * 0.03 * s, y + ly, pz + X[2] * lx + Z[2] * 0.03 * s); nor.push(Z[0] * s, 0, Z[2] * s); uv.push(s > 0 ? u : 1 - u, v0 + (ly / BH + 0.5) * (v1 - v0)); }
      }
    });
  }
  if (!pos.length) return;
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const boardM = new THREE.Mesh(bg, clouds(new THREE.MeshToonMaterial({ map: tex, gradientMap: grad }))), postM = new THREE.Mesh(mergeGeometries(posts), toon(0x6e4a2a));
  boardM.castShadow = postM.castShadow = true; boardM.receiveShadow = postM.receiveShadow = true; boardM.name = 'signs'; scene.add(boardM, postM);
}
function roadMap(cx, S) {   // on the map: the bridges and the pier, which stand where the water colour would hide the road
  const k = S / WORLD; cx.save(); cx.lineCap = 'butt'; cx.strokeStyle = '#8a5a34';
  for (const b of BRIDGES) { cx.lineWidth = Math.max(2.5, b.w * k * 1.4); cx.beginPath(); cx.moveTo((b.x - b.d.x * b.L / 2 + WH) * k, (b.z - b.d.z * b.L / 2 + WH) * k); cx.lineTo((b.x + b.d.x * b.L / 2 + WH) * k, (b.z + b.d.z * b.L / 2 + WH) * k); cx.stroke(); }
  cx.restore();
}
const riverD = (x, z) => (x < 14 || z < -256 || z > 86) ? 99 : polyD(x, z, RIVER);   // the cut-off lies past the 45 m the banks reach: no step in the ground at its edge
function heightFn(x, z) {
  const n1 = fbm(x * 0.0025 + 3.1, z * 0.0025 - 7.3), n2 = fbm(x * 0.004 - 11, z * 0.004 + 5), n3 = fbm(x * 0.016 + 3.1, z * 0.016 - 7.3);
  let h = 7 + (n1 - 0.5) * 34 + Math.max(0, n2 - 0.5) * 70 + (n3 - 0.5) * 7;
  const dm = Math.hypot((x - 60) / 1.15, z + 560);
  h += 125 * Math.exp(-(dm / 165) * (dm / 165)) * (0.75 + 0.5 * n2);                    // Връх Снежанка
  h += 70 * sstep(-430, -610, z) * (0.8 + 0.4 * n2);                                    // the mountain wall closes the north
  h += 24 * Math.exp(-((x - 240) ** 2 + (z - 170) ** 2) / 2900);                        // the windmill hill
  h = lerp(h, 5 + (n3 - 0.5) * 3, 0.75 * (1 - sstep(90, 170, Math.hypot(x - 200, z - 120))));   // the wheat fields lie gently
  h = lerp(h, 42 + (n3 - 0.5) * 1.5, 1 - sstep(55, 110, Math.hypot(x - 380, z + 180)));   // the ruins plateau
  if (x > 400) h = lerp(h, Math.max(h, 30 + (n3 - 0.5) * 8), sstep(430, 500, x) * sstep(-360, -290, z) * (1 - sstep(380, 440, z)));   // the east cliffs
  h = lerp(h, 1.2 + (n3 - 0.5) * 1.6, 1 - sstep(90, 165, Math.hypot(x, z - 500)));         // the south beach
  const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  if (e < 1.5) h = lerp(h, -5 + (n3 - 0.5) * 2, 1 - sstep(0.78, 1.18, e));                // the mirror lake
  const dr = riverD(x, z);
  if (dr < 45) { h = lerp(h, Math.min(h, 2.4 + dr * 0.22), 1 - sstep(16, 44, dr)); h = lerp(h, -1.6, 1 - sstep(5, 13, dr)); }   // the river, its banks low
  h = lerp(h, 2.0, 1 - sstep(70, 112, Math.hypot(x, z)));                               // the village meadow stays flat: old saves keep their houses level
  h = lerp(h, 2.0, 1 - sstep(3, 14, Math.max(PLOT.x0 - x, x - PLOT.x1, PLOT.z0 - z, z - PLOT.z1)));   // v24: her plot is level ground
  if (GRADE.on) h = roadGrade(x, z, h);   // v24: the roads cut and fill their way, gently
  // the coast: a rounded square, wobbly, no coast under the mountains of the north
  const sx = Math.abs(x) / 560, sz = Math.abs(z) / 560, rc = Math.pow(sx ** 4 + sz ** 4, 0.25) * 560 + (fbm(x * 0.006 + 20, z * 0.006 - 4) - 0.5) * 90;
  const north = sstep(-360, -440, z) * (1 - sstep(420, 520, Math.abs(x))), cliff = sstep(430, 490, x) * sstep(-340, -290, z) * (1 - sstep(390, 440, z)), wdt = lerp(48, 9, cliff);
  h = lerp(h, -8, sstep(555 - wdt, 562, rc) * (1 - north));
  return h;
}
{ // v24: each road's own level: the ground along it smoothed over about 40 m each way, then held to a gentle grade (a mountain
  // road may climb more). A road that starts or ends on another starts at that road's level; one at a gate starts on the ground.
  // Where the level leaves the ground by more than 2.5 m the cut or bank beside it is spread wider, so it stays a slope and not a wall
  const t0 = performance.now();
  ROADS.forEach((r, ri) => { if (r.stub) return;
    const n = r.p.length, raw = r.p.map(([x, z]) => heightFn(x, z)), ph = r.ph = new Float32Array(n), span = (f) => { for (const [a, b] of r.br) for (let i = a + 1; i < b; i++) f[i] = lerp(f[a], f[b], (i - a) / (b - a)); };
    span(raw);
    for (let i = 0; i < n; i++) { let s = 0, ws = 0; for (let k = -10; k <= 10; k++) { const w = 11 - Math.abs(k); s += raw[clamp(i + k, 0, n - 1)] * w; ws += w; } ph[i] = Math.max(s / ws, 1.5); }
    const pin = (q) => { for (const o of ROADS.slice(0, ri)) { if (!o.ph) continue; const k = o.p.findIndex((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5); if (k >= 0) return o.ph[k]; } return null; };
    ph[0] = pin(r.c[0]) ?? raw[0]; ph[n - 1] = pin(r.c[r.c.length - 1]) ?? raw[n - 1];
    const G = r.g || 0.25, lim = (i, j) => { const d = Math.hypot(r.p[i][0] - r.p[j][0], r.p[i][1] - r.p[j][1]) * G; ph[i] = clamp(ph[i], ph[j] - d, ph[j] + d); };
    for (let pass = 0; pass < 2; pass++) { for (let i = 1; i < n - 1; i++) lim(i, i - 1); for (let i = n - 2; i > 0; i--) lim(i, i + 1); }
    span(ph);
    r.wb = new Float32Array(n); for (let i = 0; i < n; i++) r.wb[i] = r.w + 7 + Math.min(11, Math.max(0, Math.abs(ph[i] - raw[i]) - 2.5) * 1.6);
    for (let i = 0; i < n - 1; i++) { const m = Math.max(r.wb[i], r.wb[i + 1]) + 1; if (m <= r.w + 12) continue; const key = ri * 4096 + i, c0 = (v) => clamp(Math.floor((v + WH) / RG.S), 0, RG.N - 1), [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      for (let cz = c0(Math.min(az, bz) - m); cz <= c0(Math.max(az, bz) + m); cz++) for (let cx = c0(Math.min(ax, bx) - m); cx <= c0(Math.max(ax, bx) + m); cx++) { const L = (RG.cells[cx + cz * RG.N] ||= []); if (!L.includes(key)) L.push(key); } }
  });
  GRADE.on = true; GRADE.ms = performance.now() - t0;
}
const HG = new Float32Array(G1 * G1); window.__czT = { t0: performance.now() };
for (let iz = 0; iz < G1; iz++) for (let ix = 0; ix < G1; ix++) HG[ix + iz * G1] = heightFn(ix * STEP - WH, iz * STEP - WH);
window.__czT.hg = performance.now();
// the ground under the water as a texture, one byte per height-grid point (-6..+2 m): the water reads its depth from it
const DEPTHT = (() => { const d = new Uint8Array(G1 * G1); for (let i = 0; i < d.length; i++) d[i] = clamp(Math.round((HG[i] + 6) / 8 * 255), 0, 255);
  const t = new THREE.DataTexture(d, G1, G1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
function terrainH(x, z) {
  const gx = clamp((x + WH) / STEP, 0, SEG - 1e-4), gz = clamp((z + WH) / STEP, 0, SEG - 1e-4);
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const A = HG[ix + iz * G1], B = HG[ix + (iz + 1) * G1], C = HG[ix + 1 + (iz + 1) * G1], D = HG[ix + 1 + iz * G1];
  return fx + fz <= 1 ? A + (D - A) * fx + (B - A) * fz : C + (B - C) * (1 - fx) + (D - C) * (1 - fz);
}
function surfAt(x, z, y) {
  const h = terrainH(x, z);
  if (y > h + 0.08) return 'wood';
  if (h < WATER - 0.05) return 'wade';
  if (h > 118) return 'snow';
  if (h < 0.9 && REG.village(x, z) < 0.5) return 'sand';   // the same thresholds as biomeColor
  if (ART.pathAt(x, z) > 0.4 || roadD(x, z) < 0.6) return 'dirt';
  if (slopeAt(x, z) > 0.7 || h > 85) return 'rock';
  return 'grass';
}
const slopeAt = (x, z) => Math.hypot(terrainH(x + 0.7, z) - terrainH(x - 0.7, z), terrainH(x, z + 0.7) - terrainH(x, z - 0.7)) / 1.4;
// regions: how much of each a spot belongs to (0..1)
const REG = {
  forest: (x, z) => 1 - sstep(150, 240, Math.hypot(x + 330, z + 260)),
  meadow: (x, z) => 1 - sstep(130, 220, Math.hypot(x + 300, z - 150)),
  fields: (x, z) => 1 - sstep(110, 160, Math.hypot(x - 200, z - 120)),
  village: (x, z) => 1 - sstep(60, 90, Math.hypot(x, z)),
  shadow: (x, z) => 1 - sstep(SHADOWZ.r - 10, SHADOWZ.r + 25, Math.hypot(x - SHADOWZ.x, z - SHADOWZ.z)),
};
const BC = { sand: new THREE.Color(0xf0d9a0), g1: new THREE.Color(0x5fa36c), g2: new THREE.Color(0x4a8c68), g3: new THREE.Color(0x8fc777), forest: new THREE.Color(0x347a5c), rock: new THREE.Color(0x9a98aa), rock2: new THREE.Color(0x7f8296), soil: new THREE.Color(0xb7a392), deep: new THREE.Color(0x4fb6c4), snow: new THREE.Color(0xf4f6fb), wheat: new THREE.Color(0xe8c45c), crop: new THREE.Color(0xa6c85a), bloom: new THREE.Color(0xf2a6c8), sh: new THREE.Color(0x5a4a8a) };
function biomeColor(c, x, z, h, sl, roads) {
  const n = fbm(x * 0.06, z * 0.06);
  c.copy(BC.g1).lerp(BC.g2, smooth((n - 0.35) * 2.5)).lerp(BC.g3, sstep(0.6, 0.8, fbm(x * 0.02 + 9, z * 0.02)) * 0.7);
  const fo = REG.forest(x, z); if (fo > 0) c.lerp(BC.forest, fo * 0.55);
  const me = REG.meadow(x, z); if (me > 0) { c.lerp(BC.g3, me * 0.35); c.lerp(BC.bloom, me * sstep(0.62, 0.72, fbm(x * 0.05 + 3, z * 0.05 - 8)) * 0.45); }
  const fi = REG.fields(x, z);
  if (fi > 0 && sl < 0.25) c.lerp(BC.wheat, 0.92 * sstep(0.3, 0.55, fi + (fbm(x * 0.03 + 4, z * 0.03 - 2) - 0.5) * 0.3));   // v24: one golden wheat field with a wavy edge, no green squares; its rows are drawn by the ground shader
  if (h > 60) c.lerp(BC.rock2, sstep(60, 95, h) * 0.7);
  c.lerp(BC.rock, sstep(0.55, 0.85, sl) * 0.9);
  if (h > 118) c.lerp(BC.snow, sstep(118, 132, h + (n - 0.5) * 16) * (1 - sstep(0.9, 1.3, sl) * 0.6));
  const rd = roads ? roadD(x, z) : 99; if (rd < 2) c.lerp(BC.soil, (1 - sstep(-0.6, 1.6, rd + (n - 0.5) * 0.8)) * 0.92);
  const r = Math.hypot(x, z);
  if (roads && r < 70) { const path = Math.min(Math.abs(x - 2), Math.abs(z - 2), Math.max(Math.abs(x - 2), Math.abs(z - 2)) - 11); c.lerp(BC.soil, (1 - sstep(2.2, 3.4, path + (n - 0.5) * 0.6)) * (1 - sstep(62, 68, r))); }   // v24: the streets and the square of the village
  const shz = REG.shadow(x, z); if (shz > 0) c.lerp(BC.sh, shz * 0.5 * (0.7 + n * 0.6));
  c.lerp(BC.sand, 1 - sstep(0.4, 1.3, h)); c.lerp(BC.deep, 1 - sstep(-2.5, -0.4, h));
  return c;
}
const groundMat = clouds(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }));
{ const ob = groundMat.onBeforeCompile; groundMat.onBeforeCompile = (sh) => { ob(sh); ART.groundShader(sh); }; }
const CG = new Float32Array(G1 * G1 * 3);   // the ground colour near her, for the grass
let CGdirty = [], CGall = true;   // the grass field re-reads CG where a chunk was just built
const groundCol = (c, x, z) => { const o = (clamp(Math.round((x + WH) / STEP), 0, SEG) + clamp(Math.round((z + WH) / STEP), 0, SEG) * G1) * 3; return c.setRGB(CG[o], CG[o + 1], CG[o + 2]); };
const groundColL = (c, x, z) => {   // the ground colour exactly as the chunk interpolates it (groundCol snaps to the nearest 4 m vertex)
  const gx = clamp((x + WH) / STEP, 0, SEG - 1e-4), gz = clamp((z + WH) / STEP, 0, SEG - 1e-4), ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz; let r = 0, g = 0, b = 0;
  for (const [dx, dz, w] of [[0, 0, (1 - fx) * (1 - fz)], [1, 0, fx * (1 - fz)], [0, 1, (1 - fx) * fz], [1, 1, fx * fz]]) { const o = (ix + dx + (iz + dz) * G1) * 3; r += CG[o] * w; g += CG[o + 1] * w; b += CG[o + 2] * w; }
  return c.setRGB(r, g, b);
};
const CH = 64, CSEG = CH / STEP, NCH = WORLD / CH;
const chMask = new THREE.DataTexture(new Uint8Array(NCH * NCH), NCH, NCH, THREE.RedFormat); chMask.needsUpdate = true;
{ // everything far: one coarse mesh with holes where the fine chunks are
  const FS = 160, g = new THREE.PlaneGeometry(WORLD, WORLD, FS, FS); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, colA = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), h = terrainH(x, z); pos.setY(i, h); biomeColor(c, x, z, h, slopeAt(x, z)); colA.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(colA, 3)); g.computeVertexNormals();
  const fm = clouds(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad })), ob = fm.onBeforeCompile;
  fm.onBeforeCompile = (sh) => { ob(sh); ART.groundShader(sh); sh.uniforms.uMask = { value: chMask };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMask;').replace('void main() {', `void main() {\n  if (texture2D(uMask, (vCWP.xz + ${WH.toFixed(1)}) / ${WORLD.toFixed(1)}).r > 0.5) discard;`); };
  const far = new THREE.Mesh(g, fm); far.position.y = -0.05; far.receiveShadow = true; far.matrixAutoUpdate = false; far.updateMatrix(); scene.add(far);
}
const chIndex = (() => {   // one index for every chunk: the grid, then a skirt down from all four edges
  const n = CSEG + 1, idx = [];
  for (let j = 0; j < CSEG; j++) for (let i = 0; i < CSEG; i++) { const a = i + j * n, b = i + (j + 1) * n, c2 = i + 1 + (j + 1) * n, d = i + 1 + j * n; idx.push(a, b, d, b, c2, d); }
  const edge = [];
  for (let i = 0; i < CSEG; i++) edge.push([i, i + 1]); for (let j = 0; j < CSEG; j++) edge.push([CSEG + j * n, CSEG + (j + 1) * n]);
  for (let i = CSEG; i > 0; i--) edge.push([i + CSEG * n, i - 1 + CSEG * n]); for (let j = CSEG; j > 0; j--) edge.push([j * n, (j - 1) * n]);
  edge.forEach(([p, q], k) => { const s0 = n * n + k * 2, s1 = s0 + 1; idx.push(p, s0, q, q, s0, s1, p, q, s0, q, s1, s0); });
  return { idx, edge };
})();
const CHUNKS = new Map();
function buildChunk(cx, cz) {
  const n = CSEG + 1, cnt = n * n + chIndex.edge.length * 2, pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), colA = new Float32Array(cnt * 3), c = new THREE.Color();
  const HGc = (ix, iz) => HG[clamp(ix, 0, SEG) + clamp(iz, 0, SEG) * G1];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ix = cx * CSEG + i, iz = cz * CSEG + j, x = ix * STEP - WH, z = iz * STEP - WH, h = HG[ix + iz * G1], o = (i + j * n) * 3;
    pos[o] = x; pos[o + 1] = h; pos[o + 2] = z;
    const nx = HGc(ix - 1, iz) - HGc(ix + 1, iz), nz = HGc(ix, iz - 1) - HGc(ix, iz + 1), L = Math.hypot(nx, 2 * STEP, nz);
    nor[o] = nx / L; nor[o + 1] = 2 * STEP / L; nor[o + 2] = nz / L;
    biomeColor(c, x, z, h, Math.hypot(nx, nz) / (2 * STEP)); colA[o] = c.r; colA[o + 1] = c.g; colA[o + 2] = c.b; const q = (ix + iz * G1) * 3; CG[q] = c.r; CG[q + 1] = c.g; CG[q + 2] = c.b;
  }
  chIndex.edge.forEach(([p, q], k) => { for (const [src, dst] of [[p, n * n + k * 2], [q, n * n + k * 2 + 1]]) { for (let a = 0; a < 3; a++) { pos[dst * 3 + a] = pos[src * 3 + a]; nor[dst * 3 + a] = nor[src * 3 + a]; colA[dst * 3 + a] = colA[src * 3 + a]; } pos[dst * 3 + 1] -= 3; } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colA, 3)); g.setIndex(chIndex.idx);
  g.computeBoundingSphere(); CGdirty.push([cx, cz]);
  const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  return m;
}
const chQueue = []; let chAt = '';
function streamGround(force) {
  const cx = clamp(Math.floor((P.pos.x + WH) / CH), 0, NCH - 1), cz = clamp(Math.floor((P.pos.z + WH) / CH), 0, NCH - 1), k = cx + ',' + cz;
  if (k !== chAt || force) {
    chAt = k; const R = TOUCH ? 2 : 3;
    chQueue.length = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= NCH || z >= NCH || CHUNKS.has(x + z * NCH)) continue; chQueue.push([x, z, dx * dx + dz * dz]); }
    chQueue.sort((a, b) => a[2] - b[2]);
    for (const [id, m] of CHUNKS) { const x = id % NCH, z = Math.floor(id / NCH); if (Math.abs(x - cx) > R + 1 || Math.abs(z - cz) > R + 1) { scene.remove(m); m.geometry.dispose(); CHUNKS.delete(id); chMask.image.data[id] = 0; chMask.needsUpdate = true; } }
  }
  const t0 = performance.now();
  while (chQueue.length && (force || performance.now() - t0 < (TOUCH ? 2.5 : 4))) { const [x, z] = chQueue.shift(); CHUNKS.set(x + z * NCH, buildChunk(x, z)); chMask.image.data[x + z * NCH] = 255; chMask.needsUpdate = true; }
}
// sea, lake and river: one wavy sheet that follows her
const WATERW = 2600; let seaM;
{
  const WU = { uT: cloudU.uT, uNight: skyU.night, uDepth: { value: DEPTHT }, uShal: { value: new THREE.Color(0x9af2ee) }, uMid: { value: new THREE.Color(0x46d9f4) }, uDeep: { value: new THREE.Color(0x1f9fd4) }, uUnder: { value: new THREE.Color(0x8ff0ff) }, uHor: skyU.hor };
  WU.uShal.value.multiplyScalar(0.8); WU.uMid.value.multiplyScalar(0.72); WU.uDeep.value.multiplyScalar(0.8);   // the noon sun is strong: keep the turquoise from washing out
  const wm = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, shininess: 90, specular: 0xffffff, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  wm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 wq = (modelMatrix * vec4(position, 1.0)).xyz;\ntransformed.z += sin(wq.x*0.15+uT*1.3)*0.06 + cos(-wq.z*0.18+uT*1.1)*0.06;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      .replace('#include <beginnormal_vertex>', 'vec3 wq0 = (modelMatrix * vec4(position, 1.0)).xyz;\nvec3 objectNormal = normalize(vec3(cos(wq0.x*0.15+uT*1.3)*0.012, -sin(-wq0.z*0.18+uT*1.1)*0.012, 1.0));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT, uNight; uniform sampler2D uDepth; uniform vec3 uShal, uMid, uDeep, uUnder, uHor; varying vec3 vWP; float wFoam = 0.0;
      float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float gnd = texture2D(uDepth, ((vWP.xz + ${WH.toFixed(1)}) / ${STEP.toFixed(1)} + 0.5) / ${G1.toFixed(1)}).r * 8.0 - 6.0;
        float dep = max(${WATER.toFixed(1)} - gnd, 0.0), sh = 1.0 - smoothstep(0.0, 4.5, dep), n = wn(vWP.xz * 0.45 + uT * vec2(0.13, 0.09));
        diffuseColor.rgb = mix(mix(uDeep, uMid, smoothstep(0.0, 0.6, sh)), uShal, smoothstep(0.6, 1.0, sh));   // deep -> turquoise -> mint at the shore
        diffuseColor.rgb += 0.07 * smoothstep(0.6, 0.72, wn(vWP.xz * vec2(0.05, 0.2) + uT * 0.03));      // long painted light streaks
        diffuseColor.a = mix(0.9, 0.55, sh);                                                         // see the sand in the shallows
        float rim = 1.0 - smoothstep(0.04, 0.16 + n * 0.12, dep);                                    // the white line where water meets land
        float line2 = 1.0 - smoothstep(0.0, 0.06, abs(dep - 0.45 - 0.22 * sin(uT * 1.4 + n * 2.5)));  // a second line that comes and goes
        wFoam = max(rim, line2 * 0.6 * sh) * (1.0 - smoothstep(90.0, 160.0, distance(vWP.xz, cameraPosition.xz))); }`)
      .replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
        outgoingLight = mix(outgoingLight, uHor, fr * 0.4);                                           // paler towards the horizon
        outgoingLight = mix(outgoingLight, vec3(mix(1.0, 0.3, uNight)), wFoam * 0.92); diffuseColor.a = mix(diffuseColor.a, 1.0, wFoam);
        if (!gl_FrontFacing) {                                                                        // the surface seen from below
          float r = wn(vWP.xz * 0.35 + uT * vec2(0.25, 0.18));
          outgoingLight = uUnder * (0.7 + 0.5 * smoothstep(0.4, 0.8, r)) * (1.0 - 0.7 * uNight); diffuseColor.a = 0.9; } }
      #include <opaque_fragment>`);
  };
  wm.customProgramCacheKey = () => 'water-2';
  seaM = new THREE.Mesh(new THREE.PlaneGeometry(WATERW, WATERW, 64, 64), wm);
  seaM.rotation.x = -Math.PI / 2; seaM.position.y = WATER; scene.add(seaM);
}
// under the water: teal fog that thickens with depth, no sky or painted backdrop, a CSS tint over the canvas, muffled sound
const UW = (() => {
  const top = new THREE.Color(0x14a8de), deep = new THREE.Color(0x0a5f8c), bg = new THREE.Color(), back = scene.getObjectByName('backdrop');
  const ov = document.createElement('div'); ov.id = 'uw'; $('stage').after(ov); let on = false;
  return { get on() { return on; },
    set(under, depth) {   // every frame after the camera is placed: applyLook has already set the day's fog
      if (under !== on) { on = under; sky.visible = !on; if (back) back.visible = !on; scene.background = on ? bg : null; document.body.classList.toggle('uw', on); SFX.under(on); }
      if (!on) return;
      scene.fog.color.copy(top).lerp(deep, clamp(depth / 6, 0, 1)).multiplyScalar(1 - W.night * 0.65); bg.copy(scene.fog.color);
      scene.fog.near = 0.5; scene.fog.far = TOUCH ? 24 : 34; } };
})();

// ---------------- spatial index for things in the world ----------------
const GRID = 8, cells = new Map();
const key = (x, z) => `${Math.floor(x / GRID)},${Math.floor(z / GRID)}`;
function index(n) { const k = key(n.x, n.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(n); }
function unindex(n) { const a = cells.get(key(n.x, n.z)); if (a) { const i = a.indexOf(n); if (i >= 0) a.splice(i, 1); } }
function near(x, z, r, f) {
  const out = [];
  for (let gx = Math.floor((x - r) / GRID); gx <= Math.floor((x + r) / GRID); gx++)
    for (let gz = Math.floor((z - r) / GRID); gz <= Math.floor((z + r) / GRID); gz++)
      for (const n of cells.get(`${gx},${gz}`) || []) if ((!f || f(n)) && Math.hypot(n.x - x, n.z - z) <= r + (n.r || 0)) out.push(n);
  return out;
}

// ---------------- instanced nature ----------------
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new V3(), P3 = new V3(), E = new THREE.Euler();
function kind(geo, mat, n, o = {}) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.castShadow = o.shadow !== false; m.receiveShadow = true; m.count = 0;
  m.frustumCulled = false;   // the slots move with her: a bounding sphere worked out once would hide them after she walks away
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(m);
  return m;
}
function place(mesh, i, x, y, z, yaw, s, tilt = 0, tiltDir = 0) {
  E.set(0, yaw, 0); Q.setFromEuler(E);
  if (tilt) { const tq = new THREE.Quaternion().setFromAxisAngle(new V3(Math.cos(tiltDir), 0, -Math.sin(tiltDir)), tilt); Q.premultiply(tq); }
  M4.compose(P3.set(x, y, z), Q, S3.set(s[0] ?? s, s[1] ?? s, s[2] ?? s));
  mesh.setMatrixAt(i, M4); mesh.instanceMatrix.needsUpdate = true;
}
const hide = (mesh, i) => { if (!(i >= 0)) return; M4.makeScale(0, 0, 0); mesh.setMatrixAt(i, M4); mesh.instanceMatrix.needsUpdate = true; };
const col = (mesh, i, c) => { if (!(i >= 0)) return; mesh.setColorAt(i, cA.set(c)); mesh.instanceColor.needsUpdate = true; };

const crownGeo = ART.crownGeo, pineGeo = ART.pineGeo, trunkGeo = ART.trunkGeo;
// the world holds thousands of trees, rocks and flowers; only the ones near her get a slot in the instanced meshes (a pool),
// the rest of the trees are drawn as one cheap far forest
const NT = TOUCH ? 300 : 560, NR = TOUCH ? 200 : 300, NB = TOUCH ? 200 : 300;
const trunks = kind(trunkGeo, toon(0x8a5d3b), NT), crowns = kind(crownGeo, ART.leafMat, NT), pines = kind(pineGeo, ART.pineMat, NT);
const stumps = kind(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 7).translate(0, 0.17, 0), toon(0xa0714a), NT);
const rocksM = kind(ART.rockGeo, ART.rockMat, NR);
const bushM = kind(ART.bushGeo, ART.bushMat, NB);
const berryGeo = mergeGeometries([[0.35, 0.55, 0.2], [-0.3, 0.6, 0.25], [0.1, 0.8, -0.3], [-0.2, 0.42, -0.4], [0.42, 0.4, -0.15], [0, 0.75, 0.42]].map(([x, y, z]) => new THREE.IcosahedronGeometry(0.09, 0).translate(x, y, z)));
const berriesM = kind(berryGeo, toon(0x6a5cff), NB, { shadow: false });
const stemGeo = new THREE.CylinderGeometry(0.02, 0.025, 0.45, 4).translate(0, 0.22, 0);
const headGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => new THREE.SphereGeometry(0.07, 6, 4).scale(1, 0.5, 1).translate(Math.cos(k * 1.256) * 0.08, 0.47, Math.sin(k * 1.256) * 0.08)).concat([new THREE.SphereGeometry(0.05, 6, 4).translate(0, 0.49, 0)]));
const NF = TOUCH ? 420 : 640;
const stemsM = kind(stemGeo, toon(0x4a9a3c), NF, { shadow: false }), headsM = kind(headGeo, toon(0xffffff), NF, { shadow: false });
const tuftGeo = mergeGeometries([0, 1, 2].map((k) => new THREE.ConeGeometry(0.06, 0.55, 3).translate(0, 0.27, 0).rotateZ((k - 1) * 0.35).rotateY(k * 2.1)));
const NG = TOUCH ? 2000 : 4600;
const tufts = kind(ART.grassGeo, ART.grassMat, NG, { shadow: false });
tufts.receiveShadow = false;   // past the edge of the shadow map a phone reads the tufts as fully shadowed: a black band

const nodes = [];
function addNode(n) { nodes.push(n); index(n); return n; }
function freeSpot(x, z, minD) { return near(x, z, minD, (n) => n.solid || n.type === 'bush').length === 0; }
const TREECOL = [0x5fbf3a, 0x7ccc3e, 0x4aa83c, 0x95d44a, 0x5fbf3a, 0x7ccc3e, 0xe89436, 0xf2bf3c];
const PINECOL = [0x3a8a52, 0x4a9a58, 0x2f7a4c];
// ---- pools: a node gets a slot (n.i) while she is near, gives it back when she leaves ----
const POOLS = {};
// what she cannot see is not drawn (her Vellum Games reel "my game deletes everything behind your back"): a mesh keeps its slots in a
// plain array (L, LC) and every frame only the slots inside the camera's view, or able to throw a shadow into it, are copied to the GPU
function cullable(m, cap) {
  m.L = new Float32Array(cap * 16); m.LC = null; m.cap = cap;
  m.setMatrixAt = function (i, mt) { mt.toArray(this.L, i * 16); this.cDirty = true; };
  m.getMatrixAt = function (i, mt) { return mt.fromArray(this.L, i * 16); };
  m.setColorAt = function (i, c) {
    if (!this.LC) { this.LC = new Float32Array(cap * 3).fill(1); if (!this.instanceColor) this.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); }
    c.toArray(this.LC, i * 3); this.cDirty = true; };
}
function pool(name, meshes, cap, r, apply) {
  POOLS[name] = { meshes, cap, r, free: Array.from({ length: cap }, (_, i) => cap - 1 - i), act: new Set(), apply };
  for (const m of meshes) { cullable(m, cap); m.count = cap; for (let i = 0; i < cap; i++) hide(m, i); m.count = 0; }
}
function grab(n) {
  const p = POOLS[n.pool]; if (n.i >= 0) return true; if (!p || !p.free.length) return false;
  n.i = p.free.pop(); p.act.add(n); for (const m of p.meshes) if (m.count <= n.i) m.count = n.i + 1; p.apply(n); if (n.fi >= 0) FAR.hideOne(n); return true;
}
function drop(n) {
  const p = POOLS[n.pool]; if (!p || !(n.i >= 0)) return;
  for (const m of p.meshes) hide(m, n.i); p.free.push(n.i); p.act.delete(n); n.i = -1;
  if (n.fi >= 0 && !n.dead && !n.removed) FAR.showOne(n);
}
// the far forest (v22): a picture of the real tree, painted once at load, on a card that turns to face her.
// No more floating green blocks: the far tree has its trunk and the same leaves and needles as the near one
const FAR = (() => {
  const BX0 = -4.2, BX1 = 4.2, BY0 = -0.2, BY1 = 9.2;   // the box the picture covers, in tree units
  const RT = new THREE.WebGLRenderTarget(1024, 512); RT.texture.generateMipmaps = true; RT.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const card = (u0) => { const g = new THREE.PlaneGeometry(BX1 - BX0, BY1 - BY0).translate((BX0 + BX1) / 2, (BY0 + BY1) / 2, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * 0.5); return g; };
  const lit = new THREE.Color(1, 1, 1);
  const cardMat = () => { const m = new THREE.MeshBasicMaterial({ map: RT.texture, alphaTest: 0.5, color: lit, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
      vec3 ip = instanceMatrix[3].xyz; float isc = length(instanceMatrix[0].xyz);
      vec2 toC = cameraPosition.xz - ip.xz; toC /= max(length(toC), 1e-4);
      vec3 wp = ip + vec3(toC.y, 0.0, -toC.x) * transformed.x * isc + vec3(0.0, transformed.y * isc, 0.0);   // turns round the trunk to face the camera
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;`); };
    return m; };
  const B = new THREE.InstancedMesh(card(0), cardMat(), 9000), Pn = new THREE.InstancedMesh(card(0.5), cardMat(), 9000);
  for (const m of [B, Pn]) m.material.color = lit;   // one colour for both: the light of the hour
  for (const m of [B, Pn]) { m.count = 0; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; cullable(m, 9000); m.cell = new Uint16Array(9000); m.lc = 0; scene.add(m); }
  const mesh = (n) => n.pine ? Pn : B, FC = 64, FN = Math.ceil(WORLD / FC);   // 64 m cells: only the cells in view are drawn
  const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), BX = new THREE.Box3(), vis = new Uint8Array(FN * FN);
  return {
    B, Pn,
    cull() {   // the far forest behind her or off to the side is not drawn; the list is rebuilt only when the cells in view change
      PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(PM);
      let ch = B.cDirty || Pn.cDirty;
      for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x0 = i * FC - WORLD / 2, z0 = j * FC - WORLD / 2; BX.min.set(x0 - 6, -4, z0 - 6); BX.max.set(x0 + FC + 6, 125, z0 + FC + 6);
        const v = FR.intersectsBox(BX) ? 1 : 0; if (vis[i + j * FN] !== v) { vis[i + j * FN] = v; ch = true; } }
      if (!ch) return;
      for (const m of [B, Pn]) { let k = 0; const G = m.instanceMatrix.array, GC = m.instanceColor && m.instanceColor.array;
        for (let f = 0; f < m.lc; f++) { if (!vis[m.cell[f]] || m.L[f * 16 + 5] === 0) continue;   // off-view cell, or hidden while the real tree stands there
          const L = m.L, o = f * 16, d = k * 16; for (let q = 0; q < 16; q++) G[d + q] = L[o + q];
          if (GC && m.LC) { GC[k * 3] = m.LC[f * 3]; GC[k * 3 + 1] = m.LC[f * 3 + 1]; GC[k * 3 + 2] = m.LC[f * 3 + 2]; } k++; }
        m.count = k; m.instanceMatrix.needsUpdate = true; if (GC) m.instanceColor.needsUpdate = true; m.cDirty = false; }
    },
    add(n) { const m = mesh(n); if (m.lc >= 9000) return; n.fi = m.lc++; m.cell[n.fi] = clamp(Math.floor((n.x + WORLD / 2) / FC), 0, FN - 1) + clamp(Math.floor((n.z + WORLD / 2) / FC), 0, FN - 1) * FN; this.showOne(n); m.setColorAt(n.fi, cA.set(n.pine ? PINECOL[n.pc] : TREECOL[n.cc]).multiplyScalar(0.78)); m.instanceColor.needsUpdate = true; },
    showOne(n) { const m = mesh(n); E.set(0, n.yaw, 0); Q.setFromEuler(E); M4.compose(P3.set(n.x, n.y, n.z), Q, S3.setScalar(n.s)); m.setMatrixAt(n.fi, M4); m.instanceMatrix.needsUpdate = true; },
    hideOne(n) { const m = mesh(n); M4.makeScale(0, 0, 0); m.setMatrixAt(n.fi, M4); m.instanceMatrix.needsUpdate = true; },
    bake() {   // paint the broad tree and the pine, each with its trunk, from the side, in midday light
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xdff0ff, 0x6a7a5a, 1.1)); const sl = new THREE.DirectionalLight(0xffffff, 2.4); sl.position.set(5, 9, 10); sc.add(sl);
      const one = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; return m; };
      const tree = [one(trunkGeo, trunks.material), one(crownGeo, crowns.material)], pine = [one(trunkGeo, trunks.material), one(pineGeo, pines.material)];
      const cam = new THREE.OrthographicCamera(BX0, BX1, BY1, BY0, 0.1, 80); cam.position.set(0, 0, 30); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      const prevRT = renderer.getRenderTarget(), pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate;
      try {
        renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
        RT.viewport.set(0, 0, 1024, 512); renderer.setRenderTarget(RT); renderer.clear();
        for (const [i, set] of [[0, tree], [1, pine]]) { for (const o of sc.children.filter((c) => c.isInstancedMesh)) sc.remove(o); for (const o of set) sc.add(o); RT.viewport.set(i * 512, 0, 512, 512); renderer.setRenderTarget(RT); renderer.render(sc, cam); }
      } finally { RT.viewport.set(0, 0, 1024, 512); renderer.setRenderTarget(prevRT); renderer.setClearColor(pc, pa); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; }
      for (const o of [...tree, ...pine]) o.dispose();
    },
    light() {   // the cards carry no light of their own: they follow the sky
      const k = (hemi.intensity * 0.45 + sunL.intensity * 0.23) / 1.047;
      lit.setRGB(clamp(k * (0.6 + hemi.color.r * 0.4), 0.12, 1.3), clamp(k * (0.6 + hemi.color.g * 0.4), 0.12, 1.3), clamp(k * (0.6 + hemi.color.b * 0.4), 0.14, 1.3));
    },
  };
})();
const VIEW = (() => {
  const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();
  const RAD = { tree: [4.2, 5.2], rock: [0.4, 1.5], bush: [0.5, 1.1], flower: [0.25, 0.55] };   // centre lift and radius per unit of scale
  let shown = 0, all = 0;
  return {
    get stats() { return { shown, all }; },
    run() {
      camera.updateMatrixWorld(); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(PM);
      let SF = null;   // trees behind her can still throw a shadow in front of her: keep whatever the sun's shadow box holds
      if (renderer.shadowMap.enabled && sunL.castShadow) { sunL.updateMatrixWorld(); sunL.target.updateMatrixWorld(); sunL.shadow.updateMatrices(sunL); SF = sunL.shadow.getFrustum(); }
      shown = all = 0;
      for (const k in POOLS) {
        const p = POOLS[k], ms = p.meshes, rd = RAD[k] || [0.5, 2], casts = ms.some((m) => m.castShadow); let c = 0;
        for (const m of ms) m.k = 0;   // each part keeps its own count: a pine draws no hidden crown, a standing tree no hidden stump
        for (const n of p.act) { if (!(n.i >= 0)) continue; all++; const s = (n.s || 1) * (n.grow ?? 1);
          SP.center.set(n.x, n.y + rd[0] * s, n.z); SP.radius = rd[1] * s + 0.6;
          if (!n.fall && !FR.intersectsSphere(SP) && !(casts && SF && SF.intersectsSphere(SP))) continue;
          const o = n.i * 16; c++;
          for (const m of ms) { const L = m.L; if (L[o] === 0 && L[o + 1] === 0 && L[o + 2] === 0) continue;   // hide() wrote scale 0
            const G = m.instanceMatrix.array, d = m.k * 16; for (let q = 0; q < 16; q++) G[d + q] = L[o + q];
            if (m.LC) { const C = m.instanceColor.array, s3 = n.i * 3, t = m.k * 3; C[t] = m.LC[s3]; C[t + 1] = m.LC[s3 + 1]; C[t + 2] = m.LC[s3 + 2]; }
            m.k++; } }
        shown += c;
        for (const m of ms) { const c2 = m.k; m.count = c2; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, c2) * 16); m.instanceMatrix.needsUpdate = true;
          if (m.LC) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, Math.max(1, c2) * 3); m.instanceColor.needsUpdate = true; } }
      }
      FAR.cull(); FAR.light();
    } };
})();
function setTree(n) {
  if (!(n.i >= 0)) { if (n.fi >= 0) { if (n.dead || n.removed) FAR.hideOne(n); else FAR.showOne(n); } return; }
  if (n.dead) { hide(crowns, n.i); hide(pines, n.i); hide(trunks, n.i); place(stumps, n.i, n.x, n.y, n.z, n.yaw, n.s); return; }
  hide(stumps, n.i);
  const s = n.s * (n.grow ?? 1), tilt = n.fall ? smooth(n.fall) * 1.45 : n.shake ? Math.sin(n.shake * 40) * 0.04 * n.shake : 0;
  place(trunks, n.i, n.x, n.y, n.z, n.yaw, s, tilt, n.fallDir || 0);
  if (n.pine) { place(pines, n.i, n.x, n.y, n.z, n.yaw, s, tilt, n.fallDir || 0); hide(crowns, n.i); } else { place(crowns, n.i, n.x, n.y, n.z, n.yaw, s, tilt, n.fallDir || 0); hide(pines, n.i); }
}
const nrnd = mulberry(424242);   // nature's own dice
function addTree(x, z, o = {}) {
  const h = terrainH(x, z);
  const n = addNode({ type: 'tree', pool: 'tree', i: -1, fi: -1, x, z, y: h - 0.05, yaw: nrnd() * 6.28, s: o.s || 0.8 + nrnd() * 0.5, pine: o.pine ?? (h > 40 ? nrnd() < 0.85 : nrnd() < 0.25), hp: 3, r: 0.4, solid: true, grow: o.grow, cc: Math.floor(nrnd() * TREECOL.length), pc: Math.floor(nrnd() * 3) });
  FAR.add(n);
  if (o.grow) grab(n);
  return n;
}
function setRock(n) { if (!(n.i >= 0)) return; if (n.dead) { hide(rocksM, n.i); return; }
  const s = n.s * (n.grow ?? 1), w = n.shake ? Math.sin(n.shake * 34) * 0.1 * n.shake : 0;   // a struck rock squashes and wobbles
  place(rocksM, n.i, n.x, n.y - 0.1 * n.s, n.z, n.yaw, [s * (1 + w * 0.5), s * (1 - w), s * (1 + w * 0.5)]); }
const ROCKCOL = [0xffffff, 0xf0eee8, 0xe6eaf2, 0xf4eadf];
function addRock(x, z, s, o = {}) {
  const n = addNode({ type: 'rock', pool: 'rock', i: -1, x, z, y: terrainH(x, z) + 0.1, yaw: nrnd() * 6.28, s: s || 0.55 + nrnd() * 0.55, hp: 3, solid: true, rc: Math.floor(nrnd() * 4) });
  n.r = n.s * 0.95; if (o.now !== false) grab(n); return n;
}
function setBush(n) { if (!(n.i >= 0)) return; place(bushM, n.i, n.x, n.y, n.z, n.yaw, n.s); if (n.dead) hide(berriesM, n.i); else place(berriesM, n.i, n.x, n.y, n.z, n.yaw, n.s); }
function addBush(x, z) { return addNode({ type: 'bush', pool: 'bush', i: -1, x, z, y: terrainH(x, z) - 0.05, yaw: nrnd() * 6.28, s: 0.8 + nrnd() * 0.5, r: 0.35 }); }
function setFlower(n) { if (!(n.i >= 0)) return; if (n.dead) { hide(stemsM, n.i); hide(headsM, n.i); } else { const s = n.s * (n.grow ?? 1); place(stemsM, n.i, n.x, n.y, n.z, n.yaw, s); place(headsM, n.i, n.x, n.y, n.z, n.yaw, s); } }
const FLOWERCOL = [0xff7eb6, 0xffd34d, 0xffffff, 0xb98cff, 0xff9a5c, 0x7ec8ff];
function addFlower(x, z, o = {}) {
  const n = addNode({ type: 'flower', pool: 'flower', i: -1, x, z, y: terrainH(x, z), yaw: nrnd() * 6.28, s: 0.9 + nrnd() * 0.5, grow: o.grow, fc: o.fc ?? Math.floor(nrnd() * FLOWERCOL.length) });
  if (o.grow) grab(n); return n;
}
pool('tree', [trunks, crowns, pines, stumps], NT, TOUCH ? 62 : 100, (n) => { col(crowns, n.i, TREECOL[n.cc]); col(pines, n.i, PINECOL[n.pc]); setTree(n); });
pool('rock', [rocksM], NR, TOUCH ? 80 : 110, (n) => { col(rocksM, n.i, ROCKCOL[n.rc]); setRock(n); });
pool('bush', [bushM, berriesM], NB, TOUCH ? 60 : 85, (n) => { col(bushM, n.i, [0x5aae3c, 0x4c9e3a, 0x6cbc44][n.i % 3]); setBush(n); });
pool('flower', [stemsM, headsM], NF, TOUCH ? 45 : 65, (n) => { col(headsM, n.i, FLOWERCOL[n.fc]); setFlower(n); });
const land = (x, z) => { const h = terrainH(x, z); return h > 0.9 && h < 112 && slopeAt(x, z) < 0.7; };
const offRoad = (x, z) => roadD(x, z) > 1.5 && riverD(x, z) > 9;
function treeDensity(x, z, h) {
  if (h < 1.2 || h > 112) return 0;
  let d = 0.05 + (fbm(x * 0.012 + 50, z * 0.012) > 0.55 ? 0.35 : 0);   // groves
  d = lerp(d, 0.85, REG.forest(x, z));
  if (h > 25) d = Math.max(d, 0.45 * sstep(25, 40, h) * (1 - sstep(95, 112, h)));   // the mountain slopes
  d = lerp(d, 0.45 * (fbm(x * 0.02, z * 0.02 + 7) > 0.5 ? 1 : 0.3), REG.meadow(x, z));
  d = lerp(d, 0.03, REG.fields(x, z));
  d = lerp(d, 0.18, REG.shadow(x, z));
  d = lerp(d, 0.1, REG.village(x, z));
  if (Math.hypot(x, z - 500) < 140) d *= 0.15;   // the beach is open
  return d;
}
function genNature() {
  const H = (i, j, s) => hash2(i * 1.37 + s, j * 0.91 - s * 2.3);
  // trees on a jittered 7 m grid
  for (let j = -91; j <= 91; j++) for (let i = -91; i <= 91; i++) {
    const x = i * 7 + (H(i, j, 1) - 0.5) * 5.5, z = j * 7 + (H(i, j, 2) - 0.5) * 5.5;
    if (Math.hypot(x, z) < 16) continue;
    const h = terrainH(x, z); if (H(i, j, 3) > treeDensity(x, z, h) || slopeAt(x, z) > 0.7 || !offRoad(x, z)) continue;
    const pine = REG.forest(x, z) > 0.4 ? H(i, j, 4) < 0.8 : h > 40 ? H(i, j, 4) < 0.85 : H(i, j, 4) < 0.2;
    addTree(x, z, { pine });
  }
  // rocks: more on slopes, under the cliffs and on the mountain
  for (let j = -45; j <= 45; j++) for (let i = -45; i <= 45; i++) {
    const x = i * 14 + (H(i, j, 11) - 0.5) * 11, z = j * 14 + (H(i, j, 12) - 0.5) * 11, h = terrainH(x, z);
    if (h < 0.5 || Math.hypot(x, z) < 14) continue;
    const sl = slopeAt(x, z), d = 0.12 + sl * 0.5 + (h > 50 ? 0.25 : 0) + (x > 440 ? 0.3 : 0);
    if (H(i, j, 13) > d || !freeSpot(x, z, 2.5) || !offRoad(x, z)) continue;
    addRock(x, z, sl > 0.5 || h > 50 ? 0.9 + nrnd() * 0.8 : undefined, { now: false });
  }
  // berry bushes at the forest edges and in the meadows
  for (let j = -64; j <= 64; j++) for (let i = -64; i <= 64; i++) {
    const x = i * 10 + (H(i, j, 21) - 0.5) * 8, z = j * 10 + (H(i, j, 22) - 0.5) * 8;
    if (Math.hypot(x, z) < 12 || !land(x, z) || !offRoad(x, z)) continue;
    const d = 0.08 + 0.25 * REG.meadow(x, z) + 0.15 * REG.forest(x, z);
    if (H(i, j, 23) > d || !freeSpot(x, z, 1.6)) continue;
    addBush(x, z);
  }
  // flowers in patches, thick in the meadows
  for (let j = -53; j <= 53; j++) for (let i = -53; i <= 53; i++) {
    const cx = i * 12 + (H(i, j, 31) - 0.5) * 9, cz = j * 12 + (H(i, j, 32) - 0.5) * 9;
    const d = 0.1 + 0.6 * REG.meadow(cx, cz) + 0.15 * REG.village(cx, cz) - 0.08 * REG.forest(cx, cz);
    if (H(i, j, 33) > d) continue;
    const fc = Math.floor(H(i, j, 34) * FLOWERCOL.length);
    for (let k = 0; k < 6; k++) { const x = cx + (nrnd() - 0.5) * 5, z = cz + (nrnd() - 0.5) * 5; if (land(x, z) && Math.hypot(x, z) > 6 && offRoad(x, z)) addFlower(x, z, { fc: nrnd() < 0.7 ? fc : undefined }); }
  }
}
// grass tufts: a ring that follows her
let tuftAt = null;
const TUFTFL = [0xe8834a, 0xffd34d, 0xf4efe0, 0xff7eb6, 0x6a8fe0];   // flower dots in the grass: orange and blue first, then yellow, white and pink
const tuftN = new THREE.InstancedBufferAttribute(new Float32Array(NG * 3), 3), tuftF = new THREE.InstancedBufferAttribute(new Uint8Array(NG * 4), 4, true);
ART.grassGeo.setAttribute('gN', tuftN); ART.grassGeo.setAttribute('aFl', tuftF);
for (let q = 0; q < NG; q++) tuftN.setXYZ(q, 0, 1, 0);
const fcol = new THREE.Color();
function tuftRing(force) {
  const px = P.pos.x, pz = P.pos.z;
  if (!force && tuftAt && Math.hypot(px - tuftAt[0], pz - tuftAt[1]) < 10) return;
  tuftAt = [px, pz];
  const R = TOUCH ? 26 : 38, C = 1.05; let k = 0;
  const pc = pieces.filter((p) => Math.abs(p.x - px) < R + 2 && Math.abs(p.z - pz) < R + 2), sc = SITES.filter((s) => s.stage > 0 && Math.abs(s.x - px) < R + 8 && Math.abs(s.z - pz) < R + 8);
  for (let j = Math.floor((pz - R) / C); j <= Math.floor((pz + R) / C) && k < NG; j++) for (let i = Math.floor((px - R) / C); i <= Math.floor((px + R) / C) && k < NG; i++) {
    const hh = hash2(i * 0.731, j * 1.173); if (hh > 0.8) continue;
    const x = (i + hash2(i, j * 3.1)) * C, z = (j + hash2(i * 2.7, j)) * C; if ((x - px) ** 2 + (z - pz) ** 2 > R * R) continue;
    const h = terrainH(x, z), weed = h < WATER - 0.9 && h > WATER - 7; if (!weed || hh > 0.45 || h > 95 || slopeAt(x, z) > 0.7 || ART.pathAt(x, z) > 0.3) continue;   // under the water a tuft is tall swaying weed
    if (Math.abs(x - RUINS.c.x) < 18 && Math.abs(z - RUINS.c.z) < 18 && groundAt(x, z, h + 9) > h + 0.05) continue;
    if ((pc.some((p) => Math.abs(x - p.x) < 1.1 && Math.abs(z - p.z) < 1.1) || sc.some((s) => Math.abs(x - s.x) < 7 && Math.abs(z - s.z) < 7)) && groundAt(x, z, h + 3) > h + 0.05) continue;   // not through floors
    const fade = Math.max(0.3, 1 - sstep(R - 7, R, Math.hypot(x - px, z - pz))); /* never near zero: phones (mediump) turn a tiny tuft's normal into NaN and draw it black */ const ts = (0.75 + hh * 0.7) * fade; place(tufts, k, x, h - 0.04, z, hh * 60, weed ? [ts, ts * 2.8, ts] : ts); if (weed) cA.setHex(0x3c9c7c); else { groundColL(cA, x, z); if (cA.r + cA.g + cA.b < 0.05) biomeColor(cA, x, z, h, slopeAt(x, z), false); } /* ground not coloured yet there: work it out now, or the tuft is black */ tufts.setColorAt(k, cA);
    const nx = terrainH(x - 4, z) - terrainH(x + 4, z), nz = terrainH(x, z - 4) - terrainH(x, z + 4), nl = Math.hypot(nx, 8, nz); tuftN.setXYZ(k, nx / nl, 8 / nl, nz / nl);   // the normal buildChunk gives the ground
    const bl = REG.meadow(x, z) * sstep(0.62, 0.72, fbm(x * 0.05 + 3, z * 0.05 - 8)) + 0.4 * REG.village(x, z) * sstep(0.66, 0.74, fbm(x * 0.08 - 5, z * 0.08 + 2));
    if (bl > 0.04 && !weed) { fcol.setHex(TUFTFL[Math.floor(hash2(Math.floor(x / 9), Math.floor(z / 9)) * TUFTFL.length)]); tuftF.setXYZW(k, fcol.r, fcol.g, fcol.b, Math.min(0.4, bl * 0.6)); } else tuftF.setW(k, 0);
    k++;
  }
  tufts.count = k;   // only the weed that exists is drawn
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  tuftN.needsUpdate = true; tuftF.needsUpdate = true;
}

// ---- the meadow from the grass tutorial, followed step by step (her technique, our own art) ----
//  1 a sprig of three curved leaves, scattered with a random turn, a tilt of up to 0.28 rad and a scale of 0..1.18
//  2 on the ground mesh itself   3 one colour for ground and grass: the two-tone patch mix, the path mix; leaves at the path edge go beige
//  4 the ground's normal on every leaf   5 no cast shadows, back faces culled   6 flat shadows (ART.SHADE)
//  7 depth: a dark root band low over the ground   8 small flowers scattered the same way
const GF = (() => {
  // only what the camera sees (her Vellum Games reels): the field is cut into tiles of 16 x 16 clumps and only the tiles inside the view are drawn.
  // Three rings: fine near her, then every 2nd clump made wider, then every 4th: far grass costs a quarter and still covers the ground
  const LV = WEAK ? [0.3, 9, 16, 22] : TOUCH ? [0.18, 12, 21, 30] : [0.16, 15, 28, 42];   // base spacing, ring edges (m)
  const S = LV[0], R = LV[3], SF = 0.6, RF = LV[2], MS = 128, MR = 0.5, TL = 16, MAXT = 128, BW = TOUCH ? 2.5 : 3;
  // height + ground normal per height-grid point, exactly as buildChunk lights the ground
  const hn = new Float32Array(G1 * G1 * 4), HGc = (ix, iz) => HG[clamp(ix, 0, SEG) + clamp(iz, 0, SEG) * G1];
  for (let iz = 0; iz < G1; iz++) for (let ix = 0; ix < G1; ix++) {
    const nx = HGc(ix - 1, iz) - HGc(ix + 1, iz), nz = HGc(ix, iz - 1) - HGc(ix, iz + 1), L = Math.hypot(nx, 2 * STEP, nz), o = (ix + iz * G1) * 4;
    hn[o] = HG[ix + iz * G1]; hn[o + 1] = nx / L; hn[o + 2] = 2 * STEP / L; hn[o + 3] = nz / L;
  }
  const HNT = new THREE.DataTexture(hn, G1, G1, THREE.RGBAFormat, THREE.FloatType); HNT.minFilter = HNT.magFilter = THREE.NearestFilter; HNT.needsUpdate = true;
  const cgd = new Uint8Array(G1 * G1 * 4), CGT = new THREE.DataTexture(cgd, G1, G1); CGT.minFilter = CGT.magFilter = THREE.NearestFilter;
  const md = new Uint8Array(MS * MS).fill(255), GMT = new THREE.DataTexture(md, MS, MS, THREE.RedFormat); GMT.minFilter = GMT.magFilter = THREE.LinearFilter; GMT.needsUpdate = true;
  // step 1: the sprig. Each leaf has a narrow foot, is widest a third of the way up and ends in a point, bent outward in an arc;
  // its front face is the upper side, so culling the backs (step 5) keeps the leaves that lean away from the eye
  const pos = [], gb = [], idx = [], r = mulberry(9090);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + (r() - 0.5) * 0.9, dx = Math.cos(a), dz = Math.sin(a), lean = k === 0 ? 0.05 + r() * 0.1 : 0.2 + r() * 0.22, hgt = 0.56 + r() * 0.24, w = 0.13 + r() * 0.05, b = pos.length / 3;
    const at = (t) => { const out = 0.015 + lean * hgt * Math.pow(t, 1.8); return [dx * out, hgt * t * (1 - 0.22 * lean * t), dz * out]; };
    [0, 0.33, 0.66].forEach((t, s) => { const c = at(t), hw = w * [0.45, 1, 0.72][s] / 2; pos.push(c[0] - dz * hw, c[1], c[2] + dx * hw, c[0] + dz * hw, c[1], c[2] - dx * hw); gb.push(t, 0, t, 0); });
    pos.push(...at(1)); gb.push(1, 0);
    for (let s = 0; s < 2; s++) { const L = b + 2 * s; idx.push(L, L + 2, L + 1, L + 1, L + 2, L + 3); }
    idx.push(b + 4, b + 6, b + 5);
  }
  const gPos = new THREE.Float32BufferAttribute(pos, 3), gGb = new THREE.Float32BufferAttribute(gb, 2), gIdx = new THREE.Uint16BufferAttribute(idx, 1);
  const leafGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', gPos); g.setAttribute('gb', gGb); g.setIndex(gIdx); g.instanceCount = 0; return g; };
  // step 8: a simple flower: a thin bent stem, five petals, a small heart
  const fpos = [], fgb = [], fidx = [], SH = 0.5;
  for (let s = 0; s <= 2; s++) { const t = s / 2, x = 0.04 * t * t, hw = 0.009 * (1 - 0.4 * t); fpos.push(x - hw, SH * t, 0, x + hw, SH * t, 0); fgb.push(t, 0, t, 0); }
  fidx.push(0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5);
  for (let k = 0; k < 5; k++) { const a = k * 1.2566, b = fpos.length / 3, p = (ang, rr, up) => [0.04 + Math.cos(ang) * rr, SH + up, Math.sin(ang) * rr];
    fpos.push(...p(0, 0, 0.01), ...p(a - 0.42, 0.075, 0.02), ...p(a + 0.42, 0.075, 0.02)); fgb.push(1, 1, 1, 1, 1, 1); fidx.push(b, b + 1, b + 2); }
  { const b = fpos.length / 3; for (let k = 0; k < 3; k++) { const a = k * 2.094; fpos.push(0.04 + Math.cos(a) * 0.02, SH + 0.022, Math.sin(a) * 0.02); fgb.push(1, 2); } fidx.push(b, b + 1, b + 2); }
  const fgeo = new THREE.InstancedBufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fgeo.setAttribute('gb', new THREE.Float32BufferAttribute(fgb, 2)); fgeo.setIndex(fidx); fgeo.instanceCount = 0;
  const U = { uHN: { value: HNT }, uGC: { value: CGT }, uGM: { value: GMT }, uPath: { value: null }, uGF: ART.GR.uGF, uGM0: { value: new V3(0, 0, MS * MR) },
    uCam: { value: new THREE.Vector4(0, 0, S, R) }, uEdge: { value: new THREE.Vector4(LV[1], LV[2], LV[3], BW) } };
  // one list of visible tiles per ring: each texel holds the tile's first cell (in that ring's cells)
  const tiles = (sp, mul, lv, maxL, r0, r1) => { const d = new Float32Array(MAXT * 4), t = new THREE.DataTexture(d, MAXT, 1, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return { d, t, sp, mul, r0, r1, n: 0, own: { uTiles: { value: t }, uLv: { value: new THREE.Vector4(sp, mul, maxL, lv) } } }; };
  const RINGS = [tiles(S, 1, 0, 2, 0, LV[1]), tiles(S, 2, 1, 2, LV[1], LV[2]), tiles(S, 4, 2, 2, LV[2], LV[3])], FLW = tiles(SF, 1, 0, 0, 0, RF);
  const VAR = 'varying vec3 vGC; varying float vHa, vFd;';
  const HEAD = `uniform float uT; uniform sampler2D uHN, uGC, uGM, uPath, uTiles; uniform vec4 uLv, uCam, uEdge; uniform vec3 uGM0; attribute vec2 gb;
      ${ART.MEADOW}
      ${VAR}
      vec4 hash4(ivec2 c) { uvec2 v = uvec2(c + 65536); uvec4 q = uvec4(v.x, v.y, v.x ^ v.y, v.x + v.y) * 1664525u + 1013904223u;
        q.x += q.y * q.w; q.y += q.z * q.x; q.z += q.x * q.y; q.w += q.y * q.z; q ^= q >> 16u; q.x += q.y * q.w; q.y += q.z * q.x; q.z += q.x * q.y; q.w += q.y * q.z;
        return vec4(q & uvec4(0xffffu)) / 65535.0; }
      vec4 triLerp(sampler2D t, ivec2 i, vec2 f) {   // step 2: the ground's own triangles, split along the same diagonal as the chunk mesh
        vec4 A = texelFetch(t, i, 0), B = texelFetch(t, i + ivec2(0, 1), 0), C = texelFetch(t, i + ivec2(1, 1), 0), D = texelFetch(t, i + ivec2(1, 0), 0);
        return f.x + f.y <= 1.0 ? A + (D - A) * f.x + (B - A) * f.y : C + (B - C) * (1.0 - f.x) + (D - C) * (1.0 - f.y); }
      vec2 root; vec4 rr, hn; vec3 gc, tn; float dens, pm, fd, dCam; int lvK;
      void fieldAt(int salt) {   // where this instance stands and what the ground there is like
        int ti = gl_InstanceID / 256, li = gl_InstanceID - ti * 256;   // which visible tile, which clump in it
        ivec2 bc = (ivec2(texelFetch(uTiles, ivec2(ti, 0), 0).xy) + ivec2(li % 16, li / 16)) * int(uLv.y);   // the same clump at the finest spacing
        lvK = (((bc.x | bc.y) & 3) == 0) ? 2 : (((bc.x | bc.y) & 1) == 0) ? 1 : 0; lvK = min(lvK, int(uLv.z));   // how far out this clump keeps growing
        rr = hash4(bc + ivec2(salt, -salt));
        root = (vec2(bc) + (rr.xy * 0.9 + 0.05) * float(1 << lvK)) * uLv.x;   // a far clump is one of the near ones: the rings join without a seam
        vec2 gq = clamp((root + ${WH.toFixed(1)}) / ${STEP.toFixed(1)}, vec2(0.0), vec2(${(SEG - 0.001).toFixed(3)})); ivec2 gi = ivec2(floor(gq));
        hn = triLerp(uHN, gi, gq - vec2(gi)); gc = triLerp(uGC, gi, gq - vec2(gi)).rgb; gc *= gc;   // colour is stored as its square root
        tn = normalize(hn.yzw);
        pm = texture2D(uPath, (root + ${WH.toFixed(1)}) / ${WORLD.toFixed(1)}).r;
        dens = smoothstep(0.9, 1.6, hn.x) * meadowW(gc) * (1.0 - smoothstep(0.45, 0.7, length(tn.xz) / max(tn.y, 0.05))) * step(0.05, gc.r + gc.g + gc.b);   // the "Grass" attribute: green land only
        vec2 mq = (root - uGM0.xy) / uGM0.z; if (mq.x > 0.0 && mq.y > 0.0 && mq.x < 1.0 && mq.y < 1.0) dens *= texture2D(uGM, mq).r;
        dCam = length(root - uCam.xy);
        fd = 1.0 - smoothstep(uCam.w * 0.8, uCam.w, dCam);
      }
      vec2 windAt(float bend, float s) { const vec2 wd = vec2(0.94, 0.33);
        float gust = sin(dot(root, wd) * 0.21 - uT * 1.9) * 0.5 + 0.5;   // gusts roll across the whole field
        vec2 w = (wd * (0.05 + 0.17 * gust) + vec2(-wd.y, wd.x) * sin(uT * 3.1 + root.x * 1.7 + root.y * 1.3) * 0.03) * bend * s;
        vec2 dp = root - uPl.xz; float pr = (1.0 - smoothstep(0.25, 1.0, length(dp))) * step(abs(hn.x - uPl.y), 1.4);
        return w + normalize(dp + 1e-4) * pr * 0.34 * sqrt(bend) * s; }   // she parts the grass`;
  const FRAG = (cull) => (sh) => sh.fragmentShader.replace('#include <common>', `#include <common>\n${ART.MEADOW}\n${VAR}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float hq = vHa / vFd;   // step 7: by height above the ground, dark at the foot and the plain colour from about 26 cm up
        diffuseColor.rgb = vGC * mix(TUT_BOT, vec3(1.0), smoothstep(0.0, 0.26, hq)) * mix(1.0, 1.16, smoothstep(0.26, 0.62, hq)); }`)
    .replace('#include <normal_fragment_begin>', cull ? '#include <normal_fragment_begin>' : '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;   // both sides keep the ground normal\n#endif')
    .replace('#include <aomap_fragment>', ART.SHADE);
  const FRAG1 = (cull) => (sh) => ART.shadeOnce(FRAG(cull)(sh));
  const field = (side, key, vs) => (own) => { const m = clouds(new THREE.MeshToonMaterial({ gradientMap: grad, side })), ob = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, ART.GR, U, own); sh.uniforms.uPath.value = ART.pathTex();
      sh.vertexShader = vs(sh.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)); sh.fragmentShader = FRAG1(side === THREE.FrontSide)(sh); };
    m.customProgramCacheKey = () => key; return m; };
  const mat = field(THREE.FrontSide, 'grass-field-3', (v) => v   // step 5: back faces culled
    .replace('#include <beginnormal_vertex>', `
      fieldAt(0);
      dens *= 1.0 - smoothstep(0.35, 0.55, pm);                                   // step 3: no leaves on the path...
      float eIn = uLv.w < 0.5 ? -1.0 : uLv.w < 1.5 ? uEdge.x : uEdge.y, eOut = uLv.w < 0.5 ? uEdge.x : uLv.w < 1.5 ? uEdge.y : uEdge.z;
      float t1 = smoothstep(uEdge.x - uEdge.w, uEdge.x, dCam), t2 = smoothstep(uEdge.y - uEdge.w, uEdge.y, dCam);
      float k1 = lvK >= 1 ? 1.0 : 0.0, k2 = lvK >= 2 ? 1.0 : 0.0, lg = t1 * k1 + t2 * k2;          // clumps that go on outward grow wider...
      dens *= (1.0 - t1 * (1.0 - k1)) * (1.0 - t2 * (1.0 - k2)) * step(eIn, dCam) * (1.0 - step(eOut, dCam));   // ...the others shrink away; each ring draws only its own
      vec3 tc = mix(gc, tutGrass(root), meadowW(gc)) * (0.9 + 0.2 * fract(rr.z * 7.31));
      vGC = mix(tc, pathTone(root) * 0.92, smoothstep(0.2, 0.45, pm));           // ...and the leaves at its edge take the path's colour
      float gs = dens * fd * (0.55 + 0.63 * rr.z);                                // step 1: scale up to 1.18, never a bare speck
      vFd = max(fd, 0.05);
      vec3 objectNormal = tn;                                                       // step 4: the ground's normal on every leaf`)
    .replace('#include <begin_vertex>', `
      float ca = cos(rr.w * 6.2832), sa = sin(rr.w * 6.2832);                       // step 1: a random turn...
      vec3 lp = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca);
      float ta = fract(rr.z * 13.71) * 6.2832, tl = fract(rr.w * 7.37) * 0.28;       // ...and a tilt of up to 0.28 rad
      lp = vec3(lp.x + cos(ta) * lp.y * sin(tl), lp.y * cos(tl), lp.z + sin(ta) * lp.y * sin(tl)) * gs;
      vHa = lp.y;
      lp.xz *= pow(1.8, lg); lp.y *= pow(1.16, lg);
      vec2 sw = windAt(gb.x * gb.x, gs); lp.xz += sw; lp.y -= length(sw) * 0.35 * gb.x;
      vec3 transformed = vec3(root.x, hn.x - 0.03, root.y) + lp;`));
  const fmat = field(THREE.DoubleSide, 'grass-flowers-2', (v) => v
    .replace('#include <beginnormal_vertex>', `
      fieldAt(7);
      dens *= step(rr.z, 0.55) * (1.0 - smoothstep(0.2, 0.35, pm));                // step 8: small flowers sprinkled wherever grass grows
      float gs = dens * fd * (1.0 - smoothstep(${(RF * 0.8).toFixed(1)}, ${RF.toFixed(1)}, dCam)) * (0.78 + 0.4 * fract(rr.z * 9.13));
      vec3 pc = fract(rr.w * 5.31) < 0.72 ? ${ART.v3k(ART.TUT.orange)} : ${ART.v3k(ART.TUT.blue)};   // orange, some blue: the tutorial's two
      vGC = gb.y < 0.5 ? mix(gc, tutGrass(root), meadowW(gc)) : gb.y < 1.5 ? pc : ${ART.v3k(ART.TUT.heart)};
      vFd = max(fd, 0.05);
      vec3 objectNormal = tn;`)
    .replace('#include <begin_vertex>', `
      float ca = cos(rr.w * 6.2832), sa = sin(rr.w * 6.2832);
      vec3 lp = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * gs;
      vHa = gb.y < 0.5 ? lp.y : 9.0;
      lp.xz += windAt(gb.x * gb.x, gs);
      vec3 transformed = vec3(root.x, hn.x - 0.03, root.y) + lp;`));
  for (const rg of RINGS) rg.mesh = new THREE.Mesh(leafGeo(), mat(rg.own)); FLW.mesh = new THREE.Mesh(fgeo, fmat(FLW.own));
  const mesh = RINGS[0].mesh, fmesh = FLW.mesh;
  for (const rg of [...RINGS, FLW]) { const m = rg.mesh; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; scene.add(m); }   // step 5: the grass casts no shadow
  // where grass must not grow (floors, her buildings, the ruins) or stays short (things to pick up): a small mask that follows her
  let mAt = null, mN = -1, mT = 0;
  function mask(cx, cz, now) {
    const ox = Math.floor(cx / 4) * 4 - MS * MR / 2, oz = Math.floor(cz / 4) * 4 - MS * MR / 2, sz = MS * MR;
    md.fill(255);
    const cut = (x0, z0, x1, z1, v) => { const i0 = Math.max(0, Math.floor((x0 - ox) / MR)), i1 = Math.min(MS - 1, Math.ceil((x1 - ox) / MR)), j0 = Math.max(0, Math.floor((z0 - oz) / MR)), j1 = Math.min(MS - 1, Math.ceil((z1 - oz) / MR)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) md[i + j * MS] = Math.min(md[i + j * MS], v); };
    for (const p of pieces) { if (p.x < ox - 3 || p.x > ox + sz + 3 || p.z < oz - 3 || p.z > oz + sz + 3) continue;
      if (p.top !== undefined || p.type === 'fire' || p.type === 'lamp' || p.type === 'chimney') cut(p.x - 1.05, p.z - 1.05, p.x + 1.05, p.z + 1.05, 0);
      if (p.ramp) { const ex = p.x + p.out.x * p.ramp.len, ez = p.z + p.out.z * p.ramp.len; cut(Math.min(p.x, ex) - 0.8, Math.min(p.z, ez) - 0.8, Math.max(p.x, ex) + 0.8, Math.max(p.z, ez) + 0.8, 0); } }
    if (PLOT.x1 > ox && PLOT.x0 < ox + sz && PLOT.z1 > oz && PLOT.z0 < oz + sz) cut(PLOT.x0, PLOT.z0, PLOT.x1, PLOT.z1, 110);   // v24: her plot is a mown meadow, it reads as a place to build
    for (const s of SITES) if (s.stage > 0 && Math.abs(s.x - cx) < sz && Math.abs(s.z - cz) < sz) for (let z = s.z - 7; z <= s.z + 7; z += MR) for (let x = s.x - 7; x <= s.x + 7; x += MR) { const g = siteGround(s, x, z); if (g !== null && g > terrainH(x, z) + 0.05) cut(x - MR, z - MR, x + MR, z + MR, 0); }
    if (Math.abs(RUINS.c.x - cx) < sz && Math.abs(RUINS.c.z - cz) < sz) for (const b of RUINS.boxes) if (b.max.y > terrainH((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) + 0.05) cut(b.min.x, b.min.z, b.max.x, b.max.z, 0);
    for (const n of near(cx, cz, sz * 0.72)) if (!n.dead && !n.removed && (n.type === 'ground' || n.type === 'treasure' || n.type === 'clay')) { const lo = n.kind === 'twig' || n.kind === 'pebble', r = n.kind === 'twig' ? 0.42 : lo ? 0.3 : 0.25; cut(n.x - r, n.z - r, n.x + r, n.z + r, lo ? 100 : 150); }   // low things get lower grass, never bare ground   // things to pick up sit IN the grass: it is only a little shorter right round them, so they still peek out
    GMT.needsUpdate = true; U.uGM0.value.set(ox, oz, sz); mAt = [cx, cz]; mN = pieces.length; mT = now;
  }
  const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), BX = new THREE.Box3();
  const greenIn = (x0, z0, x1, z1) => {   // v24: any green land under the tile (a step round it: the colour is interpolated); wheat, sand and rock grow no grass
    const i0 = clamp(Math.floor((x0 + WH) / STEP), 0, SEG), i1 = clamp(Math.ceil((x1 + WH) / STEP), 0, SEG), j0 = clamp(Math.floor((z0 + WH) / STEP), 0, SEG), j1 = clamp(Math.ceil((z1 + WH) / STEP), 0, SEG);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = (i + j * G1) * 3; if (CG[o + 1] - Math.max(CG[o], CG[o + 2]) > 0.015 && CG[o] + CG[o + 1] + CG[o + 2] > 0.05) return true; }
    return false;
  };
  function cull(rg, cx, cz) {   // the tiles of this ring that touch the ring and the camera's view
    const ts = rg.sp * rg.mul * TL, r1 = rg.r1 + ts * 0.1, r0 = Math.max(0, rg.r0 - ts * 0.1); let n = 0;
    for (let j = Math.floor((cz - r1) / ts); j <= Math.floor((cz + r1) / ts); j++) for (let i = Math.floor((cx - r1) / ts); i <= Math.floor((cx + r1) / ts); i++) {
      const x0 = i * ts, z0 = j * ts, x1 = x0 + ts, z1 = z0 + ts;
      const nx = clamp(cx, x0, x1) - cx, nz = clamp(cz, z0, z1) - cz; if (nx * nx + nz * nz > r1 * r1) continue;   // outside the ring
      const fx = Math.max(Math.abs(x0 - cx), Math.abs(x1 - cx)), fz = Math.max(Math.abs(z0 - cz), Math.abs(z1 - cz)); if (fx * fx + fz * fz < r0 * r0) continue;   // all inside the ring before
      const h0 = terrainH(x0, z0), h1 = terrainH(x1, z0), h2 = terrainH(x0, z1), h3 = terrainH(x1, z1), h4 = terrainH(x0 + ts / 2, z0 + ts / 2);
      const lo = Math.min(h0, h1, h2, h3, h4), hi = Math.max(h0, h1, h2, h3, h4); if (hi < 0.8) continue;   // under water: no grass
      BX.min.set(x0 - 1, lo - 1.5, z0 - 1); BX.max.set(x1 + 1, hi + 2, z1 + 1); if (!FR.intersectsBox(BX)) continue;   // behind her back or off to the side: not drawn
      if (!greenIn(x0, z0, x1, z1)) continue;   // v24: no green land under it (the wheat field, a beach): no grass to draw
      if (n >= MAXT) break; rg.d[n * 4] = i * TL; rg.d[n * 4 + 1] = j * TL; n++;
    }
    rg.n = n; rg.t.needsUpdate = true; rg.mesh.geometry.instanceCount = n * 256;
  }
  return { mesh, fmesh, U, S, R, N: 0, mask, RINGS, FLW, LV,
    get tiles() { return RINGS.map((rg) => rg.n).concat(FLW.n); },
    update(now) {
      camera.updateMatrixWorld(); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(PM);
      const cx = camera.position.x, cz = camera.position.z;   // distances count from the eye
      U.uCam.value.set(cx, cz, S, R); U.uGF.value.set(cx, cz, R, 0);
      for (const rg of RINGS) cull(rg, cx, cz); cull(FLW, cx, cz);
      if (!mAt || Math.hypot(cx - mAt[0], cz - mAt[1]) > 6 || pieces.length !== mN || now - mT > 1.5) mask(cx, cz, now);
      if (CGall || CGdirty.length) {   // colour is stored as its square root: more steps in the darks
        const enc = (i) => { const j = i * 3; cgd[i * 4] = Math.sqrt(Math.max(0, CG[j])) * 255; cgd[i * 4 + 1] = Math.sqrt(Math.max(0, CG[j + 1])) * 255; cgd[i * 4 + 2] = Math.sqrt(Math.max(0, CG[j + 2])) * 255; cgd[i * 4 + 3] = 255; };
        if (CGall) for (let i = 0; i < G1 * G1; i++) enc(i);
        else for (const [ccx, ccz] of CGdirty) for (let j = 0; j <= CSEG; j++) for (let i = 0; i <= CSEG; i++) enc(ccx * CSEG + i + (ccz * CSEG + j) * G1);
        CGall = false; CGdirty.length = 0; CGT.needsUpdate = true;
      }
    } };
})();
// ---- v24 the wheat field at Вятърната могила: chunky golden wheat as in her picture, grown on the GPU the way the grass is (GF) ----
// tiles of 8 x 8 cells in three rings from the eye: full ears near, simpler far, nothing past the last ring (there the yellow ground carries the look);
// only tiles the camera sees that hold wheat-yellow ground are drawn. The ground colour says where wheat grows: no roads, rock, sand or water.
const WHEATW = `float wheatW(vec3 c) { return smoothstep(0.0, 0.06, c.r - c.g) * (1.0 - smoothstep(0.22, 0.32, c.b / max(c.r, 0.01))); }`;   // wheat-yellow land: redder than green, little blue
const wheatW = (r, g, b) => sstep(0, 0.06, r - g) * (1 - sstep(0.22, 0.32, b / Math.max(r, 0.01)));
ART.GR.uWF = { value: new THREE.Vector4(0, 0, 0, 0.5) };   // the eye, the wheat radius, the row spacing: the ground shader darkens the soil between the stalks
const WF = (() => {
  const LV = WEAK ? [0.32, 6, 12, 18] : TOUCH ? [0.27, 8, 16, 26] : [0.25, 10, 20, 32];   // cell (m), ring edges from the eye (m)
  const S = LV[0], R = LV[3], TL = 8, TN = TL * TL, MAXT = 256, BW = 2.5, FX = 200, FZ = 120;   // FX, FZ: the middle of REG.fields
  ART.GR.uWF.value.w = 2 * S;
  // ---- one plant, 1 m tall: a stalk, two broad blades, an ear of plump kernels in pairs that turn a quarter each level; far rings get less ----
  // wb: x = how much it bends (height squared), y = part (0 stalk, 1-2 blades, 3-4 kernels, 5 the tip kernel), z = along the part
  const bendX = (y) => 0.03 * y * y;   // the stalk arches a little
  function build(lod) {
    const P = [], N = [], B = [], I = [];
    const v = (p, n, part, t) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); B.push(p.y * p.y, part, t); return P.length / 3 - 1; };
    {   // the stalk
      const sides = lod < 2 ? 3 : 2, segs = lod ? 1 : 2, b0 = P.length / 3;
      for (let s = 0; s <= segs; s++) { const y = 0.8 * s / segs, r = lod < 2 ? 0.013 - 0.004 * s / segs : 0.012;
        for (let k = 0; k < sides; k++) { const a = sides === 2 ? (k ? 1.5708 : -1.5708) : k / sides * 6.2832, c = Math.cos(a), sn = Math.sin(a); v(new V3(bendX(y) + c * r, y, sn * r), sides === 2 ? new V3(1, 0.2, 0).normalize() : new V3(c, 0.15, sn).normalize(), 0, y / 0.8); } }
      for (let s = 0; s < segs; s++) for (let k = 0; k < (sides === 2 ? 1 : sides); k++) { const a = b0 + s * sides + k, b = b0 + s * sides + (k + 1) % sides, c = a + sides, d = b + sides; I.push(a, d, b, a, c, d); }
    }
    const kern = (c, u, L, w, d, part, o) => {   // a plump kernel: a stretched octahedron, blunt at the foot; normals round it like a grain
      const p1 = o.clone().addScaledVector(u, -o.dot(u)).normalize(), p2 = new V3().crossVectors(p1, u);
      const top = c.clone().addScaledVector(u, L), bot = c.clone().addScaledVector(u, -L * 0.75), m = c.clone().addScaledVector(u, L * 0.1);
      const it = v(top, u, part, 1), ib = v(bot, u.clone().negate(), part, 0);
      const ir = [[p1, w], [p2, d], [p1, -w], [p2, -d]].map(([q, s]) => { const p = m.clone().addScaledVector(q, s); return v(p, p.clone().sub(c).normalize(), part, 0.5); });
      for (let k = 0; k < 4; k++) { const a = ir[k], b = ir[(k + 1) % 4]; I.push(it, b, a, ib, a, b); }
    };
    if (lod === 0) {   // four levels of two kernels, each level turned a quarter, and one on top: chunky from every side
      for (let k = 0; k < 4; k++) { const y = 0.835 + k * 0.042; for (const s of [0, Math.PI]) { const a = (k % 2) * 1.5708 + s, o = new V3(Math.cos(a), 0, Math.sin(a)), u = new V3(o.x * 0.42, 1, o.z * 0.42).normalize();
        kern(new V3(bendX(y) + o.x * 0.017, y, o.z * 0.017), u, 0.033, 0.019, 0.023, 3 + (k % 2), o); } }
      kern(new V3(bendX(1), 0.99, 0), new V3(0.08, 1, 0).normalize(), 0.03, 0.016, 0.018, 5, new V3(0, 0, 1));
    } else {   // far: the ear is two stacked kernels, then one big one
      const n = lod === 1 ? 2 : 1;
      for (let k = 0; k < n; k++) { const y = n === 2 ? 0.86 + k * 0.085 : 0.9; kern(new V3(bendX(y), y, 0), new V3(0, 1, 0), n === 2 ? 0.058 : 0.11, 0.034, 0.034, 3 + k, new V3(Math.cos(k * 0.785), 0, Math.sin(k * 0.785))); }
    }
    const blade = (y0, ang, len, wid, part, segs) => {   // a broad leaf off the stalk: out, up a little, down at the tip
      const o = new V3(Math.cos(ang), 0, Math.sin(ang)), sd = new V3(-o.z, 0, o.x), at = (t) => new V3(bendX(y0), y0, 0).addScaledVector(o, len * t).add(new V3(0, len * (0.75 * t - 0.85 * t * t), 0));
      const ids = [];
      for (let s = 0; s <= segs; s++) { const t = s / segs, p = at(t), tg = at(Math.min(1, t + 0.05)).sub(at(Math.max(0, t - 0.05))).normalize(), n = new V3().crossVectors(sd, tg).normalize();
        if (s === segs) { ids.push([v(p, n, part, t)]); break; }
        const hw = wid * (s === 0 ? 0.45 : 1 - 0.35 * t) / 2; ids.push([v(p.clone().addScaledVector(sd, -hw), n, part, t), v(p.clone().addScaledVector(sd, hw), n, part, t)]); }
      for (let s = 0; s < segs; s++) { const [l0, r0] = ids[s], nx = ids[s + 1]; if (nx.length === 1) I.push(l0, r0, nx[0]); else I.push(l0, r0, nx[0], r0, nx[1], nx[0]); }
    };
    if (lod === 0) { blade(0.32, 0.4, 0.3, 0.045, 1, 3); blade(0.5, 3.1, 0.26, 0.04, 2, 3); }
    else if (lod === 1) blade(0.36, 0.4, 0.28, 0.05, 1, 2);
    return { P, N, B, I };
  }
  const geo = (lod) => { const a = build(lod), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.N, 3)); g.setAttribute('wb', new THREE.Float32BufferAttribute(a.B, 3)); g.setIndex(a.I); g.instanceCount = 0; return g; };
  // ripe and green, per part (her picture: golden-orange kernels, pale straw stalks; a few stalks still green)
  const PAL = { stalk: [0xe2c47a, 0x86b64e], blade: [0xd9b25a, 0x6aa84a], k1: [0xe39a3a, 0x9cc24a], k2: [0xf0bc4e, 0xb5cf56], tip: [0xf3c95e, 0xc2d862], stubble: 0xd8c08a };
  const pc = (i) => (wbY) => `(${wbY} < 0.5 ? ${ART.v3k(PAL.stalk[i])} : ${wbY} < 2.5 ? ${ART.v3k(PAL.blade[i])} : ${wbY} < 3.5 ? ${ART.v3k(PAL.k1[i])} : ${wbY} < 4.5 ? ${ART.v3k(PAL.k2[i])} : ${ART.v3k(PAL.tip[i])})`;
  // where a plant may stand and what is there (pieces and things to pick up: GF's mask; stones, trees and reaped patches: this one, R = room, G = growth)
  const MS = 128, MR = 0.6, wmd = new Uint8Array(MS * MS * 2).fill(255), WMT = new THREE.DataTexture(wmd, MS, MS, THREE.RGFormat); WMT.minFilter = WMT.magFilter = THREE.LinearFilter; WMT.needsUpdate = true;
  const U = { uHN: GF.U.uHN, uGC: GF.U.uGC, uGM: GF.U.uGM, uGM0: GF.U.uGM0, uPath: { value: null }, uWM: { value: WMT }, uWM0: { value: new THREE.Vector4(0, 0, MS * MR, 0) },
    uCam: { value: new THREE.Vector4(0, 0, S, R) }, uEdge: { value: new THREE.Vector4(LV[1], LV[2], LV[3], BW) } };
  const tiles = (mul, ring, r0, r1) => { const d = new Float32Array(MAXT * 4), t = new THREE.DataTexture(d, MAXT, 1, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return { d, t, mul, r0, r1, n: 0, own: { uTiles: { value: t }, uLv: { value: new THREE.Vector4(S, mul, 0, ring) } } }; };
  const RINGS = [tiles(1, 0, 0, LV[1]), tiles(1, 1, LV[1], LV[2]), tiles(2, 2, LV[2], LV[3])];
  const HEAD = `uniform float uT; uniform sampler2D uHN, uGC, uGM, uWM, uPath, uTiles; uniform vec4 uLv, uCam, uEdge, uWM0; uniform vec3 uGM0; attribute vec3 wb;
      ${ART.MEADOW}
      ${WHEATW}
      varying vec3 vWC; varying float vWh, vGust;
      vec4 hash4(ivec2 c) { uvec2 v = uvec2(c + 65536); uvec4 q = uvec4(v.x, v.y, v.x ^ v.y, v.x + v.y) * 1664525u + 1013904223u;
        q.x += q.y * q.w; q.y += q.z * q.x; q.z += q.x * q.y; q.w += q.y * q.z; q ^= q >> 16u; q.x += q.y * q.w; q.y += q.z * q.x; q.z += q.x * q.y; q.w += q.y * q.z;
        return vec4(q & uvec4(0xffffu)) / 65535.0; }
      vec4 triLerp(sampler2D t, ivec2 i, vec2 f) {   // the ground's own triangles, split along the same diagonal as the chunk mesh
        vec4 A = texelFetch(t, i, 0), B = texelFetch(t, i + ivec2(0, 1), 0), C = texelFetch(t, i + ivec2(1, 1), 0), D = texelFetch(t, i + ivec2(1, 0), 0);
        return f.x + f.y <= 1.0 ? A + (D - A) * f.x + (B - A) * f.y : C + (B - C) * (1.0 - f.x) + (D - C) * (1.0 - f.y); }
      vec2 root; vec4 rr, hn; vec3 gc, tn; float dens, pm, dCam, gro; int lvK;
      void wheatAt() {   // where this plant stands and what the ground there is like
        int ti = gl_InstanceID / ${TN}, li = gl_InstanceID - ti * ${TN};
        ivec2 bc = (ivec2(texelFetch(uTiles, ivec2(ti, 0), 0).xy) + ivec2(li % ${TL}, li / ${TL})) * int(uLv.y);   // the same cell at the finest spacing
        lvK = ((bc.x | bc.y) & 1) == 0 ? 1 : 0;   // every second cell both ways goes on into the far ring
        rr = hash4(bc + ivec2(31, -57));
        root = vec2((float(bc.x) + 0.5 * float(bc.y & 1) + 0.04 + rr.x * 0.42) * uLv.x, (floor(float(bc.y) * 0.5) + 0.5 + (rr.y - 0.5) * 0.36) * uLv.x * 2.0);   // sown in rows: two cells to a row
        vec2 gq = clamp((root + ${WH.toFixed(1)}) / ${STEP.toFixed(1)}, vec2(0.0), vec2(${(SEG - 0.001).toFixed(3)})); ivec2 gi = ivec2(floor(gq));
        hn = triLerp(uHN, gi, gq - vec2(gi)); gc = triLerp(uGC, gi, gq - vec2(gi)).rgb; gc *= gc;   // colour is stored as its square root
        tn = normalize(hn.yzw);
        pm = texture2D(uPath, (root + ${WH.toFixed(1)}) / ${WORLD.toFixed(1)}).r;
        dens = step(fract(rr.z * 5.37) * 0.85 + 0.1, wheatW(gc))   // the edge of the field thins out
          * smoothstep(1.0, 1.4, hn.x) * (1.0 - smoothstep(0.3, 0.45, length(tn.xz) / max(tn.y, 0.05))) * (1.0 - smoothstep(0.1, 0.25, pm));   // not under water, on a slope or on a road
        vec2 mq = (root - uGM0.xy) / uGM0.z; if (mq.x > 0.0 && mq.y > 0.0 && mq.x < 1.0 && mq.y < 1.0) dens *= smoothstep(0.7, 0.95, texture2D(uGM, mq).r);   // her floors, beds, things to pick up
        gro = 1.0; vec2 wq = (root - uWM0.xy) / uWM0.z; if (wq.x > 0.0 && wq.y > 0.0 && wq.x < 1.0 && wq.y < 1.0) { vec2 m = texture2D(uWM, wq).rg; dens *= step(0.6, m.r); gro = m.g; }
        dCam = length(root - uCam.xy);
      }
      vec2 windAt(float bend, float s) { const vec2 wd = vec2(0.94, 0.33);
        float gust = sin(dot(root, wd) * 0.16 - uT * 1.6) * 0.5 + 0.5; gust *= gust; vGust = gust;   // golden waves roll across the field
        vec2 w = (wd * (0.03 + 0.16 * gust) + vec2(-wd.y, wd.x) * sin(uT * 2.3 + root.x * 1.7 + root.y * 1.3) * 0.025) * bend * s;
        vec2 dp = root - uPl.xz; float pr = (1.0 - smoothstep(0.3, 0.95, length(dp))) * step(abs(hn.x - uPl.y), 1.4);
        return w + normalize(dp + 1e-4) * pr * 0.5 * sqrt(bend) * s; }   // she parts the wheat as she walks`;
  const VS = (v) => v.replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <beginnormal_vertex>', `
      wheatAt();
      int ring = int(uLv.w + 0.5);
      float eIn = ring == 0 ? -1.0 : ring == 1 ? uEdge.x : uEdge.y, eOut = ring == 0 ? uEdge.x : ring == 1 ? uEdge.y : uEdge.z;
      dens *= step(eIn, dCam) * (1.0 - step(eOut, dCam));                         // each ring draws only its own
      float sk = 1.0 - smoothstep(uEdge.z * 0.8, uEdge.z, dCam);                   // past the last ring: sink into the yellow ground
      if (ring == 1 && lvK == 0) sk *= 1.0 - smoothstep(uEdge.y - uEdge.w, uEdge.y, dCam);   // not in the far ring: gone before it
      float H = dens * sk * (0.88 + 0.24 * rr.z) * mix(0.13, 1.0, smoothstep(0.02, 0.8, gro));   // 0.9-1.1 m; a reaped patch is stubble, then grows back
      float earK = smoothstep(0.3, 0.6, gro) * (ring == 2 ? 1.22 : 1.0), bladeK = smoothstep(0.06, 0.35, gro) * (wb.y > 1.5 && wb.y < 2.5 ? step(0.45, fract(rr.z * 9.7)) : 1.0);   // 1-2 blades
      float yaw = rr.w * 6.2832, cy = cos(yaw), sy = sin(yaw), ta = fract(rr.z * 13.71) * 6.2832, tl = 0.03 + 0.13 * rr.x * rr.x;   // a turn and a lean
      vec3 objectNormal = vec3(normal.x * cy - normal.z * sy, normal.y, normal.x * sy + normal.z * cy);
      objectNormal = normalize(mix(tn, objectNormal, wb.y > 2.5 ? 0.65 : 0.4));     // round kernels, the rest close to the ground's light
      float green = max(1.0 - smoothstep(0.62, 0.95, gro), step(fract(rr.w * 7.13), 0.06) * 0.7);   // regrowth is green; a few stalks never quite ripen
      vWC = mix(${pc(0)('wb.y')}, ${pc(1)('wb.y')}, green) * (0.9 + 0.2 * fract(rr.z * 11.3)) * vec3(1.0 + (rr.x - 0.5) * 0.1, 1.0, 1.0 - (rr.x - 0.5) * 0.15);
      if (gro < 0.08) vWC = ${ART.v3k(PAL.stubble)};`)
    .replace('#include <begin_vertex>', `
      vec3 p = position;
      if (wb.y > 2.5) p = vec3(0.019, 0.8, 0.0) + (p - vec3(0.019, 0.8, 0.0)) * earK;   // the ear grows from the top of the stalk
      else if (wb.y > 0.5) { vec3 a = wb.y < 1.5 ? vec3(0.0031, 0.32, 0.0) : vec3(0.0075, 0.5, 0.0); p = a + (p - a) * bladeK; }
      p *= H; vWh = p.y / max(H, 0.02);
      vec3 lp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy);
      lp = vec3(lp.x + cos(ta) * lp.y * sin(tl), lp.y * cos(tl), lp.z + sin(ta) * lp.y * sin(tl));
      vec2 sw = windAt(wb.x, H); lp.xz += sw; lp.y -= length(sw) * 0.3 * sqrt(wb.x);
      vec3 transformed = vec3(root.x, hn.x - 0.02, root.y) + lp;`);
  const FS = (sh) => ART.shadeOnce(sh.fragmentShader.replace('#include <common>', `#include <common>\n${ART.MEADOW}\nvarying vec3 vWC; varying float vWh, vGust;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = vWC * mix(0.5, 1.0, smoothstep(0.02, 0.55, vWh)) * (1.0 + 0.1 * vGust * smoothstep(0.5, 1.0, vWh));   // dark down between the stalks, the tops catch the gusts`)
    .replace('#include <aomap_fragment>', ART.SHADE));
  const mat = (own) => { const m = clouds(new THREE.MeshToonMaterial({ gradientMap: grad, side: THREE.DoubleSide })), ob = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { ob(sh); Object.assign(sh.uniforms, ART.GR, U, own); sh.uniforms.uPath.value = ART.pathTex(); sh.vertexShader = VS(sh.vertexShader); sh.fragmentShader = FS(sh); };
    m.customProgramCacheKey = () => 'wheat-field-1'; return m; };
  RINGS.forEach((rg, i) => { const m = rg.mesh = new THREE.Mesh(geo(i), mat(rg.own)); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; m.name = 'wheat' + i; scene.add(m); });
  // ---- reaped patches: stubble, then green shoots, golden again after about a game day (not saved) ----
  const CUTS = [], CUT_R = 1.2, CUTT = new Set(['rock', 'runestone', 'tree', 'bush', 'treasure', 'deco', 'clay']);
  const today = () => W.day + W.t;
  const grownOf = (c) => clamp((today() - c.t - 0.12) / 0.88, 0, 1);   // a while as stubble, then a day's growth
  let mAt = null, mT = -9, mDirty = true;
  function mask(cx, cz, now) {
    const ox = Math.floor(cx / 4) * 4 - MS * MR / 2, oz = Math.floor(cz / 4) * 4 - MS * MR / 2, sz = MS * MR;
    wmd.fill(255);
    const put = (x, z, r, ch, val, soft) => { const i0 = Math.max(0, Math.floor((x - r - ox) / MR)), i1 = Math.min(MS - 1, Math.ceil((x + r - ox) / MR)), j0 = Math.max(0, Math.floor((z - r - oz) / MR)), j1 = Math.min(MS - 1, Math.ceil((z + r - oz) / MR));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(ox + (i + 0.5) * MR - x, oz + (j + 0.5) * MR - z); if (d > r) continue; const o = (i + j * MS) * 2 + ch, q = soft ? lerp(val, 255, sstep(r - soft, r, d)) : val; wmd[o] = Math.min(wmd[o], Math.round(q)); } };
    if (Math.hypot(cx - FX, cz - FZ) < 220) {
      for (const n of near(cx, cz, sz * 0.72)) if (!n.removed && CUTT.has(n.type) && !(n.dead && n.type !== 'tree')) put(n.x, n.z, n.type === 'runestone' ? 1.9 : (n.r || 0.5) + 0.35, 0, 0);   // room round stones, trunks, bushes, chests
      for (const c of CUTS) { const g = grownOf(c); if (g < 1) put(c.x, c.z, CUT_R + 0.3, 1, g * 255, 0.55); }
    }
    WMT.needsUpdate = true; U.uWM0.value.set(ox, oz, sz, 0); mAt = [cx, cz]; mT = now; mDirty = false;
  }
  // tiles: only those the camera sees and that hold wheat-yellow ground (a step round them too: the colour is interpolated)
  const wheatIn = (x0, z0, x1, z1) => {
    const i0 = clamp(Math.floor((x0 + WH) / STEP), 0, SEG), i1 = clamp(Math.ceil((x1 + WH) / STEP), 0, SEG), j0 = clamp(Math.floor((z0 + WH) / STEP), 0, SEG), j1 = clamp(Math.ceil((z1 + WH) / STEP), 0, SEG);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = (i + j * G1) * 3; if (wheatW(CG[o], CG[o + 1], CG[o + 2]) > 0.05) return true; }
    return false;
  };
  const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), BX = new THREE.Box3();
  function cull(rg, cx, cz) {
    const ts = S * rg.mul * TL, r1 = rg.r1 + ts * 0.1, r0 = Math.max(0, rg.r0 - ts * 0.1); let n = 0;
    for (let j = Math.floor((cz - r1) / ts); j <= Math.floor((cz + r1) / ts) && n < MAXT; j++) for (let i = Math.floor((cx - r1) / ts); i <= Math.floor((cx + r1) / ts); i++) {
      const x0 = i * ts, z0 = j * ts, x1 = x0 + ts, z1 = z0 + ts;
      const nx = clamp(cx, x0, x1) - cx, nz = clamp(cz, z0, z1) - cz; if (nx * nx + nz * nz > r1 * r1) continue;   // outside the ring
      const fx = Math.max(Math.abs(x0 - cx), Math.abs(x1 - cx)), fz = Math.max(Math.abs(z0 - cz), Math.abs(z1 - cz)); if (fx * fx + fz * fz < r0 * r0) continue;   // all inside the ring before
      if (Math.hypot(x0 + ts / 2 - FX, z0 + ts / 2 - FZ) > 162 + ts) continue;   // far from the fields (REG.fields ends at 160 m)
      const h0 = terrainH(x0, z0), h1 = terrainH(x1, z0), h2 = terrainH(x0, z1), h3 = terrainH(x1, z1), h4 = terrainH(x0 + ts / 2, z0 + ts / 2);
      const lo = Math.min(h0, h1, h2, h3, h4), hi = Math.max(h0, h1, h2, h3, h4); if (hi < 0.9) continue;
      BX.min.set(x0 - 1, lo - 1, z0 - 1); BX.max.set(x1 + 1, hi + 1.6, z1 + 1); if (!FR.intersectsBox(BX)) continue;
      if (!wheatIn(x0, z0, x1, z1)) continue;
      if (n >= MAXT) break; rg.d[n * 4] = i * TL; rg.d[n * 4 + 1] = j * TL; n++;
    }
    rg.n = n; rg.t.needsUpdate = true; rg.mesh.geometry.instanceCount = n * TN; rg.mesh.visible = n > 0;
  }
  let on = false;
  // ---- the same rules on the CPU: is there standing wheat here (0..1)? for the reap prompt ----
  const cA = new THREE.Color();
  function at(x, z) {
    if (Math.hypot(x - FX, z - FZ) > 162 || terrainH(x, z) < 1.4) return 0;
    groundColL(cA, x, z); const g = wheatW(cA.r, cA.g, cA.b); if (g < 0.3) return 0;
    if (ART.pathAt(x, z) > 0.15 || slopeAt(x, z) > 0.32) return 0;
    for (const c of CUTS) if (grownOf(c) < 0.95 && Math.hypot(x - c.x, z - c.z) < CUT_R + 0.1) return 0;
    for (const p of pieces) if (Math.abs(x - p.x) < 1.3 && Math.abs(z - p.z) < 1.3) return 0;
    { const T = GF.U.uGM.value.image, o = GF.U.uGM0.value, u = (x - o.x) / o.z, v = (z - o.y) / o.z;   // the grass mask: sites, floors, things to pick up
      if (u > 0 && v > 0 && u < 1 && v < 1 && T.data[Math.floor(v * T.height) * T.width + Math.floor(u * T.width)] < 200) return 0; }
    for (const n of near(x, z, 2.5)) if (!n.removed && (CUTT.has(n.type) || n.type === 'ground') && !(n.dead && n.type !== 'tree') && Math.hypot(n.x - x, n.z - z) < (n.type === 'runestone' ? 1.9 : (n.r || 0.5) + 0.35)) return 0;
    return g;
  }
  function cut(x, z) { CUTS.push({ x, z, t: today() }); while (CUTS.length > 60) CUTS.shift(); for (let i = CUTS.length - 1; i >= 0; i--) if (grownOf(CUTS[i]) >= 1) CUTS.splice(i, 1); mDirty = true; }
  return { RINGS, CUTS, LV, at, cut, build, PAL, grownOf, U,
    get tiles() { return RINGS.map((rg) => rg.n); },
    get tris() { return RINGS.map((rg) => rg.n * TN * rg.mesh.geometry.index.count / 3); },
    update(now) {
      const cx = camera.position.x, cz = camera.position.z;
      if (Math.hypot(cx - FX, cz - FZ) > 162 + R) { if (on) { on = false; for (const rg of RINGS) { rg.n = 0; rg.mesh.geometry.instanceCount = 0; rg.mesh.visible = false; } ART.GR.uWF.value.z = 0; } return; }   // nowhere near the fields: nothing to do
      on = true;
      camera.updateMatrixWorld(); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(PM);
      U.uCam.value.set(cx, cz, S, R); ART.GR.uWF.value.set(cx, cz, R, 2 * S);
      for (const rg of RINGS) cull(rg, cx, cz);
      if (mDirty || !mAt || Math.hypot(cx - mAt[0], cz - mAt[1]) > 6 || now - mT > (CUTS.length ? 2 : 5)) mask(cx, cz, now);
    } };
})();
let streamAt = null;
function streamNature(force) {
  const px = P.pos.x, pz = P.pos.z;
  if (!force && streamAt && Math.hypot(px - streamAt[0], pz - streamAt[1]) < 9) return;
  streamAt = [px, pz];
  for (const k in POOLS) {
    const p = POOLS[k], list = near(px, pz, p.r, (n) => n.pool === k && !n.removed);
    if (list.length > p.cap) { for (const n of list) n._d = (n.x - px) ** 2 + (n.z - pz) ** 2; list.sort((a, b) => a._d - b._d); list.length = p.cap; }
    const want = new Set(list);
    for (const n of [...p.act]) if (!want.has(n)) drop(n);
    p.free.sort((a, b) => b - a);   // hand out the lowest slots first: only slots below the highest one in use get drawn
    for (const n of list) grab(n);
    let hi = 0; for (const n of p.act) hi = Math.max(hi, n.i + 1); for (const m of p.meshes) m.count = hi;
  }
}

// ---------------- small things on the ground: bare hands are enough for these ----------------
let gseed = 90217;
const grnd = () => { gseed = (gseed * 48271) % 2147483647; return gseed / 2147483647; };   // their own dice: the old world must stay exactly where the saves expect it
const GK = { twig: { label: 'Вземи клонката', n: 96 }, pebble: { label: 'Вземи камъчето', n: 84 }, herb: { label: 'Откъсни билката', n: 64 }, mushroom: { label: 'Откъсни гъбата', n: 56 } };
function setGround(n) { const m = GK[n.kind].m; if (n.dead) hide(m, n.i); else place(m, n.i, n.x, n.y, n.z, n.yaw, n.s); }
function addGround(k, x, z) {
  const K = GK[k]; if (K.m.count >= K.n) return null;
  const h = terrainH(x, z); if (h < 0.35 || h > 17 || slopeAt(x, z) > 0.8 || Math.hypot(x, z) < 5.5) return null;
  if (near(x, z, 0.75, (q) => q.type === 'ground' || (q.solid && q.type !== 'tree' && q.type !== 'rock')).length || pieces.some((q) => Math.abs(q.x - x) < 1.5 && Math.abs(q.z - z) < 1.5)) return null;
  const n = addNode({ type: 'ground', kind: k, i: K.m.count++, x, z, y: h + 0.01, yaw: grnd() * 6.28, s: 0.95 + grnd() * 0.45 });
  setGround(n); return n;
}
function genGround() {
  const part = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const mat = toon(0xffffff, { flatShading: true, vertexColors: true });
  const GEO = {
    twig: [part(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 5).rotateZ(Math.PI / 2).translate(0, 0.04, 0), 0x8a5d3b), part(new THREE.CylinderGeometry(0.02, 0.028, 0.34, 5).rotateZ(Math.PI / 2).rotateY(0.8).translate(0.14, 0.05, -0.12), 0xa0714a), part(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 5).rotateZ(Math.PI / 2).rotateY(-0.7).translate(-0.16, 0.05, -0.09), 0x7a5230),
      ...[-1, 1].map((s) => part(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 6).rotateZ(Math.PI / 2).translate(s * 0.36, 0.04, 0), 0xe8c99a))],   // pale cut ends: a twig reads in the grass
    pebble: [part(new THREE.DodecahedronGeometry(0.12, 0).scale(1.2, 0.6, 1).translate(0, 0.05, 0), 0xc3c7d3), part(new THREE.DodecahedronGeometry(0.085, 0).scale(1, 0.65, 1.1).translate(0.17, 0.035, 0.08), 0x9aa0ae), part(new THREE.DodecahedronGeometry(0.06, 0).scale(1, 0.7, 1).translate(-0.05, 0.03, 0.16), 0xdcdde4)],
    herb: [0, 1, 2, 3, 4].map((k) => part(new THREE.ConeGeometry(0.05, 0.34, 4).translate(0, 0.17, 0).rotateZ(0.5).rotateY(k * 1.256), 0x2f6e3e)).concat([part(new THREE.ConeGeometry(0.04, 0.44, 4).translate(0, 0.22, 0), 0x3f8a4a),   // a dark tuft with cream blossoms: unlike the light grass round it
      part(new THREE.SphereGeometry(0.055, 6, 4).translate(0, 0.47, 0), 0xf4efe0), part(new THREE.SphereGeometry(0.045, 6, 4).translate(0.13, 0.36, 0.02), 0xf4efe0), part(new THREE.SphereGeometry(0.04, 6, 4).translate(-0.1, 0.33, -0.07), 0xc9a2ff)]),
    mushroom: [part(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 6).translate(0, 0.11, 0), 0xf3ead8), part(new THREE.SphereGeometry(0.12, 8, 5, 0, 6.283, 0, 1.6).scale(1, 0.75, 1).translate(0, 0.2, 0), 0xe0523f),
      ...[[0.05, 0.27, 0.06], [-0.06, 0.27, 0.03], [0.01, 0.28, -0.07], [-0.02, 0.29, 0.0]].map(([x, y, z]) => part(new THREE.SphereGeometry(0.022, 5, 4).translate(x, y, z), 0xf4e89a)),   // pale spots: a cap reads even without its red
      part(new THREE.CylinderGeometry(0.022, 0.028, 0.1, 5).translate(0.14, 0.05, 0.05), 0xf3ead8), part(new THREE.SphereGeometry(0.07, 7, 4, 0, 6.283, 0, 1.6).scale(1, 0.75, 1).translate(0.14, 0.09, 0.05), 0xe86a4a)],
  };
  for (const k of Object.keys(GK)) { GK[k].n = Math.round(GK[k].n * (WEAK ? 0.65 : 1)); GK[k].m = kind(mergeGeometries(GEO[k]), mat, GK[k].n, { shadow: false }); }
  const byHome = (t) => nodes.filter((n) => n.type === t && !n.removed).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const trees = byHome('tree'), rocks = byHome('rock'), pickOf = (list) => list[Math.floor(grnd() * grnd() * list.length)];   // the nearer to the village, the likelier
  const around = (k, list, d0, d1, cnt) => { for (let c = 0, t = 0; c < cnt && t < cnt * 8 && list.length; t++) { const n = pickOf(list), a = grnd() * 6.28, d = (n.r || 0.4) + d0 + grnd() * d1; if (addGround(k, n.x + Math.cos(a) * d, n.z + Math.sin(a) * d)) c++; } };
  const ring = (k, r0, r1, cnt, ok) => { for (let c = 0, t = 0; c < cnt && t < cnt * 30; t++) { const a = grnd() * 6.28, r = r0 + Math.sqrt(grnd()) * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r; if ((!ok || ok(x, z)) && addGround(k, x, z)) c++; } };
  ring('twig', 7, 20, 16, land); ring('pebble', 7, 20, 14, land); ring('herb', 8, 22, 8, land);   // a new player finds her first axe a few steps from the square
  around('twig', trees, 0.6, 1.7, GK.twig.n); around('mushroom', trees, 0.45, 1.0, GK.mushroom.n);
  around('pebble', rocks, 0.4, 1.3, Math.round(GK.pebble.n * 0.5)); ring('pebble', 24, 104, GK.pebble.n, (x, z) => terrainH(x, z) < 1.3);   // the rest lie on the sand
  ring('herb', 10, 88, GK.herb.n, (x, z) => land(x, z) && fbm(x * 0.03 + 50, z * 0.03) < 0.42);   // herbs like the open meadows
}

// ---------------- runestones: touch one to learn its rune ----------------
const RUNES = {
  fire: { name: 'Огън', icon: '🔥', col: 0xff7a3c },
  water: { name: 'Вода', icon: '💧', col: 0x4cc9ff },
  growth: { name: 'Растеж', icon: '🌿', col: 0x7ee06a },
  earth: { name: 'Земя', icon: '🪨', col: 0xc99a62 },
  wind: { name: 'Вятър', icon: '🍃', col: 0xd8f4ff },
  lightning: { name: 'Мълния', icon: '⚡', col: 0xffe53b, far: true },
  light: { name: 'Светлина', icon: '☀️', col: 0xfff2b8, far: true },
  space: { name: 'Космос', icon: '🌌', col: 0x7b7dff, far: true },
  ice: { name: 'Лед', icon: '❄️', col: 0x8ff5ea, far: true },
  shadow: { name: 'Сянка', icon: '🌙', col: 0xa070ff, far: true },
  time: { name: 'Време', icon: '⏳', col: 0xff7fbf, far: true },
};
function findLand(x, z, minH = 1.2) {
  for (let r = 0; r < 30; r += 1.5) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (terrainH(px, pz) > minH && slopeAt(px, pz) < 0.5) return [px, pz]; }
  return [x, z];
}
function makeRunestone(rune, x, z) {
  [x, z] = findLand(x, z);
  for (const n of near(x, z, 3.5, (n) => n.solid)) { n.dead = true; n.removed = true; unindex(n); n.type === 'tree' ? setTree(n) || hide(stumps, n.i) : setRock(n); }
  const g = new THREE.Group(); const y = terrainH(x, z);
  g.position.set(x, y, z); scene.add(g);
  const c = RUNES[rune].col;
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0).scale(1, 1.7, 1), new THREE.MeshToonMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, gradientMap: grad }));
  crystal.position.y = 1.5; crystal.castShadow = true; g.add(crystal);
  for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), toon(0xb8b4c8, { flatShading: true })); s.position.set(Math.cos(k * 1.05) * 1.1, 0.12, Math.sin(k * 1.05) * 1.1); s.scale.y = 0.7 + (k % 2) * 0.6; s.castShadow = true; g.add(s); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.6, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  return addNode({ type: 'runestone', rune, x, z, y, g, crystal, r: 0.6, solid: true });
}

// ---------------- building pieces on a 2 m grid ----------------
const CELL = 2;
const PIECES = {
  floor: { name: 'Под', cost: { wood: 2 } },
  wall: { name: 'Стена', cost: { wood: 3 }, edge: true },
  window: { name: 'Прозорец', cost: { wood: 2, glass: 1 }, edge: true },
  door: { name: 'Врата', cost: { wood: 3 }, edge: true },
  roof: { name: 'Покрив', cost: { wood: 2, clay: 1 } },
  fence: { name: 'Ограда', cost: { wood: 1 }, edge: true },
  bed: { name: 'Леха', cost: { wood: 2 } },
  fire: { name: 'Огнище', cost: { stone: 3 } },
  lamp: { name: 'Фенер', cost: { wood: 1, coal: 1 } },
  path: { name: 'Пътека', cost: { stone: 1 } },
  barrel: { name: 'Бъчва', cost: { wood: 2 } },
  crate: { name: 'Сандък', cost: { wood: 2 } },
  bench: { name: 'Пейка', cost: { wood: 3 } },
  planter: { name: 'Цветя', cost: { wood: 1, flowers: 2 } },
  stall: { name: 'Сергия', cost: { wood: 4, flowers: 1 } },
  chimney: { name: 'Комин', cost: { stone: 4 } },
  cot: { name: 'Легло', cost: { plank: 3, cloth: 2 } }, table: { name: 'Маса', cost: { plank: 3 } }, dresser: { name: 'Скрин', cost: { plank: 3 } },
  rug: { name: 'Килим', cost: { cloth: 2 } }, hearth: { name: 'Камина', cost: { stone: 6, plank: 1 } }, candle: { name: 'Лампа', cost: { wood: 1, coal: 1 } },
};
Object.assign(PIECES, { wb: { name: 'Тезгях', cost: { wood: 6 } }, saw: { name: 'Магаре за рязане', cost: { wood: 4, stone: 1 } }, furnace: { name: 'Пещ', cost: { stone: 8, clay: 2 } }, anvil: { name: 'Наковалня', cost: { ingot: 2, stone: 2 } }, loom: { name: 'Стан', cost: { wood: 4, plank: 2 } } });
const FURN = ['cot', 'table', 'dresser', 'rug', 'hearth', 'candle', 'barrel', 'crate', 'bench', 'planter', 'stall'];   // v22: made at a workbench, kept in the bag, placed freely
const STATIONS_T = ['wb', 'saw', 'furnace', 'anvil', 'loom', 'pot'];   // v22: workshops she works at herself; v23: the cooking pot
PIECES.pot = { name: 'Котле', cost: { stone: 3, ingot: 1 } };
const isFurn = (t) => FURN.includes(t), FREE = (t) => FURN.includes(t) || STATIONS_T.includes(t);
const LAYER = { pot: 'obj', wb: 'obj', saw: 'obj', furnace: 'obj', anvil: 'obj', loom: 'obj', floor: 'ground', path: 'ground', bed: 'obj', fire: 'obj', lamp: 'obj', roof: 'roof', barrel: 'obj', crate: 'obj', bench: 'obj', planter: 'obj', stall: 'obj', chimney: 'obj', cot: 'obj', table: 'obj', dresser: 'obj', hearth: 'obj', candle: 'obj', rug: 'rug' };
const OBOX = { pot: [0.55, 0.55, 1.2], wb: [0.8, 0.5, 1.0], saw: [0.85, 0.4, 0.95], furnace: [0.62, 0.55, 1.5], anvil: [0.4, 0.32, 0.85], loom: [0.85, 0.5, 1.7], barrel: [0.42, 0.42, 1.0], crate: [0.42, 0.42, 0.8], bench: [0.9, 0.32, 0.6], planter: [0.7, 0.32, 0.5], stall: [1.05, 0.7, 1.0], chimney: [0.55, 0.55, 6], cot: [0.52, 0.98, 0.6], table: [1.15, 0.45, 0.9], dresser: [0.64, 0.27, 0.95], hearth: [0.78, 0.42, 1.65], candle: [0.2, 0.2, 1.35] };
const pieces = [];   // {type, i, j, r, g, boxes:[], top, mine}
const SITES = [];    // staged kit houses: {id, kind, x, z, y, rot, stage, got, parent, socket}
const box = (w, h, d, x, y, z, m, g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
const WOOD = toon(0xd59a62), DARK = toon(0x8f5f3c), STONE = toon(0xa9aebb, { flatShading: true }), CLAY = toon(0xdc6d4f, { flatShading: true }), SOIL = toon(0x6e4a32);
const GLASS = new THREE.MeshPhongMaterial({ color: 0xaee8ff, transparent: true, opacity: 0.45, shininess: 120 });
const LAMPM = new THREE.MeshToonMaterial({ color: 0xffd98a, emissive: 0xffb84a, emissiveIntensity: 0.2, gradientMap: grad });
const cornersMax = (x, z, r = 0.95) => Math.max(terrainH(x, z), terrainH(x - r, z - r), terrainH(x + r, z - r), terrainH(x - r, z + r), terrainH(x + r, z + r));
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cornersMin = (x, z, r = 0.95) => Math.min(terrainH(x, z), terrainH(x - r, z - r), terrainH(x + r, z - r), terrainH(x - r, z + r), terrainH(x + r, z + r));
const floorOf = (i, j, mine) => pieces.find((p) => p.type === 'floor' && p.i === i && p.j === j && (mine === undefined || !!p.mine === mine));   // her floors and the village floors never level each other
const objYaw = (r) => r >= 10 ? (r - 10) * Math.PI / 8 : (r % 2) * Math.PI / 2 + (r >= 4 ? Math.PI : 0);   // v22: 10..25 are the sixteen free facings of furniture   // r 0..3 keep what old saves show; 4 and 5 are the two new facings
function floorLevel(i, j, mine = true) {   // a new floor sits level with the same owner's floor next to it, else on the highest corner of its cell
  let lvl = cornersMax(i * CELL, j * CELL);
  for (const [a, b] of N4) { const f = floorOf(i + a, j + b, mine); if (f) lvl = Math.max(lvl, f.base); }
  return lvl;
}
function shiftPiece(q, d) { q.base += d; if (q.top !== undefined) q.top += d; q.g.position.y += d; for (const b of q.boxes) { b.min.y += d; b.max.y += d; } if (q.light) q.light.position.y += d; }
function relevel() {   // each group of her joined floors sits on the highest natural corner of the group and what stands on or against a floor follows: the same result whatever the order, so a reload changes nothing
  const fl = new Map(); for (const p of pieces) if (p.type === 'floor' && p.mine) fl.set(p.i + ',' + p.j, p);
  const seen = new Set();
  for (const [k, f0] of fl) {
    if (seen.has(k)) continue; seen.add(k);
    const comp = [], st = [f0];
    while (st.length) { const f = st.pop(); comp.push(f); for (const [a, b] of N4) { const kk = (f.i + a) + ',' + (f.j + b); if (fl.has(kk) && !seen.has(kk)) { seen.add(kk); st.push(fl.get(kk)); } } }
    const lvl = Math.max(...comp.map((f) => cornersMax(f.x, f.z)));
    for (const f of comp) if (Math.abs(f.base - lvl) > 1e-3) shiftPiece(f, lvl - f.base);
  }
  for (const q of [...pieces].sort((a, b) => (a.type === 'roof') - (b.type === 'roof'))) {   // roofs last: a roof off a floor copies its wall's new height
    if (!q.mine || q.type === 'floor' || q.type === 'path' || q.stone) continue;
    const nb = pieceBase(q.type, q.i, q.j, q.r, true); if (Math.abs(nb - q.base) > 1e-3) shiftPiece(q, nb - q.base);
  }
  roofDirty = true;
}
function pieceBase(type, i, j, r, mine = true) {
  if (PIECES[type].edge) {
    const e = edgePos(i, j, r), fl = [floorOf(i, j, mine), floorOf(e.i2, e.j2, mine)].filter(Boolean);
    if (fl.length) return Math.max(...fl.map((f) => f.top));
    const ax = e.rot ? 0 : 0.95, az = e.rot ? 0.95 : 0;
    return Math.max(terrainH(e.x, e.z), terrainH(e.x - ax, e.z - az), terrainH(e.x + ax, e.z + az));
  }
  const x = i * CELL, z = j * CELL;
  if (type === 'floor') return floorLevel(i, j, mine);
  if (type === 'path') return terrainH(x, z);
  const f = pieces.find((q) => (q.type === 'floor' || q.type === 'path') && Math.abs(q.x - x) <= 1 && Math.abs(q.z - z) <= 1);   // free furniture stands on whatever floor is under it
  if (f) return f.top;
  if (type === 'roof') {   // no floor under it: it hangs level with the wall on its edge, so it joins the roof next door
    const ks = [0, 1, 2, 3].map((k) => edgePos(i, j, k).key), ws = pieces.filter((q) => q.key && q.type !== 'fence' && !!q.mine === mine && ks.includes(q.key));
    if (ws.length) return Math.max(...ws.map((q) => q.base));
    const nf = N4.map(([a, b]) => floorOf(i + a, j + b, mine)).filter(Boolean);
    return nf.length ? Math.max(...nf.map((q) => q.top)) : terrainH(x, z);
  }
  const hy = siteFloorAt(x, z); if (hy !== null) return hy;
  return cornersMax(x, z, 0.7) - 0.05;
}
const cellBase = (i, j) => { const f = pieces.find((p) => p.i === i && p.j === j && (p.type === 'floor' || p.type === 'path')); return f ? f.top : terrainH(i * CELL, j * CELL); };
function edgePos(i, j, r) {   // r: 0 = +z side, 1 = +x side, 2 = -z side, 3 = -x side of cell (i, j)
  const dx = [0, 1, 0, -1][r], dz = [1, 0, -1, 0][r];
  return { x: i * CELL + dx, z: j * CELL + dz, rot: r % 2 ? Math.PI / 2 : 0, key: r % 2 ? `v${i + (r === 1 ? 1 : 0)},${j}` : `h${i},${j + (r === 0 ? 1 : 0)}`, i2: i + dx, j2: j + dz };
}
function bakeGroup(g) {   // merge a piece's many little boxes into one mesh per material: far fewer draw calls on a phone
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), buckets = new Map(), done = [];
  g.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
    let up = false, keep = false; for (let q = o; q && q !== g; q = q.parent) { if (q.userData.upper) up = true; if (q.userData.keep) keep = true; }
    if (keep) return;   // flames stay their own meshes
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const small = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.2;
    const key = `${o.material.uuid}|${up}|${o.castShadow && !small}`;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.clearGroups();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, up, shadow: o.castShadow && !small, geos: [] });
    buckets.get(key).geos.push(geo); done.push(o);
  });
  if (done.length < 3) return;
  for (const o of done) o.parent.remove(o);
  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.geos, false); if (!geo) continue;
    const m = new THREE.Mesh(geo, b.mat); m.castShadow = b.shadow; m.receiveShadow = true; m.userData.upper = b.up; g.add(m);
  }
  for (const c of [...g.children]) if (c.isGroup && !c.children.length) g.remove(c);
}
function makePiece(type, i, j, r, mine = true) {
  const g = new THREE.Group(); buildMesh(type, g); scene.add(g);
  const p = { type, i, j, r, g, boxes: [], mine };
  if (type === 'wall' || type === 'window' || type === 'door') { const bb = new THREE.Box3(), c = new V3(); for (const ch of g.children) { bb.setFromObject(ch); bb.getCenter(c); if (c.y > 0.75) ch.userData.upper = true; } }
  if (['wall', 'window', 'door', 'floor', 'path', 'fence', 'cot', 'table', 'dresser', 'rug', 'hearth', 'candle', 'barrel', 'crate', 'bench', 'planter'].includes(type)) bakeGroup(g);
  if (PIECES[type].edge) {
    const e = edgePos(i, j, r); p.key = e.key;
    const base = pieceBase(type, i, j, r, mine);
    g.position.set(e.x, base, e.z); g.rotation.y = e.rot; p.x = e.x; p.z = e.z; p.base = base;
    const along = e.rot ? 'z' : 'x';
    const addB = (a0, a1, h0, h1) => p.boxes.push(along === 'x' ? new THREE.Box3(new V3(e.x + a0, base + h0, e.z - 0.12), new V3(e.x + a1, base + h1, e.z + 0.12)) : new THREE.Box3(new V3(e.x - 0.12, base + h0, e.z + a0), new V3(e.x + 0.12, base + h1, e.z + a1)));
    if (type === 'wall' || type === 'window') addB(-1.05, 1.05, -0.6, 2.65);
    if (type === 'fence') addB(-1.05, 1.05, -0.3, 1.0);
    if (type === 'door') { addB(-1.05, -0.64, -0.6, 2.65); addB(0.64, 1.05, -0.6, 2.65); }   // a wide, easy doorway
  } else {
    const x = i * CELL, z = j * CELL;
    const base = pieceBase(type, i, j, r, mine);
    g.position.set(x, base, z); g.rotation.y = objYaw(r); p.x = x; p.z = z; p.base = base;
    p.top = base + ({ floor: 0.2, path: 0.05, bed: 0.16, rug: 0.03 }[type] ?? 0);
    if (type === 'floor') p.boxes.push(new THREE.Box3(new V3(x - 1, base - 3.4, z - 1), new V3(x + 1, p.top - 0.5, z + 1)));   // a raised floor is a wall from below
    if (type === 'fire' || type === 'hearth') p.lit = false;
    if (type === 'bed') p.crop = null;
    const ob = OBOX[type]; if (ob) { const [hx, hz] = Math.abs(Math.sin(objYaw(r))) > 0.707 ? [ob[1], ob[0]] : [ob[0], ob[1]]; p.boxes.push(new THREE.Box3(new V3(x - hx, base - 0.2, z - hz), new V3(x + hx, base + ob[2], z + hz))); }
  }
  if (type === 'roof' || type === 'floor' || PIECES[type].edge || LAYER[type] === 'obj' || LAYER[type] === 'rug') roofDirty = true;
  g.traverse((o) => { if (o.isMesh) o.userData.piece = p; });
  pieces.push(p);
  return p;
}
function removePiece(p) { if (p.type === 'roof' || p.type === 'floor') roofDirty = true;
  if (p.steps) scene.remove(p.steps); scene.remove(p.g); pieces.splice(pieces.indexOf(p), 1); if (p.cropMesh) scene.remove(p.cropMesh); if (p.light) { scene.remove(p.light); } }
function boxesNear(x, z, r) { const out = []; for (const p of pieces) if (p.boxes.length && Math.abs(p.x - x) < r + 1.2 && Math.abs(p.z - z) < r + 1.2) out.push(...p.boxes); for (const s of SITES) if (s.boxes && Math.abs(s.x - x) < r + 4 && Math.abs(s.z - z) < r + 4) out.push(...s.boxes); return out; }
const FLOES = [];   // ice on the water, made by magic, melts after a while
// ---------------- the Wind Ruins: old stone walls and pillars to climb, vault, run along and swing between ----------------
const RUINS = { c: new V3(380, 0, -180), boxes: [], anchors: [] };
function ruinBoxes(x, z, r) { const o = []; for (const b of RUINS.boxes) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) o.push(b); return o; }
function buildRuins() {
  const C = RUINS.c, gy = C.y = terrainH(C.x, C.z);
  const g = new THREE.Group(); scene.add(g);
  const stone = tm(TX.brick, 0xf6e9d0), mossM = toon(0x86c75e);
  const B = (lx, lz, sx, sz, h, o = {}) => {
    const x = C.x + lx, z = C.z + lz; let lo = 1e9;
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) lo = Math.min(lo, terrainH(x + ax * sx / 2, z + az * sz / 2));
    const base = lo - 0.7, top = gy + h;
    tbox(sx, top - base, sz, x, (top + base) / 2, z, stone, g, 0.55);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.1, sz + 0.08), mossM); m.position.set(x, top + 0.02, z); m.receiveShadow = true; g.add(m);
    RUINS.boxes.push(new THREE.Box3(new V3(x - sx / 2, base, z - sz / 2), new V3(x + sx / 2, top, z + sz / 2)));
    if (o.ring) ring(new V3(x, top + 1.8, z), new V3(x, top, z));
  };
  const ring = (p, land) => {   // a floating rune ring: aim at it and the vine reaches it
    const r = new THREE.Group(); r.position.copy(p); scene.add(r);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe8a0 }));
    const rg = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 32), new THREE.MeshBasicMaterial({ color: 0xfff4d8 }));
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: circleTex, transparent: true, depthWrite: false, color: 0xbff7ff }));
    r.add(glow, rg, rune);
    RUINS.anchors.push({ p, land, g: r, ring: rg, glow });
  };
  // warm-up row: a step, a wall to vault, a block to climb, a ledge to pull up onto
  B(-8, -9, 2.2, 2.2, 0.5); B(-8, -5.6, 3.2, 0.5, 1.0); B(-8, -2, 2.4, 2.4, 1.4); B(-8, 2.4, 3.0, 3.0, 2.2);
  // the lane: a long wall to run along, a second one to jump across to, a platform at the end
  B(-4.2, 7.5, 0.7, 9.0, 4.0); B(-0.2, 7.0, 0.7, 7.0, 4.6); B(-2.2, 13.6, 4.6, 2.6, 3.2, { ring: true });
  // pillars with rings: from the platform, up and around to the crown
  B(5.5, 10.5, 1.8, 1.8, 5.0, { ring: true }); B(9.0, 3.5, 2.0, 2.0, 6.6, { ring: true }); B(6.0, -4.0, 2.2, 2.2, 3.6, { ring: true });
  B(1.5, -8.5, 3.2, 2.0, 2.0); B(3.2, -0.8, 0.8, 0.8, 2.8);
  // broken walls around the edge: vault them on the run
  B(11.5, -8.5, 0.5, 3.4, 0.9); B(-11.5, 8.5, 0.5, 4.0, 1.1); B(12.5, 10.0, 3.6, 0.5, 1.2);
  bakeGroup(g);
  // nothing grows through the stones: trees and rocks inside the ruins are gone for good, grass under a block too
  const inside = (x, z, m) => RUINS.boxes.some((b) => x > b.min.x - m && x < b.max.x + m && z > b.min.z - m && z < b.max.z + m);
  for (const n of near(C.x, C.z, 16, (n) => !n.removed)) {
    const close = Math.hypot(n.x - C.x, n.z - C.z) < 14.5;
    if (!((n.type === 'tree' || n.type === 'rock' || n.type === 'bush') && close) && !inside(n.x, n.z, n.type === 'tree' ? 1.3 : 0.6)) continue;
    if (n.type === 'tree' || n.type === 'rock') { n.dead = true; n.fall = 0; n.removed = true; n.respawn = 0; unindex(n); if (n.type === 'tree') { setTree(n); hide(stumps, n.i); } else setRock(n); continue; }
    if (n.type === 'flower') { n.dead = true; setFlower(n); } else if (n.type === 'ground') { n.dead = true; setGround(n); } else if (n.type === 'bush') { n.dead = true; hide(bushM, n.i); hide(berriesM, n.i); } else continue;
    n.removed = true; n.respawn = 0; unindex(n);
  }
  try { const m4 = new THREE.Matrix4(); for (let k = 0; k < tufts.count; k++) { tufts.getMatrixAt(k, m4); if (inside(m4.elements[12], m4.elements[14], 0.1)) hide(tufts, k); } } catch (e) { /* grass is decoration */ }
}
function groundAt(x, z, y) {          // terrain, or a floor, path or bed you can step onto
  let g = terrainH(x, z);
  { const b = bridgeAt(x, z); if (b !== null && b <= y + 0.9) g = Math.max(g, b); }
  if (Math.abs(x - RUINS.c.x) < 18 && Math.abs(z - RUINS.c.z) < 18) for (const b of RUINS.boxes) if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y <= y + 0.55) g = Math.max(g, b.max.y);
  for (const p of pieces) if (p.top !== undefined && p.type !== 'fire' && p.type !== 'lamp' && Math.abs(x - p.x) < 1.0 && Math.abs(z - p.z) < 1.0 && p.top <= y + 0.55) g = Math.max(g, p.top);
  for (const f of FLOES) if (Math.abs(x - f.x) < f.r && Math.abs(z - f.z) < f.r && f.top <= y + 0.55) g = Math.max(g, f.top);
  for (const s of SITES) if (s.stage > 0 && Math.abs(x - s.x) < 7 && Math.abs(z - s.z) < 7) { const h = siteGround(s, x, z); if (h !== null && h <= y + 0.55) g = Math.max(g, h); }
  for (const p of pieces) if (p.ramp && Math.abs(x - p.x) < 2.5 && Math.abs(z - p.z) < 2.5) {   // door stairs
    const dx = x - p.x, dz = z - p.z, along = dx * p.out.x + dz * p.out.z, side = Math.abs(dx * p.out.z - dz * p.out.x);
    if (along > 0 && along < p.ramp.len && side < 0.7) { const h = p.base - p.ramp.drop * along / p.ramp.len; if (h <= y + 0.55) g = Math.max(g, h); }
  }
  return g;
}

// ---------------- crops ----------------
const CROP_TIME = 45;
function cropMesh(stage) {
  const g = new THREE.Group();
  if (stage === 0) { for (const [x, z] of [[-0.4, -0.4], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4]]) box(0.1, 0.06, 0.1, x, 0.18, z, toon(0x5a3a26), g); }
  else if (stage < 3) {
    for (const [x, z] of [[-0.4, -0.4], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4]]) for (let k = 0; k < (stage === 1 ? 2 : 4); k++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(stage === 1 ? 0.08 : 0.17, 6, 4).scale(1, 0.4, 0.6), toon(0x6fd05a)); l.position.set(x + Math.cos(k * 1.57) * 0.08 * stage, 0.22 + stage * 0.05, z + Math.sin(k * 1.57) * 0.08 * stage); l.rotation.y = k * 1.57; g.add(l);
    }
  } else {
    for (const [x, z] of [[-0.4, -0.4], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4]]) {
      const pk = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 7).scale(1, 0.78, 1), toon(0xff9a2e)); pk.position.set(x, 0.38, z); pk.castShadow = true; g.add(pk);
      box(0.05, 0.14, 0.05, x, 0.64, z, toon(0x5a7a2a), g);
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4).scale(1, 0.3, 0.7), toon(0x6fd05a)); lf.position.set(x + 0.2, 0.25, z + 0.1); g.add(lf);
    }
  }
  return g;
}
function setCrop(p) {
  if (p.cropMesh) { p.g.remove(p.cropMesh); p.cropMesh = null; }
  if (!p.crop) return;
  p.cropMesh = p.crop.kind === 'wheat' ? WHEAT.bedMesh(p.crop.stage) : cropMesh(p.crop.stage); p.g.add(p.cropMesh);
  if (p.crop.watered) p.g.children[0].material = toon(0x4e3322); else p.g.children[0].material = SOIL;
}
function bedRecap() {   // what is waiting in her garden, in a few words
  const beds = pieces.filter((p) => p.mine && p.type === 'bed' && p.crop), ripe = beds.filter((p) => p.crop.stage >= 3).length, dry = beds.filter((p) => p.crop.stage < 3 && !p.crop.watered).length, out = [];
  if (ripe) out.push(`🎃 ${ripe} ${ripe === 1 ? 'леха е узряла' : 'лехи са узрели'}`);
  if (dry) out.push(`💧 ${dry} ${dry === 1 ? 'чака вода' : 'чакат вода'}`);
  return out.join(' · ');
}
function wakeUp() {   // morning after a night in her own bed: full hearts, what grew, and a save
  const A = ADV.S; if (A.woke === W.day) return; A.woke = W.day;
  A.hp = A.max; ADV.renderHearts(); FOOD.wake();
  toast('Добро утро · ден ' + W.day, bedRecap() || 'нов ден в долината', 1.4); SFX.play('discover'); save();
}
function growCrops(dt) {
  for (const p of pieces) if (p.type === 'bed' && p.crop && p.crop.stage < 3) {
    p.crop.t += dt * (p.crop.watered ? 2.2 : 1) * (p.crop.sun > 0 ? 2 : 1) * (p.crop.fast > 0 ? 4 : 1);
    if (p.crop.sun > 0) p.crop.sun -= dt; if (p.crop.fast > 0) p.crop.fast -= dt;
    if (p.crop.t >= CROP_TIME / 3) { p.crop.t = 0; p.crop.stage++; if (p.crop.frost > 0) p.crop.frost--; else p.crop.watered = false; setCrop(p); }
  }
}

// ---------------- FX: puffs, chips, sparkles ----------------
const FXN = 90, fx = [];
const fxGeo = new THREE.IcosahedronGeometry(0.1, 0);
for (let k = 0; k < FXN; k++) { const m = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); fx.push({ m, v: new V3(), life: 0, max: 1, g: 0, grow: 0 }); }
let fxi = 0, gli = 0;
const GLN = 200, gl = [];
const glowTexP = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
for (let k = 0; k < GLN; k++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexP, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); gl.push({ m, v: new V3(), life: 0, max: 1, g: 0, grow: 0, glow: true }); }
function burst(p, color, n = 8, o = {}) {
  for (let k = 0; k < n; k++) {
    const f = o.add ? gl[gli = (gli + 1) % GLN] : fx[fxi = (fxi + 1) % FXN];
    f.m.visible = true; f.m.position.copy(p).add(new V3((rnd() - 0.5) * (o.spread ?? 0.4), (rnd() - 0.5) * 0.3, (rnd() - 0.5) * (o.spread ?? 0.4)));
    f.m.material.color.set(Array.isArray(color) ? color[k % color.length] : color);
    const sp = o.speed ?? 2.5; f.v.set((rnd() - 0.5) * sp, (o.up ?? 2) + rnd() * sp * 0.6, (rnd() - 0.5) * sp);
    f.life = f.max = (o.life ?? 0.8) * (0.7 + rnd() * 0.6); f.g = o.g ?? 9; f.grow = o.grow ?? 0; f.s0 = (o.size ?? 1) * (f.glow ? 0.42 : 1); f.m.scale.setScalar(f.s0);
  }
}
function updateFX(dt) {
  updateFxo(dt);
  for (const l of flashes) l.intensity = Math.max(0, l.intensity - dt * l.userData.p * 2.2);
  for (const pool of [fx, gl]) for (const f of pool) if (f.life > 0) {
    f.life -= dt; f.v.y -= f.g * dt; f.m.position.addScaledVector(f.v, dt);
    const u = f.life / f.max; f.m.material.opacity = Math.min(1, u * 2) * (f.glow ? 0.55 : 1); f.m.scale.setScalar(f.s0 * (1 + f.grow * (1 - u)));
    if (f.life <= 0) f.m.visible = false;
  }
}
// bubbles under the water: one Points object, one draw call
const BUB = (() => {
  const N = 64, pos = new Float32Array(N * 3).fill(-999), life = new Float32Array(N), ph = new Float32Array(N), geo = new THREE.BufferGeometry(); let i = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTexP, color: 0xc8f6ff, size: 0.18, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  return {
    emit(x, y, z) { i = (i + 1) % N; pos.set([x, y, z], i * 3); life[i] = 1.4 + Math.random(); ph[i] = Math.random() * 6.28; },
    update(dt) { let any = false;
      for (let k = 0; k < N; k++) { if (life[k] <= 0) continue; life[k] -= dt; const o = k * 3;
        pos[o + 1] += (1.1 + (2.4 - life[k]) * 0.5) * dt; pos[o] += Math.sin(clock * 7 + ph[k]) * 0.3 * dt;   // rise, faster near the top, and wobble
        if (pos[o + 1] > WATER - 0.05 || life[k] <= 0) { life[k] = 0; pos[o + 1] = -999; } else any = true; }   // pop at the surface
      pts.visible = any; if (any) geo.attributes.position.needsUpdate = true; },
  };
})();
// ---------------- sound: everything is synthesised in the browser, no files ----------------
const SFX = (() => {
  let ctx = null, master = null, echo = null, noise = null, windG = null, lp = null, vol = 1;
  let muted = (() => { try { return localStorage.getItem('ff-mute') === '1'; } catch { return false; } })();
  let nextBird = 3, nextCricket = 1, nextCrackle = 0;
  function init() {
    if (ctx) { if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); return; }   // iPhone also says 'interrupted' after a call or an app switch
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor(); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    echo = ctx.createDelay(1); echo.delayTime.value = 0.21; const fb = ctx.createGain(); fb.gain.value = 0.33; const wet = ctx.createGain(); wet.gain.value = 0.4;
    echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    windG = ctx.createGain(); windG.gain.value = 0; s.connect(f); f.connect(windG); windG.connect(master); s.start();
  }
  // iPhone starts sound only from a touch that ENDS (touchend, pointerup, click); capture, so no button can swallow it
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'].forEach((e) => addEventListener(e, init, { passive: true, capture: true }));
  const env = (g, t0, a, d, v) => { v = Math.max(0.0002, v * vol); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); };
  function tone(f, d, o = {}) {
    const t0 = ctx.currentTime + (o.at || 0), a = o.a || 0.005;
    const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + a + d);
    env(g, t0, a, d, o.v ?? 0.2); osc.connect(g); g.connect(master); if (o.echo) g.connect(echo);
    osc.start(t0); osc.stop(t0 + a + d + 0.05);
  }
  function hiss(d, o = {}) {
    const t0 = ctx.currentTime + (o.at || 0), a = o.a || 0.005;
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t0); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + a + d); f.Q.value = o.q || 1;
    const g = ctx.createGain(); env(g, t0, a, d, o.v ?? 0.2);
    s.connect(f); f.connect(g); g.connect(master); if (o.echo) g.connect(echo);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + a + d + 0.05);
  }
  const pent = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];
  const S = {
    step: (o = {}) => {   // the ground answers: grass, path, sand, rock, snow, wood boards, shallow water; left and right feet differ a little
      if (o.water) return hiss(0.28, { f: 600, to: 1500, v: 0.09, a: 0.06, q: 2 });
      const k = (o.foot ? 1.04 : 0.96) * (0.97 + Math.random() * 0.06), v = o.soft ? 0.55 : o.run ? 1.25 : 1, th = (f, d, a) => tone(f * k, d, { type: 'triangle', v: a * v, to: f * k * 0.6 });
      switch (o.surf) {
        case 'wood': th(150, 0.07, 0.12); hiss(0.04, { f: 900 * k, v: 0.04 * v }); break;
        case 'wade': hiss(0.22, { f: 700 * k, to: 1600 * k, q: 1.5, v: 0.08 * v, a: 0.03 }); tone(420 * k, 0.06, { v: 0.03 * v, to: 900 * k }); break;
        case 'snow': th(90, 0.05, 0.05); hiss(0.035, { f: 2600 * k, q: 3, v: 0.05 * v }); hiss(0.04, { at: 0.03, f: 2000 * k, q: 3, v: 0.04 * v }); break;
        case 'sand': hiss(0.09, { f: 1300 * k, ft: 'lowpass', v: 0.06 * v, a: 0.015 }); break;
        case 'rock': th(120, 0.04, 0.06); tone(620 * k, 0.025, { type: 'triangle', v: 0.03 * v }); hiss(0.02, { f: 3800 * k, ft: 'highpass', v: 0.05 * v }); break;
        case 'dirt': th(100, 0.05, 0.07); hiss(0.05, { f: 1100 * k, q: 0.9, v: 0.05 * v }); break;
        default: th(85, 0.04, 0.04); hiss(0.06, { f: (2000 + Math.random() * 900) * k, q: 0.8, v: (0.06 + Math.random() * 0.03) * v });
      }
    },
    hurt: () => { tone(700, 0.18, { type: 'sawtooth', to: 260, v: 0.08 }); tone(742, 0.18, { type: 'sawtooth', to: 276, v: 0.05 }); hiss(0.06, { f: 2200, q: 1.5, v: 0.2 }); tone(120, 0.15, { v: 0.25, to: 60 }); },   // being hit, not a wrong button
    foeSpawn: () => { hiss(0.7, { f: 300, to: 1100, q: 5, v: 0.08, a: 0.35 }); tone(147, 0.6, { type: 'triangle', v: 0.05, a: 0.2, to: 139 }); },   // a breathy rise where a shadow forms
    foeNotice: () => { hiss(0.015, { f: 3000, q: 2, v: 0.12 }); tone(1480, 0.07, { type: 'triangle', v: 0.08 }); tone(1046.5, 0.13, { at: 0.08, type: 'triangle', v: 0.08 }); },   // a shadow has seen her: time to turn
    jump: () => hiss(0.18, { f: 500, to: 1400, v: 0.07, a: 0.03 }),
    land: () => { tone(95, 0.12, { v: 0.2, to: 55 }); hiss(0.08, { f: 600, ft: 'lowpass', v: 0.1 }); },
    chop: () => { tone(230, 0.09, { type: 'triangle', v: 0.3, to: 120 }); hiss(0.07, { f: 1400, q: 2, v: 0.2 }); },
    fall: () => { tone(120, 0.7, { type: 'sawtooth', v: 0.05, to: 70, a: 0.25 }); tone(60, 0.45, { v: 0.4, at: 0.85, to: 35 }); hiss(0.45, { at: 0.85, f: 300, ft: 'lowpass', v: 0.3 }); },
    mine: () => { tone(1900 + Math.random() * 300, 0.18, { v: 0.12 }); tone(2950, 0.12, { v: 0.06 }); hiss(0.05, { f: 4000, ft: 'highpass', v: 0.1 }); },
    crumble: () => { hiss(0.5, { f: 400, ft: 'lowpass', v: 0.3 }); tone(80, 0.3, { v: 0.25, to: 50 }); },
    pick: () => { tone(520, 0.08, { v: 0.15, to: 1100 }); tone(1320, 0.12, { at: 0.07, v: 0.07, echo: true }); },
    place: () => { tone(130, 0.13, { type: 'triangle', v: 0.35, to: 80 }); hiss(0.09, { f: 500, ft: 'lowpass', v: 0.2 }); tone(740, 0.08, { at: 0.06, v: 0.05 }); },
    remove: () => { tone(200, 0.15, { type: 'triangle', v: 0.22, to: 420 }); hiss(0.12, { f: 800, to: 2000, v: 0.1 }); },
    ui: () => tone(1250, 0.04, { v: 0.07, type: 'triangle' }),
    no: () => { tone(230, 0.1, { type: 'square', v: 0.04 }); tone(175, 0.14, { type: 'square', v: 0.04, at: 0.1 }); },
    learn: () => { [0, 2, 4, 5, 7].forEach((n, i) => tone(pent[n], 0.6, { at: i * 0.09, v: 0.12, echo: true })); tone(130.8, 1.6, { type: 'triangle', v: 0.12, a: 0.1 }); },
    discover: () => { [7, 4, 6, 5, 7].forEach((n, i) => tone(pent[n], 0.25, { at: i * 0.06, v: 0.08, echo: true })); tone(pent[7] * 2, 0.7, { at: 0.32, v: 0.06, echo: true }); },
    quest: () => [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.36]].forEach(([f, a]) => tone(f, 0.55, { at: a, v: 0.13, type: 'triangle', echo: true })),
    babble: () => { const n = 4 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) tone(330 + Math.random() * 160, 0.06, { at: i * 0.085, type: 'triangle', v: 0.07, to: 300 + Math.random() * 200 }); },
    charge: () => { hiss(0.55, { f: 300, to: 2600, q: 4, v: 0.1, a: 0.35 }); tone(300, 0.55, { to: 950, v: 0.05, a: 0.3, echo: true }); },
    throw: () => hiss(0.32, { f: 2200, to: 500, q: 2, v: 0.16, a: 0.02 }),
    fire: () => { hiss(0.8, { f: 280, ft: 'lowpass', v: 0.5, a: 0.02 }); for (let i = 0; i < 12; i++) hiss(0.02, { at: Math.random() * 0.9, f: 3000, ft: 'highpass', v: 0.14 }); tone(70, 0.5, { v: 0.3, to: 40 }); },
    water: () => { hiss(0.6, { f: 1800, to: 400, q: 1.2, v: 0.35, a: 0.01 }); for (let i = 0; i < 6; i++) tone(380 + Math.random() * 500, 0.08, { at: 0.08 + Math.random() * 0.45, v: 0.09, to: 1400 }); },
    growth: () => { for (let i = 0; i < 8; i++) tone(pent[(i * 3) % 8] * 2, 0.35, { at: i * 0.05, v: 0.06, echo: true }); hiss(0.6, { f: 5000, ft: 'highpass', v: 0.04, a: 0.2 }); },
    earth: () => { tone(55, 0.9, { v: 0.55, to: 32, a: 0.02 }); hiss(0.9, { f: 250, ft: 'lowpass', v: 0.5 }); for (let i = 0; i < 6; i++) hiss(0.06, { at: 0.1 + i * 0.07, f: 900, v: 0.14 }); },
    wind: () => { hiss(1.3, { f: 400, to: 1800, q: 3, v: 0.25, a: 0.4 }); hiss(1.0, { at: 0.3, f: 1500, to: 500, q: 4, v: 0.14, a: 0.3 }); },
    bubble: () => { for (let i = 0; i < 5; i++) tone(300 + i * 120, 0.12, { at: i * 0.07, v: 0.1, to: 900 + i * 200 }); },
    splash: () => hiss(0.4, { f: 1500, to: 500, v: 0.25 }),
    plunge: () => { tone(170, 0.22, { v: 0.3, to: 55 }); hiss(0.6, { f: 1400, to: 380, v: 0.3, a: 0.01 }); for (let i = 0; i < 5; i++) tone(500 + Math.random() * 600, 0.07, { at: 0.12 + Math.random() * 0.4, v: 0.06, to: 1500 }); },
    thunder: () => { hiss(0.05, { f: 6000, ft: 'highpass', v: 0.35 }); tone(1800, 0.06, { type: 'square', to: 200, v: 0.16 }); tone(70, 0.9, { type: 'triangle', to: 38, v: 0.45, at: 0.05, echo: true }); hiss(1.1, { f: 260, ft: 'lowpass', v: 0.4, at: 0.05, a: 0.02 }); for (let i = 0; i < 5; i++) hiss(0.02, { at: 0.12 + Math.random() * 0.5, f: 4000, ft: 'highpass', v: 0.12 }); },
    light: () => { [0, 2, 4, 7].forEach((n, i) => tone(pent[n] * 2, 0.9, { at: i * 0.04, v: 0.07, a: 0.08, echo: true })); tone(1568, 1.2, { v: 0.05, a: 0.3, echo: true }); hiss(0.7, { f: 7000, ft: 'highpass', v: 0.035, a: 0.25 }); },
    space: () => { tone(220, 0.45, { to: 55, v: 0.25 }); hiss(0.45, { f: 1800, to: 200, q: 3, v: 0.12, a: 0.3 }); hiss(0.06, { f: 6000, q: 4, v: 0.2, at: 0.5 }); tone(90, 0.5, { type: 'triangle', to: 40, v: 0.35, at: 0.55, echo: true }); tone(1760, 0.12, { at: 0.66, v: 0.05, echo: true }); tone(2349, 0.12, { at: 0.74, v: 0.04, echo: true }); },
    ice: () => { tone(2400, 0.05, { type: 'triangle', to: 1200, v: 0.15 }); for (let i = 0; i < 6; i++) tone(3000 + Math.random() * 2500, 0.05, { at: 0.03 + i * 0.035, type: 'triangle', v: 0.07, echo: true }); hiss(0.5, { f: 5200, ft: 'highpass', v: 0.1, a: 0.02 }); tone(160, 0.25, { to: 90, v: 0.2 }); },
    shadow: () => { tone(196, 0.9, { to: 147, v: 0.16, a: 0.15, echo: true }); tone(294, 0.7, { to: 220, v: 0.08, a: 0.2, at: 0.1, echo: true }); hiss(0.9, { f: 500, to: 180, ft: 'lowpass', v: 0.12, a: 0.3 }); },
    time: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 1200 : 900, 0.03, { type: 'square', v: 0.06, at: i * 0.09 }); tone(440, 0.7, { type: 'triangle', to: 880, v: 0.1, a: 0.05, echo: true }); tone(1318, 0.8, { at: 0.55, v: 0.07, echo: true }); },
    vine: () => { tone(340, 0.36, { to: 2600, v: 0.08, a: 0.02, type: 'triangle', echo: true }); tone(680, 0.3, { to: 3400, v: 0.035, a: 0.03, at: 0.02 }); hiss(0.4, { f: 600, to: 3200, q: 2.5, v: 0.12, a: 0.05 }); },
    zip: () => { hiss(0.5, { f: 900, to: 2600, q: 6, v: 0.07, a: 0.08 }); tone(110, 0.1, { type: 'triangle', v: 0.14, to: 70 }); },
    airjump: () => { hiss(0.22, { f: 500, to: 2200, q: 2, v: 0.12, a: 0.02 }); tone(784, 0.18, { v: 0.05, echo: true, to: 1175 }); },
    wallstep: () => { tone(250 + Math.random() * 70, 0.035, { type: 'triangle', v: 0.1, to: 150 }); hiss(0.03, { f: 2600, q: 2, v: 0.05 }); },
    wallkick: () => { tone(140, 0.1, { type: 'triangle', v: 0.25, to: 80 }); hiss(0.26, { f: 700, to: 2400, q: 2, v: 0.13, a: 0.02 }); },
    grab: () => { hiss(0.035, { f: 1800, q: 1.5, v: 0.18 }); hiss(0.035, { f: 1500, q: 1.5, v: 0.14, at: 0.07 }); tone(180, 0.08, { type: 'triangle', v: 0.12, to: 120, at: 0.02 }); },
    roll: () => { tone(90, 0.14, { v: 0.28, to: 55 }); hiss(0.42, { f: 500, ft: 'lowpass', v: 0.16, a: 0.03 }); hiss(0.2, { f: 1400, q: 1, v: 0.05, at: 0.18 }); },
    slide: () => { hiss(0.7, { f: 1100, to: 380, q: 0.8, v: 0.16, a: 0.03 }); hiss(0.6, { f: 3500, ft: 'highpass', v: 0.04, a: 0.05 }); },
    heroland: () => { tone(70, 0.6, { v: 0.5, to: 32, a: 0.005 }); hiss(0.5, { f: 320, ft: 'lowpass', v: 0.4 }); hiss(0.08, { f: 2400, q: 1, v: 0.15 }); tone(1046, 0.4, { at: 0.12, v: 0.03, echo: true }); },
    warp: () => { hiss(0.3, { f: 400, to: 3000, q: 4, v: 0.14, a: 0.2 }); tone(660, 0.3, { to: 1320, v: 0.08, echo: true }); },
    horn: () => { tone(392, 0.45, { type: 'triangle', v: 0.16, a: 0.04, echo: true }); tone(523.25, 0.75, { type: 'triangle', v: 0.14, a: 0.05, at: 0.32, echo: true }); tone(784, 0.6, { v: 0.03, at: 0.34, a: 0.1 }); },   // v24: the call for the mount
    summon: () => { tone(392, 0.45, { type: 'triangle', v: 0.14, a: 0.04, echo: true }); tone(523.25, 0.6, { type: 'triangle', v: 0.12, a: 0.05, at: 0.32, echo: true }); for (let i = 0; i < 8; i++) tone(pent[i % 8] * 2, 0.25, { at: 0.55 + i * 0.1, v: 0.045, echo: true }); hiss(1.4, { f: 5000, ft: 'highpass', v: 0.035, a: 0.6 }); },
    dig: () => { hiss(0.1, { f: 900 + Math.random() * 400, q: 0.9, v: 0.13 }); hiss(0.09, { f: 650, q: 0.9, v: 0.1, at: 0.13 }); tone(140, 0.05, { type: 'triangle', v: 0.05, to: 90 }); },
  };
  return {
    play(name, pos, arg) {
      if (name !== 'step' && name !== 'babble' && name !== 'ui') crumb(name);   // the last things she did, for the crash report
      if (!ctx || muted || !S[name]) return;
      vol = pos ? clamp(1 - Math.hypot(pos.x - P.pos.x, pos.z - P.pos.z) / 32, 0, 1) : 1;
      if (vol < 0.03) return;
      S[name](arg); vol = 1;
    },
    tick(dt, o) {   // birds by day, crickets at night, wind, the crackle of a lit fire nearby
      if (!ctx || muted) return;
      windG.gain.setTargetAtTime(0.035 + o.high * 0.06 + clamp(((o.spd || 0) - 6.5) / 12, 0, 1) * 0.16, ctx.currentTime, (o.spd || 0) > 7 ? 0.15 : 0.6);   // fast is windy
      nextBird -= dt; if (nextBird < 0) { nextBird = 2.5 + Math.random() * 6; if (o.night < 0.4) { const b = 2400 + Math.random() * 1400, n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) tone(b, 0.08, { at: i * 0.12, to: b * (1.15 + Math.random() * 0.3), v: 0.025 }); } }
      nextCricket -= dt; if (nextCricket < 0) { nextCricket = 0.5 + Math.random() * 1.2; if (o.night > 0.5) for (let i = 0; i < 3; i++) tone(4300 + Math.random() * 200, 0.025, { at: i * 0.055, type: 'square', v: 0.007 }); }
      nextCrackle -= dt; if (nextCrackle < 0 && o.fire > 0) { nextCrackle = 0.05 + Math.random() * 0.25; vol = o.fire; hiss(0.02, { f: 2500 + Math.random() * 2000, ft: 'highpass', v: 0.08 }); if (Math.random() < 0.2) hiss(0.3, { f: 250, ft: 'lowpass', v: 0.06 }); vol = 1; }
    },
    under(on) { if (lp) lp.frequency.setTargetAtTime(on ? 600 : 20000, ctx.currentTime, 0.06); },
    toggle() { muted = !muted; try { localStorage.setItem('ff-mute', muted ? '1' : '0'); } catch {} if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02); if (!muted) init(); return muted; },   // a soft ramp: no click
    pause(h) { if (!ctx) return; if (h) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); },   // silent while the game is in the background
    get muted() { return muted; },
  };
})();

// ---------------- big magic: circles, rings, pillars, stone spikes, whirlwinds, flashes ----------------
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,.8)'); g.addColorStop(0.55, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const circleTex = canvasTex(256, 256, (x, S) => {
  x.translate(S / 2, S / 2); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 6;
  const ring = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 6.2832); x.stroke(); };
  ring(120, 5); ring(103, 2.5); ring(58, 3);
  x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 5; i++) { const a = i * 4 * Math.PI / 5 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 103, Math.sin(a) * 103); } x.stroke();
  for (let i = 0; i < 24; i++) { x.save(); x.rotate(i / 24 * 6.2832); if (i % 2) x.fillRect(-2, -118, 4, 11); else { x.beginPath(); x.moveTo(0, -119); x.lineTo(5, -112); x.lineTo(0, -105); x.lineTo(-5, -112); x.fill(); } x.restore(); }
  for (let i = 0; i < 5; i++) { x.save(); x.rotate(i / 5 * 6.2832 + 0.63); x.beginPath(); x.arc(0, -80, 9, 0, 6.2832); x.lineWidth = 2.5; x.stroke(); x.restore(); }
});

// ---------------- storybook cottage style: thick timbers, cream plaster, stone blocks, blue slate ----------------
const ctex = (w, h, draw, rep = 1) => { const t = canvasTex(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const TX = {
  slate: ctex(128, 128, (x) => {
    x.fillStyle = '#3d5a9e'; x.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 5; c++) {
      const ox = c * 32 + (r % 2) * 16, oy = r * 32, sh = 0.85 + Math.random() * 0.3;
      x.fillStyle = `rgb(${62 * sh | 0},${94 * sh | 0},${160 * sh | 0})`; x.beginPath(); x.moveTo(ox + 2, oy); x.lineTo(ox + 30, oy); x.lineTo(ox + 30, oy + 24); x.quadraticCurveTo(ox + 16, oy + 32, ox + 2, oy + 24); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(ox + 4, oy + 2, 24, 4);
      x.strokeStyle = '#26386a'; x.lineWidth = 2; x.stroke();
    }
  }),
  slateW: ctex(128, 128, (x) => {   // a pale shingle, tinted per house
    x.fillStyle = '#d8d8de'; x.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 5; c++) {
      const ox = c * 32 + (r % 2) * 16, oy = r * 32, sh = 0.88 + Math.random() * 0.2;
      x.fillStyle = `rgb(${236 * sh | 0},${236 * sh | 0},${240 * sh | 0})`; x.beginPath(); x.moveTo(ox + 2, oy); x.lineTo(ox + 30, oy); x.lineTo(ox + 30, oy + 24); x.quadraticCurveTo(ox + 16, oy + 32, ox + 2, oy + 24); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(ox + 4, oy + 2, 24, 4);
      x.strokeStyle = '#8a8a9c'; x.lineWidth = 2; x.stroke();
    }
  }),
  brick: ctex(128, 128, (x) => {
    x.fillStyle = '#7d7f8c'; x.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) {
      const ox = c * 42 + (r % 2) * 21, oy = r * 32, v = 150 + Math.random() * 40 | 0;
      x.fillStyle = `rgb(${v},${v + 4},${v + 14})`; x.beginPath(); x.roundRect(ox + 3, oy + 3, 37, 27, 6); x.fill();
      x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(ox + 7, oy + 5, 26, 4);
    }
  }),
  plank: ctex(128, 128, (x) => {
    for (let r = 0; r < 4; r++) { const v = Math.random() * 18 | 0; x.fillStyle = `rgb(${168 + v},${112 + v},${68 + v})`; x.fillRect(0, r * 32, 128, 32); x.fillStyle = '#6b4126'; x.fillRect(0, r * 32 + 29, 128, 3); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, r * 32 + 2, 128, 3); x.fillStyle = '#7a4c2c'; x.fillRect((r * 53) % 128, r * 32, 3, 29); x.beginPath(); x.arc((r * 37 + 60) % 128, r * 32 + 14, 3, 0, 7); x.fill(); }
  }),
  plaster: ctex(64, 64, (x) => { x.fillStyle = '#f1e3c6'; x.fillRect(0, 0, 64, 64); for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(150,120,80,${Math.random() * 0.09})`; x.fillRect(Math.random() * 64, Math.random() * 64, 3, 3); } }),
  timber: ctex(64, 64, (x) => { x.fillStyle = '#8a5634'; x.fillRect(0, 0, 64, 64); for (let k = 0; k < 7; k++) { x.fillStyle = `rgba(60,30,14,${0.15 + Math.random() * 0.2})`; x.fillRect(0, Math.random() * 64, 64, 2); } x.fillStyle = 'rgba(255,220,180,.12)'; x.fillRect(0, 2, 64, 5); }),
  stripes: ctex(64, 64, (x) => { for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? '#fff6e6' : '#e0485c'; x.fillRect(k * 16, 0, 16, 64); } }),
};
const tm = (map, color = 0xffffff, o = {}) => new THREE.MeshToonMaterial({ map, color, gradientMap: grad, ...o });
const M = {
  slate: tm(TX.slate), brick: tm(TX.brick), plank: tm(TX.plank), plaster: tm(TX.plaster), timber: tm(TX.timber), darkT: tm(TX.timber, 0x9a8a80),
  iron: toon(0x3d3a44), rope: toon(0xcfae78), stripes: tm(TX.stripes), glass: new THREE.MeshToonMaterial({ color: 0x8fd0f0, emissive: 0x24405a, emissiveIntensity: 0.4, gradientMap: grad }),
  lamp: LAMPM,
  pinkF: toon(0xff8fb8), yelF: toon(0xffe27a), leaf: toon(0x5fae4e), cloth: [toon(0x6fb7e8), toon(0xf2a65a), toon(0xb88be0), toon(0x86c86a)],
};
const ROOFM = [0x6f8fe0, 0x8fc07a, 0xe8866a, 0xb38ad6, 0x6fc4c0].map((c) => tm(TX.slateW, c));   // blue, moss, terracotta, plum, teal roofs
// a box whose texture keeps the same size on every face, whatever the box size
function tbox(w, h, d, x, y, z, m, g, k = 0.9) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] * k, uv.getY(i) * dims[f][1] * k); }
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
const cyl = (rt, rb, h, x, y, z, m, g, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
function timberFrame(g, { diag = 0, door = 0 } = {}) {   // the timber frame shared by walls, windows and doors
  tbox(2.04, 2.6, 0.34, 0, -1.3, 0, M.brick, g);
  if (door) for (const s of [-1, 1]) { tbox(0.36, 0.55, 0.38, s * 0.85, 0.22, 0, M.brick, g); tbox(0.36, 0.18, 0.3, s * 0.85, 0.55, 0, M.timber, g); }   // no stone or beam across the doorway
  else { tbox(2.06, 0.55, 0.38, 0, 0.22, 0, M.brick, g); tbox(2.08, 0.18, 0.3, 0, 0.55, 0, M.timber, g); }
  tbox(0.28, 2.75, 0.32, -1, 1.3, 0, M.timber, g); tbox(0.26, 2.75, 0.3, 1, 1.3, 0, M.timber, g);
  tbox(2.16, 0.26, 0.34, 0, 2.6, 0, M.timber, g);
  if (diag) { tbox(1.95, 1.9, 0.2, 0, 1.55, 0, M.plaster, g); tbox(1.95, 0.14, 0.27, 0, 1.6, 0, M.timber, g); const b = tbox(0.16, 1.25, 0.27, -0.45, 1.06, 0, M.timber, g); b.rotation.z = -0.72; const c = tbox(0.16, 1.15, 0.27, 0.45, 2.05, 0, M.timber, g); c.rotation.z = -0.72; }
}
function lantern(g, x, y, z, s = 1) {
  const l = new THREE.Group(); l.position.set(x, y, z); l.scale.setScalar(s); g.add(l);
  tbox(0.06, 0.2, 0.06, 0, 0.32, 0, M.iron, l); tbox(0.3, 0.06, 0.3, 0, -0.2, 0, M.iron, l);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 4), M.iron); cap.rotation.y = Math.PI / 4; cap.position.y = 0.16; l.add(cap);
  tbox(0.2, 0.26, 0.2, 0, -0.04, 0, M.lamp, l).castShadow = false;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.04, 0.3, 0.04, a * 0.12, -0.04, b * 0.12, M.iron, l);
  return l;
}
function flowerBox(g, x, y, z, w = 1.1) {
  tbox(w, 0.2, 0.26, x, y, z, M.timber, g);
  for (let k = 0; k < 6; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), k % 3 ? M.pinkF : M.yelF); f.position.set(x - w / 2 + 0.12 + k * (w - 0.24) / 5, y + 0.17, z + (k % 2) * 0.06 - 0.03); g.add(f); const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), M.leaf); l.position.set(f.position.x + 0.05, y + 0.11, z); g.add(l); }
}
function buildMesh(type, g) {
  if (type === 'pot') { decoPot(g); return; }
  if (type === 'mill') { decoMill(g); return; }   // v24: Роза's quern
  if (type === 'wb') { decoBench(g); return; } if (type === 'saw') { decoSawhorse(g, 0, 0, 0, 0); return; } if (type === 'furnace') { decoFurnace(g); return; } if (type === 'anvil') { decoAnvil(g, 0, 0, 0, 0); return; } if (type === 'loom') { decoLoom(g); return; }
  if (type === 'floor') { tbox(1.96, 3.4, 1.96, 0, -1.7, 0, M.brick, g); tbox(2, 0.24, 2, 0, 0.08, 0, M.plank, g); }
  else if (type === 'path') {
    tbox(1.95, 1.4, 1.95, 0, -0.66, 0, toon(0xc9b494), g);
    for (let k = 0; k < 7; k++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (k % 3) * 0.05, 0), toon([0xb7b9c4, 0xa3a6b3, 0xc4c2c9][k % 3], { flatShading: true })); s.scale.y = 0.35; s.position.set(Math.cos(k * 2.4) * (0.2 + (k % 3) * 0.25), 0.04, Math.sin(k * 2.4) * (0.2 + (k % 3) * 0.25)); s.rotation.y = k; s.receiveShadow = true; g.add(s); }
  }
  else if (type === 'wall') timberFrame(g, { diag: 1 });
  else if (type === 'window') {
    timberFrame(g);
    tbox(1.95, 0.55, 0.2, 0, 0.88, 0, M.plaster, g); tbox(1.95, 0.55, 0.2, 0, 2.23, 0, M.plaster, g); tbox(0.5, 0.95, 0.2, -0.72, 1.55, 0, M.plaster, g); tbox(0.5, 0.95, 0.2, 0.72, 1.55, 0, M.plaster, g);
    tbox(0.94, 0.94, 0.06, 0, 1.55, 0, M.glass, g).castShadow = false;
    for (const s of [-1, 1]) { tbox(1.12, 0.14, 0.34, 0, 1.55 + s * 0.53, 0, M.timber, g); tbox(0.14, 1.2, 0.34, s * 0.53, 1.55, 0, M.timber, g); }
    tbox(0.08, 0.94, 0.14, 0, 1.55, 0, M.timber, g); tbox(0.94, 0.08, 0.14, 0, 1.55, 0, M.timber, g);
    for (const s of [-1, 1]) { const sh = tbox(0.42, 1.06, 0.08, s * 0.9, 1.55, 0.24, M.slate, g); sh.material = toon(0x4a6bb0); }   // blue shutters
    flowerBox(g, 0, 0.92, 0.3); tbox(1.1, 0.08, 0.22, 0, 0.86, -0.2, M.timber, g);   // flowers outside, a plain sill inside
    for (const s of [-1, 1]) { const c = tbox(0.3, 1.2, 0.04, s * 0.66, 1.62, -0.22, M.curtain, g, 2); c.castShadow = false; c.rotation.y = s * 0.12; }   // curtains tied back on the room side
    tbox(1.6, 0.05, 0.05, 0, 2.25, -0.24, M.timber, g);   // the curtain rod
  } else if (type === 'door') {
    timberFrame(g, { door: 1 });   // the doorway starts at the floor: walk straight in
    tbox(0.34, 1.9, 0.2, -0.85, 1.55, 0, M.plaster, g); tbox(0.34, 1.9, 0.2, 0.85, 1.55, 0, M.plaster, g); tbox(1.95, 0.36, 0.2, 0, 2.45, 0, M.plaster, g);
    tbox(0.18, 2.3, 0.36, -0.66, 1.15, 0, M.timber, g); tbox(0.18, 2.3, 0.36, 0.66, 1.15, 0, M.timber, g); tbox(1.5, 0.2, 0.36, 0, 2.3, 0, M.timber, g);
    tbox(1.2, 0.05, 0.4, 0, 0.025, 0, M.timber, g);   // a flat threshold
    tbox(1.4, 0.2, 0.6, 0, -0.1, 0.5, M.brick, g);   // one low stone step down to the ground outside
    const leaf = new THREE.Group(); leaf.position.set(-0.57, 0.04, 0); leaf.rotation.y = -1.3; g.add(leaf);
    tbox(1.1, 2.1, 0.1, 0.55, 1.05, 0, M.plank, leaf).material = tm(TX.plank, 0xc49a7a);
    for (const y of [0.4, 1.7]) tbox(1.12, 0.08, 0.13, 0.55, y, 0, M.iron, leaf);
    cyl(0.05, 0.05, 0.05, 0.98, 1.0, 0.08, M.iron, leaf, 8).rotation.x = Math.PI / 2;
    lantern(g, 0.85, 2.0, 0.42, 0.8); tbox(0.06, 0.06, 0.4, 0.85, 2.36, 0.24, M.iron, g);
  } else if (type === 'fence') {
    for (const x of [-0.95, 0.95]) { tbox(0.2, 1.35, 0.2, x, 0.35, 0, M.timber, g); tbox(0.26, 0.08, 0.26, x, 1.06, 0, M.timber, g); }
    tbox(2, 0.14, 0.12, 0, 0.82, 0, M.plank, g); tbox(2, 0.14, 0.12, 0, 0.42, 0, M.plank, g);
  } else if (type === 'roof') {
    const ov = 1.3, rise = 1.55, ang = Math.atan2(rise, ov), L = Math.hypot(rise, ov) + 0.1;
    for (const s of [-1, 1]) {
      const sl = tbox(2.3, 0.18, L, 0, 2.55 + rise / 2, s * ov / 2, M.slate, g, 1.2); sl.rotation.x = s * ang;
      const fa = tbox(2.32, 0.12, 0.2, 0, 2.5, s * (ov + 0.02), M.timber, g);   // fascia board
    }
    tbox(2.34, 0.24, 0.24, 0, 2.6 + rise, 0, M.timber, g);   // ridge
    const tri = new THREE.Shape([new THREE.Vector2(-1.05, 0), new THREE.Vector2(1.05, 0), new THREE.Vector2(0, 1.4)]);
    for (const s of [-1, 1]) { const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), M.plaster); gm.position.set(s * 1.0, 2.68, 0); gm.rotation.y = s * Math.PI / 2; g.add(gm); const kp = tbox(0.14, 1.3, 0.14, s * 1.02, 3.3, 0, M.timber, g); }
  } else if (type === 'bed') {
    tbox(1.9, 1.6, 1.9, 0, -0.9, 0, M.timber, g); tbox(1.7, 0.32, 1.7, 0, 0.0, 0, SOIL, g);
    for (const [w, d, x, z] of [[2, 0.2, 0, 0.9], [2, 0.2, 0, -0.9], [0.2, 2, 0.9, 0], [0.2, 2, -0.9, 0]]) tbox(w, 0.42, d, x, 0.02, z, M.plank, g);
    for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) tbox(0.26, 0.55, 0.26, x, 0.06, z, M.timber, g);
  } else if (type === 'fire') {
    for (let k = 0; k < 9; k++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), toon(0xb3b6c2, { flatShading: true })); s.position.set(Math.cos(k * 0.7) * 0.6, 0.12, Math.sin(k * 0.7) * 0.6); s.rotation.set(k, k * 2, 0); s.castShadow = true; g.add(s); }
    for (let k = 0; k < 3; k++) { const l = tbox(0.16, 0.16, 0.85, 0, 0.16, 0, M.timber, g); l.rotation.y = k * 1.05; l.rotation.x = 0.25; }
    const fl = new THREE.Group(); fl.visible = false; g.add(fl); g.userData.flame = fl;
    for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.24 - k * 0.05, 0.75 - k * 0.12, 6), new THREE.MeshBasicMaterial({ color: [0xff6a2a, 0xffa23a, 0xffe07a][k], transparent: true, opacity: 0.9, depthWrite: false })); f.position.y = 0.45 - k * 0.04; fl.add(f); }
  } else if (type === 'lamp') {
    tbox(0.44, 0.3, 0.44, 0, 0.1, 0, M.brick, g); tbox(0.2, 2.1, 0.2, 0, 1.25, 0, M.timber, g); tbox(0.7, 0.14, 0.14, 0.28, 2.2, 0, M.timber, g);
    const br = tbox(0.1, 0.5, 0.1, 0.12, 1.98, 0, M.timber, g); br.rotation.z = -0.8;
    lantern(g, 0.52, 1.78, 0, 1); tbox(0.03, 0.2, 0.03, 0.52, 2.06, 0, M.iron, g);
  }
  else if (type === 'barrel') { decoBarrel(g, 0, 0, 0); }
  else if (type === 'crate') { decoCrate(g, 0, 0, 0, 0.9); }
  else if (type === 'bench') { for (const x of [-0.7, 0.7]) tbox(0.2, 0.45, 0.5, x, 0.22, 0, M.timber, g); tbox(1.8, 0.14, 0.6, 0, 0.5, 0, M.plank, g); tbox(1.8, 0.4, 0.12, 0, 0.85, -0.26, M.plank, g); }
  else if (type === 'stall') { decoStall(g, 0, 0, 0, 0, 0); }
  else if (type === 'chimney') { tbox(1.0, 5.4, 1.0, 0, 2.4, 0, M.brick, g); tbox(1.16, 0.3, 1.16, 0, 5.2, 0, M.brick, g); cyl(0.2, 0.24, 0.5, 0, 5.55, 0, toon(0x9a5a3a), g); }
  else if (type === 'planter') { tbox(1.4, 0.5, 0.6, 0, 0.25, 0, M.plank, g); flowerBox(g, 0, 0.42, 0, 1.3); }
  else if (type === 'cot') {   // a quilted bed, headboard on local -z
    for (const [a, b] of [[-0.44, -0.88], [0.44, -0.88], [-0.44, 0.88], [0.44, 0.88]]) tbox(0.12, 0.42, 0.12, a, 0.21, b, M.timber, g);
    tbox(1.0, 0.18, 1.9, 0, 0.33, 0, M.plank, g); tbox(0.94, 0.14, 1.84, 0, 0.49, 0, toon(0xfff4e6), g);
    tbox(0.98, 0.1, 1.25, 0, 0.58, 0.3, toon(0xc65a60), g); for (let k = 0; k < 3; k++) tbox(0.99, 0.11, 0.08, 0, 0.58, -0.1 + k * 0.4, toon(0xffd36a), g);
    tbox(0.7, 0.16, 0.36, 0, 0.63, -0.68, toon(0xffffff), g); tbox(1.04, 1.0, 0.12, 0, 0.6, -0.98, M.timber, g); tbox(0.7, 0.34, 0.04, 0, 0.82, -0.91, toon(0x4a9e9a), g);
  } else if (type === 'table') {   // table, two stools, a lantern and a jam jar
    decoTable(g, 0, 0, 0, 0, null); for (const x of [-0.95, 0.95]) cyl(0.2, 0.2, 0.45, x, 0.22, 0, M.plank, g, 10);
    lantern(g, 0.35, 1.03, -0.12, 0.55); halo(g, 0.35, 1.03, -0.12, 0.8); jar(g, -0.4, 0.9, 0.12, 0xe85a6a);
  } else if (type === 'dresser') {   // low chest with teal drawer fronts, back on local -z
    tbox(1.2, 0.82, 0.5, 0, 0.45, 0, M.plank, g); tbox(1.28, 0.06, 0.56, 0, 0.89, 0, M.timber, g);
    for (const y of [0.3, 0.62]) for (const x of [-0.3, 0.3]) { tbox(0.52, 0.24, 0.03, x, y, 0.26, toon(0x4a9e9a), g); tbox(0.1, 0.04, 0.04, x, y, 0.29, M.iron, g); }
    jar(g, -0.4, 0.92, 0, 0xffb347); jar(g, -0.12, 0.92, 0.06, 0x9a5ad8); flowerBox(g, 0.32, 0.98, 0, 0.45);
  } else if (type === 'rug') rugMesh(g, 0, 0, 0, 1.1, 0.75, 0xc65a60, 0xffd2a6);
  else if (type === 'hearth') {   // stone fireplace, back at local z -0.32
    tbox(1.5, 0.12, 0.8, 0, 0.06, 0.1, M.brick, g); for (const s of [-1, 1]) tbox(0.42, 1.0, 0.6, s * 0.54, 0.6, -0.02, M.brick, g);
    tbox(1.5, 0.45, 0.6, 0, 1.32, -0.02, M.brick, g); tbox(0.66, 0.95, 0.06, 0, 0.6, -0.29, toon(0x2a2026), g);
    tbox(1.7, 0.1, 0.72, 0, 1.6, 0.02, M.timber, g); jar(g, -0.6, 1.65, 0, 0xe85a6a); jar(g, 0.6, 1.65, 0, 0x7ac46a);
    for (const t of [-0.5, 0.5]) { const l = tbox(0.12, 0.12, 0.55, 0, 0.19, -0.05, M.timber, g); l.rotation.y = t; }
    const fl = new THREE.Group(); fl.visible = false; fl.userData.keep = true; g.add(fl); g.userData.flame = fl;
    for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.15 - k * 0.03, 0.48 - k * 0.08, 6), FLAMEM[k]); f.position.set((k - 1) * 0.08, 0.44, -0.05); fl.add(f); }
    halo(fl, 0, 0.5, 0.15, 1.4);
  } else if (type === 'candle') {   // standing lantern
    tbox(0.36, 0.06, 0.36, 0, 0.03, 0, M.iron, g); tbox(0.08, 1.3, 0.08, 0, 0.68, 0, M.timber, g); tbox(0.36, 0.06, 0.06, 0.14, 1.3, 0, M.timber, g);
    lantern(g, 0.28, 1.02, 0, 0.6); halo(g, 0.28, 1.02, 0, 1.0);
  }
}
// ---- props for the village (also used by some buildable pieces) ----
function decoBarrel(g, x, y, z, s = 1) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.scale.setScalar(s); g.add(b);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 14), M.plank);
  { const p = body.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), k = 1 + 0.16 * (1 - (yy / 0.475) ** 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } body.geometry.computeVertexNormals(); }
  body.position.y = 0.48; body.castShadow = true; b.add(body); body.material = tm(TX.plank, 0xffffff); body.rotation.z = 0;
  for (const yy of [0.15, 0.81]) cyl(0.39, 0.39, 0.07, 0, yy, 0, M.iron, b, 14);
  cyl(0.36, 0.36, 0.04, 0, 0.94, 0, M.timber, b, 14);
  return b;
}
function decoCrate(g, x, y, z, s = 1, rot = 0) {
  const c = new THREE.Group(); c.position.set(x, y, z); c.scale.setScalar(s); c.rotation.y = rot; g.add(c);
  tbox(0.8, 0.8, 0.8, 0, 0.4, 0, M.plank, c);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.12, 0.84, 0.12, a * 0.36, 0.42, b * 0.36, M.timber, c);
  const d = tbox(0.1, 1.0, 0.04, 0, 0.4, 0.41, M.timber, c); d.rotation.z = 0.78; const e = tbox(0.1, 1.0, 0.04, 0, 0.4, -0.41, M.timber, c); e.rotation.z = -0.78;
  return c;
}
function decoStall(g, x, y, z, rot, kind) {
  const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = rot; g.add(s);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.16, 2.2 + (b < 0 ? 0.3 : 0), 0.16, a * 0.95, 1.1 + (b < 0 ? 0.15 : 0), b * 0.6, M.timber, s);
  tbox(2.1, 0.14, 1.3, 0, 0.9, 0, M.plank, s); tbox(2.1, 0.7, 0.1, 0, 0.55, 0.62, M.plank, s);
  const aw = tbox(2.4, 0.08, 1.7, 0, 2.38, 0.05, M.stripes, s, 0.5); aw.rotation.x = 0.28;
  for (let k = 0; k < 6; k++) { const it = kind === 1 ? new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 10), M.cloth[k % 4]) : new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), [toon(0xff8a3c), toon(0xe94b4b), toon(0x9fd55a)][k % 3]); if (kind === 1) it.rotation.z = Math.PI / 2; it.position.set(-0.7 + (k % 3) * 0.7, 1.05 + (k > 2 ? 0.0 : 0), -0.2 + (k > 2 ? 0.3 : 0)); it.castShadow = true; s.add(it); }
  return s;
}
// ---- roofs merge with their neighbours into one gable roof per house ----
const GABLE = tm(TX.plaster, 0xffffff, { side: THREE.DoubleSide });
let roofDirty = false;
const hasFloor = (i, j) => pieces.some((q) => q.i === i && q.j === j && q.type === 'floor');
// ---- room helpers shared by build pieces and the village rooms (in her style: teal boards, rose curtains, amber light) ----
const HALO = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb765, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
const halo = (g, x, y, z, s = 0.9) => { const h = new THREE.Sprite(HALO); h.scale.setScalar(s); h.position.set(x, y, z); g.add(h); return h; };   // amber glow: one shared material, never a light
const FLAMEM = [0xff6a2a, 0xffa23a, 0xffe07a].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }));
const jar = (g, x, y, z, c) => { cyl(0.11, 0.13, 0.26, x, y + 0.13, z, toon(c), g, 10); cyl(0.07, 0.07, 0.06, x, y + 0.29, z, M.timber, g, 8); };
function rugMesh(g, x, y, z, rx, rz, c1, c2) {
  const a = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 28), toon(c1)); a.scale.set(rx, 1, rz); a.position.set(x, y + 0.02, z); a.receiveShadow = true; g.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.035, 28), toon(c2)); b.scale.set(rx, 1, rz); b.position.set(x, y + 0.03, z); b.receiveShadow = true; g.add(b);
}
M.wains = tm(ctex(64, 64, (x) => { x.fillStyle = '#eef0e8'; x.fillRect(0, 0, 64, 64); for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(40,60,60,.35)'; x.fillRect(k * 16, 0, 2, 64); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(k * 16 + 3, 0, 2, 64); } }), 0x6fb4ac);   // teal-painted boards
M.curtain = toon(0xc65a60);   // rose red, the red of her roof tiles
const GLOWS = [];             // where each village room's light hangs: {x, y, z, fire}
const ROOM = { in: null };    // the house she stands in (cutaway sets it)
const AMBER = new THREE.Color(0xffb765), GLASS_DAY = new THREE.Color(0x24405a);
function lining(g, s, door) {   // the room side: board wainscot with a cap rail over the stone plinth (the house-builder's skirting idea)
  for (const z of s === 2 ? [-0.215, 0.215] : [s * 0.215]) for (const [a, b] of door ? [[-0.98, -0.76], [0.76, 0.98]] : [[-0.98, 0.98]]) {
    tbox(b - a, 0.62, 0.035, (a + b) / 2, 0.31, z, M.wains, g, 1.2).castShadow = false;
    tbox(b - a + 0.03, 0.06, 0.07, (a + b) / 2, 0.645, z + Math.sign(z) * 0.012, M.timber, g);
  }
}
function dressEdge(p, s) {   // rebuild an edge piece with its room side lined; s: -1/+1 room on local -z/+z, 2 both sides, 0 none
  const ng = new THREE.Group(); buildMesh(p.type, ng); if (s) lining(ng, s, p.type === 'door');
  const bb = new THREE.Box3(), c = new V3(); for (const ch of ng.children) { bb.setFromObject(ch); bb.getCenter(c); if (c.y > 0.75) ch.userData.upper = true; }
  bakeGroup(ng);
  for (const ch of [...p.g.children]) { p.g.remove(ch); ch.traverse((o) => o.geometry?.dispose()); }
  for (const ch of [...ng.children]) p.g.add(ch);
  p.g.traverse((o) => { if (o.isMesh) o.userData.piece = p; }); p.inSide = s;
  for (const ch of p.g.children) if (ch.material === M.wains || ch.material === M.curtain) ch.userData.dress = true;   // room dressing: drawn only near the house (cutaway)
}
function orientEdges() {   // doors and windows face away from the room; every edge with a room beside it is lined on that side
  for (const p of pieces) {
    if (p.type !== 'door' && p.type !== 'window' && p.type !== 'wall') continue;
    const e = edgePos(p.i, p.j, p.r), a = hasFloor(p.i, p.j), b = hasFloor(e.i2, e.j2);
    let s = a && b ? 2 : 0; p.outN = null;
    if (a !== b) {
      const flip = p.type !== 'wall' && (a ? p.r >= 2 : p.r < 2);
      if (p.type !== 'wall') { p.g.rotation.y = e.rot + (flip ? Math.PI : 0); if (p.type === 'door') doorSteps(p, a ? { x: e.x - p.i * CELL, z: e.z - p.j * CELL } : { x: e.i2 * CELL - e.x, z: e.j2 * CELL - e.z }); }
      s = ((p.r < 2) === a ? -1 : 1) * (flip ? -1 : 1);
      const k = flip ? -1 : 1; p.outN = { x: -s * Math.sin(e.rot) * k, z: -s * Math.cos(e.rot) * k };   // world normal out of the room
    }
    if (p.inSide !== s) dressEdge(p, s);
  }
}
function doorSteps(p, o) {   // stairs from a raised floor down to the ground outside, so every door can be walked into
  const L = Math.hypot(o.x, o.z) || 1; o = { x: o.x / L, z: o.z / L }; p.out = o;
  if (p.steps) { scene.remove(p.steps); p.steps = null; } p.ramp = null;
  const gx = p.x + o.x * 1.3, gz = p.z + o.z * 1.3, drop = p.base - terrainH(gx, gz);
  if (drop < 0.3) return;
  const n = Math.min(8, Math.ceil(drop / 0.22)), g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(o.x, o.z); scene.add(g); p.steps = g;
  for (let k = 1; k <= n; k++) { const top = p.base - k * drop / (n + 1); tbox(1.3, top - (p.base - drop - 0.4), 0.4, 0, (top + p.base - drop - 0.4) / 2, 0.3 + k * 0.4, M.brick, g); }
  bakeGroup(g); p.ramp = { len: 0.3 + n * 0.4 + 0.4, drop };
}
let houses = [];
function findHouses() {   // a house = 4-connected floor cells; walls, doors, windows and roofs on them belong to it
  const fl = new Map(); for (const p of pieces) if (p.type === 'floor') fl.set(`${p.i},${p.j}`, p);
  const seen = new Set(); houses = [];
  for (const [k, f0] of fl) {
    if (seen.has(k)) continue;
    const h = { id: houses.length, cells: new Set(), parts: [], roofs: [], walls: [], furn: [], chim: [], cut: 0, base: f0.top, box: new THREE.Box3() };
    const st = [f0]; seen.add(k);
    while (st.length) { const f = st.pop(); h.cells.add(`${f.i},${f.j}`); h.base = Math.min(h.base, f.top); h.box.expandByPoint(new V3(f.x - 1, f.top, f.z - 1)); h.box.expandByPoint(new V3(f.x + 1, f.top + 4.6, f.z + 1));
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const kk = `${f.i + di},${f.j + dj}`; if (fl.has(kk) && !seen.has(kk)) { seen.add(kk); st.push(fl.get(kk)); } } }
    houses.push(h);
  }
  for (const p of pieces) {
    p.house = null;
    let h = null;
    if (p.type === 'roof' || p.type === 'floor') h = houses.find((q) => q.cells.has(`${p.i},${p.j}`)) || (p.type === 'roof' && houses.find((q) => N4.some(([a, b]) => q.cells.has(`${p.i + a},${p.j + b}`)) && Math.abs(q.base - p.base) < 0.15)) || null;
    else if (p.type === 'wall' || p.type === 'window' || p.type === 'door') { const e = edgePos(p.i, p.j, p.r); h = houses.find((q) => q.cells.has(`${p.i},${p.j}`) || q.cells.has(`${e.i2},${e.j2}`)); }
    else if (LAYER[p.type] === 'obj' || LAYER[p.type] === 'rug') h = houses.find((q) => q.cells.has(`${Math.round(p.i)},${Math.round(p.j)}`)) || null;
    if (!h) continue; p.house = h;
    if (p.type === 'roof') h.roofs.push(p); else if (PIECES[p.type].edge) h.walls.push(p); else if (p.type !== 'floor') h.furn.push(p);
  }
  for (const c of chimneys) { const h = houses.find((q) => c.x > q.box.min.x - 1.6 && c.x < q.box.max.x + 1.6 && c.z > q.box.min.z - 1.6 && c.z < q.box.max.z + 1.6); if (h) h.chim.push(c.g); }
  for (const h of houses) { h.c = h.box.getCenter(new V3()); h.c.y = h.base; h.glow = roomGlow(h); }
}
function roomGlow(h) {   // where the room's light hangs: her hearth, else her lamp or table, else the village lantern
  const f = h.furn.find((q) => q.type === 'hearth') || h.furn.find((q) => q.type === 'candle' || q.type === 'table');
  if (f) return { x: f.x, y: f.base + 1.1, z: f.z, p: f.type === 'hearth' ? f : null };
  return GLOWS.find((a) => h.cells.has(`${Math.round(a.x / CELL)},${Math.round(a.z / CELL)}`)) || null;
}
function fitRoofs() {
  roofDirty = false; orientEdges(); findHouses();
  const roofs = pieces.filter((p) => p.type === 'roof');
  const at = (i, j, d, b) => roofs.find((q) => q.i === i && q.j === j && q.r % 2 === d && Math.abs(q.base - b) < 0.15);
  for (const p of roofs) {
    for (const c of [...p.g.children]) { p.g.remove(c); c.geometry?.dispose(); }
    const d = p.r % 2, g = p.g, b = p.base;
    const step = d ? [1, 0] : [0, 1];            // the axis the roof slopes along, in cells
    let a0 = 0, a1 = 0;
    while (at(p.i - step[0] * (a0 + 1), p.j - step[1] * (a0 + 1), d, b)) a0++;
    while (at(p.i + step[0] * (a1 + 1), p.j + step[1] * (a1 + 1), d, b)) a1++;
    const n = a0 + a1 + 1, H = n, slope = Math.min(1.3, 2.9 / H), rise = H * slope, top = 2.72, sc = (a1 - a0);   // sc: ridge offset from this cell centre
    const lo = a0 === 0 ? -1.32 : -1, hi = a1 === 0 ? 1.32 : 1;
    const along = d ? [[0, -1], [0, 1]] : [[1, 0], [-1, 0]];   // world cell offsets at local +x and -x
    const gPlus = !at(p.i + along[0][0], p.j + along[0][1], d, b), gMinus = !at(p.i + along[1][0], p.j + along[1][1], d, b);
    const w = 2 + (gPlus ? 0.22 : 0) + (gMinus ? 0.22 : 0), cx = (gPlus ? 0.11 : 0) - (gMinus ? 0.11 : 0);
    const yAt = (u) => top + rise - Math.abs(u - sc) * slope;
    for (const [ua, ub] of [[lo, Math.min(hi, sc)], [Math.max(lo, sc), hi]]) {
      if (ub - ua < 0.01) continue;
      const ya = yAt(ua), yb = yAt(ub), L = Math.hypot(ub - ua, yb - ya) + 0.04, ang = Math.atan2(ya - yb, ub - ua);
      const sl = tbox(w, 0.2, L, cx, (ya + yb) / 2 + 0.1, (ua + ub) / 2, p.house ? ROOFM[p.house.id % ROOFM.length] : M.slate, g, 1.25); sl.rotation.x = ang;
      if (ua === lo && lo < -1.1) tbox(w, 0.14, 0.12, cx, ya - 0.02, ua + 0.02, M.timber, g);
      if (ub === hi && hi > 1.1) tbox(w, 0.14, 0.12, cx, yb - 0.02, ub - 0.02, M.timber, g);
    }
    if (sc > lo - 0.01 && sc < hi + 0.01) tbox(w + 0.06, 0.24, 0.26, cx, top + rise + 0.2, sc, M.timber, g);
    for (const [s, has] of [[1, gPlus], [-1, gMinus]]) {
      if (!has) continue;
      const ua = Math.max(-1, sc - H), ub = Math.min(1, sc + H), pts = [[ua, top - 0.05], [ub, top - 0.05], [ub, yAt(ub)]];
      if (sc > ua && sc < ub) pts.push([sc, yAt(sc)]);
      pts.push([ua, yAt(ua)]);
      const sh = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(-u, y)));
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), GABLE); gm.rotation.y = Math.PI / 2; gm.position.x = s * 0.99; gm.receiveShadow = true; g.add(gm);
      { const uv = gm.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.9, uv.getY(k) * 0.9); }
      tbox(0.22, 0.16, ub - ua, s * 1.0, top + 0.02, (ua + ub) / 2, M.timber, g);
      if (sc > ua - 0.01 && sc < ub + 0.01) { tbox(0.24, rise - 0.15, 0.18, s * 1.0, top + rise / 2, sc, M.timber, g); const dw = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16), M.glass); dw.position.set(s * 1.13, top + rise * 0.45, sc); dw.rotation.y = s * Math.PI / 2; g.add(dw); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 18), M.timber); rim.position.copy(dw.position); rim.rotation.y = dw.rotation.y; g.add(rim); }
      for (const t of [-1, 1]) { const u = sc + t * H * 0.5; if (u > ua && u < ub) { const br = tbox(0.16, rise * 0.62, 0.16, s * 1.0, top + rise * 0.3, u, M.timber, g); br.rotation.x = t * 0.45; } }
    }
    bakeGroup(g);
  }
}
// ---- the craftsfolk lane ----
function decoMill(g) {   // v24: Роза's quern: two millstones on a stump, a peg to turn the top one, a sack of flour beside it
  const st = toon(0x9aa1ad), dk = toon(0x767d8a), wd = toon(0x7a5230), sack = toon(0xf1e6cc);
  const m = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
  m(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 9), wd, 0, 0.25, 0);
  m(new THREE.CylinderGeometry(0.47, 0.47, 0.16, 14), dk, 0, 0.58, 0); m(new THREE.CylinderGeometry(0.42, 0.45, 0.15, 14), st, 0, 0.735, 0);
  m(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 8), toon(0xe9dcbc), 0, 0.815, 0);
  m(new THREE.CylinderGeometry(0.03, 0.035, 0.42, 6), wd, 0.3, 0.99, 0).rotation.z = -0.15;
  m(new THREE.SphereGeometry(0.3, 10, 8).scale(1, 1.25, 0.9), sack, -0.78, 0.34, 0.2); m(new THREE.CylinderGeometry(0.12, 0.17, 0.14, 8), sack, -0.78, 0.74, 0.2);
  m(new THREE.ConeGeometry(0.2, 0.12, 10), toon(0xfbf6ea), 0.4, 0.06, 0.45);
}
function decoPot(g) {   // v23: a ring of stones, a little fire, a tripod and an iron pot of soup on a chain
  const st = toon(0x9aa1ad), dk = toon(0x767d8a), iron = toon(0x3d4350), log = toon(0x7a5230);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), i % 2 ? st : dk); m.position.set(Math.cos(a) * 0.46, 0.08, Math.sin(a) * 0.46); m.scale.set(1.2, 0.75, 1); m.rotation.y = a; g.add(m); }
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 6), log); l.rotation.z = Math.PI / 2; l.rotation.y = i * 1.05; l.position.y = 0.07 + i * 0.03; g.add(l); }
  const ember = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 7), new THREE.MeshBasicMaterial({ color: 0xff8a3a })); ember.position.y = 0.2; g.add(ember);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(0.9); glow.position.y = 0.25; g.add(glow);
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5, foot = new V3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), top = new V3(0, 1.3, 0), d = top.clone().sub(foot), L = d.length();
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, L, 6), log); leg.position.copy(foot).addScaledVector(d, 0.5); leg.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); g.add(leg); }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 4), iron); chain.position.y = 1.08; g.add(chain);
  const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push(new THREE.Vector2(0.06 + Math.sin(u * Math.PI * 0.55) * 0.3, u * 0.38)); }
  const pot = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), iron); pot.position.y = 0.48; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.022, 6, 18).rotateX(Math.PI / 2), iron); rim.position.y = 0.86; g.add(rim);
  const soup = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18).rotateX(-Math.PI / 2), toon(0xd9a25a)); soup.position.y = 0.83; g.add(soup);
  for (const [x, z, c] of [[0.07, 0.03, 0xf08a2e], [-0.06, -0.05, 0x7ec850], [-0.02, 0.09, 0xf4e6d4]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), toon(c)); b.position.set(x, 0.845, z); g.add(b); }
  const hd = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 5, 16, Math.PI), iron); hd.position.y = 0.86; g.add(hd);
}
function decoAnvil(g, x, y, z, rot) {
  const a = new THREE.Group(); a.position.set(x, y, z); a.rotation.y = rot; g.add(a);
  cyl(0.28, 0.34, 0.55, 0, 0.27, 0, M.timber, a, 10);
  tbox(0.28, 0.16, 0.24, 0, 0.62, 0, M.iron, a); tbox(0.62, 0.16, 0.3, 0, 0.76, 0, M.iron, a);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 8), M.iron); horn.rotation.z = -Math.PI / 2; horn.position.set(0.5, 0.76, 0); a.add(horn);
}
function decoForge(g, x, y, z, rot) {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = rot; g.add(f);
  tbox(1.5, 0.9, 1.0, 0, 0.45, 0, M.brick, f); tbox(1.6, 0.12, 1.1, 0, 0.93, 0, M.timber, f);
  const coal = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.6), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); coal.position.y = 1.0; f.add(coal);
  for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffc04a : 0x3a2a2a })); c.position.set(-0.4 + k * 0.13, 1.05, (k % 3 - 1) * 0.15); f.add(c); }
  tbox(1.3, 0.12, 0.9, 0, 2.2, 0, M.brick, f); const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.72, 0.7, 4), M.brick); hood.rotation.y = Math.PI / 4; hood.position.y = 2.6; f.add(hood);
  tbox(0.5, 1.5, 0.5, 0, 3.6, 0, M.brick, f);
  for (const s of [-1, 1]) tbox(0.16, 1.3, 0.16, s * 0.6, 1.6, 0.35, M.timber, f);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(1.8); gl.position.y = 1.2; f.add(gl);
  const L = new THREE.PointLight(0xff8a3a, 6, 6, 1.6); L.position.y = 1.4; f.add(L);
}
function decoSawhorse(g, x, y, z, rot) {
  const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = rot; g.add(s);
  for (const e of [-0.6, 0.6]) for (const t of [-1, 1]) { const l = tbox(0.1, 0.8, 0.1, e, 0.36, t * 0.12, M.timber, s); l.rotation.x = t * 0.35; }
  tbox(1.5, 0.12, 0.14, 0, 0.72, 0, M.timber, s);
  const log = cyl(0.17, 0.17, 1.6, 0.1, 0.92, 0, M.timber, s, 10); log.rotation.z = Math.PI / 2;
  for (let k = 0; k < 4; k++) tbox(1.4, 0.06, 0.3, 0.1, 0.03 + k * 0.07, 0.75, M.plank, s);   // plank pile
}
function decoBench(g) {   // a carpenter's workbench: thick top, a vice, a saw, a mallet, shavings
  const t = new THREE.Group(); g.add(t);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.14, 0.86, 0.14, a * 0.66, 0.43, b * 0.36, M.timber, t);
  tbox(1.6, 0.14, 0.95, 0, 0.9, 0, M.plank, t); tbox(1.4, 0.08, 0.8, 0, 0.3, 0, M.plank, t);
  tbox(0.22, 0.2, 0.26, 0.7, 1.05, 0.42, M.iron, t); tbox(0.06, 0.24, 0.06, 0.7, 1.08, 0.6, M.timber, t);   // the vice
  tbox(0.55, 0.02, 0.16, -0.25, 0.98, 0.1, M.iron, t); tbox(0.16, 0.05, 0.07, -0.58, 0.99, 0.1, M.timber, t);   // a saw lying on it
  tbox(0.08, 0.08, 0.3, 0.25, 1.0, -0.2, M.timber, t); tbox(0.12, 0.1, 0.1, 0.25, 1.02, -0.38, M.timber, t);   // a mallet
  tbox(1.5, 0.7, 0.06, 0, 1.3, -0.46, M.plank, t);   // a tool board at the back
  for (let k = 0; k < 4; k++) tbox(0.05, 0.32 - k * 0.04, 0.04, -0.5 + k * 0.3, 1.32, -0.42, k % 2 ? M.iron : M.timber, t);
  for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 4, 8, 4.2), M.plank); c.position.set(-0.3 + k * 0.17, 0.02, 0.45 + (k % 2) * 0.12); c.rotation.x = Math.PI / 2; t.add(c); }   // curls of shavings
}
function decoFurnace(g) {   // a small stone smelting oven with a glowing mouth
  const f = new THREE.Group(); g.add(f);
  tbox(1.15, 1.05, 1.0, 0, 0.52, 0, M.brick, f); tbox(1.25, 0.12, 1.1, 0, 1.1, 0, M.brick, f);
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.9, 8), M.brick); ch.position.set(0.2, 1.6, -0.15); ch.castShadow = true; f.add(ch);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); mouth.position.set(0, 0.36, 0.505); f.add(mouth);
  tbox(0.62, 0.36, 0.02, 0, 0.18, 0.505, new THREE.MeshBasicMaterial({ color: 0xff6a1a }), f);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(1.3); gl.position.set(0, 0.4, 0.6); f.add(gl);
  for (let k = 0; k < 3; k++) tbox(0.4, 0.1, 0.25, -0.3 + k * 0.3, 0.05, 0.75, M.iron, f);   // bars cooling at its foot
}
function decoLoom(g) {   // a floor loom: two frames, the warp, a strip of woven cloth, a little bench
  const l = new THREE.Group(); g.add(l);
  for (const s of [-1, 1]) { tbox(0.12, 1.55, 0.12, s * 0.72, 0.78, -0.3, M.timber, l); tbox(0.12, 0.95, 0.12, s * 0.72, 0.48, 0.32, M.timber, l); tbox(0.12, 0.1, 0.75, s * 0.72, 0.9, 0, M.timber, l); }
  for (const [y, z] of [[1.5, -0.3], [0.95, 0.32], [0.35, -0.3]]) { const b = cyl(0.05, 0.05, 1.5, 0, y, z, M.timber, l, 8); b.rotation.z = Math.PI / 2; }
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.55), M.cloth[1].clone()); cloth.material.side = THREE.DoubleSide; cloth.rotation.x = -1.05; cloth.position.set(0, 0.68, 0.06); l.add(cloth);
  for (let k = 0; k < 14; k++) { const w = tbox(0.012, 0.012, 0.85, -0.6 + k * 0.092, 1.22, 0.0, M.rope, l); w.rotation.x = 0.62; }
  tbox(1.0, 0.1, 0.32, 0, 0.45, 0.78, M.plank, l); for (const s of [-1, 1]) tbox(0.08, 0.45, 0.08, s * 0.4, 0.22, 0.78, M.timber, l);
  const roll = cyl(0.11, 0.11, 1.2, 0, 0.35, -0.3, M.cloth[2], l, 10); roll.rotation.z = Math.PI / 2;
}
function decoClothesline(g, x, y, z, rot, len = 3) {
  const c = new THREE.Group(); c.position.set(x, y, z); c.rotation.y = rot; g.add(c);
  for (const s of [-1, 1]) { tbox(0.12, 2.1, 0.12, s * len / 2, 1.05, 0, M.timber, c); tbox(0.4, 0.08, 0.08, s * len / 2, 2.0, 0, M.timber, c); }
  const r = cyl(0.015, 0.015, len, 0, 1.95, 0, M.rope, c, 4); r.rotation.z = Math.PI / 2;
  for (let k = 0; k < 4; k++) { const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6 + (k % 2) * 0.2), M.cloth[k].clone()); cl.material.side = THREE.DoubleSide; cl.position.set(-len / 2 + 0.55 + k * (len - 1.1) / 3, 1.6 - (k % 2) * 0.1, 0); c.add(cl); }
}
function decoDressForm(g, x, y, z, col) {
  const d = new THREE.Group(); d.position.set(x, y, z); g.add(d);
  cyl(0.2, 0.25, 0.06, 0, 0.03, 0, M.timber, d, 10); cyl(0.03, 0.03, 0.9, 0, 0.45, 0, M.timber, d, 6);
  const sk = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.65, 14), toon(col)); sk.position.y = 1.05; sk.castShadow = true; d.add(sk);
  const bo = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), toon(col)); bo.scale.set(1, 1.3, 0.8); bo.position.y = 1.45; bo.castShadow = true; d.add(bo);
}
function decoTable(g, x, y, z, rot, kind) {
  const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.y = rot; g.add(t);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.12, 0.8, 0.12, a * 0.6, 0.4, b * 0.32, M.timber, t);
  tbox(1.45, 0.12, 0.85, 0, 0.84, 0, M.plank, t);
  if (kind === 'cloth') for (let k = 0; k < 4; k++) { const r = cyl(0.11, 0.11, 0.6, -0.45 + k * 0.3, 1.0, 0, M.cloth[k], t, 10); r.rotation.x = Math.PI / 2; }
}
function decoWagon(g, x, y, z, rot) {
  const w = new THREE.Group(); w.position.set(x, y, z); w.rotation.y = rot; g.add(w);
  tbox(2.4, 0.14, 1.2, 0, 0.75, 0, M.plank, w);
  for (const s of [-1, 1]) { const side = tbox(2.5, 0.42, 0.1, 0, 1.0, s * 0.62, M.plank, w); side.rotation.x = -s * 0.18; tbox(0.12, 0.6, 1.3, s * 1.2, 1.0, 0, M.plank, w); }
  for (const sx of [-0.8, 0.8]) for (const sz of [-1, 1]) {
    const wh = new THREE.Group(); wh.position.set(sx, 0.48, sz * 0.75); w.add(wh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 20), M.timber); wh.add(rim); const hub = cyl(0.08, 0.08, 0.16, 0, 0, 0, M.iron, wh, 8); hub.rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const sp = tbox(0.04, 0.8, 0.04, 0, 0, 0, M.timber, wh); sp.rotation.z = k * Math.PI / 6; }
  }
  for (const s of [-1, 1]) { const sh = cyl(0.04, 0.04, 2.2, 2.1, 0.62, s * 0.4, M.timber, w, 6); sh.rotation.z = Math.PI / 2 + 0.2; }
  decoBarrel(w, -0.5, 0.82, 0, 0.6); decoCrate(w, 0.5, 0.82, -0.1, 0.5, 0.4);
}
const chimneys = [];
function decoChimney(g0, x, y, z, h) {
  const g = new THREE.Group(); g0.add(g); chimneys.push({ g, x, z });
  tbox(0.7, h, 0.7, x, y + h / 2, z, M.brick, g); tbox(0.86, 0.22, 0.86, x, y + h, z, M.brick, g); cyl(0.14, 0.17, 0.4, x, y + h + 0.3, z, toon(0x9a5a3a), g, 8);
}
function decoWell(g, x, y, z) {
  const w = new THREE.Group(); w.position.set(x, y, z); g.add(w);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.85, 12, 1, true), M.brick); ring.position.y = 0.42; ring.material = tm(TX.brick, 0xffffff, { side: THREE.DoubleSide }); ring.castShadow = true; w.add(ring);
  const wat = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), toon(0x4aa8d8)); wat.rotation.x = -Math.PI / 2; wat.position.y = 0.55; w.add(wat);
  for (const s of [-1, 1]) tbox(0.14, 2.0, 0.14, s * 0.85, 1.0, 0, M.timber, w);
  tbox(1.9, 0.12, 0.12, 0, 1.75, 0, M.timber, w); const rope = cyl(0.015, 0.015, 0.8, 0, 1.33, 0, M.rope, w, 4); decoBarrel(w, 0, 0.8, 0, 0.3);
  for (const s of [-1, 1]) { const r = tbox(2.2, 0.1, 0.9, 0, 2.15, s * 0.36, M.slate, w, 1.2); r.rotation.x = s * 0.6; }
}
function buildLane() {
  const g = new THREE.Group(); scene.add(g);
  const Y = (x, z) => terrainH(x, z);
  const solid = (x, z, r) => addNode({ type: 'deco', x, z, y: Y(x, z), r, solid: true });
  // Mirko's smithy: house at cells 4..5 x -1..0, door to the west, forge on its south wall
  decoForge(g, 9.0, Y(9, 1.75), 1.75, 0); solid(8.6, 1.75, 0.6); solid(9.4, 1.75, 0.6);
  decoAnvil(g, 7.0, Y(7, 2.45), 2.45, 0.2); solid(7.0, 2.45, 0.35);
  decoBarrel(g, 10.6, Y(10.6, 2.0), 2.0); solid(10.6, 2.0, 0.42); decoCrate(g, 11.3, Y(11.3, 1.2), 1.2, 0.8, 0.3); solid(11.3, 1.2, 0.4);
  decoChimney(g, 11.35, Y(11.35, -2), -2, 5.4);
  // Desi's tailor shop: house at cells -3..-2 x 2..3, door to the north
  decoTable(g, -6.2, Y(-6.2, 1.9), 1.9, 0, 'cloth'); solid(-6.7, 1.9, 0.45); solid(-5.7, 1.9, 0.45);
  decoDressForm(g, -7.7, Y(-7.7, 1.8), 1.8, 0xff8fb8); solid(-7.7, 1.8, 0.3);
  decoClothesline(g, -8.7, Y(-8.7, 5.4), 5.4, Math.PI / 2, 3.2);
  decoChimney(g, -7.35, Y(-7.35, 3.9), 3.9, 5.0);
  // Tosho's carpentry: house at cells 2..3 x 3..4, door to the north
  decoSawhorse(g, 1.6, Y(1.6, 7.0), 7.0, Math.PI / 2); solid(1.6, 6.5, 0.35); solid(1.6, 7.5, 0.35);
  decoWagon(g, 11.0, Y(11.0, 6.8), 6.8, 1.3); solid(10.8, 6.0, 0.75); solid(11.2, 7.6, 0.75); decoChimney(g, 9.35, Y(9.35, 8.4), 8.4, 5.6);
  decoBarrel(g, 2.5, Y(2.5, 9.6), 9.6); solid(2.5, 9.6, 0.42); decoBarrel(g, 1.6, Y(1.6, 9.9), 9.9, 0.85); solid(1.6, 9.9, 0.38);
  decoCrate(g, 7.6, Y(7.6, 4.4), 4.4, 0.9, 0.5); solid(7.6, 4.4, 0.45);
  // the square: well, a fruit stall, flower tubs
  decoWell(g, 3.6, Y(3.6, -2.6), -2.6); solid(3.6, -2.6, 1.0);
  decoStall(g, -1.6, Y(-1.6, -4.8), -4.8, 0, 0); solid(-2.1, -4.8, 0.6); solid(-1.1, -4.8, 0.6);
  for (const [x, z] of [[1.4, -1.3], [-1.3, 1.3]]) { const t = new THREE.Group(); t.position.set(x, Y(x, z), z); g.add(t); tbox(0.7, 0.5, 0.7, 0, 0.25, 0, M.plank, t); flowerBox(t, 0, 0.42, 0, 0.6); solid(x, z, 0.38); }
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
}
const markTex = canvasTex(128, 128, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.setLineDash([16, 9]); x.strokeRect(6, 6, 116, 116); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(6, 6, 116, 116); });
const fadeTex = canvasTex(4, 64, (x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); });
const streakTex = canvasTex(64, 64, (x) => {
  x.strokeStyle = '#fff'; x.lineCap = 'round';
  for (let i = 0; i < 4; i++) { x.globalAlpha = 0.5 + (i % 2) * 0.4; x.lineWidth = 3 + (i % 3) * 2; x.beginPath(); x.moveTo(i * 16 + 4, 64); x.lineTo(i * 16 + 30, 0); x.stroke(); }
  x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
const addMat = (color, map, o = {}) => { const m = new THREE.MeshBasicMaterial({ color, map: map || null, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o }); m.userData.temp = true; return m; };
const tmpGeo = (g) => { g.userData.temp = true; return g; };
const groundY = (x, z) => Math.max(groundAt(x, z, 99), WATER);
const fxo = [];
function addFx(obj, life, upd, delay = 0) { obj.visible = delay <= 0; scene.add(obj); fxo.push({ obj, t: -delay, life, upd }); return obj; }
function updateFxo(dt) {
  for (let k = fxo.length - 1; k >= 0; k--) {
    const f = fxo[k]; f.t += dt; if (f.t < 0) continue; f.obj.visible = true;
    const u = Math.min(1, f.t / f.life); f.upd(f.obj, u, dt);
    if (u >= 1) {
      scene.remove(f.obj);
      f.obj.traverse((o) => { if (o.geometry?.userData.temp) o.geometry.dispose(); if (o.material?.userData.temp) { if (o.material.map?.userData.temp) o.material.map.dispose(); o.material.dispose(); } });
      fxo.splice(k, 1);
    }
  }
}
function magicCircle(p, color, size = 2.6, life = 1.6, delay = 0) {
  const m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), addMat(color, circleTex));
  m.position.set(p.x, groundY(p.x, p.z) + 0.1, p.z); m.renderOrder = 3;
  return addFx(m, life, (o, u, dt) => { const s = size * (u < 0.15 ? 0.3 + 0.7 * smooth(u / 0.15) : 1 + (u - 0.15) * 0.12); o.scale.set(s, 1, s); o.rotation.y += dt * 1.6; o.material.opacity = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35; }, delay);
}
function shockRing(p, color, r = 4.5, life = 0.7, delay = 0) {
  const m = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2)), addMat(color));
  m.position.set(p.x, groundY(p.x, p.z) + 0.18, p.z);
  return addFx(m, life, (o, u) => { const s = 0.3 + r * smooth(u); o.scale.set(s, 1, s); o.material.opacity = (1 - u) * 0.95; }, delay);
}
// water: a jagged white crown, rings that spread, drops; wake rings while she swims (shared geometry, no new mesh data per splash)
const CROWN = (() => { const n = 16, g = new THREE.CylinderGeometry(1, 0.7, 1, n, 1, true).translate(0, 0.5, 0), p = g.attributes.position;
  for (let i = 0; i <= n; i++) p.setY(i, i % 2 ? 0.45 + hash2(i % n, 3) * 0.2 : 0.85 + hash2(i % n, 7) * 0.4); return g; })();   // top row: alternate tall and short points
const RINGG = new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2);
function wake(p, r = 2, life = 0.9, a = 0.6) { const m = new THREE.Mesh(RINGG, addMat(0xffffff)); m.position.set(p.x, WATER + 0.06, p.z);
  return addFx(m, life, (o, u) => { const s = 0.3 + r * smooth(u); o.scale.set(s, 1, s); o.material.opacity = (1 - u) * a; }); }
function splash(at, vy = 0, out = false) {   // vy: how fast she hit the water, m/s downward; out: jumping out
  const s = clamp(vy / 9, 0.35, 1.6), p = new V3(at.x, WATER, at.z);
  wake(p, 1.6 + 1.6 * s, 0.6, 0.95); wake(p, 2.6 + 2.4 * s, 1.0, 0.7);
  burst(p.clone().setY(WATER + 0.2), [0xffffff, 0xdff6ff, 0x9fe6ff], (8 + 14 * s) | 0, { up: 2.5 + 3 * s, speed: 1 + 2.4 * s, life: 0.8, g: 14, size: 0.6 + 0.4 * s, spread: 0.8 });
  SFX.play(s > 0.6 ? 'plunge' : 'splash', p);
  if (s < 0.5 && !out) return;   // wading in: rings and a few drops only
  const m = new THREE.Mesh(CROWN, inkMat(0xffffff, null, { opacity: 0.9 })); m.position.set(p.x, WATER - 0.1, p.z); m.renderOrder = 4;
  addFx(m, 0.55, (o, u) => { const r = (0.45 + u * 0.9) * (0.7 + 0.5 * s); o.scale.set(r, Math.max(0.01, Math.sin(Math.min(1, u * 1.6) * Math.PI) * 1.5 * s), r); o.material.opacity = 0.9 * (1 - u * u); });
  if (!out) for (let i = 0; i < 10; i++) BUB.emit(p.x + (rnd() - 0.5) * 1.2, WATER - 0.3 - rnd() * 1.4 * s, p.z + (rnd() - 0.5) * 1.2);   // a cloud of bubbles under the entry point
}
function pillar(p, color, h = 5, r = 0.6, life = 1.0, delay = 0) {
  const m = new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(r, r * 1.35, h, 20, 1, true).translate(0, h / 2, 0)), addMat(color, fadeTex));
  m.position.set(p.x, groundY(p.x, p.z), p.z);
  return addFx(m, life, (o, u, dt) => { const w = 1 - u * 0.65; o.scale.set(w, u < 0.18 ? 0.05 + 0.95 * smooth(u / 0.18) : 1 + (u - 0.18) * 0.25, w); o.material.opacity = (1 - smooth(u)) * 0.75; o.rotation.y += dt * 5; }, delay);
}
function tornado(p, color, h = 4, life = 1.6, follow = null) {
  const pts = []; for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(0.22 + Math.pow(i / 10, 1.7) * 1.5, i / 10 * h));
  const tex = streakTex.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1); tex.needsUpdate = true; tex.userData.temp = true;
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z), p.z);
  const a = new THREE.Mesh(tmpGeo(new THREE.LatheGeometry(pts, 28)), addMat(color, tex)); g.add(a);
  const b = new THREE.Mesh(a.geometry, addMat(color, tex, { opacity: 0.6 })); b.scale.set(0.7, 0.85, 0.7); g.add(b);
  return addFx(g, life, (o, u, dt) => {
    a.rotation.y += dt * 10; b.rotation.y -= dt * 7; tex.offset.y -= dt * 1.4;
    const f = Math.sin(Math.PI * Math.min(1, u * 1.15)); a.material.opacity = f * 0.6; b.material.opacity = f * 0.4;
    const s = 0.6 + u * 0.7; o.scale.set(s, 0.3 + smooth(Math.min(1, u * 3)) * 0.8, s);
    if (follow) { const q = follow(); o.position.set(q.x, q.y, q.z); }
  });
}
const SPIKE = new THREE.ConeGeometry(0.3, 1.6, 5).translate(0, 0.8, 0);
function spikes(p, n = 7, r = 1.4, life = 2.4) {
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z) - 0.15, p.z);
  const m = toon(0x9d928a, { flatShading: true });
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832 + rnd() * 0.5, rr = i === 0 ? 0 : r * (0.55 + rnd() * 0.5);
    const s = new THREE.Mesh(SPIKE, m); s.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); s.rotation.set((rnd() - 0.5) * 0.5 + (i ? Math.cos(a) * 0.25 : 0), rnd() * 6, (rnd() - 0.5) * 0.5 - (i ? Math.sin(a) * 0.25 : 0));
    s.userData.h = i === 0 ? 1.6 : 0.6 + rnd() * 0.6; s.userData.d = i ? 0.04 + rnd() * 0.1 : 0; s.castShadow = true; g.add(s);
  }
  return addFx(g, life, (o, u) => {
    for (const s of o.children) { const v = clamp((u - s.userData.d) / 0.09, 0, 1), k = u > 0.75 ? 1 - smooth((u - 0.75) / 0.25) : 1; const e = v < 1 ? v * (1 + Math.sin(v * Math.PI) * 0.35) : 1; s.scale.set(0.6 + 0.4 * e, Math.max(0.001, s.userData.h * e * k), 0.6 + 0.4 * e); }
  });
}
const flashes = [0].map(() => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.4); l.userData.p = 1; scene.add(l); return l; });
let flashI = 0, shakeA = 0, shT = 0, rawDt = 1 / 60;   // shakeA = trauma 0..1; the view moves by trauma squared, smoothly
function flash(p, color, power = 30) { const l = flashes[flashI++ % flashes.length]; l.color.set(color); l.position.set(p.x, p.y + 1.2, p.z); l.intensity = power; l.userData.p = power; }
function shake(a, p) { const k = p ? clamp(1 - Math.hypot(p.x - P.pos.x, p.z - P.pos.z) / 25, 0, 1) : 1; shakeA = Math.min(1, shakeA + a * k * 1.8); }
// ---------------- more magic: bolts, ray flashes, domes, light beams, void discs, ice crystals, falling stars ----------------
// Every element is a few simple shapes layered: one dark layer so it reads on bright grass, one bright layer, one pop of white.
const tile = (t, rx = 1, ry = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const texCopy = (t, rx = 1, ry = 1) => { const c = t.clone(); tile(c, rx, ry); c.needsUpdate = true; c.userData.temp = true; return c; };
const inkMat = (color, map, o = {}) => { const m = new THREE.MeshBasicMaterial({ color, map: map || null, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }); m.userData.temp = true; return m; };
const noiseTex = tile(canvasTex(128, 128, (x, S) => {   // soft blobs that tile: the one noise every eroding effect shares
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) { const px = rnd() * S, py = rnd() * S, r = 10 + rnd() * 18;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (px + ox + r < 0 || px + ox - r > S || py + oy + r < 0 || py + oy - r > S) continue; const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2); } }
}));
const hexTex = tile(canvasTex(256, 222, (x, Wd, Hd) => {   // honeycomb lines for shields
  x.strokeStyle = '#fff'; x.lineWidth = 3; x.shadowColor = '#fff'; x.shadowBlur = 4; const s = Wd / 4 / Math.sqrt(3), w = Wd / 4, h = Hd / 4;
  for (let r = -1; r < 6; r++) for (let c = -1; c < 6; c++) { const cx = c * w + (r & 1 ? w / 2 : 0), cy = r * h; x.beginPath(); for (let k = 0; k < 7; k++) { const a = k * Math.PI / 3 + Math.PI / 6; x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s, cy + Math.sin(a) * s); } x.stroke(); }
}));
const rayTex = canvasTex(128, 128, (x, S) => {   // a burst of uneven wedges: the one-frame impact flash
  x.translate(S / 2, S / 2); const g = x.createRadialGradient(0, 0, 0, 0, 0, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g;
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.2832 + rnd() * 0.2, w = 0.03 + rnd() * 0.11, L = S / 2 * (0.55 + rnd() * 0.45); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); x.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); x.fill(); }
  const c = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.2); c.addColorStop(0, 'rgba(255,255,255,1)'); c.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = c; x.beginPath(); x.arc(0, 0, S * 0.2, 0, 6.2832); x.fill();
});
const starTex = canvasTex(128, 128, (x, S) => {   // a four-point glint with long thin arms
  x.translate(S / 2, S / 2); x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 8;
  const arm = (L, w) => { x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -w, L, 0); x.quadraticCurveTo(0, w, -L, 0); x.fill(); };
  arm(60, 5); x.rotate(Math.PI / 2); arm(44, 5); x.rotate(Math.PI / 4); x.globalAlpha = 0.6; arm(20, 4); x.rotate(Math.PI / 2); arm(20, 4);
});
const inkRingTex = canvasTex(256, 256, (x, S) => {   // brushed arcs with tapered ends, for space and shadow
  x.translate(S / 2, S / 2); x.strokeStyle = '#fff'; x.lineCap = 'round';
  for (const [R, w, n] of [[112, 11, 3], [84, 8, 4], [56, 6, 3]]) for (let k = 0; k < n; k++) { const a0 = k / n * 6.2832 + rnd() * 0.6, len = 6.2832 / n * (0.55 + rnd() * 0.3);
    for (let i = 0; i < 24; i++) { const t = i / 24, a = a0 + t * len; x.lineWidth = Math.max(0.6, w * Math.pow(Math.sin(Math.PI * t), 0.6)); x.beginPath(); x.arc(0, 0, R, a, a + len / 24 + 0.01); x.stroke(); } }
});
const holeTex = canvasTex(128, 128, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,1)'); g.addColorStop(0.86, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); });
const starsTex = canvasTex(128, 128, (x, S) => {   // a little night sky seen through a hole
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.2832, r = Math.sqrt(rnd()) * S * 0.44, px = S / 2 + Math.cos(a) * r, py = S / 2 + Math.sin(a) * r, s = 0.6 + rnd() * rnd() * 2.6; x.globalAlpha = 0.5 + rnd() * 0.5; x.fillStyle = i % 5 ? '#fff' : '#9fd8ff'; x.beginPath(); x.arc(px, py, s, 0, 6.2832); x.fill(); }
});
const godTex = canvasTex(64, 64, (x, S) => {   // vertical streaks, bright at the ground, gone at the top: light falling from the sky
  for (let i = 0; i < 11; i++) { x.globalAlpha = 0.25 + rnd() * 0.6; x.fillStyle = '#fff'; const px = rnd() * S, w = 2 + rnd() * 7; x.fillRect(px, 0, w, S); x.fillRect(px - S, 0, w, S); }
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
});
let hitStop = 0;
const hitstop = (s = 0.07) => { hitStop = Math.max(hitStop, s); };   // a few frozen frames on a heavy hit: this is where the weight comes from
const later = (t, fn) => addFx(new THREE.Object3D(), Math.max(0.001, t), (o, u) => { if (u >= 1 && !o.userData.done) { o.userData.done = 1; fn(); } });   // game time, so it waits while the game is paused
const sprite = (map, color, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o })); s.material.userData.temp = true; return s; };
function rays(p, color = 0xffffff, size = 5, life = 0.2) {   // flash of wedges, shown on stepped frames like a drawn effect
  const s = sprite(rayTex, color, { rotation: Math.random() * 6.2832 }); s.position.copy(p);
  return addFx(s, life, (o, u) => { const q = Math.floor(u * 3) / 3; o.scale.setScalar(size * (0.6 + 0.4 * q)); o.material.opacity = 1 - q * 0.9; });
}
function glint(p, color = 0xffffff, size = 2, life = 0.5, delay = 0) {   // a four-point star that opens and turns
  const s = sprite(starTex, color); s.position.copy(p);
  return addFx(s, life, (o, u) => { const k = Math.sin(Math.PI * Math.min(1, u * 1.1)); o.scale.set(size * k * 1.5, size * k, 1); o.material.rotation = u * 1.2; o.material.opacity = Math.min(1, k * 1.6); }, delay);
}
function boltPts(a, b, jag, n) {
  const d = b.clone().sub(a), L = d.length() || 1, s = new V3().crossVectors(d, new V3(0, 1, 0)); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize();
  const w = new V3().crossVectors(s, d).normalize(), k = jag * Math.min(1, L / 5), out = [a.clone()];
  for (let i = 1; i < n; i++) { const u = i / n, e = Math.sin(Math.PI * u) * 0.75 + 0.25; out.push(a.clone().addScaledVector(d, u).addScaledVector(s, (Math.random() - 0.5) * 2 * k * e).addScaledVector(w, (Math.random() - 0.5) * 2 * k * e)); }
  out.push(b.clone()); return out;
}
function ribbon(lines, w) {   // flat strips that face the camera, all lines in one mesh
  const pos = [], idx = [], t = new V3(), c = new V3(), q = new V3(); let base = 0;
  for (const pts of lines) { const n = pts.length;
    for (let i = 0; i < n; i++) {
      t.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); c.copy(camera.position).sub(pts[i]); q.crossVectors(t, c); if (q.lengthSq() < 1e-8) q.set(1, 0, 0);
      q.normalize().multiplyScalar(w * 0.5 * (i === 0 || i === n - 1 ? 0.25 : 1));
      pos.push(pts[i].x + q.x, pts[i].y + q.y, pts[i].z + q.z, pts[i].x - q.x, pts[i].y - q.y, pts[i].z - q.z);
      if (i < n - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    base += n * 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return tmpGeo(g);
}
function bolt(a, b, color = 0xbfdcff, life = 0.3, w = 0.2, o = {}) {   // a jagged lightning strip that redraws itself a few times, then is gone
  const n = o.n ?? clamp(Math.round(a.distanceTo(b)), 4, 12), jag = o.jag ?? 0.8, forks = o.fork ?? 1;
  const g = new THREE.Group(), glow = new THREE.Mesh(tmpGeo(new THREE.BufferGeometry()), addMat(color, null, { opacity: 0.6 })), core = new THREE.Mesh(tmpGeo(new THREE.BufferGeometry()), addMat(0xffffff));
  glow.frustumCulled = core.frustumCulled = false; g.add(glow, core);
  const redraw = () => {
    const main = boltPts(a, b, jag, n), lines = [main];
    for (let f = 0; f < forks; f++) { const from = main[1 + (Math.random() * (main.length - 2) | 0)], to = from.clone().add(new V3((Math.random() - 0.5) * 3.2, -(0.5 + Math.random() * 1.8), (Math.random() - 0.5) * 3.2)); lines.push(boltPts(from, to, jag * 0.5, 4)); }
    glow.geometry.dispose(); core.geometry.dispose(); glow.geometry = ribbon(lines, w * 3.2); core.geometry = ribbon(lines, w);
  };
  redraw(); let lastS = 0;
  return addFx(g, life, (ob, u) => { const s = Math.floor(u * life * 18); if (s !== lastS) { lastS = s; if (s % 2 === 0) redraw(); } const k = (s % 2 ? 0.4 : 1) * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45); core.material.opacity = k; glow.material.opacity = 0.6 * k; }, o.delay || 0);
}
function skyBolt(p, color = 0xbfdcff, s = 1, delay = 0) {   // a faint leader first, then the strike, then the afterglow
  const hit = new V3(p.x, groundY(p.x, p.z) + 0.05, p.z), top = hit.clone().add(new V3((Math.random() - 0.5) * 5, 15, (Math.random() - 0.5) * 5));
  bolt(top, hit, color, 0.1, 0.05 * s, { fork: 0, jag: 0.5, delay });
  later(delay + 0.09, () => {
    bolt(top, hit, color, 0.36, 0.26 * s, { fork: 2, jag: 1.3, n: 12 }); rays(hit.clone().setY(hit.y + 0.7), 0xffffff, 6.5 * s, 0.2); flash(hit, color, 36); shake(0.3 * s, hit);
    shockRing(hit, color, 3.4 * s, 0.4); burst(hit.clone().setY(hit.y + 0.3), [0xffffff, color], 14, { up: 2.4, speed: 6, life: 0.4, g: 9, add: true, size: 0.8 });
    burst(hit.clone().setY(hit.y + 0.2), [0xb9a6e8, 0x6d74b8], 5, { up: 1.2, speed: 1, life: 1.1, g: -0.8, grow: 3, size: 1.2 }); SFX.play('thunder', hit);
  });
}
const DOMEG = (() => { const g = new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + uv.getY(i) * 0.6); return g; })();
function dome(p, color, r = 3, life = 0.8, o = {}) {   // a shell that pops up fast, shows drifting bands, and is eaten away by growing holes
  const g = new THREE.Group(); g.position.set(p.x, o.y ?? groundY(p.x, p.z), p.z);
  const tex = texCopy(noiseTex, 2, 3), dark = new THREE.Color(color).multiplyScalar(0.3);
  const mk = (c, side) => { const m = new THREE.Mesh(DOMEG, new THREE.MeshBasicMaterial({ color: c, alphaMap: tex, alphaTest: 0.22, side })); m.material.userData.temp = true; g.add(m); return m; };
  const back = mk(dark, THREE.BackSide), front = mk(color, THREE.FrontSide), glow = new THREE.Mesh(DOMEG, addMat(color, tex, { opacity: 0.3 })); glow.scale.setScalar(1.05); g.add(glow);
  return addFx(g, life, (ob, u, dt) => {
    const q = o.smooth ? u : Math.floor(u * life * 12) / (life * 12), s = r * (1 - Math.pow(1 - Math.min(1, q / 0.22), 3));
    ob.scale.set(s, s * (o.flat ?? 1), s); back.material.alphaTest = front.material.alphaTest = 0.22 + 0.76 * q * q; tex.offset.x += dt * 0.5; tex.offset.y -= dt * 0.3; ob.rotation.y += dt * 2; glow.material.opacity = 0.3 * (1 - q);
  }, o.delay || 0);
}
function beam(p, color = 0xfff2b0, h = 13, r = 1, life = 1.0, delay = 0) {   // a thin line from the sky, then it opens into a shaft with slow rays, then thins away
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z), p.z);
  const tex = texCopy(godTex, 3, 1);
  const core = new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(0.14, 0.2, h, 8, 1, true).translate(0, h / 2, 0)), addMat(0xffffff));
  const body = new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(1, 1.25, h, 18, 1, true).translate(0, h / 2, 0)), addMat(color, tex, { opacity: 0.8 }));
  const soft = new THREE.Mesh(body.geometry, addMat(color, fadeTex, { opacity: 0.35 })); soft.scale.set(0.6, 1, 0.6);
  const pool = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), addMat(color, glowTex)); pool.position.y = 0.12;
  g.add(body, soft, core, pool);
  return addFx(g, life, (ob, u, dt) => {
    const open = u < 0.12 ? 0.08 : u < 0.3 ? 0.08 + 0.92 * (1 + 0.25 * Math.sin((u - 0.12) / 0.18 * Math.PI)) * smooth((u - 0.12) / 0.18) : u < 0.7 ? 1 : 1 - smooth((u - 0.7) / 0.3) * 0.94;
    const w = r * open; body.scale.set(w, 1, w); soft.scale.set(w * 0.6, 1, w * 0.6); pool.scale.set(w * 4.2, 1, w * 4.2);
    const a = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3; body.material.opacity = 0.8 * a; soft.material.opacity = 0.35 * a; core.material.opacity = Math.min(1, a * 1.4); pool.material.opacity = 0.8 * a;
    tex.offset.x += dt * 0.12; body.rotation.y += dt * 0.5;
  }, delay);
}
function voidDisc(p, r = 4, life = 1.3, color = 0x8f7bff) {   // a hole in the world: it opens with a snap, then slowly closes while everything spirals in
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z) + 0.09, p.z);
  const flat = (mat, y, s = 1) => { const m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(2 * s, 2 * s).rotateX(-Math.PI / 2)), mat); m.position.y = y; m.renderOrder = 3; g.add(m); return m; };
  const hole = flat(inkMat(0x06071c, holeTex), 0), stars = flat(addMat(0xcfe8ff, starsTex), 0.01, 0.9), ink = flat(inkMat(0x0b1030, inkRingTex), 0.02, 1.25), ring = flat(addMat(color, inkRingTex), 0.03, 1.05);
  return addFx(g, life, (ob, u, dt) => {
    const s = u < 0.14 ? r * (u / 0.14) * (1 + 0.35 * Math.sin(u / 0.14 * Math.PI)) : r * (1 - 0.7 * smooth((u - 0.14) / 0.86));
    ob.scale.set(s, 1, s); ink.rotation.y += dt * 6; ring.rotation.y -= dt * 4; stars.rotation.y += dt * 0.6;
    const a = u > 0.88 ? 1 - (u - 0.88) / 0.12 : 1; hole.material.opacity = a; ink.material.opacity = a; ring.material.opacity = a; stars.material.opacity = a * (0.6 + 0.4 * Math.sin(u * 40));
    if (Math.random() < dt * 26) { const an = Math.random() * 6.2832, rr = s * (0.9 + Math.random() * 0.5), q = new V3(g.position.x + Math.cos(an) * rr, g.position.y + 0.2 + Math.random() * 0.8, g.position.z + Math.sin(an) * rr); const f = gl[gli = (gli + 1) % GLN]; f.m.visible = true; f.m.position.copy(q); f.m.material.color.set(Math.random() < 0.5 ? color : 0xffffff); f.v.set(-Math.cos(an) * rr * 2.2 - Math.sin(an) * 2.5, -0.4, -Math.sin(an) * rr * 2.2 + Math.cos(an) * 2.5); f.life = f.max = 0.42; f.g = 0; f.grow = -0.6; f.s0 = 0.34; f.m.scale.setScalar(f.s0); }
  });
}
const ICEG = new THREE.OctahedronGeometry(0.34, 0).scale(1, 2.6, 1).translate(0, 0.74, 0);
function crystals(p, n = 7, r = 1.3, life = 3, color = 0xbff2ff) {   // ice shoots up with a little overshoot, stands, then breaks into glitter
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z) - 0.12, p.z);
  const m = new THREE.MeshToonMaterial({ color, emissive: 0x4aa8d8, emissiveIntensity: 0.4, gradientMap: grad, transparent: true, opacity: 0.9 }); m.userData.temp = true;
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + Math.random() * 0.6, rr = i === 0 ? 0 : r * (0.5 + Math.random() * 0.55), s = new THREE.Mesh(ICEG, m);
    s.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); s.rotation.set((Math.random() - 0.5) * 0.4 + (i ? Math.sin(a) * 0.3 : 0), Math.random() * 6, (Math.random() - 0.5) * 0.4 - (i ? Math.cos(a) * 0.3 : 0));
    s.userData.h = i === 0 ? 1.5 : 0.55 + Math.random() * 0.7; s.userData.d = i ? 0.02 + Math.random() * 0.06 : 0; s.castShadow = true; g.add(s); }
  let broke = false;
  return addFx(g, life, (ob, u) => {
    for (const s of ob.children) { const v = clamp((u - s.userData.d) / (0.22 / life), 0, 1), e = v < 1 ? v * (1 + Math.sin(v * Math.PI) * 0.4) : 1, k = u > 0.9 ? 1 - (u - 0.9) / 0.1 : 1; s.scale.set(0.5 + 0.5 * e, Math.max(0.001, s.userData.h * e * k), 0.5 + 0.5 * e); }
    if (u > 0.9 && !broke) { broke = true; burst(new V3(ob.position.x, ob.position.y + 0.8, ob.position.z), [0xffffff, color, 0x8fd8ff], 16, { up: 2, speed: 4, life: 0.6, g: 9, size: 0.8 }); SFX.play('mine', ob.position); }
  });
}
function starfall(p, color, dur, cb, from) {   // a bright orb falls slowly, then fast: the wait is the warning
  const s = sprite(glowTex, color), to = new V3(p.x, groundY(p.x, p.z) + 0.3, p.z), a = from || new V3(p.x - 6, to.y + 16, p.z - 3);
  s.position.copy(a);
  return addFx(s, dur, (o, u) => { const e = u * u * u; o.position.lerpVectors(a, to, e); o.scale.setScalar(1.4 + e * 1.6); if (Math.random() < 0.8) burst(o.position, [color, 0xffffff], 1, { up: 0, speed: 0.6, life: 0.4, g: 0, add: true, size: 0.9 }); if (u >= 1 && !o.userData.done) { o.userData.done = 1; cb?.(to); } });
}
function boom(p, pal = [0xfff2a0, 0xffa030, 0xe8452a], s = 1) {   // a round, friendly explosion: one white frame, a short warm core, soft puffs that cool to lavender
  const q = new V3(p.x, groundY(p.x, p.z) + 0.5, p.z);
  rays(q, 0xfff6d0, 6 * s, 0.18); flash(q, pal[1], 30); shake(0.3 * s, q);
  burst(q, pal, 8, { up: 1.5, speed: 2.4 * s, life: 0.3, g: 0, grow: 1.5, add: true, size: 1.8 * s });
  burst(q, [pal[0], pal[1]], 9, { up: 0.2, speed: 8 * s, life: 0.35, g: 0, add: true, size: 0.5 });
  burst(q, [0xb9a6e8, 0x9a8fd8, 0x6d74b8], 9, { up: 1.6, speed: 2.2 * s, life: 1.3, g: -0.6, grow: 2.6, size: 1.7 * s, spread: 1.2 });
  shockRing(q, pal[1], 3.4 * s, 0.5);
}
const clockTex = canvasTex(256, 256, (x, S) => { x.translate(S / 2, S / 2); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 118, 0, 6.2832); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 100, 0, 6.2832); x.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, big = i % 3 === 0; x.lineWidth = big ? 7 : 4; x.beginPath(); x.moveTo(Math.cos(a) * (big ? 78 : 90), Math.sin(a) * (big ? 78 : 90)); x.lineTo(Math.cos(a) * 106, Math.sin(a) * 106); x.stroke(); } });
const slashTex = canvasTex(256, 256, (x, S) => { x.translate(S / 2, S / 2); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.shadowColor = '#fff'; x.shadowBlur = 6; for (let k = 0; k < 3; k++) for (let i = 0; i < 30; i++) { const t = i / 30, a = k * 2.094 + t * 1.5; x.lineWidth = Math.max(0.6, 16 * Math.pow(t, 1.5)); x.globalAlpha = 0.25 + 0.75 * t; x.beginPath(); x.arc(0, 0, 104 - 12 * t, a, a + 0.06); x.stroke(); } });
function clockDisc(p, color = 0xff7fbf, r = 3.4, life = 1.4, dir = 1) {   // a clock face on the ground that ticks in steps; dir 0 = the hands stand still
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z) + 0.1, p.z);
  const flat = (mat, w) => { const m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2)), mat); m.renderOrder = 3; g.add(m); return m; };
  const ink = flat(inkMat(0x5a1e46, clockTex, { opacity: 0.7 }), 2.08), face = flat(addMat(color, clockTex), 2);
  const hand = (len, w) => { const h = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).translate(0, 0.02, -len / 2)), addMat(0xffffff)); g.add(h); return h; };
  const big = hand(0.8, 0.05), small = hand(0.5, 0.08); small.rotation.y = 2.1;
  return addFx(g, life, (o, u) => {
    const t = u * life, s = r * (t < 0.15 ? 0.6 + 0.45 * t / 0.15 : t < 0.3 ? 1.05 - 0.05 * (t - 0.15) / 0.15 : 1); o.scale.set(s, 1, s);
    face.rotation.y = ink.rotation.y = -dir * Math.floor(t / 0.09) * 0.131;
    const e = 1 - Math.pow(1 - Math.min(1, t / 0.7), 3); big.rotation.y = -dir * e * Math.PI * 4; small.rotation.y = 2.1 - dir * e * Math.PI / 1.5;
    const a = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1; face.material.opacity = a; ink.material.opacity = 0.7 * a; big.material.opacity = small.material.opacity = a;
  });
}
function shadePool(p, r = 3.4, life = 1.8) {   // a soft dark pool: it swells quietly, no flash
  const g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z) + 0.08, p.z);
  const hole = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), inkMat(0x120a26, holeTex, { opacity: 0.85 })); hole.renderOrder = 3;
  const rim = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(0.95, 1.04, 48).rotateX(-Math.PI / 2)), addMat(0xa070ff)); rim.position.y = 0.02; g.add(hole, rim);
  return addFx(g, life, (o, u) => { const s = r * (u < 0.2 ? smooth(u / 0.2) * (1 + 0.12 * Math.sin(u / 0.2 * Math.PI)) : 1); o.scale.set(Math.max(0.01, s), 1, Math.max(0.01, s)); rim.material.opacity = u > 0.5 ? Math.max(0, 1 - (u - 0.5) / 0.25) : 1; hole.material.opacity = 0.85 * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1); });
}
function starScythe() {   // a turning slash of starlight around her: for when the shadows are all around
  const g = new THREE.Group(), mk = (mat, y) => { const m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(6.6, 6.6).rotateX(-Math.PI / 2)), mat); m.position.y = y; m.renderOrder = 3; g.add(m); return m; };
  const ink = mk(inkMat(0x070a24, inkRingTex), 0), sl = mk(addMat(0xffffff, slashTex), 0.03);
  addFx(g, 0.5, (o, u, dt) => { o.position.set(P.pos.x, P.pos.y + 0.3, P.pos.z); sl.rotation.y = -(1 - Math.pow(1 - u, 3)) * Math.PI * 4; ink.rotation.y += dt * 3; const s = u < 0.2 ? 0.5 + 0.6 * u / 0.2 : 1.1 - 0.1 * Math.min(1, (u - 0.2) / 0.2); o.scale.set(s, 1, s); const a = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4; sl.material.opacity = a; ink.material.opacity = a * 0.8; });
  ADV.blast(P.pos, 3.5, 1.6); shockRing(P.pos, 0x6fe6ff, 4.5, 0.4); glint(P.pos.clone().setY(P.pos.y + 1), 0xffffff, 2.5, 0.35); SFX.play('wind'); SFX.play('warp'); shake(0.15);
}
function elementFX(e, p, s = 1) {
  const up = p.clone(); up.y = groundY(p.x, p.z) + 0.3;
  if (e === 'fire') {
    pillar(p, 0xff6a2a, 4.8 * s, 0.55 * s, 0.9); pillar(p, 0xffa23a, 3.2 * s, 0.28 * s, 0.7, 0.05);
    burst(up, [0xff5a1a, 0xff8a2a, 0xffc04a], 22 * s | 0, { up: 3.2, speed: 2.6, life: 1.1, g: -2.5, add: true, size: 1.6 });
    burst(up, [0x5a4a44, 0x7a6a60], 8 * s | 0, { up: 2.5, speed: 1, life: 1.6, g: -1.2, grow: 4, size: 1.2 }); SFX.play('fire', p);
  } else if (e === 'water') {
    pillar(p, 0x3fb8ff, 2.8 * s, 0.5 * s, 0.6); shockRing(p, 0xbff0ff, 3.5 * s, 0.9, 0.1); shockRing(p, 0x8fe0ff, 5 * s, 1.2, 0.3);
    burst(up, [0x6fd8ff, 0xdff6ff, 0xffffff], 30 * s | 0, { up: 5.5, speed: 3.2, life: 1.0, g: 14, size: 1.3 });
    burst(up, 0x4fc8ff, 8 * s | 0, { up: 2, speed: 2, life: 0.8, add: true, size: 1.2 }); SFX.play('water', p);
  } else if (e === 'growth') {
    magicCircle(p, 0x9cff7a, 4.2 * s, 2.0, 0.08);
    burst(up, [0x6cc04a, 0x9ad860, 0xc8f080], 26 * s | 0, { up: 3.8, speed: 2.2, life: 1.6, g: 1.6, size: 1.2 });
    burst(up, [0x9aff6a, 0xfff07a, 0x6aff9a], 18 * s | 0, { up: 2.2, speed: 3, life: 1.5, g: -0.6, add: true, size: 1.0 }); SFX.play('growth', p);
  } else if (e === 'earth') {
    spikes(p, 8, 1.5 * s); shockRing(p, 0xd8b88a, 5.5 * s, 0.8);
    burst(up, [0x9a7a5a, 0xb8a07a, 0x7a6a5a], 26 * s | 0, { up: 4.5, speed: 4, life: 1.0, g: 14, size: 1.5 });
    burst(up, [0xc8b89a, 0xa89880], 10 * s | 0, { up: 1.2, speed: 3, life: 1.4, g: -0.3, grow: 5, size: 1.4 }); shake(0.4 * s, p); SFX.play('earth', p);
  } else if (e === 'wind') {
    tornado(p, 0xb8e4ff, 4.5 * s, 1.7);
    burst(up, [0xbfe8ff, 0x9fd8ff], 14 * s | 0, { up: 2.5, speed: 6.5, life: 0.9, g: 0, add: true, size: 0.8 }); SFX.play('wind', p);
  } else if (e === 'lightning') {   // pops of one or two frames and a hard stop
    skyBolt(p, 0xffe53b, s); hitstop(0.05);
    for (let i = 0; i < 3; i++) { const a = new V3(p.x + (Math.random() - 0.5) * 2.4 * s, up.y, p.z + (Math.random() - 0.5) * 2.4 * s); bolt(a, a.clone().add(new V3((Math.random() - 0.5) * 2, 0.2 + Math.random() * 0.6, (Math.random() - 0.5) * 2)), 0xb9a8ff, 0.3, 0.06, { fork: 0, jag: 0.4, n: 4, delay: 0.2 + i * 0.07 }); }
  } else if (e === 'light') {   // slow in, slow out, a floaty settle
    beam(p, 0xfff2b8, 13, 1.1 * s, 1.2); rays(up.clone().setY(up.y + 0.5), 0xfff0b0, 4.5 * s, 0.2); shockRing(p, 0xffffff, 3.4 * s, 0.6, 0.12);
    burst(up, [0xfff2b8, 0xffffff], 16 * s | 0, { up: 1.6, speed: 0.6, life: 1.3, g: -0.6, add: true, spread: 2.4, size: 0.9 });
    for (let i = 0; i < 4; i++) glint(up.clone().add(new V3((Math.random() - 0.5) * 4 * s, 0.4 + Math.random() * 1.8, (Math.random() - 0.5) * 4 * s)), 0xfff6d8, 1.4, 0.4, 0.2 + i * 0.15);
    SFX.play('light', p);
  } else if (e === 'space') {   // a long pull inward, a tiny bright pop
    voidDisc(p, 3.8 * s, 1.25, 0x7b7dff); SFX.play('space', p);
    later(0.5, () => { pillar(p, 0xffffff, 4, 0.07, 0.16); rays(up.clone().setY(up.y + 0.4), 0xcfe8ff, 4 * s, 0.16); glint(up.clone().setY(up.y + 0.6), 0xffffff, 3 * s, 0.4); shockRing(p, 0x6fe6ff, 4.2 * s, 0.35); burst(up, [0xffffff, 0x6fe6ff, 0x7b7dff], 18 * s | 0, { up: 1, speed: 5, life: 0.5, g: 0, add: true }); shake(0.18 * s, p); });
  } else if (e === 'ice') {   // one crisp pop, then stillness
    crystals(p, 7, 1.4 * s, 2.6); shockRing(p, 0x8ff5ea, 3.6 * s, 0.45);
    burst(up, [0xffffff, 0x8ff5ea, 0xbfeaff], 14 * s | 0, { up: 2, speed: 4, life: 0.6, g: 9, size: 0.7 });
    burst(up.clone().setY(up.y + 2), 0xffffff, 8, { up: 0.2, speed: 0.8, life: 1.6, g: 0.8, add: true, spread: 2.6, size: 0.6 }); SFX.play('ice', p);
  } else if (e === 'shadow') {   // quiet and soft
    shadePool(p, 3.4 * s, 1.9); burst(up, [0xa070ff, 0xd9c8ff], 12 * s | 0, { up: 1.2, speed: 0.8, life: 1.2, g: -0.5, add: true, spread: 2.6, size: 0.7 }); SFX.play('shadow', p);
  } else if (e === 'time') {   // stepped, like clockwork
    clockDisc(p, 0xff7fbf, 3.4 * s, 1.5); for (let i = 0; i < 3; i++) shockRing(p, 0xff7fbf, 3.4 * s, 0.5, i * 0.12);
    burst(up.clone().setY(up.y + 2.2), [0xffe0a8, 0xff7fbf], 14, { up: 0, speed: 0.4, life: 1.1, g: 5, spread: 0.25, size: 0.5 }); SFX.play('time', p);
  }
}
function impactFX(runes, p, pw = 1) {
  const c = runeColor(runes).getHex(), combo = runes.length > 1;
  magicCircle(p, c, (combo ? 3.8 : 2.9) * pw, 1.9); shockRing(p, c, (combo ? 6.5 : 4.8) * pw, 0.75); flash(p, c, combo ? 26 : 18); shake(combo ? 0.22 : 0.14, p);
  burst(p.clone().setY(groundY(p.x, p.z) + 0.6), c, 10, { up: 1.2, speed: 4, life: 0.5, g: 0, add: true, size: 1.8 });
  runes.forEach((e) => elementFX(e, p, (combo ? 0.75 : 1) * pw));
}

// ---------------- aiming: a glowing rune circle where the magic will land, a dotted arc to it ----------------
const aimRet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: circleTex, transparent: true, depthWrite: false, depthTest: false }));
aimRet.renderOrder = 10; aimRet.visible = false; scene.add(aimRet);
const ARCN = 18;
const arcPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARCN * 3), 3)), new THREE.PointsMaterial({ map: glowTex, size: 0.36, transparent: true, depthWrite: false, depthTest: false }));
arcPts.frustumCulled = false; arcPts.renderOrder = 10; arcPts.visible = false; scene.add(arcPts);
const cellMark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: markTex, transparent: true, depthWrite: false, depthTest: false }));
cellMark.renderOrder = 9; cellMark.visible = false; scene.add(cellMark);
const edgeMark = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.34), new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, opacity: 0.85, depthTest: false }));
edgeMark.renderOrder = 10; edgeMark.visible = false; scene.add(edgeMark);
const ptr = { p: new V3(), ok: false, t: 0, src: '', mx: -1, my: -1 };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickWorld(cx, cy) {   // march the ray over the height field; stop at a tree, a rock, a floor or the ground
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  for (let t = 0.5; t < 80; t += Math.max(0.2, t * 0.015)) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    const hit = near(x, z, 1.1, (n) => (n.type === 'tree' && !n.dead && !n.fall && y > n.y && y < n.y + 4.5 * n.s && Math.hypot(n.x - x, n.z - z) < 1.1 * n.s) || (n.type === 'rock' && !n.dead && y < n.y + 1.1 * n.s && Math.hypot(n.x - x, n.z - z) < n.r + 0.2))[0];
    if (hit) return { p: new V3(hit.x, hit.y + (hit.type === 'tree' ? 1.2 : 0.3), hit.z), obj: hit };
    if (y <= Math.max(groundAt(x, z, y), WATER)) {
      let a = t - 0.25, b = t;
      for (let k = 0; k < 6; k++) { const m = (a + b) / 2, yy = o.y + d.y * m; if (yy <= Math.max(groundAt(o.x + d.x * m, o.z + d.z * m, yy), WATER)) b = m; else a = m; }
      return { p: new V3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b) };
    }
  }
  return null;
}
const ptrValid = (max = 18) => ptr.ok && Math.hypot(ptr.p.x - P.pos.x, ptr.p.z - P.pos.z) < max && (ptr.src === 'mouse' || performance.now() - ptr.t < 15000);
const reticleTarget = () => { const f = ADV.aimFoe(18, ptrValid() ? ptr.p : null, AIM.on); return f ? ADV.foeAim(f) : ptrValid() ? ptr.p.clone() : aimPoint(); };
function aimLabel(p) {
  if (near(p.x, p.z, 1.6, (n) => n.type === 'tree' && !n.dead && !n.fall).length) return 'дърво';
  if (near(p.x, p.z, 1.6, (n) => n.type === 'tree' && n.dead && !n.removed).length) return 'пън';
  if (pieces.some((q) => q.type === 'bed' && Math.hypot(q.x - p.x, q.z - p.z) < 1.8)) return 'леха';
  if (pieces.some((q) => q.type === 'fire' && Math.hypot(q.x - p.x, q.z - p.z) < 1.8)) return 'огнище';
  if (near(p.x, p.z, 1.5, (n) => n.type === 'rock' && !n.dead).length) return 'камък';
  const h = terrainH(p.x, p.z); return h < WATER - 0.1 ? 'вода' : h < 1.3 ? 'пясък' : 'трева';
}
const aimXY = () => CAM.mode === 'first' || PL.on || TOUCH ? [innerWidth / 2, innerHeight / 2] : ptr.mx >= 0 ? [ptr.mx, ptr.my] : null;   // the dot in the middle aims, a free mouse aims where it points
function pickAim() { const a = aimXY(), r = a && pickWorld(a[0], a[1]); if (r) { ptr.p.copy(r.p); ptr.ok = true; ptr.src = 'mouse'; ptr.t = performance.now();
  if (CAM.mode !== 'first' && a[0] === innerWidth / 2) { const dx = ptr.p.x - P.pos.x, dz = ptr.p.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 10) { ptr.p.x = P.pos.x + dx / d * 10; ptr.p.z = P.pos.z + dz / d * 10; ptr.p.y = groundY(ptr.p.x, ptr.p.z); } } } }   // from behind her the middle of the screen looks far over her head: keep the throw where she can see it
function updateAim(dt) {   // the circle and the arc exist only while she holds a spell ready to throw
  const sp = AIM.on ? HB.slots[AIM.slot] : null;
  if (AIM.on && (!sp || sp.k !== 'spell' || AIM.slot !== HB.i || BM.on || P.swim || panelOpen())) aimOff();
  const show = AIM.on;
  aimRet.visible = arcPts.visible = show; if (!show) return;
  pickAim();
  const t = reticleTarget(), c = runeColor(sp.runes);
  aimRet.material.color.copy(c); aimRet.position.set(t.x, groundY(t.x, t.z) + 0.08, t.z); aimRet.rotation.y += dt * 1.2;
  const s = 2.1 + Math.sin(clock * 5) * 0.15; aimRet.scale.set(s, 1, s); aimRet.material.color.lerp(new THREE.Color(0xffffff), 0.25);
  const a = P.pos.clone().add(new V3(0, 1.6, 0)), d = t.clone().sub(a), T = clamp(d.length() / 13, 0.35, 1.1), vy = d.y / T + 6 * T;
  const arr = arcPts.geometry.attributes.position.array;
  for (let i = 0; i < ARCN; i++) { const tt = (i + 1) / (ARCN + 1) * T; arr[i * 3] = a.x + d.x / T * tt; arr[i * 3 + 1] = a.y + vy * tt - 6 * tt * tt; arr[i * 3 + 2] = a.z + d.z / T * tt; }
  arcPts.geometry.attributes.position.needsUpdate = true; arcPts.material.color.copy(c);
  updateAim.label = aimLabel(t);
}

// fireflies at night
const FF = 140, ffPos = new Float32Array(FF * 3), ffSeed = [];
for (let k = 0; k < FF; k++) ffSeed.push([rnd() * 60 - 30, rnd() * 60 - 30, rnd() * 6.28, 0.6 + rnd() * 1.6]);
const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
const ffMat = new THREE.PointsMaterial({ map: glowTex, color: 0xeaff8a, size: 0.42, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const fireflies = new THREE.Points(ffGeo, ffMat); fireflies.frustumCulled = false; scene.add(fireflies);
function updateFireflies(t) {
  ffMat.opacity = W.night * 0.95; fireflies.visible = W.night > 0.05;
  if (!fireflies.visible) return;
  for (let k = 0; k < FF; k++) {
    const s = ffSeed[k];
    let x = s[0] + Math.sin(t * 0.3 + s[2]) * 2, z = s[1] + Math.cos(t * 0.25 + s[2] * 1.3) * 2;
    x = P.pos.x + ((x - P.pos.x + 30) % 60 + 60) % 60 - 30; z = P.pos.z + ((z - P.pos.z + 30) % 60 + 60) % 60 - 30;
    ffPos.set([x, Math.max(terrainH(x, z), WATER) + s[3] + Math.sin(t * 1.7 + s[2]) * 0.3, z], k * 3);
  }
  ffGeo.attributes.position.needsUpdate = true;
}

// ---------------- characters ----------------
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x3a2430, side: THREE.BackSide });
OUTLINE.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * 0.011;'); };
function inkOutline(o) {   // a soft ink line around characters: a slightly fatter back-face copy
  if (!o.isSkinnedMesh || o.userData.inked) return; o.userData.inked = true;
  const s = new THREE.SkinnedMesh(o.geometry, OUTLINE); s.bind(o.skeleton, o.bindMatrix); s.frustumCulled = false; s.castShadow = false;
  s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); o.parent.add(s); o.userData.ink = s;
}
function bodyMat(suit, dark, skin, belt) {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: grad });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec3 col = vec3(${suit}); float y = vRest.y, ax = abs(vRest.x);
      if (y < 0.13) col = vec3(${dark});
      if (y > 0.93 && y < 0.99) col = vec3(${belt});
      if (ax > 0.66) col = vec3(${skin});
      if (y > 1.52) col = vec3(${skin});
      col = pow(col, vec3(2.2));   // these are sRGB picks: make them linear so they come out rich, not chalky
      vec4 diffuseColor = vec4(col, opacity);`);
  };
  m.customProgramCacheKey = () => `body:${suit}|${dark}|${skin}|${belt}`;
  return m;
}
const P = { pos: new V3(0, 2, 6), vel: new V3(), yaw: Math.PI, state: 'load', act: null, air: false, swim: false, bubble: 0, cd: 0, glide: 0 };
const player = new THREE.Group(); scene.add(player); player.rotation.order = 'YXZ';   // lean and bank about her own axes, whichever way she faces
const tilt = new THREE.Group(); tilt.position.y = 0.95; player.add(tilt);   // the lean on a wall
const spin = new THREE.Group(); tilt.add(spin);                            // flips, about the hips
const unpiv = new THREE.Group(); unpiv.position.y = -0.95; spin.add(unpiv);
const anchor = new THREE.Group(); unpiv.add(anchor);
let handBone = null;
let mixer, rootBone, headBone, neckBone, cur = null, curName = '';
const actions = {}, clipInfo = {};
const UPL = { a: null };   // v23: the arms and chest play a blow while the legs keep walking, running or sitting the saddle
function playUp(name, o = {}) {
  const a = actions[name + '@U']; if (!a) return null;
  if (UPL.a && UPL.a !== a) UPL.a.fadeOut(0.08);
  a.reset(); a.timeScale = o.speed ?? 1; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play(); a.fadeIn(o.fade ?? 0.08);
  UPL.a = a; return a;
}
function stopUp(fade = 0.25) { if (UPL.a) { UPL.a.fadeOut(fade); UPL.a = null; } }
function play(name, o = {}) {
  const a = actions[name]; if (!a) return null;
  a.timeScale = o.speed ?? 1;
  if (cur === a && !o.restart) return a;
  a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once;
  a.setEffectiveWeight(1); a.play();
  if (cur && cur !== a) a.crossFadeFrom(cur, o.fade ?? 0.2, false); else a.fadeIn(o.fade ?? 0.2);
  cur = a; curName = name; return a;
}
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; blob.visible = !renderer.shadowMap.enabled; scene.add(blob);
const bubbleMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshPhongMaterial({ color: 0xbfefff, transparent: true, opacity: 0.25, shininess: 150, specular: 0xffffff, depthWrite: false }));
bubbleMesh.visible = false; scene.add(bubbleMesh);
let hair = [];
const npc = { name: 'Баба Роза', pos: new V3(-3, 0, -1.2), yaw: 0, g: null, mixer: null, acts: {}, talkT: 0 };

// ---------------- inventory, discoveries, quests ----------------
const ONE = { twig: 'клонка', pebble: 'камъче', herb: 'билка', mushroom: 'гъба', wood: 'дърво', stone: 'камък', seeds: 'семе', pumpkin: 'тиква', flowers: 'цвете' };   // the word for just one
const ITEMS = { shard: ['🔮', 'сенчести кристали'], wood: ['🪵', 'дърва'], stone: ['🪨', 'камъни'], berries: ['🫐', 'боровинки'], flowers: ['🌸', 'цветя'], seeds: ['🌱', 'семена'], pumpkin: ['🎃', 'тикви'], clay: ['🟫', 'глина'], glass: ['🔷', 'стъкло'], coal: ['⚫', 'въглен'], ore: ['🔶', 'руда'], fiber: ['🧶', 'влакна'], fluff: ['☁️', 'пух'], plank: ['📏', 'дъски'], ingot: ['🔩', 'слитъци'], cloth: ['🧵', 'плат'], twig: ['🍂', 'клонки'], pebble: ['⚪', 'камъчета'], herb: ['🌿', 'билки'], mushroom: ['🍄', 'гъби'] };
for (const t of FURN) ITEMS['f_' + t] = ['🪑', PIECES[t].name.toLowerCase()];
Object.assign(ITEMS, { d_juice: ['🧃', 'горски сок'], d_tea: ['🍵', 'билков чай'], d_roast: ['🎃', 'печена тиква'], d_soup: ['🍲', 'гъбена супа'], d_pie: ['🥧', 'тиквен пай'], d_stew: ['🥘', 'горска яхния'], d_stonesoup: ['🥣', 'супа от камък'] });   // v23: cooked at a pot, eaten from the bag   // v22: a piece of furniture is a thing in the bag
Object.assign(ITEMS, { wheat: ['🌾', 'жито'], wseed: ['🫘', 'житни семена'], flour: ['🫙', 'брашно'], d_bread: ['🍞', 'хляб'], d_tikvenik: ['🥮', 'тиквеник'] });   // v24: the wheat field, Роза's quern, bread
const inv = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0]));
const SEEN = new Set();    // every material she has ever owned: only these get a slot in the bag
const KNOWN = new Set(['axe0', 'pick0']);   // recipe ids she knows; the two stone tools are basic knowledge
const EMO = { hand: '✋', coin: '🪙', heart: '❤️', lock: '🔒', unknown: '❔', axe0: '🪓', pick0: '⛏️' };
function emo(key) {   // the old emoji of a thing: what shows when icons.js has no drawing for the key
  try { const k = key.slice(key.indexOf('_') + 1); return EMO[key] || ITEMS[key]?.[0] || (key.startsWith('tool_') ? CRAFT.TOOLS[k]?.icon : key.startsWith('w_') ? ADV.WEAP[k]?.icon : key.startsWith('c_') ? CRAFT.CLOTHES[k]?.icon : key.startsWith('r_') ? RUNES[k]?.icon : key.startsWith('b_') ? '🧱' : '') || '❔'; } catch (e) { return '❔'; }
}
const ic = (key, size = 28) => icon(key.startsWith('f_') ? 'b_' + key.slice(2) : key, size) || `<span class="em" style="font-size:${Math.round(size * 0.8)}px">${emo(key)}</span>`;
const EMO_RE = new RegExp('(\\d ?)(' + Object.values(ITEMS).map((v) => v[0]).join('|') + ')', 'gu'), EMO_KEY = Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [v[0], k]));
const emoIc = (t, size = 22) => String(t).replace(EMO_RE, (m, d, e) => d + ic(EMO_KEY[e], size));   // "+3 🪵" in a message becomes the drawn icon
const stats = { harvest: 0, felled: 0 };
const learned = new Set();
const FINDS = {
  fire: 'Искра', burn: 'Огън в дърво: въглен', campfire: 'Запалено огнище', splash: 'Плисък', water_crop: 'Поливане с магия', bloom: 'Цветна поляна',
  grow_crop: 'Бързо растеж в лехата', regrow: 'Пън става дърво', rock: 'Камък от земята', stepstone: 'Камък във водата', windjump: 'Вятърен скок',
  mist: 'Утринна мъгла', rain: 'Дъждовен облак', sapling: 'Ново дърво', firewhirl: 'Огнен вихър', clay: 'Глина', bubble: 'Летящ мехур', sandstorm: 'Пясъкът сочи съкровище',
  glass: 'Стъкло от пясък', fireflower: 'Огнено цвете', seedwind: 'Вятър със семена', treasure: 'Намерено съкровище',
  bolt: 'Гръм от ясно небе', bolt_rock: 'Мълния цепи камък: руда', bolt_tree: 'Гръмнато дърво', sunbeam: 'Слънчев лъч над лехите', clearmist: 'Слънце през мъглата', glint: 'Блясък в пясъка', wisp: 'Светулков фенер',
  space: 'Звезден кладенец', pocket: 'Звезден джоб: събира всичко наоколо', rift: 'Звездна врата', ice: 'Скреж по тревата', iceplate: 'Ледена плоча във водата', savetree: 'Спасено от огъня дърво', frost: 'Скреж в лехите', frostberry: 'Замръзнали боровинки',
  shadow: 'Сенчеста локва', lullaby: 'Приспивна сянка', shade: 'Сенчесто кътче', peace: 'Сянката си тръгна с мир', time: 'Тик-так', rewind: 'Времето се връща', grown: 'Пораснало за миг', fastclock: 'Бърз часовник',
  storm: 'Гръмотевична буря', fieldforge: 'Походна ковачница', ward: 'Светъл купол', rainbow: 'Дъга над долината', goldcrop: 'Златна реколта', icebridge: 'Леден мост', snow: 'Снежна вихрушка', hotspring: 'Топъл извор',
  meteor: 'Звезден камък от небето', fireworks: 'Заря', eclipse: 'Затъмнение', beacon: 'Маяк', seasons: 'Сезоните минават', dawn: 'Изгрев', dusk: 'Здрач', void: 'Празнота', timestop: 'Спрян миг',
  stormrun: 'Буреносен бяг', starscythe: 'Звезден сърп', starharvest: 'Звездна жътва', magnet: 'Магнитен камък', aurora: 'Северно сияние', fireflypath: 'Светулкова пътека', mix: 'Две руни наведнъж',
};
const found = new Set();
function discover(k) {
  if (!FINDS[k] || found.has(k)) return;
  found.add(k); toast('Ново откритие!', FINDS[k], 1.4); setTimeout(() => SFX.play('discover'), 350); renderBook(); save();
}
function give(k, n) { inv[k] = Math.max(0, (inv[k] || 0) + n); if (n > 0) { SEEN.add(k); INVT[k] = ++invN; } renderInv(k); if (BAG.on) BAG.dirty = true; }
const INVT = {}, BAG = { on: false, dirty: false, sel: null }; let invN = 0;
const has = (cost) => Object.entries(cost).every(([k, n]) => inv[k] >= n);
const pay = (cost) => Object.entries(cost).forEach(([k, n]) => give(k, -n));
const costText = (cost) => Object.entries(cost).map(([k, n]) => `${n}${ITEMS[k][0]}`).join(' ');   // plain text: the hint line and labels
const costHTML = (cost, size = 16) => Object.entries(cost).map(([k, n]) => `<span class="cq${inv[k] >= n ? '' : ' no'}">${n}${ic(k, size)}</span>`).join(' ');
const Cap = (t) => t[0].toUpperCase() + t.slice(1);
// "2 от 5 дъски" for every ingredient: green when she has enough, red when short
const reqHTML = (cost, size = 18) => Object.entries(cost).map(([k, n]) => `<span class="rqi ${inv[k] >= n ? 'ok' : 'no'}">${ic(k, size)} ${Math.min(inv[k], 999)} от ${n} ${ITEMS[k][1]}</span>`).join('');

const KB = (key, btn) => TOUCH ? btn : key;
document.querySelectorAll('.dlg > .x').forEach((x) => x.parentNode.prepend(x));   // ✕ first, so it stays pinned while the list scrolls
function closeOthers(keep) {   // one dialog at a time
  if (keep !== 'mapp') ADV.openMap(false); if (keep !== 'missions') ADV.openMissions(false); if (keep !== 'arms') ADV.openArms(false);
  if (keep !== 'pets') PETS.openPets(false); if (keep !== 'status') SYS.openStatus(false); if (keep !== 'shop') CRAFT.openShop(null); if (keep !== 'bag' && BAG.on) CRAFT.openInv(false); if (keep !== 'site') openSite(null);
}
const QUESTS = [
  { title: 'Дърва за огнището', get say() { return 'Добре дошла в долината, мила! Огнището ми изстина. Ще ми донесеш ли 5 дърва?' + (inv.wood >= 5 ? ' О, ти вече носиш! Дай ми ги.' : CRAFT.axe() ? ' Брадвата ти ще свърши работа.' : ' За дърво трябва брадва: 3 клонки и 2 камъчета от земята, после раницата (' + KB('E', '🎒') + ') и „Направи“.'); }, knows: () => !!CRAFT.axe(),
    get goal() { return CRAFT.axe() || inv.wood >= 5 ? 'Донеси 5 дърва на Баба Роза' : inv.twig >= 3 && inv.pebble >= 2 ? `Отвори раницата (${KB('E', '🎒')}) и направи каменна брадва` : 'Събери 3 клонки и 2 камъчета за каменна брадва'; },
    need: () => inv.wood >= 5, prog: () => `${CRAFT.axe() || inv.wood >= 5 ? '' : `клонки ${Math.min(inv.twig, 3)}/3 · камъчета ${Math.min(inv.pebble, 2)}/2 · `}дърва ${Math.min(inv.wood, 5)}/5`, take: { wood: 5 },
    done: 'Благодаря! Ето ти семена за тикви. Цветята по поляните също дават семена.', reward: () => give('seeds', 4) },
  { title: 'Светещите камъни', say: 'В четирите краища на долината и на най-високия хълм свети по един камък. Казват, че който ги докосне, научава стара руна. Намери поне един!', goal: 'Намери и докосни светещ камък', need: () => learned.size >= 1, prog: () => `${learned.size}/1 руна`,
    get done() { return 'Научи руна! Натисни ' + KB('Z', '„Руна“') + ', нарисувай руната и я запази в лентата (книгата е с ' + KB('K', '📖') + '). Никой не знае всичко, което руните могат. Пробвай ги върху различни неща.'; } },
  { title: 'Първа градина', get say() { return 'Време е за градина. Влез в строене (' + KB('B', '„Строй“') + '), сложи леха и засади семената в нея с ' + KB('десен бутон или F', '„Засади“') + '.'; }, goal: 'Сложи леха и засади семена', need: () => pieces.some((p) => p.mine && p.type === 'bed' && p.crop), prog: () => (pieces.some((p) => p.mine && p.type === 'bed') ? 'лехата е готова, засади' : 'няма леха'),
    get done() { return 'Прекрасно! Поливай я (' + KB('десен бутон или F', '„Полей“') + ') и тиквата ще порасне по-бързо.'; } },
  { title: 'Голямата тиква', say: 'Донеси ми една тиква, когато узрее. Ще ти дам нещо, което ще ти трябва за прозорци.', goal: 'Донеси 1 тиква на Баба Роза', need: () => inv.pumpkin >= 1, prog: () => `${Math.min(inv.pumpkin, 1)}/1 🎃`, take: { pumpkin: 1 },
    done: 'Каква тиква! Вземи две парчета стъкло. Стъкло се прави и от пясък, ако знаеш как…', reward: () => give('glass', 2) },
  { title: 'Малки открития', say: 'Руните се смесват. Две руни заедно правят нещо съвсем ново. Направи 6 открития в книгата.', goal: 'Смеси руни: 6 открития', need: () => found.size >= 6, prog: () => `${Math.min(found.size, 6)}/6 открития`,
    done: 'Ти си родена за това! Пази книгата си.', reward: () => give('seeds', 3) },
  { title: 'Собствен дом', say: 'Всеки в долината има свой дом. Построй си: под, поне 3 стени, врата и покрив. За покрива ще ти трябва глина. Глината се ражда там, където водата среща земята.', goal: 'Построй дом: под, 3 стени, врата, покрив (глина има край водата)',
    need: () => { const c = (t) => pieces.filter((p) => p.mine && p.type === t).length; return c('floor') >= 1 && c('wall') + c('window') >= 3 && c('door') >= 1 && c('roof') >= 1; },
    prog: () => { const c = (t) => pieces.filter((p) => p.mine && p.type === t).length; return `под ${Math.min(c('floor'), 1)}/1 · стени ${Math.min(c('wall') + c('window'), 3)}/3 · врата ${Math.min(c('door'), 1)}/1 · покрив ${Math.min(c('roof'), 1)}/1`; },
    done: 'Колко е уютно! Вече си истинска съседка.' },
  { title: 'Светлина в нощта', say: 'Нощем светулките търсят огън. Построй огнище и го запали с руна, когато се стъмни.', need: () => pieces.some((p) => p.mine && p.type === 'fire' && p.lit) && W.night > 0.5, prog: () => (W.night > 0.5 ? 'нощ е' : 'изчакай нощта'),
    done: 'Виж ги как танцуват! Остана само едно…' },
  { title: 'Всички руни', say: 'Намери и петте светещи камъка. Тогава долината ще те познава.', need: () => BASE_RUNES.every((r) => learned.has(r)), prog: () => `${BASE_RUNES.filter((r) => learned.has(r)).length}/5 руни`,
    done: 'Ти си пазителката на долината. Продължавай да откриваш. Казват, че в пясъка спят съкровища… а далеч от селото светят и други камъни.' },
  { title: 'Далечните руни', get say() { return GUIDED() ? 'Старите хора разправят за още шест камъка, далеч от селото: мълния на източния бряг, светлина на северната поляна, космос в далечния североизток, лед зад езерото, сянка в Сенчестите хълмове и време на южния плаж. Намери ги.' : 'Старите хора разправят за още шест камъка, далеч от селото – по бреговете, по поляните, отвъд водата, сред хълмовете… Никой вече не помни точно къде. Нощем ги търси от високо.'; }, goal: 'Намери шестте далечни камъка',
    need: () => Object.keys(RUNES).every((r) => learned.has(r)), prog: () => `${Object.keys(RUNES).filter((r) => RUNES[r].far && learned.has(r)).length}/6 далечни руни`,
    done: 'Единайсет руни! Никой в долината не е знаел толкова. Смесвай ги: всяка двойка крие нещо свое.', reward: () => { give('shard', 5); give('glass', 3); } },
];
let qi = 0, sayT = 0, lessonT = 0;
const nearRosa = (r = 6) => npc.g && Math.hypot(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z) < r;
function questIntro(q, i) {   // she tells the task; she shows it only if the girl has not seen it and cannot do it yet
  q.started = true; say(q.say); clearTimeout(lessonT);
  if (q.need()) { lessonT = setTimeout(() => { if (qi === i && nearRosa()) talk(); }, 3200); return; }   // she already has it: Роза takes it a moment later
  if (!DEMO.seen.has('q' + i) && !q.knows?.()) lessonT = setTimeout(() => { if (qi === i && !DEMO.L && P.state === 'play') startLesson(questLesson(i), 'q' + i); }, 3500);
}
function talk() {
  const q = QUESTS[qi];
  npc.talkT = 2.5;
  if (!q) { say('Хубав ден, мила! Разходи се, долината е твоя.'); openChat('rosa', npc.pos); return; }
  if (q.started && q.need()) {
    if (q.take) pay(q.take);
    q.reward?.(); say(q.done); toast('Задачата е изпълнена', q.title, 1.4); SFX.play('quest');
    clearTimeout(lessonT); if (DEMO.L && DEMO.key === 'q' + qi && DEMO.phase !== 'home') { DEMO.phase = 'home'; DEMO.t = 0; }   // her lesson for it is over
    const i = ++qi; save();
    if (QUESTS[i]) setTimeout(() => { if (qi !== i || QUESTS[i].started || !nearRosa(9) || DEMO.L) return; questIntro(QUESTS[i], i); renderQuest(); save(); }, 6500);   // the next task is said out loud, not started in silence
  } else if (!q.started) questIntro(q, qi);
  else say(q.say);   // asked again: the same words, no second lesson
  renderQuest(); openChat('rosa', npc.pos);
}
let sayAt = null;
function say(t, who = npc.name, at = npc.pos) { SFX.play('babble'); const s = $('say'); s.innerHTML = `<b>${who}:</b> ${t}`; s.classList.add('on'); sayT = 7 + t.length / 40; sayAt = at; }

// ---------------- magic ----------------
let sel = [];   // only the buffer of the rune panels; a spell she can throw lives in a hotbar slot
const spellKey = (r) => [...r].sort().join('+');
const SELF = new Set(['wind', 'water+wind', 'lightning+wind', 'space+wind']);   // these act on her own body: no aiming, they go off on the press
// ---------------- hotbar: nine slots; hand, the weapons she owns, saved spells ----------------
const HB = { slots: [{ k: 'hand' }, null, null, null, null, null, null, null, null], i: 0, eq: null, own: null };
const AIM = { on: false, slot: -1 };   // on only while the primary action is held with a spell slot
const hbSpell = () => { const s = HB.slots[HB.i]; return s && s.k === 'spell' ? s : null; };
const spellIcons = (r) => r.map((k) => RUNES[k].icon).join('');
function hbSync() {   // every owned weapon has a slot, nothing she does not own keeps one
  const own = ADV.S.owned;
  HB.slots.forEach((s, i) => { if (s && s.k === 'weapon' && !own.includes(s.id)) HB.slots[i] = null; });
  if (!HB.slots.some((s) => s && s.k === 'hand')) HB.slots[Math.max(0, HB.slots.indexOf(null))] = { k: 'hand' };
  for (const id of own) if (ADV.WEAP[id] && !HB.slots.some((s) => s && s.k === 'weapon' && s.id === id)) {
    let e = HB.slots.indexOf(null); if (e < 0) e = HB.slots.map((s) => s.k).lastIndexOf('spell');
    if (e >= 0) HB.slots[e] = { k: 'weapon', id };
  }
  // v23: one "element" slot: its blow and its three skills; tapping it again switches to the next element she knows
  const els = schoolsKnown(); let seenS = false;
  HB.slots.forEach((s, i) => { if (s && s.k === 'school') { if (seenS || !els.length) HB.slots[i] = null; else { seenS = true; if (!els.includes(s.id)) s.id = els[0]; } } });
  if (els.length && !seenS) { const e = HB.slots.indexOf(null); if (e >= 0) HB.slots[e] = { k: 'school', id: els[0] }; }
}
const SCHOOL_RUNE = { fire: 'fire', water: 'water', earth: 'earth', air: 'wind' }, SCHOOL_NAME = { fire: 'Огън', water: 'Вода', earth: 'Земя', air: 'Въздух' };
Object.assign(SCHOOL_RUNE, { life: 'growth', lightning: 'lightning', ice: 'ice', light: 'light', shadow: 'shadow', space: 'space', time: 'time', summon: 'summon', beast: 'beast' }); Object.assign(SCHOOL_NAME, { life: 'Живот', lightning: 'Мълния', ice: 'Лед', light: 'Светлина', shadow: 'Сянка', space: 'Космос', time: 'Време', summon: 'Призоваване', beast: 'Зверове' });   // v24: nine more schools; summoning and the beasts are taught in the world, not found on a rune stone
const knowsSchool = (id) => !!SCHOOL_RUNE[id] && (learned.has(SCHOOL_RUNE[id]) || (ADV.S.arts || []).includes(id) || (TEST && !RUNES[SCHOOL_RUNE[id]]));
const schoolsKnown = () => Object.keys(SCHOOL_RUNE).filter(knowsSchool);
function hbLoad(hb) {   // old saves have no hotbar: they get the default one with the weapon they held
  if (hb && Array.isArray(hb.slots)) {
    HB.slots = Array.from({ length: 9 }, (_, i) => {
      const s = hb.slots[i]; if (!s || typeof s !== 'object') return null;
      if (s.k === 'hand') return { k: 'hand' };
      if (s.k === 'weapon' && typeof s.id === 'string') return { k: 'weapon', id: s.id };
      if (s.k === 'school' && SCHOOL_RUNE[s.id]) return { k: 'school', id: s.id };
      if (s.k === 'spell' && Array.isArray(s.runes)) { const r = [...new Set(s.runes.filter((x) => RUNES[x]))].slice(0, 2); return r.length ? { k: 'spell', runes: r, power: clamp(+s.power || 1, 0.8, 1.3) } : null; }
      return null;
    });
    for (let i = 0, seen = false; i < 9; i++) if (HB.slots[i] && HB.slots[i].k === 'hand') { if (seen) HB.slots[i] = null; seen = true; }
    HB.i = clamp(hb.i | 0, 0, 8);
  }
  hbSync();
  if (!hb) { const k = HB.slots.findIndex((s) => s && s.k === 'weapon' && s.id === ADV.S.eq); HB.i = k >= 0 ? k : 0; }
}
function hbSelect(i, quiet) {
  if (AIM.on && i !== HB.i) aimOff();
  { const c = HB.slots[i]; if (!quiet && i === HB.i && c && c.k === 'school') {   // v23: the element slot again: the next element she knows
    const els = schoolsKnown(); if (els.length > 1) { c.id = els[(els.indexOf(c.id) + 1) % els.length]; toast(`${ic('r_' + SCHOOL_RUNE[c.id], 26)} ${SCHOOL_NAME[c.id]}`, TOUCH ? 'докосни слота пак за следващата магия' : 'натисни цифрата пак за следващата магия'); save(); } } }
  HB.i = i; const s = HB.slots[i], S = ADV.S;
  if (!s || s.k === 'hand') S.eq = null; else if (s.k === 'weapon') S.eq = s.id;   // a spell or element slot leaves what she holds alone, so the staff keeps helping
  SK.renderBtns(true);
  HB.eq = S.eq; renderHotbar(); if (!quiet) SFX.play('ui');
}
function hbRemove(i) {
  const s = HB.slots[i]; if (!s || s.k !== 'spell') return;
  if (AIM.on && AIM.slot === i) aimOff();
  HB.slots[i] = null; renderHotbar(); SFX.play('remove'); toast(`${spellIcons(s.runes)} махната`, 'магията вече не е в лентата'); save();
}
function hbTick() {   // weapons bought, taken or put away elsewhere show up in the bar
  const S = ADV.S, sig = S.owned.join() + '|' + schoolsKnown().join();   // v23: a new element brings the element slot
  if (sig !== HB.own) { HB.own = sig; hbSync(); renderHotbar(); }
  if (S.eq !== HB.eq) {
    HB.eq = S.eq; const k = HB.slots.findIndex((s) => s && (S.eq ? s.k === 'weapon' && s.id === S.eq : s.k === 'hand')), c = HB.slots[HB.i];
    if (k >= 0 && (S.eq || (c && c.k === 'weapon'))) { if (AIM.on) aimOff(); HB.i = k; }
    renderHotbar();
  }
}
function renderHotbar() {
  const el = $('hotbar'); if (!el) return;
  el.innerHTML = HB.slots.map((s, i) => {
    const pic = !s ? '' : s.k === 'hand' ? ic('hand', 24) : s.k === 'weapon' ? ic('w_' + s.id, 24) : s.k === 'school' ? ic('r_' + SCHOOL_RUNE[s.id], 24) : s.runes.map((r) => ic('r_' + r, s.runes.length > 1 ? 15 : 24)).join('');
    const nm = !s ? 'празно' : s.k === 'hand' ? 'ръце' : s.k === 'weapon' ? (ADV.WEAP[s.id]?.name || '') : s.k === 'school' ? SCHOOL_NAME[s.id] : s.runes.map((r) => RUNES[r].name).join(' + ');
    const col = s && s.k === 'spell' ? ` style="--c:#${runeColor(s.runes).getHexString()}"` : '';
    return `<button class="hs${i === HB.i ? ' sel' : ''}${s ? ' ' + s.k : ''}${s && s.k === 'spell' && s.runes.length > 1 ? ' two' : ''}" data-i="${i}" title="${nm}"${col}><span>${pic}</span><i>${i + 1}</i></button>`;
  }).join('');
  const b = document.querySelector('.tb.wp'), s = HB.slots[HB.i];   // the touch button does what the selected slot does
  if (b) b.innerHTML = s && s.k === 'spell' ? `<span>${s.runes.map((r) => ic('r_' + r, 16)).join('')}</span>Хвърли` : s && s.k === 'weapon' ? `${ic('w_' + s.id, 18)}Удар` : s && s.k === 'school' ? `${ic('r_' + SCHOOL_RUNE[s.id], 18)}Удар` : 'Удар';
}
function saveSpell(pw) {   // the drawn or picked runes become a spell in the bar; the same pair never takes two slots
  if (!sel.length) return -1;
  const runes = [...sel], key = spellKey(runes); sel = []; DR.fresh = true; DR.powers = {};
  let i = HB.slots.findIndex((s) => s && s.k === 'spell' && spellKey(s.runes) === key);
  if (i >= 0) { if (pw) HB.slots[i].power = pw; }
  else {
    const c = HB.slots[HB.i]; i = !c ? HB.i : HB.slots.indexOf(null);   // a free slot first: a new spell never quietly replaces another
    if (i < 0) i = c.k === 'spell' ? HB.i : HB.slots.map((s) => s && s.k).lastIndexOf('spell');
    if (i < 0) return -1;
    HB.slots[i] = { k: 'spell', runes, power: pw || 1 };
  }
  hbSelect(i, true); save();
  toast(`${spellIcons(runes)} в слот ${i + 1}`, SELF.has(key) ? (TOUCH ? 'натисни бутона: действа веднага' : 'ляв бутон: действа веднага') : (TOUCH ? 'задръж бутона, прицели се, пусни' : 'задръж ляв бутон, прицели се, пусни'));
  return i;
}
function aimOff() {
  if (!AIM.on) return; AIM.on = false; aimRet.visible = arcPts.visible = false; document.body.classList.remove('aiming');
  if (TOUCH && CAM.mode !== 'first') ptr.ok = false;   // the centre pick was only for this aim; build taps must not inherit it
}
function primary(down) {   // the main action of the selected slot: a blow, or hold to aim a spell and let go to throw it
  const s = hbSpell();
  if (!down) { if (AIM.on) { const ok = s && AIM.slot === HB.i; pickAim(); const t = reticleTarget(); aimOff(); if (ok) startCast(t); } return; }
  if (P.state !== 'play' || BM.on || panelOpen()) return;
  if (!s) { if (!SK.basic()) ADV.attack(); return; }
  if (P.swim) return;
  if (SELF.has(spellKey(s.runes))) { startCast(); return; }
  AIM.on = true; AIM.slot = HB.i; document.body.classList.add('aiming'); pickAim();
}
const proj = { m: null, on: false, p: new V3(), v: new V3(), runes: [], t: 0 };
{
  proj.m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  proj.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); proj.glow.scale.setScalar(1.6); proj.m.add(proj.glow);
  proj.light = new THREE.PointLight(0xffffff, 0, 9, 1.5); scene.add(proj.light);
  const hg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); hg.visible = false; scene.add(hg); proj.hand = hg;
  proj.m.visible = false; scene.add(proj.m);
}
function runeColor(r) { const c = new THREE.Color(RUNES[r[0]].col); if (r[1]) c.lerp(new THREE.Color(RUNES[r[1]].col), 0.5); return c; }
function startCast(target, sp = hbSpell()) {   // throws the spell saved in the selected hotbar slot
  if (!sp || P.cd > 0 || P.act) return;
  const runes = [...sp.runes], pw = sp.power || 1;
  const k = spellKey(runes); P.castR = runes;
  // spells that act on her own body need no throw
  if (k === 'wind' || k === 'water+wind' || k === 'lightning+wind' || k === 'space+wind') SYS.onCast();
  if (k === 'lightning+wind') { DEMO.casts++; MG.haste = 8; magicCircle(P.pos, RUNES.lightning.col, 2.4, 1); const ft = P.pos.clone().setY(P.pos.y + 0.2); for (let j = 0; j < 3; j++) bolt(ft.clone().add(new V3((Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3)), ft, 0xffe53b, 0.3, 0.12, { fork: 0, delay: j * 0.05 });
    shockRing(P.pos, 0xffe53b, 3.5, 0.5); SFX.play('thunder'); SFX.play('wind'); ADV.blast(P.pos, 3, 1.2, { stun: 0.5 }); discover('stormrun'); toast('Буреносен бяг', 'тичаш като вятъра за малко'); P.cd = 2; return; }
  if (k === 'space+wind') { DEMO.casts++; starScythe(); discover('starscythe'); P.cd = 1.6; return; }
  if (k === 'wind') { magicCircle(P.pos, RUNES.wind.col, 2.2, 0.9); startAct('Jump_Start', 0.25, { end: () => { P.vel.copy(fwdOf(P.yaw).multiplyScalar(9)); P.vel.y = 9.5; P.air = true; tornado(P.pos, 0xe8f6ff, 2.6, 0.9, () => P.pos.clone().add(new V3(0, -0.6, 0))); shockRing(P.pos, 0xffffff, 3.5, 0.6); burst(P.pos.clone().add(new V3(0, 0.3, 0)), 0xffffff, 18, { up: 1, speed: 5, life: 0.6, g: 0, add: true }); SFX.play('wind'); discover('windjump'); } }); P.cd = 1; return; }
  if (k === 'water+wind') { P.bubble = 7; P.vel.y = 2.2; magicCircle(P.pos, 0x9fe6ff, 2.4, 1.2); burst(P.pos.clone().add(new V3(0, 1, 0)), [0x9fe6ff, 0xffffff], 20, { up: 1, speed: 3, life: 0.9, g: -1, add: true }); SFX.play('bubble'); discover('bubble'); toast('Летящ мехур', 'плувай във въздуха'); P.cd = 2; return; }
  const foe = ADV.aimFoe(18, target || (ptrValid() ? ptr.p : null));
  let tgt = foe ? ADV.foeAim(foe) : target ? target.clone() : reticleTarget();
  const dd = Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z); if (dd > 18) { tgt.x = P.pos.x + (tgt.x - P.pos.x) * 18 / dd; tgt.z = P.pos.z + (tgt.z - P.pos.z) * 18 / dd; tgt.y = groundY(tgt.x, tgt.z); }
  const cc = runeColor(runes).getHex();
  magicCircle(P.pos, cc, 1.8, 1.1); SFX.play('charge'); P.charge = 0.42;
  startAct('Spell_Simple_Shoot', 0.8, { at: 0.5, speed: 0.75, face: dd > 0.5 ? faceTo(tgt.x, tgt.z) : undefined, mob: true, hit: () => {
    SFX.play('throw'); P.charge = 0;
    if (proj.on) { proj.on = false; resolveSpell(proj.runes, proj.p.clone(), proj.power); }
    proj.on = true; proj.foe = foe; proj.runes = runes; SYS.onCast(); proj.t = 0; proj.power = pw * ADV.spellPower();
    proj.p.copy(P.pos).add(new V3(0, 1.6, 0)).addScaledVector(fwdOf(P.yaw), 0.4);
    const d = tgt.clone().sub(proj.p), T = clamp(d.length() / 13, 0.35, 1.1);
    proj.v.set(d.x / T, d.y / T + 0.5 * 12 * T, d.z / T);
    proj.m.material.color.copy(runeColor(runes)); proj.glow.material.color.copy(runeColor(runes)); proj.light.color.copy(runeColor(runes)); proj.light.intensity = 6; proj.m.visible = true;
  } });
  P.cd = 1.1;
}
function aimPoint() {   // the nearest thing in front of her worth hitting, else the ground 8 m ahead
  const fw = fwdOf(P.yaw); let best = null, bs = 1e9;
  for (const n of near(P.pos.x, P.pos.z, 11)) {
    if (n.type === 'flower' || n.type === 'ground' || n.type === 'runestone' || n.dead && n.type !== 'tree') continue;
    const d = new V3(n.x - P.pos.x, 0, n.z - P.pos.z), L = d.length(); if (L < 1.2) continue;
    const a = Math.acos(clamp(d.dot(fw) / L, -1, 1)); if (a > 0.45) continue;
    const s = L + a * 8; if (s < bs) { bs = s; best = new V3(n.x, n.y + (n.type === 'tree' && !n.dead ? 1.2 : 0.3), n.z); }
  }
  for (const p of pieces) if (p.type === 'bed' || p.type === 'fire') {
    const d = new V3(p.x - P.pos.x, 0, p.z - P.pos.z), L = d.length(); if (L < 1.2 || L > 11) continue;
    const a = Math.acos(clamp(d.dot(fw) / L, -1, 1)); if (a > 0.45) continue;
    const s = L + a * 8 - 2; if (s < bs) { bs = s; best = new V3(p.x, p.base + 0.3, p.z); }
  }
  if (best) return best;
  const q = P.pos.clone().addScaledVector(fw, 8); q.y = Math.max(terrainH(q.x, q.z), WATER); return q;
}
function updateProj(dt) {
  if (!proj.on) return;
  proj.t += dt;
  const pf = proj.foe && !proj.foe.gone ? proj.foe : null;
  if (pf) {   // steer onto the shadow it was thrown at
    const want = ADV.foeAim(pf).sub(proj.p), L = want.length();
    if (L < 0.7 + (pf.dummy ? 0.5 : 0.3 * pf.sc)) { proj.on = false; proj.m.visible = false; proj.light.intensity = 0; resolveSpell(proj.runes, proj.p.clone(), proj.power); return; }
    want.multiplyScalar(Math.max(15, proj.v.length()) / L); proj.v.lerp(want, Math.min(1, (proj.t > 0.2 ? 7 : 2.5) * dt));
  } else proj.v.y -= 12 * dt;
  proj.p.addScaledVector(proj.v, dt); proj.m.position.copy(proj.p); proj.light.position.copy(proj.p);
  proj.m.scale.setScalar(1 + Math.sin(proj.t * 30) * 0.15);
  const pc = proj.m.material.color.getHex();
  burst(proj.p, [pc, 0xffffff], 2, { up: 0, speed: 0.7, life: 0.45, g: 0, add: true, size: 1.3 });
  const g = Math.max(groundAt(proj.p.x, proj.p.z, proj.p.y + 1), WATER);
  const hitTree = near(proj.p.x, proj.p.z, 0.6, (n) => n.type === 'tree' && !n.dead && proj.p.y < n.y + 4).length;
  if (proj.p.y <= g + 0.05 || hitTree || proj.t > 3) { proj.on = false; proj.m.visible = false; proj.light.intensity = 0; resolveSpell(proj.runes, proj.p.clone(), proj.power); }
}
const nearest = (list, p) => list.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
function resolveSpell(runes, p, power = 1) {
  DEMO.casts++;
  ADV.spellHit(runes, p, power);
  impactFX(runes, p, power);
  // a pair with no recipe of its own: both runes do their own thing at the same spot
  if (worldSpell(spellKey(runes), p, power) === false && runes.length > 1) { for (const e of runes) worldSpell(e, p, power * 0.8); discover('mix'); }
}
function worldSpell(k, p, power) {
  const tree = nearest(near(p.x, p.z, 1.8, (n) => n.type === 'tree' && !n.dead && !n.fall), p);
  const stump = nearest(near(p.x, p.z, 1.8, (n) => n.type === 'tree' && n.dead && !n.removed), p);
  const bed = nearest(pieces.filter((q) => q.type === 'bed' && Math.hypot(q.x - p.x, q.z - p.z) < 1.8), p);
  const fire = nearest(pieces.filter((q) => (q.type === 'fire' || q.type === 'hearth') && Math.hypot(q.x - p.x, q.z - p.z) < 1.8), p);
  const wet = terrainH(p.x, p.z) < WATER - 0.1, sandy = !wet && terrainH(p.x, p.z) < 1.3;
  if (k === 'fire') {
    if (fire && !fire.lit) { lightFire(fire, true); discover('campfire'); }
    else if (tree) { burnTree(tree); discover('burn'); }
    else { burst(p, [0xff6a2a, 0xffc04a], 16, { up: 2.5, speed: 1.2, life: 0.9, g: -1, add: true }); discover('fire'); }
  } else if (k === 'water') {
    if (bed && bed.crop && bed.crop.stage < 3) { bed.crop.watered = true; setCrop(bed); burst(p, 0x6fd8ff, 14, { up: 2, life: 0.6 }); discover('water_crop'); }
    else if (fire && fire.lit) { lightFire(fire, false); burst(p, 0xe8eef2, 16, { up: 2, speed: 1, life: 1.4, g: -1.5, grow: 3 }); }
    else { burst(p, 0x6fd8ff, 18, { up: 3, life: 0.7 }); discover('splash'); }
  } else if (k === 'growth') {
    if (bed && bed.crop && bed.crop.stage < 3) { bed.crop.stage++; bed.crop.t = 0; setCrop(bed); discover('grow_crop'); }
    else if (stump) { regrowTree(stump, true); discover('regrow'); }
    else if (!wet) { for (let j = 0; j < 7; j++) { const a = j * 0.9, r = 0.6 + rnd() * 1.4; reviveFlower(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); } discover('bloom'); }
  } else if (k === 'earth') {
    if (wet) { const ci = Math.round(p.x / CELL), cj = Math.round(p.z / CELL); if (!pieces.some((q) => q.i === ci && q.j === cj && LAYER[q.type] === 'ground') && !siteBlocks(ci * CELL, cj * CELL, false)) { const s = makePiece('path', ci, cj, 0, true); s.g.position.y = WATER - 0.02; s.top = WATER + 0.03; s.stone = true; } discover('stepstone'); }
    else { const r = addRock(p.x, p.z, 0.7); if (r) { r.grow = 0.01; growing.push(r); } discover('rock'); }
  } else if (k === 'fire+water') { mistT = 25; discover('mist'); toast('Утринна мъгла', 'спуска се над долината'); }
  else if (k === 'growth+water') { rains.push({ x: p.x, z: p.z, t: 8 }); discover('rain'); }
  else if (k === 'earth+growth') { if (!wet) { const t = addTree(p.x, p.z, { grow: 0.02, s: 0.9 }); if (t) growing.push(t); discover('sapling'); } }
  else if (k === 'fire+wind') {
    let n = 0; for (const t of near(p.x, p.z, 5 * power, (q) => q.type === 'tree' && !q.dead && !q.fall)) { fell(t, Math.atan2(t.x - p.x, t.z - p.z)); give('wood', 3); n++; }
    tornado(p, 0xff7a2a, 6, 2.2); tornado(p, 0xffd27a, 4, 1.8);
    for (let j = 0; j < 4; j++) burst(p.clone().add(new V3(0, j * 0.8, 0)), [0xff6a2a, 0xffc04a, 0xffffff], 10, { up: 1, speed: 6, life: 0.8, g: -2, add: true });
    discover('firewhirl'); if (n) toast('Огнен вихър', `+${n * 3} 🪵`);
  } else if (k === 'earth+water') {
    if (!wet) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, 6.28, 0, 1.4).scale(1, 0.5, 1), toon(0xa0623e, { flatShading: true })); g.position.set(p.x, terrainH(p.x, p.z) - 0.05, p.z); g.castShadow = true; scene.add(g); addNode({ type: 'clay', x: p.x, z: p.z, y: g.position.y, g, r: 0.5 }); discover('clay'); }
  } else if (k === 'earth+wind') {
    burst(p, [0xe8d29a, 0xd4b878], 24, { up: 1, speed: 5, life: 1.2, g: 1 });
    const t = nearest(treasures.filter((q) => !q.open), p);
    if (t && Math.hypot(t.x - p.x, t.z - p.z) < 5) { t.g.visible = true; t.found = true; toast('Пясъкът откри сандък!', 'отвори го с ' + KB('десен бутон или F', 'Действие')); }
    else if (t) { const a = Math.atan2(t.x - p.x, t.z - p.z), d = Math.round(Math.hypot(t.x - p.x, t.z - p.z)); toast('Пясъкът сочи…', `${compass(a)}, на около ${d} м`); arrowTo(p, a); }
    discover('sandstorm');
  } else if (k === 'earth+fire') {
    if (sandy) { give('glass', 2); burst(p, 0xaee8ff, 14, { up: 2, life: 0.8, add: true }); toast('Стъкло!', '+2 🔷'); discover('glass'); }
    else burst(p, [0xff6a2a, 0x7a4a3a], 14, { up: 1.5, life: 0.8 });
  } else if (k === 'fire+growth') {
    if (!wet) { const g = new THREE.Group(); g.position.set(p.x, terrainH(p.x, p.z), p.z); scene.add(g); box(0.05, 0.6, 0.05, 0, 0.3, 0, toon(0x4a9a3c), g);
      const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshToonMaterial({ color: 0xff8a3a, emissive: 0xff7a2a, emissiveIntensity: 1, gradientMap: grad })); h.position.y = 0.7; g.add(h); glowers.push(h); discover('fireflower'); }
  } else if (k === 'growth+wind') {
    give('seeds', 3); for (let j = 0; j < 10; j++) reviveFlower(p.x + (rnd() - 0.5) * 6, p.z + (rnd() - 0.5) * 6);
    burst(p, [0xffffff, 0xfff3b0], 20, { up: 2, speed: 4, life: 1.5, g: 0.5 }); toast('Вятър със семена', '+3 🌱'); discover('seedwind');
  } else return newSpell(k, p, power, { tree, stump, bed, fire, wet, sandy });
}
// ---------------- more runes: lightning, light, space, ice, shadow, time ----------------
// A spell may leave something behind for a while (a ward, a wisp, a hot spring, a storm, star doors). Those live in ZONES.
const BASE_RUNES = ['fire', 'water', 'growth', 'earth', 'wind'];
const wantStone = (n) => n.type === 'runestone' && !learned.has(n.rune) && (!RUNES[n.rune].far || BASE_RUNES.every((r) => learned.has(r)));   // the five near stones first, the far ones after
const ZONES = [], MG = { heal: 0, haste: 0, skip: null, starDay: 0 };
const ZCAP = { wisp: 3, floe: 26 };
function disposeFx(g) { g.traverse((o) => { if (o.geometry?.userData.temp) o.geometry.dispose(); if (o.material?.userData.temp) { if (o.material.map?.userData.temp) o.material.map.dispose(); if (o.material.alphaMap?.userData.temp) o.material.alphaMap.dispose(); o.material.dispose(); } }); }
function endZone(z, quiet) {
  const i = ZONES.indexOf(z); if (i < 0) return; ZONES.splice(i, 1);
  if (z.kind === 'floe') { const k = FLOES.indexOf(z); if (k >= 0) FLOES.splice(k, 1); }
  if (!quiet && z.kind === 'ward') { shockRing(z, 0xfff2b8, z.r * 1.5, 0.5); burst(new V3(z.x, z.y + 1, z.z), [0xfff2b8, 0xffffff], 14, { up: 1.5, speed: 5, life: 0.6, g: 4, add: true }); }
  if (z.g) { scene.remove(z.g); disposeFx(z.g); }
}
function zone(kind, p, r, t, g, o = {}) {
  const z = { kind, x: p.x, z: p.z, y: o.y ?? groundY(p.x, p.z), r, t, t0: t, g, ...o };
  if (g) { g.position.set(z.x, z.y, z.z); scene.add(g); }
  ZONES.push(z); const same = ZONES.filter((q) => q.kind === kind); while (same.length > (ZCAP[kind] ?? 1)) endZone(same.shift(), true);
  return z;
}
const flatMesh = (mat, w, y = 0) => { const m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2)), mat); m.position.y = y; m.renderOrder = 3; return m; };
const tempMat = (m) => { m.userData.temp = true; return m; };
function healHeart(n = 1) {   // every heal shares one short timer, so stacked spells cannot make her untouchable
  const S = ADV.S; if (S.hp >= S.max || MG.heal > 0) return false;
  S.hp = Math.min(S.max, S.hp + n); MG.heal = 1.5; ADV.renderHearts();
  burst(P.pos.clone().add(new V3(0, 1.4, 0)), [0xff8fb0, 0xffffff, 0xfff2b8], 9, { up: 1.6, speed: 1, life: 0.9, g: -1, add: true }); SFX.play('pick'); return true;
}
function pushFoes(c, r, force) { for (const e of ADV.foes) { if (e.gone || e.dummy) continue; const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); if (d < r) e.kb.set(dx / (d || 1) * force, 0, dz / (d || 1) * force); } }
function revive(n) {   // a spent thing is back at once
  n.respawn = 0;
  if (n.type === 'tree') regrowTree(n, true);
  else { n.dead = false; n.hp = 3; if (n.type === 'rock') { n.grow = 0.02; growing.push(n); setRock(n); } if (n.type === 'bush') setBush(n); if (n.type === 'ground') setGround(n); if (n.type === 'flower') { n.grow = 0.02; growing.push(n); setFlower(n); } }
  pillar(n, 0xffd0e6, 2.6, 0.4, 0.7);
}
function gatherNode(n) {   // pick it without walking there; returns what it gave
  if (n.type === 'bush') { n.dead = true; n.respawn = 70; setBush(n); give('berries', 3); return ['berries', 3]; }
  if (n.type === 'flower') { n.dead = true; n.respawn = 60; setFlower(n); give('flowers', 1); give('fiber', 1); return ['flowers', 1]; }
  if (n.type === 'clay') { n.dead = true; scene.remove(n.g); unindex(n); give('clay', 3); return ['clay', 3]; }
  if (n.type === 'ground') { n.dead = true; n.respawn = 220; setGround(n); give(n.kind, 1); return [n.kind, 1]; }
  return null;
}
function reap(q, replant) {
  if (q.crop.kind === 'wheat') { WHEAT.reapBed(q, replant); return 0; }   // v24: a wheat bed gives wheat, not pumpkins
  const n = q.crop.gold ? 2 : 1; q.crop = null; give('pumpkin', n); give('seeds', 1); stats.harvest++;
  if (replant && inv.seeds > 0) { give('seeds', -1); q.crop = { stage: 0, t: 0, watered: true }; }
  setCrop(q); return n;
}
function splitRock(n) {
  n.dead = true; n.respawn = 150; setRock(n); SFX.play('crumble', n);
  const ore = 1 + (Math.hypot(n.x, n.z) > 45 ? 1 : 0); give('stone', 2); give('ore', ore); toast(`+2 🪨 +${ore} 🔶`, 'мълнията разцепи камъка');
  burst(new V3(n.x, n.y + 0.5, n.z), [0xb8bcc8, 0x8f96a6, 0xffe53b], 14, { up: 3, speed: 4, life: 0.7 });
}
function wisp(at) {   // a little lantern of light that shadows do not like
  const g = new THREE.Group(), s = sprite(glowTex, 0xfff2b8); s.scale.setScalar(1.8); s.position.y = 1.6;
  const core = new THREE.Mesh(tmpGeo(new THREE.IcosahedronGeometry(0.16, 1)), tempMat(new THREE.MeshBasicMaterial({ color: 0xfffbe6 }))); core.position.y = 1.6;
  g.add(s, core, flatMesh(addMat(0xfff2b8, glowTex, { opacity: 0.2 }), 11, 0.08));
  return zone('wisp', at, 6, 90, g);
}
function riftDisc(r) {
  const g = new THREE.Group(); g.add(flatMesh(inkMat(0x06071c, holeTex), 2, 0.07), flatMesh(addMat(0xcfe8ff, starsTex), 1.8, 0.08), flatMesh(addMat(0x7b7dff, inkRingTex), 2.3, 0.09));
  g.scale.set(r, 1, r); return g;
}
function starDoors(at) {   // two doors: step into one, come out of the other
  const dir = new V3(at.x - P.pos.x, 0, at.z - P.pos.z).normalize(), a = new V3(P.pos.x + dir.x * 1.9, 0, P.pos.z + dir.z * 1.9); a.y = groundY(a.x, a.z);
  const g = new THREE.Group(), d1 = riftDisc(0.95), d2 = riftDisc(0.95); d2.position.set(at.x - a.x, groundY(at.x, at.z) - a.y, at.z - a.z); g.add(d1, d2);
  shockRing(a, 0x7b7dff, 2, 0.4); glint(a.clone().setY(a.y + 1), 0xcfe8ff, 2, 0.5);
  return zone('doors', a, 1, 14, g, { b: new V3(at.x, groundY(at.x, at.z), at.z), cd: 0.5, d1, d2 });
}
const FLOEG = new THREE.CylinderGeometry(1.2, 1.05, 0.16, 7).translate(0, -0.02, 0);
const FLOEM = new THREE.MeshToonMaterial({ color: 0xd8fbff, emissive: 0x4aa8d8, emissiveIntensity: 0.25, gradientMap: grad, transparent: true, opacity: 0.92 });
function floe(x, z, t, delay = 0) {
  if (terrainH(x, z) > WATER - 0.05) return null;
  const m = new THREE.Mesh(FLOEG, FLOEM); m.rotation.y = Math.random() * 6; m.scale.set(0.01, 1, 0.01); m.receiveShadow = true;
  const f = zone('floe', { x, z }, 1.15, t + delay, m, { y: WATER + 0.02, top: WATER + 0.08, delay }); FLOES.push(f); return f;
}
function floes(at, n) { let k = 0; if (floe(at.x, at.z, 45)) k++; for (let i = 0; i < n - 1; i++) { const a = i / (n - 1) * 6.2832; if (floe(at.x + Math.cos(a) * 2.05, at.z + Math.sin(a) * 2.05, 45, 0.04 * (i + 1))) k++; } return k; }
function iceBridge(at) {
  const d = new V3(at.x - P.pos.x, 0, at.z - P.pos.z), L = Math.min(18, d.length()), n = Math.ceil(L / 1.7); d.normalize(); let k = 0;
  for (let i = 1; i <= n; i++) if (floe(P.pos.x + d.x * i * 1.7, P.pos.z + d.z * i * 1.7, 60, i * 0.04)) k++;
  return k;
}
function ward(at, power) {   // a dome of light: shadows cannot come in, and nothing can hurt her inside
  const g = new THREE.Group(), tex = texCopy(hexTex, 6, 2);
  const soft = new THREE.Mesh(DOMEG, tempMat(new THREE.MeshBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })));
  const hex = new THREE.Mesh(DOMEG, addMat(0xfff2b8, tex, { opacity: 0.25 })); hex.scale.setScalar(1.005);
  const ring = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(0.96, 1.03, 48).rotateX(-Math.PI / 2)), addMat(0xffffff)); ring.position.y = 0.07;
  g.add(soft, hex, ring); g.scale.setScalar(0.01);
  magicCircle(at, 0xfff2b8, 4.6 * power * 1.05, 2.4);
  return zone('ward', at, 4.6 * power, 20, g, { hex, tex, flash: 1, heal: 0 });
}
function wardBlocks(from) {   // called when something tries to hurt her
  const z = ZONES.find((q) => q.kind === 'ward' && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < q.r); if (!z) return false;
  z.flash = 1; const d = new V3(from.x - z.x, 0, from.z - z.z).normalize(), hp = new V3(z.x + d.x * z.r, z.y + 1, z.z + d.z * z.r);
  rays(hp, 0xffffff, 3, 0.18); burst(hp, [0xffb060, 0xffffff], 8, { speed: 3, life: 0.35, g: 6, add: true }); SFX.play('mine', hp); pushFoes(z, z.r + 1.5, 12); return true;
}
function rainbow(a, b) {
  const mid = new V3((a.x + b.x) / 2, 0, (a.z + b.z) / 2), R = clamp(Math.hypot(b.x - a.x, b.z - a.z) / 2, 5, 22), g = new THREE.Group();
  [0xff6b6b, 0xffb347, 0xfff27a, 0x7ee06a, 0x6fb8ff].forEach((c, i) => { const m = new THREE.Mesh(tmpGeo(new THREE.TorusGeometry(R + 0.9 - i * 0.36, 0.2, 5, 36, Math.PI)), tempMat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, fog: false }))); g.add(m); });
  g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  return zone('rainbow', mid, R, 34, g, { y: Math.min(groundY(a.x, a.z), groundY(b.x, b.z)) - 0.3 });
}
function hotSpring(at) {
  const g = new THREE.Group(), w = new THREE.Mesh(tmpGeo(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), tempMat(new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.78, depthWrite: false }))); w.position.y = 0.07; w.renderOrder = 3;
  const rim = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(0.95, 1.12, 24).rotateX(-Math.PI / 2)), tempMat(new THREE.MeshToonMaterial({ color: 0xb8a890, gradientMap: grad }))); rim.position.y = 0.06;
  g.add(w, rim, flatMesh(addMat(0xffb070, glowTex, { opacity: 0.35 }), 3, 0.09)); g.scale.set(2.3, 1, 2.3);
  return zone('spring', at, 2.3, 45, g, { heal: 0, heals: 0, rip: 0 });
}
function snowfall(at, power) {
  const g = new THREE.Group(), white = tempMat(new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: grad }));
  g.add(flatMesh(inkMat(0xffffff, holeTex, { opacity: 0 }), 2, 0.06)); g.children[0].scale.set(8 * power, 1, 8 * power);
  const man = new THREE.Group(); [[0.42, 0.36], [0.3, 0.94], [0.2, 1.36]].forEach(([r, y]) => { const b = new THREE.Mesh(tmpGeo(new THREE.IcosahedronGeometry(r, 1)), white); b.position.y = y; b.castShadow = true; man.add(b); });
  const nose = new THREE.Mesh(tmpGeo(new THREE.ConeGeometry(0.045, 0.2, 5).rotateX(Math.PI / 2)), tempMat(new THREE.MeshToonMaterial({ color: 0xff8a3a, gradientMap: grad }))); nose.position.set(0, 1.38, 0.26); man.add(nose);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(tmpGeo(new THREE.SphereGeometry(0.03, 6, 5)), tempMat(new THREE.MeshBasicMaterial({ color: 0x1a1a22 }))); e.position.set(s * 0.07, 1.44, 0.17); man.add(e); }
  man.scale.setScalar(0.01); man.rotation.y = Math.atan2(P.pos.x - at.x, P.pos.z - at.z); g.add(man);
  tornado(at, 0xffffff, 5, 1.4);
  return zone('snow', at, 8 * power, 70, g, { man });
}
function storm(at, power) { rains.push({ x: at.x, z: at.z, t: 9 }); return zone('storm', at, 8, 9, null, { next: 0.7, power }); }
function beacon(at) {
  const g = new THREE.Group(), tex = texCopy(godTex, 2, 1);
  g.add(new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(0.1, 0.16, 42, 8, 1, true).translate(0, 21, 0)), addMat(0xffffff)), new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(0.5, 0.8, 42, 12, 1, true).translate(0, 21, 0)), addMat(0xfff2b8, tex, { opacity: 0.5, fog: false })), flatMesh(addMat(0xfff2b8, glowTex, { opacity: 0.6 }), 5, 0.1));
  g.children[0].material.fog = false;
  return zone('beacon', at, 3, 300, g, { tex });
}
function shade(at) {
  const g = new THREE.Group(); g.add(flatMesh(inkMat(0x1a1030, holeTex, { opacity: 0 }), 2, 0.06)); g.children[0].scale.set(6, 1, 6);
  return zone('shade', at, 6, 40, g, { tick: 0 });
}
function aurora(at) {   // ribbons low over the horizon, far ahead of her, so they are inside the picture without tilting the camera
  const g = new THREE.Group(), ribs = [], d = new V3(at.x - P.pos.x, 0, at.z - P.pos.z); if (d.lengthSq() < 0.01) d.set(0, 0, -1); d.normalize();
  [0x8ff5ea, 0xa070ff, 0xfff2b8].forEach((c, k) => { const tex = texCopy(godTex, 9, 1), m = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(150, 9, 36, 1)), addMat(c, tex, { opacity: 0, fog: false })); m.position.set(d.x * (85 + k * 9), 10 + k * 3.2, d.z * (85 + k * 9)); m.rotation.y = Math.atan2(d.x, d.z); g.add(m); ribs.push({ m, tex, k, base: Float32Array.from(m.geometry.attributes.position.array) }); });
  g.add(flatMesh(addMat(0x8ff5ea, glowTex, { opacity: 0 }), 18, 0.09));
  return zone('aurora', at, 70, 45, g, { ribs, heal: 0 });
}
function rocket(from, h, col, delay) {
  const s = sprite(glowTex, col), a = from.clone(), b = from.clone().add(new V3((Math.random() - 0.5) * 3, h, (Math.random() - 0.5) * 3)); s.position.copy(a);
  addFx(s, 0.55, (o, u) => { o.position.lerpVectors(a, b, 1 - Math.pow(1 - u, 2)); o.scale.setScalar(0.9); if (Math.random() < 0.7) burst(o.position, [col, 0xffffff], 1, { up: -0.5, speed: 0.4, life: 0.4, g: 2, add: true, size: 0.7 });
    if (u >= 1 && !o.userData.done) { o.userData.done = 1; rays(b, 0xffffff, 7, 0.2); glint(b, col, 4, 0.6); flash(b, col, 12); burst(b, [col, 0xffffff, col], 22, { up: 0.5, speed: 9, life: 1.2, g: 3, add: true, size: 1.1, spread: 0.2 }); SFX.play('discover', b); SFX.play('throw', b); } }, delay);
}
const eclipseTex = canvasTex(128, 128, (x, S) => { x.translate(S / 2, S / 2); const g = x.createRadialGradient(0, 0, 44, 0, 0, 62); g.addColorStop(0, 'rgba(160,220,255,.9)'); g.addColorStop(1, 'rgba(120,140,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 62, 0, 6.2832); x.fill(); x.fillStyle = '#03040e'; x.beginPath(); x.arc(0, 0, 46, 0, 6.2832); x.fill(); x.strokeStyle = '#eaffff'; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, 47, 0, 6.2832); x.stroke(); });
function eclipse(at, power) {   // the slowest and biggest spell: a silent black sun, then the rings
  const c = at.clone().setY(at.y + 3.7), s = new THREE.Sprite(tempMat(new THREE.SpriteMaterial({ map: eclipseTex, transparent: true, depthWrite: false }))); s.position.copy(c);
  ADV.blast(at, 6.5 * power, 0, { root: 1.1 }); voidDisc(at, 6 * power, 1.1, 0x6fe6ff);
  addFx(s, 1.05, (o, u) => { const k = u < 0.2 ? u / 0.2 : u > 0.9 ? 1 - (u - 0.9) / 0.1 : 1; o.scale.setScalar(4.4 * k * (1 + 0.03 * Math.sin(u * 60))); });
  later(0.95, () => { rays(c, 0xffffff, 12, 0.22); flash(at, 0x9fd0ff, 40); shake(0.5, at); hitstop(0.08); [0x7b7dff, 0x6fe6ff, 0xffffff].forEach((col, i) => shockRing(at, col, 7.5 * power, 0.45, i * 0.04)); burst(c, [0xffffff, 0x6fe6ff, 0x7b7dff], 30, { up: 0, speed: 9, life: 0.7, g: 2, add: true }); SFX.play('thunder', at); ADV.blast(at, 6.5 * power, 3 * power, { stun: 1 }); });
}
function skipTo(target) { const left = ((target - W.t) % 1 + 1) % 1; if (left < 0.03 || left > 0.97) return false; MG.skip = { left, rate: left / 2.5 }; return true; }
function newSpell(k, p, power, c) {   // what the six far runes do to the world; false when this pair has no recipe of its own
  const at = new V3(p.x, groundY(p.x, p.z), p.z), inR = (q, r) => Math.hypot(q.x - p.x, q.z - p.z) < r, beds = (r) => pieces.filter((q) => q.type === 'bed' && q.crop && inR(q, r));
  const nearHer = (r) => inR(P.pos, r);
  switch (k) {
    case 'lightning': {
      const rock = nearest(near(p.x, p.z, 2, (n) => n.type === 'rock' && !n.dead && (n.grow ?? 1) > 0.9), p);
      if (rock) { splitRock(rock); discover('bolt_rock'); }
      else if (c.tree) { fell(c.tree, Math.atan2(c.tree.x - P.pos.x, c.tree.z - P.pos.z)); give('wood', 3); give('coal', 1); toast('+3 🪵 +1 ⚫', 'гръмнато дърво'); discover('bolt_tree'); }
      else if (c.fire && !c.fire.lit) { lightFire(c.fire, true); discover('campfire'); }
      else discover('bolt');
      return true; }
    case 'light': {
      const bs = beds(3.2).filter((q) => q.crop.stage < 3), chest = nearest(treasures.filter((t) => !t.open && !t.found && inR(t, 16)), p);
      if (bs.length) { for (const q of bs) { q.crop.sun = 60; glint(new V3(q.x, q.base + 0.9, q.z), 0xfff2b8, 1.6, 0.7, Math.random() * 0.3); } discover('sunbeam'); toast('Слънчев лъч', 'лехите растат двойно по-бързо за минута'); }
      else if (mistT > 0) { mistT = 0; discover('clearmist'); toast('Слънце през мъглата', 'мъглата се вдигна'); }
      else if (chest && inR(chest, 5)) { chest.g.visible = true; chest.found = true; glint(new V3(chest.x, chest.y + 1, chest.z), 0xffe9a0, 3, 0.9); discover('glint'); toast('Светлината откри сандък!', 'отвори го с ' + KB('десен бутон или F', 'Действие')); }
      else if (chest) { beam(chest, 0xffe9a0, 12, 0.45, 5); const a = Math.atan2(chest.x - p.x, chest.z - p.z); arrowTo(p, a); discover('glint'); toast('Нещо блести…', `${compass(a)}, на около ${Math.round(Math.hypot(chest.x - p.x, chest.z - p.z))} м`); }
      else { wisp(at); discover('wisp'); }
      if (nearHer(3.8 * power)) healHeart();
      return true; }
    case 'space': {
      const loot = near(p.x, p.z, 5, (n) => !n.dead && (n.type === 'flower' && (n.grow ?? 1) > 0.9 || n.type === 'bush' || n.type === 'clay' || n.type === 'ground')).slice(0, 8), ripe = beds(5).filter((q) => q.crop.stage >= 3);
      if (loot.length + ripe.length >= 2) {
        const got = {}; for (const n of loot) { const r = gatherNode(n); if (r) { got[r[0]] = (got[r[0]] || 0) + r[1]; burst(new V3(n.x, n.y + 0.5, n.z), [0x7b7dff, 0xffffff], 3, { up: 2.5, speed: 1, life: 0.6, g: 0, add: true }); } }
        for (const q of ripe) got.pumpkin = (got.pumpkin || 0) + reap(q);
        toast('Звезден джоб', Object.entries(got).map(([i, n]) => `+${n} ${ITEMS[i][0]}`).join(' ')); discover('pocket'); renderQuest(); save();
      } else if (!c.wet && !nearHer(4)) { starDoors(at); discover('rift'); toast('Звездна врата', 'стъпи в едната и излез от другата'); }
      else discover('space');
      return true; }
    case 'ice': {
      const bush = nearest(near(p.x, p.z, 2, (n) => n.type === 'bush' && !n.dead), p), bs = beds(3.2).filter((q) => q.crop.stage < 3);
      if (c.wet) { floes(at, 7); discover('iceplate'); toast('Ледена плоча', 'можеш да ходиш по нея, докато не се стопи'); }
      else if (c.tree && c.tree.burn > 0) { c.tree.burn = 0; discover('savetree'); toast('Спасено дърво', 'ледът угаси огъня'); }
      else if (c.fire && c.fire.lit) { lightFire(c.fire, false); discover('ice'); }
      else if (bs.length) { for (const q of bs) { q.crop.watered = true; q.crop.frost = 2; setCrop(q); } discover('frost'); toast('Скреж', 'топи се бавно: лехите остават полети по-дълго'); }
      else if (bush) { bush.dead = true; bush.respawn = 70; setBush(bush); give('berries', 5); toast('+5 🫐', 'замръзнали боровинки'); discover('frostberry'); }
      else discover('ice');
      return true; }
    case 'shadow': {
      const n = PETS.lull(p, 4.6 * power, 10);
      if (n) { discover('lullaby'); toast('Приспивна сянка', 'животинчето задряма: приближи се тихо'); }
      else if (W.night < 0.5 && !c.wet) { shade(at); discover('shade'); toast('Сенчесто кътче', 'животните идват да дремнат на сянка'); }
      else discover('shadow');
      return true; }
    case 'time': {
      const spent = near(p.x, p.z, 4.5, (n) => n.respawn > 0 && !n.removed && n.rew !== W.day && ['tree', 'rock', 'bush', 'flower'].includes(n.type)).slice(0, 4), grow = growing.filter((n) => inR(n, 4.5)), bs = beds(4.5).filter((q) => q.crop.stage < 3);
      if (spent.length) { for (const n of spent) { revive(n); n.rew = W.day; } discover('rewind'); toast('Времето се връща', `${spent.length} неща пак са тук`); }
      else if (grow.length) { for (const n of grow) n.grow = Math.max(n.grow ?? 1, 0.96); discover('grown'); toast('Пораснало за миг', ''); }
      else if (bs.length) { for (const q of bs) q.crop.fast = 30; discover('fastclock'); toast('Бърз часовник', 'лехите бързат половин минута'); }
      else discover('time');
      return true; }
    case 'lightning+water': storm(at, power); discover('storm'); toast('Гръмотевична буря', 'облакът полива и гърми'); return true;
    case 'fire+lightning': {
      const n = Math.min(3, Math.floor(inv.ore / 2)); boom(at, [0xffffff, 0xffd24a, 0xff7a2a], 0.8);
      if (n) { give('ore', -2 * n); give('ingot', n); toast(`+${n} 🔩`, 'походна ковачница: рудата се стопи без дърва'); } else toast('Походна ковачница', 'трябват ти поне 2 руда 🔶 в торбата');
      discover('fieldforge'); return true; }
    case 'earth+light': ward(at, power); discover('ward'); toast('Светъл купол', 'сенките не могат да влязат'); return true;
    case 'light+water': {
      const t = nearest(treasures.filter((q) => !q.open && !q.found && inR(q, 45)), p), d = new V3(at.x - P.pos.x, 0, at.z - P.pos.z).normalize(), b = t ? new V3(t.x, 0, t.z) : new V3(at.x - d.z * 6.5, 0, at.z + d.x * 6.5);   // no chest near: the arch stands across her view, so she sees all of it
      rainbow(t ? at : new V3(at.x + d.z * 6.5, 0, at.z - d.x * 6.5), b);
      if (t) { t.g.visible = true; t.found = true; toast('Дъгата свършва при сандък!', `${compass(Math.atan2(t.x - p.x, t.z - p.z))}, на около ${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} м`); }
      else { for (let j = 0; j < 6; j++) reviveFlower(b.x + (rnd() - 0.5) * 4, b.z + (rnd() - 0.5) * 4); toast('Дъга над долината', 'в края ѝ поникнаха цветя'); }
      healHeart(); discover('rainbow'); return true; }
    case 'growth+light': {
      const bs = beds(5);
      if (bs.length) { for (const q of bs) { if (q.crop.stage < 3) { q.crop.stage++; q.crop.t = 0; } q.crop.gold = true; setCrop(q); glint(new V3(q.x, q.base + 0.9, q.z), 0xffd24a, 1.8, 0.7, Math.random() * 0.4); } toast('Златна реколта', 'тези лехи ще дадат двойно'); }
      else if (!c.wet) { for (let j = 0; j < 8; j++) reviveFlower(p.x + Math.cos(j * 0.785) * 2.2, p.z + Math.sin(j * 0.785) * 2.2); give('seeds', 2); toast('Златна поляна', '+2 🌱'); }
      if (nearHer(4.6)) healHeart(); discover('goldcrop'); return true; }
    case 'ice+water': { const n = iceBridge(at); if (!n) floes(at, 5); discover('icebridge'); toast('Леден мост', n ? 'върви по леда, преди да се стопи' : 'хвърли го над вода'); return true; }
    case 'ice+wind': snowfall(at, power); discover('snow'); toast('Снежна вихрушка', 'вали сняг… и някой се появи'); return true;
    case 'fire+ice': if (c.wet) return false; hotSpring(at); discover('hotspring'); toast('Топъл извор', 'влез да си починеш'); return true;
    case 'earth+space': {
      if (c.wet) return false;
      starfall(at, 0xcfe8ff, 0.55, () => { boom(at, [0xffffff, 0x9fd0ff, 0x7b7dff], 1.1); hitstop(0.07); ADV.blast(at, 4.4 * power, 2.6 * power, { stun: 1.5 }); const r = addRock(at.x, at.z, 0.8); if (r) { r.grow = 0.01; growing.push(r); }
        if (MG.starDay !== W.day) { MG.starDay = W.day; give('shard', 1); toast('Звезден камък', '+1 🔮 падна от небето'); } });
      P.cd = Math.max(P.cd, 2.4); discover('meteor'); return true; }
    case 'fire+space': {
      const cols = [...learned].map((r) => RUNES[r].col); for (let j = 0; j < 4; j++) rocket(at.clone().setY(at.y + 0.5), 11 + j * 1.5, cols[(j * 3) % cols.length], j * 0.28);
      if (MG.fwDay !== W.day) { MG.fwDay = W.day; healHeart(); } discover('fireworks'); toast('Заря!', 'цялата долина гледа нагоре'); return true; }
    case 'light+space': eclipse(at, power); P.cd = Math.max(P.cd, 3.2); discover('eclipse'); return true;
    case 'light+lightning': beacon(at); discover('beacon'); toast('Маяк', 'стълб от светлина, който се вижда отдалеч'); return true;
    case 'growth+time': {
      let n = 0; for (const q of beds(5)) if (q.crop.stage < 3) { q.crop.stage = 3; q.crop.t = 0; setCrop(q); n++; }
      for (const g of growing) if (inR(g, 6)) { g.grow = Math.max(g.grow ?? 1, 0.96); n++; }
      for (const s of near(p.x, p.z, 6, (s) => s.respawn > 0 && !s.removed && s.rew !== W.day && ['tree', 'rock', 'bush', 'flower'].includes(s.type)).slice(0, 6)) { revive(s); s.rew = W.day; n++; }
      discover('seasons'); toast('Сезоните минават', n ? 'всичко зелено наоколо порасна' : 'тук няма какво да расте'); return true; }
    case 'light+time': if (skipTo(0.275)) toast('Изгрев', 'нощта си отива'); else toast('Изгрев', 'вече е утро'); healHeart(); discover('dawn'); return true;
    case 'shadow+time': if (skipTo(0.8)) toast('Здрач', 'светулките излизат'); else toast('Здрач', 'вече е нощ'); discover('dusk'); return true;
    case 'shadow+space': { voidDisc(at, 4.4 * power, 1.6, 0xa070ff); const n = ADV.blast(at, 4.6 * power, 2 * power, { swallow: true, root: 3, pull: true }); discover('void'); if (n) toast('Празнота', 'малките сенки потънаха в нея'); return true; }
    case 'space+time': { clockDisc(P.pos, 0xff7fbf, 7, 4, 0); ADV.blast(P.pos, 16, 0, { stun: 4 }); PETS.lull(P.pos, 16, 4); P.cd = Math.max(P.cd, 5); discover('timestop'); toast('Спрян миг', 'за четири секунди всичко стои'); return true; }
    case 'growth+space': {
      let n = 0, w = 0; for (const q of beds(8)) { if (q.crop.stage >= 3) n += reap(q, true); else if (!q.crop.watered) { q.crop.watered = true; setCrop(q); w++; } }
      discover('starharvest'); toast('Звездна жътва', n ? `+${n} 🎃 и лехите са засети пак` : w ? 'лехите са полети' : 'няма зрели лехи наоколо'); if (n) { renderQuest(); save(); } return true; }
    case 'earth+lightning': {
      const rs = near(p.x, p.z, 9, (n) => n.type === 'rock' && !n.dead && n.mag !== W.day).slice(0, 5); const top = at.clone().setY(at.y + 2.2);
      rs.forEach((n, i) => { n.mag = W.day; bolt(new V3(n.x, n.y + 0.4, n.z), top, 0xffe53b, 0.3, 0.1, { fork: 0, delay: i * 0.07 }); }); if (rs.length) give('ore', rs.length);
      discover('magnet'); toast('Магнитен камък', rs.length ? `+${rs.length} 🔶 излезе от камъните` : 'наоколо няма камъни с руда за днес'); return true; }
    case 'ice+light': aurora(at); discover('aurora'); toast('Северно сияние', 'сърцата ти се пълнят, докато свети'); return true;
    case 'light+wind': {
      const st = nearestNode((n) => n.type === 'runestone' && !learned.has(n.rune), 2000), ch = nearest(treasures.filter((q) => !q.open), p), t = st || ch;
      if (t) { const a = Math.atan2(t.x - p.x, t.z - p.z); arrowTo(p, a); for (let j = 0; j < 14; j++) burst(new V3(p.x + Math.sin(a) * j * 1.2, groundY(p.x, p.z) + 1 + Math.sin(j) * 0.4, p.z + Math.cos(a) * j * 1.2), [0xfff2b8, 0xc8ff8a], 2, { up: 0.3, speed: 0.6, life: 1.2 + j * 0.12, g: -0.2, add: true });
        toast('Светулките сочат…', `${st ? 'светещ камък' : 'сандък'}: ${compass(a)}, на около ${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} м`); }
      else toast('Светулките танцуват', 'вече намери всичко в долината');
      discover('fireflypath'); return true; }
  }
  return false;
}
let SIMX = 0;   // seconds of world time a sleep or a dawn spell skipped this frame: beds and stumps catch up
function updateMagic(dt) {
  MG.heal -= dt; SIMX = 0;
  if (MG.haste > 0) { MG.haste -= dt; if (Math.random() < dt * 16 && Math.hypot(P.vel.x, P.vel.z) > 2) burst(P.pos.clone().setY(P.pos.y + 0.3), [0xffe53b, 0xffffff], 1, { up: 0.6, speed: 1, life: 0.35, g: 0, add: true, size: 0.7 }); }
  if (MG.skip) { const st = Math.min(MG.skip.left, dt * MG.skip.rate); W.t += st; SIMX = st * DAY_LEN; if (W.t >= 1) { W.t -= 1; W.day++; } MG.skip.left -= st; if (MG.skip.left <= 1e-5) { const sl = MG.skip.sleep; MG.skip = null; if (sl) wakeUp(); } }
  for (let i = ZONES.length - 1; i >= 0; i--) {
    const z = ZONES[i]; z.t -= dt; const age = z.t0 - z.t, dP = Math.hypot(P.pos.x - z.x, P.pos.z - z.z), inP = dP < z.r && Math.abs(P.pos.y - z.y) < 3, fade = clamp(Math.min(age / 0.5, z.t / 0.9), 0, 1);
    if (z.kind === 'floe') { const a = age - z.delay; z.g.visible = a > 0; const k = clamp(a / 0.22, 0, 1) * (1 + 0.25 * Math.sin(clamp(a / 0.22, 0, 1) * Math.PI)) * clamp(z.t / 1.2, 0, 1); z.g.scale.set(Math.max(0.01, k), 1, Math.max(0.01, k)); if (a > 0 && !z.pop) { z.pop = 1; if (dP < 30) { burst(new V3(z.x, WATER + 0.3, z.z), [0xffffff, 0x8ff5ea], 4, { up: 1.5, speed: 2, life: 0.5, size: 0.6 }); SFX.play('mine', z); } } }
    else if (z.kind === 'wisp') { z.g.children[0].position.y = z.g.children[1].position.y = 1.6 + Math.sin(clock * 2.6 + z.x) * 0.15; z.g.children[0].material.opacity = fade; z.g.children[1].scale.setScalar(fade); z.g.children[2].material.opacity = 0.22 * fade * (0.35 + 0.65 * W.night); pushFoes(z, z.r, 5); }
    else if (z.kind === 'ward') {
      const s = z.r * clamp(age / 0.25, 0, 1) * (1 + 0.06 * Math.sin(clamp(age / 0.4, 0, 1) * Math.PI)) * (z.t < 0.3 ? z.t / 0.3 : 1); z.g.scale.setScalar(Math.max(0.01, s));
      z.flash = Math.max(0, z.flash - dt * 2.2); z.hex.material.opacity = 0.16 + 0.8 * z.flash; z.tex.offset.x += dt * 0.02; z.g.children[0].material.opacity = 0.08 + 0.1 * z.flash; pushFoes(z, z.r + 0.5, 9);
      if (inP) { z.heal += dt; if (z.heal > 5) { z.heal = 0; healHeart(); } }
      if (Math.random() < dt * 5) { const a = Math.random() * 6.2832; burst(new V3(z.x + Math.cos(a) * z.r, z.y + 0.1, z.z + Math.sin(a) * z.r), 0xfff2b8, 1, { up: 0.8, speed: 0.1, life: 1.1, g: -0.4, add: true, size: 0.5 }); }
    }
    else if (z.kind === 'doors') {
      for (const d of [z.d1, z.d2]) { d.children[1].rotation.y += dt * 0.6; d.children[2].rotation.y -= dt * 2.5; const s = 0.95 * clamp(age / 0.22, 0, 1) * (1 + 0.1 * Math.sin(clamp(age / 0.3, 0, 1) * Math.PI)) * clamp(z.t / 0.25, 0, 1); d.scale.set(Math.max(0.01, s), 1, Math.max(0.01, s)); }
      z.cd -= dt;
      if (z.cd <= 0 && !P.act) for (const [from, to] of [[z, z.b], [z.b, z]]) if (Math.hypot(P.pos.x - from.x, P.pos.z - from.z) < 0.85 && Math.abs(P.pos.y - from.y) < 1.6) {
        PK.stop(); rays(new V3(from.x, from.y + 1, from.z), 0xcfe8ff, 4, 0.2); P.pos.set(to.x, to.y + 0.05, to.z); P.vel.set(0, 0, 0); camTarget.set(to.x, to.y + 1.5, to.z); z.cd = 1.6;
        rays(new V3(to.x, to.y + 1, to.z), 0xcfe8ff, 5, 0.22); shockRing(to, 0x7b7dff, 3, 0.45); glint(new V3(to.x, to.y + 1.2, to.z), 0xffffff, 3, 0.5); SFX.play('warp'); break;
      }
    }
    else if (z.kind === 'rainbow') { const k = clamp(age / 1.2, 0, 1) * clamp(z.t / 2.5, 0, 1); z.g.children.forEach((m, j) => { m.material.opacity = 0.62 * clamp(k * 5 - j * 0.6, 0, 1) * (k < 1 && z.t > 2.5 ? 1 : k); }); }
    else if (z.kind === 'spring') {
      z.g.children[0].material.opacity = 0.78 * fade; z.g.children[2].material.opacity = 0.35 * fade;
      if (Math.random() < dt * 7) burst(new V3(z.x + (Math.random() - 0.5) * 3, z.y + 0.2, z.z + (Math.random() - 0.5) * 3), 0xffffff, 1, { up: 0.9, speed: 0.3, life: 1.6, g: -0.5, grow: 3, size: 0.9 });
      z.rip -= dt; if (z.rip <= 0) { z.rip = 1.3; shockRing(z, 0xdff6ff, 1.8, 1.1); }
      if (inP && z.heals < 3) { z.heal += dt; if (z.heal > 2 && healHeart()) { z.heal = 0; z.heals++; } }
    }
    else if (z.kind === 'snow') {
      z.g.children[0].material.opacity = 0.5 * clamp(age / 3, 0, 1) * clamp(z.t / 4, 0, 1);
      const mk = clamp((age - 1.2) / 0.5, 0, 1); z.man.scale.setScalar(Math.max(0.01, mk * (1 + 0.25 * Math.sin(mk * Math.PI)) * clamp(z.t / 1, 0, 1)));
      if (age < 20) { for (let j = 0; j < 2; j++) if (Math.random() < dt * 22) { const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * z.r; burst(new V3(z.x + Math.cos(a) * r, z.y + 6 + Math.random() * 2, z.z + Math.sin(a) * r), 0xffffff, 1, { up: -2.4, speed: 0.5, life: 2.4, g: 0.6, size: 0.45 }); }
        for (const e of ADV.foes) if (!e.gone && !e.dummy && Math.hypot(e.x - z.x, e.z - z.z) < z.r) { e.slow = Math.max(e.slow, 0.4); e.slowK = 0.5; } }
    }
    else if (z.kind === 'storm') {
      z.next -= dt;
      if (z.next <= 0) { z.next = 1.5; const fs = ADV.foes.filter((e) => !e.gone && !e.dummy && Math.hypot(e.x - z.x, e.z - z.z) < z.r), f = fs[Math.random() * fs.length | 0], a = Math.random() * 6.2832, r = Math.random() * z.r * 0.8;
        const q = f ? new V3(f.x, 0, f.z) : new V3(z.x + Math.cos(a) * r, 0, z.z + Math.sin(a) * r); skyBolt(q, 0xffe53b, 0.8); later(0.09, () => ADV.blast(q, 2.6, 1.2 * z.power, { stun: 0.6 })); }
    }
    else if (z.kind === 'beacon') { z.tex.offset.x += dt * 0.1; z.g.children[1].material.opacity = 0.45 * fade * (0.8 + 0.2 * Math.sin(clock * 3)); z.g.children[0].material.opacity = fade; z.g.children[2].material.opacity = 0.6 * fade; }
    else if (z.kind === 'shade') {
      z.g.children[0].material.opacity = 0.5 * fade; z.tick -= dt; if (z.tick <= 0) { z.tick = 1; PETS.lull(z, z.r, 1.6); }
      if (Math.random() < dt * 4) burst(new V3(z.x + (Math.random() - 0.5) * 9, z.y + 0.4 + Math.random(), z.z + (Math.random() - 0.5) * 9), [0xd8ff8a, 0xfff2a0], 1, { up: 0.3, speed: 0.5, life: 1.6, g: -0.1, add: true, size: 0.6 });
    }
    else if (z.kind === 'aurora') {
      for (const rb of z.ribs) { const pos = rb.m.geometry.attributes.position; for (let j = 0; j < pos.count; j++) { const x = rb.base[j * 3]; pos.setY(j, rb.base[j * 3 + 1] + Math.sin(x * 0.09 + clock * 0.7 + rb.k * 2) * 1.6); pos.setZ(j, Math.sin(x * 0.05 + clock * 0.45 + rb.k) * 6); } pos.needsUpdate = true; rb.tex.offset.x += dt * 0.02 * (rb.k + 1); rb.m.material.opacity = 0.5 * clamp(age / 3, 0, 1) * clamp(z.t / 4, 0, 1) * (0.5 + 0.5 * W.night); }
      z.g.children[3].material.opacity = 0.22 * clamp(age / 2, 0, 1) * clamp(z.t / 4, 0, 1) * (0.75 + 0.25 * Math.sin(clock * 1.3));
      z.heal += dt; if (z.heal > 6) { z.heal = 0; healHeart(); }
    }
    if (z.t <= 0) endZone(z);
  }
}
const compass = (a) => ['на север', 'на североизток', 'на изток', 'на югоизток', 'на юг', 'на югозапад', 'на запад', 'на северозапад'][((Math.round((Math.PI - a) / (Math.PI / 4)) % 8) + 8) % 8];
function arrowTo(p, a) { for (let j = 1; j < 9; j++) { const q = p.clone().add(new V3(Math.sin(a) * j * 0.9, 0.6, Math.cos(a) * j * 0.9)); q.y = Math.max(terrainH(q.x, q.z), WATER) + 0.6; burst(q, 0xffe07a, 2, { up: 0.5, speed: 0.3, life: 1.6 + j * 0.15, g: 0, add: true }); } }
const growing = [], rains = [], glowers = [];
let mistT = 0;
function reviveFlower(x, z) {
  if (!land(x, z)) return;
  const dead = near(x, z, 30, (n) => n.type === 'flower' && n.dead && !n.regrowing)[0];
  if (dead) { unindex(dead); dead.x = x; dead.z = z; dead.y = terrainH(x, z); dead.dead = false; dead.grow = 0.02; index(dead); grab(dead); growing.push(dead); setFlower(dead); }
  else { const n = addFlower(x, z, { grow: 0.02 }); if (n) growing.push(n); }
}
// two fire lights made once and moved to the two nearest lit campfires: adding or removing a light would make the phone rebuild every shader
const FIREL = [0, 1].map(() => { const l = new THREE.PointLight(0xffa04a, 0, 9, 1.6); scene.add(l); return l; });
function lightFire(p, on) { p.lit = on; p.g.userData.flame.visible = on; }   // a hearth is lit by the room light; campfires borrow FIREL
function fireLights(t) {
  let a = null, b = null, da = 1e9, db = 1e9;
  for (const p of pieces) { if (!p.lit || p.type !== 'fire') continue; const d = (p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2;
    if (d < da) { b = a; db = da; a = p; da = d; } else if (d < db) { b = p; db = d; } }
  [a, b].forEach((p, i) => { const l = FIREL[i]; if (!p || (i ? db : da) > 45 * 45) { l.intensity = 0; return; }
    l.position.set(p.x, p.base + 0.9, p.z); l.intensity = (5 + Math.sin(t * 13 + i * 2) * 0.8) * (0.4 + W.night); });
}
function fell(t, dir) { t.fall = 0.001; t.fallDir = dir; stats.felled++; SFX.play('fall', t); }
function burnTree(t) { t.burn = 2.2; }
function regrowTree(t, magic) { t.dead = false; t.hp = 3; t.grow = magic ? 0.05 : 1; t.fall = 0; growing.push(t); setTree(t); }

// ---------------- treasures hidden in the sand ----------------
const treasures = [];
function makeTreasures() {
  const spots = [];
  for (const [x0, z0] of [[-60, 520], [80, 540], [330, 430], [-380, 470], [520, -200], [-460, -120], [150, -380], [-520, 250]]) { const [x, z] = findLand(x0, z0, 0.4); spots.push([x, z]); }
  if (0) for (let a = 0; a < 6.28 && spots.length < 4; a += 0.37) for (let r = 70; r < 98; r += 2) { const x = Math.cos(a * 2.3) * r, z = Math.sin(a * 2.3) * r, h = terrainH(x, z); if (h > 0.4 && h < 1.2 && spots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > 40)) { spots.push([x, z]); break; } }
  for (const [x, z] of spots) {
    const g = new THREE.Group(); g.position.set(x, terrainH(x, z), z); g.rotation.y = rnd() * 6; g.visible = false; scene.add(g);
    box(0.9, 0.55, 0.6, 0, 0.27, 0, DARK, g); box(0.95, 0.2, 0.65, 0, 0.62, 0, WOOD, g); box(0.12, 0.16, 0.05, 0, 0.5, 0.31, toon(0xffd24a), g);
    treasures.push(addNode({ type: 'treasure', x, z, y: g.position.y, g, r: 0.5 }));
  }
}

// ---------------- input ----------------
const keys = new Set(), pressed = new Set(), tapped = new Set();
const KEYMAP = { KeyF: 'Use', F5: 'KeyC' };   // "use" is the right mouse button, F and the big touch button; F5 turns the camera like C
let lastW = -9;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  setTouch(false);
  const code = KEYMAP[e.code] || e.code;
  if (!keys.has(code)) { pressed.add(code); if (code === 'KeyW') { const n = performance.now(); if (n - lastW < 280) P.sprint = true; lastW = n; } }   // W twice runs too: Ctrl+W would close the tab
  keys.add(code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'F5'].includes(e.code) || (e.ctrlKey && !e.shiftKey && !e.altKey && /^(Key[^R]|Digit)/.test(e.code))) e.preventDefault();   // Ctrl is "run": no save, bookmark or find dialogs while she runs
});
addEventListener('keyup', (e) => { const code = KEYMAP[e.code] || e.code; keys.delete(code); if (code === 'KeyW') P.sprint = false; });
let touchReset = () => {};
addEventListener('blur', () => { aimOff(); mouseG = false; keys.clear(); pressed.delete('KeyG'); P.sprint = false; touchReset(); });
// leaving the game (home button, app switch, closing the tab) saves first: the iPhone never sends beforeunload to a home-screen app.
// Never before her save is loaded (P.state 'load'), or the empty start world would overwrite it.
const saveLeave = () => { if (P.state === 'play') save(); };
addEventListener('pagehide', saveLeave);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveLeave(); touchReset(); } SFX.pause(document.visibilityState === 'hidden'); });
// v24: an app that stays open on the home screen never reloads by itself: when it comes back (and every 15 minutes) ask the site for its newest build
const UPD = (() => {
  let busy = false, last = 0, el = null;
  async function check() {
    if (VER === 'dev' || busy || !navigator.onLine || Date.now() - last < 60000) return; busy = true; last = Date.now();
    try { const t = await (await fetch('./?upd=' + Date.now(), { cache: 'no-store' })).text(), m = t.match(/game\.js\?v=(\d+)/); if (m && m[1] !== VER) show(); } catch (e) { } busy = false;
  }
  function show() {
    if (el) return; el = document.createElement('button'); el.id = 'upd'; el.textContent = '✨ Има нова версия · докосни, за да я заредиш';
    el.style.cssText = 'position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;font:700 14px Nunito,sans-serif;padding:9px 16px;border-radius:18px;border:2px solid #ffe7a0;background:#3b2a6e;color:#fff6d8;box-shadow:0 4px 14px #0006';
    const go = (e) => { e.preventDefault(); e.stopPropagation(); try { save(); } catch (err) { } location.reload(); };
    el.addEventListener('touchend', go); el.addEventListener('click', go); document.body.appendChild(el);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setTimeout(check, 20000); setInterval(check, 15 * 60000);
  return { check, show };
})();
addEventListener('beforeunload', (e) => { if (P.state === 'play' && (keys.has('ControlLeft') || keys.has('ControlRight'))) { save(); e.preventDefault(); e.returnValue = ''; } });   // the browser cannot be stopped from closing on Ctrl+W, only made to ask
function setTouch(on) {   // one device at a time: the last finger, mouse or key decides which controls and texts she sees
  if (on === TOUCH) return; TOUCH = on; document.body.classList.toggle('touch', on);
  if (on) { if (PL.on) document.exitPointerLock(); } else { P.joy = null; joyMag = 0; }
  if (P.state === 'play') { tutShow(); renderQuest(); }
}
addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') setTouch(false); }, true);
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') setTouch(false); }, true);
const cvs = renderer.domElement;
const CAMS = ['first', 'third', 'front'];   // her eyes, behind her, in front of her looking back; F5 or 👁 goes round
const CAM = { mode: CAMS.includes(lsGet(LS('cozy_cam'))) ? lsGet(LS('cozy_cam')) : 'first' };   // a new player starts through her eyes
const PL = { on: false, bad: !cvs.requestPointerLock };   // pointer lock: the mouse turns the view without dragging
const panelOpen = () => DR.on || $('book').classList.contains('on') || !!document.querySelector('.dlg.on');
const pitchMin = () => CAM.mode === 'first' ? -1.2 : -0.2, pitchMax = () => CAM.mode === 'first' ? 1.2 : 1.25;
function camLook() { const f = CAM.mode === 'first'; document.body.classList.toggle('pov', f); camera.fov = f ? 62 : 60; camera.near = f ? 0.05 : 0.1; camera.updateProjectionMatrix(); }
function setCamMode(m) {
  if (m !== 'third' && (BM.on || P.ride)) m = 'third';
  if (m === CAM.mode) return; const was = CAM.mode; CAM.mode = m; lsSet(LS('cozy_cam'), m); camLook();
  if (m === 'front') camYaw = P.yaw; else if (was === 'front') camYaw = P.yaw + Math.PI;   // she keeps facing the way she did, the camera goes round her
  if (m === 'first') camPitch = 0.05; else { camDist = Math.max(camDist, 4); if (was === 'first') camPitch = 0.32; }
  toast(m === 'first' ? '👁 През нейните очи' : m === 'front' ? '🙂 Камера отпред' : '🎥 Камера отзад', '');
}
const camNext = () => setCamMode(CAMS[(CAMS.indexOf(CAM.mode) + 1) % 3]);
camLook();
let camYaw = 0, camPitch = CAM.mode === 'first' ? 0.05 : TOUCH ? 0.4 : 0.32, camDist = TOUCH ? 4.8 : 6, camDistNow = TOUCH ? 4.8 : 6, dragging = false, lastMouse = 0, lx = 0, ly = 0;
let downAt = null, mouseG = false, wheelT = 0, lockAsk = 0, lockFail = 0;   // mouseG: the left button is holding the primary action (KeyG)
const dropG = () => { if (mouseG) { mouseG = false; keys.delete('KeyG'); } };
function lockTry() {   // where the lock is refused (no API, a sandboxed frame) nothing happens and drag-to-look stays
  if (PL.bad || PL.on || TOUCH) return;
  try { lockAsk = performance.now(); const p = cvs.requestPointerLock(); if (p && p.catch) p.catch(() => { lockAsk = 0; if (++lockFail >= 3) PL.bad = true; }); } catch (e) { PL.bad = true; lockAsk = 0; }
}
document.addEventListener('pointerlockchange', () => {
  PL.on = document.pointerLockElement === cvs; document.body.classList.toggle('locked', PL.on);
  lockAsk = 0; if (PL.on) lockFail = -9; dragging = false; downAt = null; aimOff(); dropG(); pressed.delete('KeyG');   // the click that took the pointer does nothing else; Esc while aiming is "never mind"
});
cvs.addEventListener('contextmenu', (e) => e.preventDefault());
cvs.addEventListener('mousedown', (e) => {
  if (TOUCH) return;
  if (e.button === 2) { if (AIM.on) { aimOff(); dropG(); } else if (!BM.on && !BP.on) pressed.add('Use'); return; }   // right button: use, or "never mind" while aiming
  if (e.button !== 0) return;
  if (PL.on) { if (BP.on) return; if (BM.on) worldTap(); else { mouseG = true; keys.add('KeyG'); pressed.add('KeyG'); } return; }
  dragging = true; lx = e.clientX; ly = e.clientY; cvs.style.cursor = 'grabbing'; downAt = [e.clientX, e.clientY, performance.now()];
  if (panelOpen()) return;
  if (!BP.on) lockTry();
  const s = hbSpell(); if (s && !BM.on && !BP.on && !SELF.has(spellKey(s.runes))) { mouseG = true; keys.add('KeyG'); pressed.add('KeyG'); }   // no lock: hold still to aim at the mouse; a drag is a look, not a throw
});
addEventListener('mouseup', (e) => {
  if (e.button !== 0) return;
  const d = downAt; dragging = false; downAt = null; cvs.style.cursor = 'grab';
  if (mouseG) { dropG(); return; }   // update() sees the key gone and throws
  if (d && !TOUCH && !PL.on && !(lockAsk && performance.now() - lockAsk < 600) && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 6 && performance.now() - d[2] < 450) { if (BM.on || BP.on) worldTap(e.clientX, e.clientY); else if (!panelOpen()) pressed.add('KeyG'); }
});
cvs.addEventListener('mouseleave', () => { ptr.mx = -1; if (ptr.src === 'mouse' && !PL.on) ptr.ok = false; });
function worldTap(x, y) {   // build mode: put the piece where she points (the screen centre while the pointer is locked)
  if (PL.on || x === undefined) { x = innerWidth / 2; y = innerHeight / 2; }
  const r = pickWorld(x, y); if (!r || !(BM.on || BP.on)) return false;
  ptr.p.copy(r.p); ptr.ok = true; ptr.src = TOUCH ? 'tap' : 'mouse'; ptr.t = performance.now();
  if (BP.on) { if (!BP.pin) { BP.pt = { x: r.p.x, z: r.p.z }; BP.hold = true; } SFX.play('ui'); return true; }   // a blueprint is only ever aimed by a tap; its own button places it
  if (!TOUCH) { placeAtTarget(); return true; }
  if (FREE(BM.type)) {   // free furniture: a tap moves the ghost there, a tap on the ghost puts it down
    if (BM.aimPt && Math.hypot(r.p.x - BM.aimPt.x, r.p.z - BM.aimPt.z) < 0.7 && ptr.t - BM.aimT < 12000) { ptr.p.set(BM.aimPt.x, ptr.p.y, BM.aimPt.z); placeAtTarget(); }
    else { BM.aimPt = { x: r.p.x, z: r.p.z }; BM.aimT = ptr.t; SFX.play('ui'); }
    return true;
  }
  const k = buildTarget().k;   // phone: the first tap shows the ghost, a second tap on that same cell and edge places; after a placement the next tap aims again
  if (BM.aim === k && ptr.t - BM.aimT < 12000) placeAtTarget(); else { BM.aim = k; BM.aimT = ptr.t; SFX.play('ui'); }
  return true;
}
addEventListener('mousemove', (e) => {
  if (TOUCH) return;
  if (PL.on) { camYaw -= clamp(e.movementX, -300, 300) * 0.0025; camPitch = clamp(camPitch + clamp(e.movementY, -300, 300) * 0.002, pitchMin(), pitchMax()); lastMouse = performance.now(); return; }
  if (e.target === cvs) { ptr.mx = e.clientX; ptr.my = e.clientY; if (BM.on || BP.on) { const r = pickWorld(e.clientX, e.clientY); if (r) { ptr.p.copy(r.p); ptr.ok = true; ptr.src = 'mouse'; ptr.t = performance.now(); } } }
  if (!dragging) return;
  if (mouseG && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) { aimOff(); dropG(); }
  camYaw -= (e.clientX - lx) * 0.005; camPitch = clamp(camPitch + (e.clientY - ly) * 0.004, pitchMin(), pitchMax()); lx = e.clientX; ly = e.clientY; lastMouse = performance.now();
});
cvs.addEventListener('wheel', (e) => {   // locked: the wheel walks the hotbar; free: it zooms
  e.preventDefault();
  if (!PL.on) { zoomBy(e.deltaY * 0.005); return; }
  const n = performance.now(); if (n - wheelT < 60 || P.state !== 'play') return; wheelT = n;
  if (BM.on) { const L = Object.keys(PIECES).filter((k) => !CRAFT.locked(k)); BM.type = L[(L.indexOf(BM.type) + (e.deltaY > 0 ? 1 : L.length - 1)) % L.length]; makeGhost(); renderBuild(); SFX.play('ui'); }   // the build bar cannot be clicked without a cursor
  else hbSelect((HB.i + (e.deltaY > 0 ? 1 : 8)) % 9);
}, { passive: false });
function zoomBy(d) {   // zoom in close enough and you are looking through her eyes
  if (CAM.mode === 'first') { if (d > 0.15) { setCamMode('third'); camDist = 2.5; } return; }
  camDist = clamp(camDist + d, 1.2, 14); if (camDist < 1.6 && d < 0) setCamMode('first');
}
let joyMag = 0;
{   // the touch controls always exist and always listen; body.touch decides whether they show
  document.body.classList.toggle('touch', TOUCH);
  const ui = document.createElement('div'); ui.id = 'touchui';
  ui.innerHTML = `<div id="joy"><div id="knob"></div></div>
    <button data-k="Use" class="tb big">Действие</button><button data-k="Space" class="tb">Скок</button>
    <button data-k="Draw" class="tb">Руна</button><button data-k="KeyB" class="tb">Строй</button>
    <button data-k="KeyT" class="tb au">🤖 Авто</button><button data-k="KeyC" class="tb pv">👁</button><button data-k="KeyG" class="tb wp">Удар</button><button data-k="KeyV" class="tb mt">Яхни</button><button data-k="Slide" class="tb sld">Плъзни</button><button data-k="KeyR" class="tb bt">Завърти</button><button data-k="KeyX" class="tb bt">Махни</button>`;
  document.body.appendChild(ui);
  const joy = ui.querySelector('#joy'), knob = ui.querySelector('#knob');
  let jid = null, j0 = null, cid = null, c0 = null, pid = null, p0 = null, pinchD = 0, wp = null; const taps = {}, hsT = {};
  const tbOff = (b) => { keys.delete(b.dataset.k); b.classList.remove('on'); };
  const setDir = (dx, dy) => {
    const m = Math.hypot(dx, dy), r = 55, k = Math.min(1, m / r), ax = m ? dx / m : 0, ay = m ? dy / m : 0;
    knob.style.transform = `translate(${ax * k * r}px,${ay * k * r}px)`;
    joyMag = k < 0.2 ? 0 : k; P.joy = k < 0.2 ? null : [ax, ay];
  };
  touchReset = () => { for (const k in taps) delete taps[k]; for (const k in hsT) { clearTimeout(hsT[k].lp); delete hsT[k]; } jid = cid = pid = null; wp = null; setDir(0, 0); joy.classList.remove('live'); document.querySelectorAll('.tb.on').forEach(tbOff); };
  addEventListener('touchstart', (e) => {
    setTouch(true);
    { const live = new Set(Array.from(e.touches, (t) => t.identifier));   // heal fingers the browser no longer reports (an app switch can swallow their touchend)
      if (jid !== null && !live.has(jid)) { jid = null; setDir(0, 0); joy.classList.remove('live'); }
      if (pid !== null && !live.has(pid)) pid = null;
      if (cid !== null && !live.has(cid)) { cid = pid; c0 = p0; pid = null; }
      document.querySelectorAll('.tb.on').forEach((b) => { if (!live.has(b._tid)) tbOff(b); }); }
    for (const t of e.changedTouches) {
      const el = t.target;
      if (el.closest?.('.tb')) { const b = el.closest('.tb'); keys.add(b.dataset.k); pressed.add(b.dataset.k); b.classList.add('on'); b._tid = t.identifier; if (b.classList.contains('wp')) wp = { id: t.identifier, x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY }; continue; }
      if (el.closest?.('.hs')) { const id = t.identifier, i = +el.closest('.hs').dataset.i; hsT[id] = { i, lp: setTimeout(() => { if (hsT[id]) { hsT[id].done = true; hbRemove(i); } }, 600) }; continue; }   // tap: select; long press: take the spell out
      if (el.closest?.('.panel') || el.closest?.('#draw') || el.closest?.('#chat') || el.closest?.('#tut')) continue;
      taps[t.identifier] = [t.clientX, t.clientY, performance.now()];
      if (t.clientX < innerWidth * 0.45 && jid === null) { jid = t.identifier; j0 = [t.clientX, t.clientY]; joy.style.left = (t.clientX - 70) + 'px'; joy.style.top = (t.clientY - 70) + 'px'; joy.classList.add('live'); }
      else if (cid === null) { cid = t.identifier; c0 = [t.clientX, t.clientY]; }
      else if (pid === null) { pid = t.identifier; p0 = [t.clientX, t.clientY]; pinchD = Math.hypot(p0[0] - c0[0], p0[1] - c0[1]); }
    }
    if (!e.target.closest?.('.panel') && !e.target.closest?.('#draw') && !e.target.closest?.('#chat') && !e.target.closest?.('#tut')) e.preventDefault();
  }, { passive: false });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === jid) setDir(t.clientX - j0[0], t.clientY - j0[1]);
      if (t.identifier === pid) p0 = [t.clientX, t.clientY];
      { const tp = taps[t.identifier]; if (tp && Math.hypot(t.clientX - tp[0], t.clientY - tp[1]) > 12) tp[3] = true; }
      if (t.identifier === cid) { if (pid === null) { camYaw -= (t.clientX - c0[0]) * 0.007; camPitch = clamp(camPitch + (t.clientY - c0[1]) * 0.005, pitchMin(), pitchMax()); } c0 = [t.clientX, t.clientY]; lastMouse = performance.now(); }
      if (pid !== null && (t.identifier === pid || t.identifier === cid)) { const d = Math.hypot(p0[0] - c0[0], p0[1] - c0[1]); zoomBy((pinchD - d) * 0.025); pinchD = d; }
      if (wp && t.identifier === wp.id && AIM.on) {   // the thumb that holds the spell also turns the view a little; sliding well off the button is "never mind"
        if (Math.hypot(t.clientX - wp.x, t.clientY - wp.y) > 60) aimOff();
        else { camYaw -= (t.clientX - wp.lx) * 0.007; camPitch = clamp(camPitch + (t.clientY - wp.ly) * 0.005, pitchMin(), pitchMax()); lastMouse = performance.now(); }
        wp.lx = t.clientX; wp.ly = t.clientY;
      }
    }
    if (!e.target.closest?.('.panel') && !e.target.closest?.('#chat') && !e.target.closest?.('#tut')) e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      const tp = taps[t.identifier]; delete taps[t.identifier];
      if (tp && e.type === 'touchend' && (t.identifier === jid || t.identifier === cid) && Math.hypot(t.clientX - tp[0], t.clientY - tp[1]) < 14 && performance.now() - tp[2] < 380 && !tp[3] && pid === null && (BM.on || BP.on)) worldTap(t.clientX, t.clientY);
      if (t.identifier === jid) { jid = null; setDir(0, 0); joy.classList.remove('live'); }
      if (t.identifier === cid) { cid = pid; c0 = p0; pid = null; }
      else if (t.identifier === pid) pid = null;
      if (wp && t.identifier === wp.id) { if (e.type === 'touchcancel') aimOff(); wp = null; }
      const h = hsT[t.identifier]; if (h) { clearTimeout(h.lp); delete hsT[t.identifier]; if (!h.done && e.type === 'touchend' && P.state === 'play') hbSelect(h.i); }
      document.querySelectorAll('.tb.on').forEach((b) => { if (b._tid === t.identifier) { keys.delete(b.dataset.k); b.classList.remove('on'); } });
    }
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  const hb = $('hotbar');
  if (hb) {
    hb.addEventListener('mousedown', (e) => e.preventDefault());   // a click must not leave the focus on a slot, or Space would press it
    hb.addEventListener('click', (e) => { const b = e.target.closest('.hs'); if (b && P.state === 'play') hbSelect(+b.dataset.i); });
    hb.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('.hs'); if (b) hbRemove(+b.dataset.i); });
  }
  if (TEST) { const l = document.createElement('div'); l.id = 'testlab'; l.textContent = 'ТЕСТОВ СВЯТ'; document.body.appendChild(l); }
}

// ---------------- UI ----------------
let toastT = 0, toastHold = 0, toastAt = -9, toastNow = ['', ''];
const TQ = [];
function toast(a, b = '', hold = 0) {
  crumb('t:' + a);
  if (toastHold > 0) { if (TQ.length < 3 && !TQ.some((q) => q[0] === a && q[1] === b)) TQ.push([a, b, 0]); return; }   // an important message stays a moment; the next one waits
  const sum = /^\+\d/.test(a) && /^\+\d/.test(toastNow[0]) && performance.now() / 1000 - toastAt < 2 && !b && !toastNow[1];   // fast picking adds up: +1 🌸 +1 🌸 -> +2 🌸
  if (sum) { const m = new Map(); for (const t of [toastNow[0], a]) for (const [, n, k] of t.matchAll(/\+(\d+)\s*(\S+)/gu)) m.set(k, (m.get(k) || 0) + +n); a = [...m].map(([k, n]) => `+${n} ${k}`).join(' '); }
  $('toast').innerHTML = `${emoIc(a, 26)}${b ? `<small>${emoIc(b, 18)}</small>` : ''}`; toastT = 2.6; toastHold = hold; toastAt = performance.now() / 1000; toastNow = [a, b];
}
function renderInv(bump) {   // the top bar is only a glance: what she has, one row; the whole picture is the bag
  const max = innerHeight < 520 ? 5 : 9, own = Object.keys(ITEMS).filter((k) => inv[k] > 0 && !k.startsWith('f_'));
  const top = own.length > max ? new Set([...own].sort((a, b) => (INVT[b] || 0) - (INVT[a] || 0)).slice(0, max)) : null;   // no room for all: the ones she touched last
  $('inv').innerHTML = (own.filter((k) => !top || top.has(k)).map((k) => `<span class="${k === bump ? 'bump' : ''}" title="${ITEMS[k][1]}">${ic(k, 18)} ${inv[k]}</span>`).join('') + (top ? `<span class="more">+${own.length - max}</span>` : '')) || `<span class="more">${TOUCH ? '🎒 раницата е празна' : 'E: раница'}</span>`;
}
function renderQuest() {
  const q = QUESTS[qi];
  document.body.classList.toggle('free', !q);
  if (!q) { $('quest').innerHTML = `<h2>Свободна игра</h2>Открития: ${found.size}/${Object.keys(FINDS).length}`; return; }
  $('quest').innerHTML = q.started ? `<h2>${q.title}</h2>${q.goal || q.say.split('. ').slice(-1)[0]}<div class="prog">${q.prog()}${q.need() ? ' · <b>върни се при Баба Роза</b>' : ''}</div>` : GUIDED() || qi > 0 ? `<h2>Нова задача</h2>Говори с <span class="who">Баба Роза</span> (${TOUCH ? '„Говори“' : 'десен бутон или F'}). Тя е до къщичката в селото.` : `<h2>Първи ден</h2>Разходи се и се огледай. Може някой тук да те познава.`;
}
function renderBook() {
  $('runes').innerHTML = Object.entries(RUNES).map(([k, r]) => `<button class="rune ${learned.has(k) ? '' : 'locked'} ${sel.includes(k) ? 'sel' : ''}" data-r="${k}" ${learned.has(k) ? '' : 'disabled'}>${learned.has(k) ? ic('r_' + k, 30) : '?'}<small>${learned.has(k) ? r.name + ' ' + GLYPH[k] : 'неизвестна'}</small></button>`).join('');
  $('mix').textContent = sel.length ? `Смес: ${sel.map((r) => RUNES[r].icon + ' ' + RUNES[r].name).join(' + ')}` : (learned.size ? 'Избери една или две руни.' : 'Още не знаеш руни. Потърси светещите камъни.');
  $('fcount').textContent = `${found.size}/${Object.keys(FINDS).length}`;
  $('finds').innerHTML = Object.entries(FINDS).map(([k, v]) => `<li class="${found.has(k) ? 'got' : ''}">${found.has(k) ? '✦ ' + v : '???'}</li>`).join('');
}
$('runes').addEventListener('click', (e) => { const b = e.target.closest('.rune'); if (!b || b.disabled) return; SFX.play('ui'); const r = b.dataset.r; sel = sel.includes(r) ? sel.filter((x) => x !== r) : [...sel, r].slice(-2); renderBook(); });
const openBook = (on) => { $('book').classList.toggle('on', on); if (on) { renderBook(); if (BM.on) setBuild(false); } SFX.play('ui'); };
$('castbtn').onclick = () => { saveSpell(); openBook(false); };   // the picked runes go into a hotbar slot
$('clearbtn').onclick = () => { sel = []; renderBook(); };
$('closebtn').onclick = () => openBook(false);

// ---------------- drawn runes: draw the sign with a finger or the mouse and it becomes a rune ----------------
const GLYPH = { fire: '▲', water: '〰', growth: '●', earth: '■', wind: '🌀', lightning: 'ϟ', light: '★', space: '∞', ice: 'V', shadow: '☾', time: '⌛' };
const GLYPH_NAME = { fire: 'триъгълник', water: 'вълна', growth: 'кръг', earth: 'квадрат', wind: 'спирала', lightning: 'зигзаг отгоре надолу', light: 'звезда с една черта', space: 'легнала осмица', ice: 'буквата V', shadow: 'полумесец като буквата С', time: 'пясъчен часовник' };
const RN = 48;
const pdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function resample(src, n = RN) {
  const p = src.map((q) => q.slice()); let L = 0; for (let i = 1; i < p.length; i++) L += pdist(p[i - 1], p[i]);
  const I = L / (n - 1), out = [p[0].slice()]; let D = 0;
  for (let i = 1; i < p.length; i++) {
    const d = pdist(p[i - 1], p[i]);
    if (d > 0 && D + d >= I) { const t = (I - D) / d, q = [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])]; out.push(q); p.splice(i, 0, q); D = 0; }
    else D += d;
  }
  while (out.length < n) out.push(p[p.length - 1].slice());
  return out.slice(0, n);
}
function normShape(src) {   // same number of points, centred, scaled evenly to fit -1..1
  const p = resample(src); let cx = 0, cy = 0; for (const q of p) { cx += q[0]; cy += q[1]; } cx /= p.length; cy /= p.length;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const s = Math.max(x1 - x0, y1 - y0) / 2 || 1; return p.map((q) => [(q[0] - cx) / s, (q[1] - cy) / s]);
}
const RTPL = (() => {
  const circ = (n, a0, dir, turns = 1, r0 = 1, r1 = 1) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1), a = a0 + dir * u * turns * 6.2832, r = r0 + (r1 - r0) * u; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const poly = (vs) => { const out = []; for (let i = 0; i < vs.length - 1; i++) for (let k = 0; k < 16; k++) { const u = k / 16; out.push([vs[i][0] + (vs[i + 1][0] - vs[i][0]) * u, vs[i][1] + (vs[i + 1][1] - vs[i][1]) * u]); } out.push(vs[vs.length - 1]); return out; };
  const closed = (V) => { const out = []; for (let s = 0; s < V.length; s++) for (const dir of [1, -1]) { const seq = []; for (let k = 0; k <= V.length; k++) seq.push(V[((s + dir * k) % V.length + V.length) % V.length]); out.push(poly(seq)); } return out; };
  const wave = (per, dx, ph) => Array.from({ length: 64 }, (_, i) => { const u = i / 63; return [dx * (u * 2 - 1) * 1.6, ph * Math.sin(u * Math.PI * per) * 0.5]; });
  const open2 = (V) => [poly(V), poly([...V].reverse())], mir = (V) => V.map(([x, y]) => [-x, y]);
  const lemn = (n, a0, dir) => Array.from({ length: n }, (_, i) => { const t = a0 + dir * i / (n - 1) * 6.2832; return [Math.sin(t), Math.sin(t) * Math.cos(t) * 0.9]; });
  const BOLT = [[0.45, -1], [-0.5, 0.05], [0.5, -0.05], [-0.45, 1]], STAR = Array.from({ length: 5 }, (_, i) => { const a = i * 4 * Math.PI / 5 - Math.PI / 2; return [Math.cos(a), Math.sin(a)]; });
  const T = {
    fire: closed([[0, -1], [0.87, 0.5], [-0.87, 0.5]]),
    earth: closed([[-1, -1], [1, -1], [1, 1], [-1, 1]]),
    growth: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [circ(48, k * 0.785, 1), circ(48, k * 0.785, -1)]),
    wind: [0, 1, 2, 3].flatMap((k) => [1, -1].flatMap((d) => [circ(72, k * 1.57, d, 2.25, 0.08, 1), circ(72, k * 1.57, d, 2.25, 1, 0.08), circ(72, k * 1.57, d, 1.75, 0.12, 1), circ(72, k * 1.57, d, 1.75, 1, 0.12)])),
    water: [2, 3, 4].flatMap((per) => [1, -1].flatMap((dx) => [1, -1].map((ph) => wave(per, dx, ph)))),
    lightning: [...open2(BOLT), ...open2(mir(BOLT))],
    light: closed(STAR),
    space: [0, 1.5708, 3.1416, 4.7124].flatMap((a) => [lemn(64, a, 1), lemn(64, a, -1)]),
    ice: open2([[-0.8, -0.9], [0, 0.9], [0.8, -0.9]]),
    shadow: [circ(48, 0.9, 1, 0.714), circ(48, -0.9, -1, 0.714), mir(circ(48, 0.9, 1, 0.714)), mir(circ(48, -0.9, -1, 0.714))],
    time: closed([[-0.75, -1], [0.75, -1], [-0.75, 1], [0.75, 1]]),
  };
  const out = []; for (const [rune, list] of Object.entries(T)) for (const pts of list) out.push({ rune, p: normShape(pts) });
  out.show = { fire: T.fire[0], earth: T.earth[0], growth: T.growth[0], wind: T.wind[0], water: T.water[2], lightning: T.lightning[0], light: T.light[0], space: T.space[2], ice: T.ice[0], shadow: T.shadow[0], time: T.time[0] };
  return out;
})();
function recognize(src) {
  if (src.length < 6) return null;
  const c = normShape(src); let best = null;
  let corners = 0, last = -9; for (let i = 3; i < RN - 3; i++) { const a1 = Math.atan2(c[i][1] - c[i - 3][1], c[i][0] - c[i - 3][0]), a2 = Math.atan2(c[i + 3][1] - c[i][1], c[i + 3][0] - c[i][0]); let d = Math.abs(a2 - a1); if (d > Math.PI) d = 2 * Math.PI - d; if (d > 0.95 && i - last > 4) { corners++; last = i; } }
  let y0 = 9, y1 = -9; for (const q of c) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const gap = Math.hypot(c[0][0] - c[RN - 1][0], c[0][1] - c[RN - 1][1]);   // how far the end of the stroke is from its start: closed signs end where they began
  const pen = { growth: (corners >= 3 ? 0.14 : 0) + (gap > 0.95 ? 0.16 : 0), earth: corners < 3 ? 0.14 : 0, fire: corners < 2 ? 0.12 : corners >= 3 ? 0.08 : 0, water: y1 - y0 < 0.3 ? 0.25 : 0, wind: 0,
    lightning: corners < 2 ? 0.12 : 0, light: corners < 3 ? 0.14 : 0, space: gap > 1.0 ? 0.14 : 0, ice: (corners !== 1 ? 0.1 : 0) + (gap < 0.8 ? 0.16 : 0), shadow: (gap < 0.85 ? 0.22 : 0) + (corners >= 2 ? 0.12 : 0), time: corners < 2 ? 0.12 : 0 };
  for (const t of RTPL) for (let a = -0.35; a <= 0.351; a += 0.07) {
    const ca = Math.cos(a), sa = Math.sin(a); let d = 0;
    for (let i = 0; i < RN; i++) { const x = c[i][0] * ca - c[i][1] * sa - t.p[i][0], y = c[i][0] * sa + c[i][1] * ca - t.p[i][1]; d += Math.sqrt(x * x + y * y); }
    d = d / RN + (pen[t.rune] || 0); if (!best || d < best.d) best = { rune: t.rune, d, corners };
  }
  best.score = 1 - best.d / 1.4142; return best;
}
function drawGlyph(x, rune, cx, cy, size, col, w = 3) {
  const p = RTPL.show[rune]; x.strokeStyle = col; x.lineWidth = w; x.lineJoin = x.lineCap = 'round'; x.beginPath();
  p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](cx + q[0] * size, cy + q[1] * size)); x.stroke();
}
const DR = { on: false, pts: null, fades: [], idle: 0, fresh: true, power: 1, powers: {}, msgT: 0 };
let drawCtx = null;
function sizeDraw() { const c = $('drawc'), k = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * k; c.height = innerHeight * k; drawCtx = c.getContext('2d'); drawCtx.setTransform(k, 0, 0, k, 0, 0); }
function renderGuide() {
  $('guide').innerHTML = Object.keys(RUNES).map((r) => `<span class="${learned.has(r) ? '' : 'locked'}"><canvas data-g="${r}" width="68" height="68"></canvas>${learned.has(r) ? RUNES[r].name : '?'}</span>`).join('');
  $('guide').querySelectorAll('canvas').forEach((c) => { const x = c.getContext('2d'), r = c.dataset.g; if (learned.has(r)) { x.shadowColor = '#' + new THREE.Color(RUNES[r].col).getHexString(); x.shadowBlur = 8; drawGlyph(x, r, 34, 34, r === 'water' ? 18 : 24, '#' + new THREE.Color(RUNES[r].col).getHexString(), 4); } else { x.fillStyle = 'rgba(255,255,255,.5)'; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 34, 36); } });
}
function drawMsg(a, b = '') { $('drawsel').innerHTML = `${a}${b ? `<small>${b}</small>` : ''}`; DR.msgT = 2.2; }
function renderDrawSel() { $('dcast').style.display = sel.length ? '' : 'none'; $('dmix').textContent = sel.length ? sel.map((r) => RUNES[r].icon + ' ' + RUNES[r].name).join(' + ') : ''; }
function openDraw(on) {
  if (on === DR.on) return;
  DR.on = on; $('draw').classList.toggle('on', on); document.body.classList.toggle('drawing', on);
  if (on) { if (BM.on) setBuild(false); openBook(false); aimOff(); sizeDraw(); renderGuide(); sel = []; DR.powers = {}; DR.fresh = true; DR.idle = 0; DR.pts = null; renderDrawSel();
    drawMsg(learned.size ? 'Нарисувай руна' : 'Още не знаеш руни', learned.size ? 'една или две, после Запази' : 'докосни светещ камък в долината'); SFX.play('charge'); }
  else DR.pts = null;
}
function strokeDone() {
  const pts = DR.pts; DR.pts = null; if (!pts) return;
  let L = 0; for (let i = 1; i < pts.length; i++) L += pdist(pts[i - 1], pts[i]);
  if (L < 40) return;
  const r = recognize(pts);
  if (!r || r.score < 0.74) { DR.fades.push({ pts, col: '#ff8a8a', t: 0 }); drawMsg('Не я разпознах…', 'опитай пак, по-бавно и по-голямо'); SFX.play('no'); return; }
  const col = '#' + new THREE.Color(RUNES[r.rune].col).getHexString();
  if (!learned.has(r.rune)) { DR.fades.push({ pts, col: '#9aa4c0', t: 0 }); drawMsg(`${GLYPH[r.rune]} Тази руна още не я знаеш`, 'някъде в долината свети камъкът ѝ'); SFX.play('no'); return; }
  if (DR.fresh) { sel = []; DR.powers = {}; DR.fresh = false; }
  if (!sel.includes(r.rune)) sel = [...sel, r.rune].slice(-2);
  const pw = clamp(0.8 + (r.score - 0.74) / 0.2 * 0.5, 0.8, 1.3); DR.powers[r.rune] = pw;
  DR.power = sel.reduce((a, k) => a + (DR.powers[k] || 1), 0) / sel.length;
  DR.fades.push({ pts, col, t: 0, glow: true });
  const stars = r.score > 0.9 ? 'Чиста руна! ✦✦✦' : r.score > 0.83 ? 'Добра руна ✦✦' : 'Руната трепти ✦';
  drawMsg(`${RUNES[r.rune].icon} ${RUNES[r.rune].name}`, `${stars} · сила ×${pw.toFixed(1)}`);
  SFX.play('learn'); DR.idle = 0; renderDrawSel();
  if (sel.length === 2) DR.idle = 0.6;
}
function updateDraw(dt) {
  if (!DR.on || !drawCtx) return;
  if (!DR.pts) DR.idle += dt;
  if (sel.length && !DR.fresh && DR.idle > (sel.length === 2 ? 1.5 : 2.4)) { saveSpell(DR.power); openDraw(false); return; }   // left alone, the drawn runes save themselves
  DR.msgT -= dt; $('drawsel').style.opacity = clamp(DR.msgT, 0, 1);
  const x = drawCtx; x.clearRect(0, 0, innerWidth, innerHeight);
  const line = (pts, col, a, w) => { if (pts.length < 2) return; x.globalAlpha = a; x.strokeStyle = col; x.shadowColor = col; x.shadowBlur = 18; x.lineWidth = w; x.lineJoin = x.lineCap = 'round'; x.beginPath(); pts.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q[0], q[1])); x.stroke(); x.shadowBlur = 0; x.lineWidth = w * 0.35; x.strokeStyle = '#fff'; x.stroke(); };
  for (let k = DR.fades.length - 1; k >= 0; k--) { const f = DR.fades[k]; f.t += dt; const a = 1 - f.t / 1.1; if (a <= 0) { DR.fades.splice(k, 1); continue; } line(f.pts, f.col, a, f.glow ? 10 + f.t * 14 : 8); }
  if (DR.pts) line(DR.pts, '#fff6c8', 1, 9);
  x.globalAlpha = 1;
}
{
  const c = $('drawc');
  c.addEventListener('pointerdown', (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId); DR.pts = [[e.clientX, e.clientY]]; DR.idle = 0; });
  c.addEventListener('pointermove', (e) => { if (!DR.pts) return; const l = DR.pts[DR.pts.length - 1]; if (Math.hypot(e.clientX - l[0], e.clientY - l[1]) > 2) DR.pts.push([e.clientX, e.clientY]); if (rnd() < 0.3) SFX.play('ui'); });
  const up = () => strokeDone();
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => { DR.pts = null; });
  $('dclose').onclick = () => { sel = []; openDraw(false); };
  $('dbook').onclick = () => { openDraw(false); openBook(true); };
  $('dclear').onclick = () => { sel = []; DR.fresh = true; DR.powers = {}; renderDrawSel(); drawMsg('Нарисувай руна'); };
  $('dcast').onclick = () => { saveSpell(DR.power); openDraw(false); };
  addEventListener('resize', () => { if (DR.on) sizeDraw(); });
}

// ---------------- kit houses: a blueprint she places and confirms, then builds in five stages ----------------
// Collision, floors and costs live here (numbers from kit/kit.json), so nothing in play waits for the models to load.
const KIT = {
  house: { name: 'Малка къща', file: 'assets/kit/house_small_full.gltf.json', hx: 2.5, hz: 2, front: 1, door: { x: -1.25, w: 0.7 },
    cost: [{ stone: 12, wood: 4 }, { wood: 12 }, { clay: 6, wood: 4, stone: 4 }, { wood: 6, clay: 4 }, { plank: 4, glass: 2, stone: 4 }],
    walls: [[-2.5, 1.8, -1.8, 2, 0.2, 2.8], [-0.7, 1.8, 2.5, 2, 0.2, 2.8], [-2.5, -2, 2.5, -1.8, 0.2, 2.8], [-1.8, 1.8, -0.7, 2, 2.35, 2.8]],   // x0, z0, x1, z1, y0, y1 in house space
    side: { E: 1, W: -1 }, last: [[-1.9, -1.85, -1.3, -1.2, 0.2, 5]], sock: { E: [4, 0], W: [-4, 2] } },   // sock: where an extension sits (x) and its extra quarter turns
  ext: { name: 'Пристройка', file: 'assets/kit/ext_small_full.gltf.json', hx: 1.5, hz: 1.5, front: 0,
    cost: [{ stone: 6, wood: 2 }, { wood: 7 }, { clay: 4, wood: 2 }, { wood: 3, clay: 3 }, { plank: 2, glass: 1 }],
    walls: [[-1.5, 1.3, 1.5, 1.5, 0.2, 2.8], [-1.5, -1.5, 1.5, -1.3, 0.2, 2.8], [1.3, -1.5, 1.5, 1.5, 0.2, 2.8]] },
};
const KCOL = { kit_stone: 0xaaaeb8, kit_plank: 0xb17949, kit_timber: 0x8a5634, kit_plaster: 0xf1e3c6, kit_roof: 0x6f8fe0, kit_glass: 0x8fd0f0, kit_iron: 0x3d3a44, kit_shutter: 0x4a6bb0 };
const STAGE = ['', 'Основи', 'Греди', 'Стени', 'Покрив', 'Довършване'];
const QC = [1, 0, -1, 0], QS = [0, 1, 0, -1];   // cos and sin of the quarter turns a house may have
const sW = (s, lx, lz) => [s.x + lx * QC[s.rot] + lz * QS[s.rot], s.z - lx * QS[s.rot] + lz * QC[s.rot]];
const sL = (s, wx, wz) => { const dx = wx - s.x, dz = wz - s.z; return [dx * QC[s.rot] - dz * QS[s.rot], dx * QS[s.rot] + dz * QC[s.rot]]; };
const siteById = (id) => SITES.find((s) => s.id === id) || null;
const siteKids = (s) => SITES.filter((o) => o.parent === s.id);
const siteReady = (s) => s.stage < 5 && Object.entries(KIT[s.kind].cost[s.stage]).every(([k, n]) => (s.got[k] | 0) >= n);
function siteRect(s) { const K = KIT[s.kind], a = sW(s, -K.hx, -K.hz), b = sW(s, K.hx, K.hz + K.front); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
function siteGround(s, x, z) {   // what she can stand on at a site: the floor slab, the stone step, the entry stairs
  const K = KIT[s.kind], [lx, lz] = sL(s, x, z);
  if (Math.abs(lx) <= K.hx && Math.abs(lz) <= K.hz) return s.y + 0.2;
  if (s.kind !== 'house' || lz <= K.hz) return null;
  if (s.ramp && lz - K.hz < s.ramp.len && Math.abs(lx - K.door.x) < 0.7) return s.y + 0.2 - s.ramp.drop * (lz - K.hz) / s.ramp.len;
  return lz < K.hz + 0.5 && Math.abs(lx - K.door.x) < K.door.w ? s.y + 0.1 : null;
}
function siteFloorAt(x, z) { for (const s of SITES) if (s.stage > 0) { const K = KIT[s.kind], [lx, lz] = sL(s, x, z); if (Math.abs(lx) <= K.hx && Math.abs(lz) <= K.hz) return s.y + 0.2; } return null; }
function siteInterior(x, z, m = 0.65) { for (const s of SITES) if (s.stage >= 5) { const K = KIT[s.kind], [lx, lz] = sL(s, x, z); if (Math.abs(lx) <= K.hx - m && Math.abs(lz) <= K.hz - m) return s; } return null; }
function siteBlocks(x, z, obj) {   // loose pieces keep clear of a kit house; only furniture goes in, and only once the house is finished
  for (const s of SITES) {
    const K = KIT[s.kind], [lx, lz] = sL(s, x, z);
    if (Math.abs(lx) >= K.hx + 1 || lz <= -K.hz - 1 || lz >= K.hz + K.front + 1) continue;
    if (obj && siteInterior(x, z)) return '';
    return s.stage >= 5 ? (obj ? 'твърде близо до стената на къщата' : 'тук е къщата ти: вътре слагай само мебели') : 'тук се строи къща';
  }
  return '';
}
function siteCheck(kind, x, z, rot, par) {   // where the floor would sit, and '' or the one reason the blueprint may not stand here
  const K = KIT[kind], s = { x, z, rot }; let lo = 1e9, hi = -1e9;
  for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { const [wx, wz] = sW(s, a * K.hx, b * K.hz), h = terrainH(wx, wz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const y = par ? par.y : Math.round(hi * 100) / 100, R = (why) => ({ y, why });   // on the highest ground under it: the plinth hides the slope
  if (Math.max(Math.abs(x), Math.abs(z)) > 590) return R('твърде близо до края на долината');
  if (Math.hypot(x - P.pos.x, z - P.pos.z) > 32) return R('твърде далече е: ела по-близо');
  { const q = siteRect({ kind, x, z, rot }); if ([[x, z], [q[0], q[1]], [q[2], q[1]], [q[0], q[3]], [q[2], q[3]]].some(([a, b]) => TOWN.why(a, b))) return R(TOWN.WHY); }   // v24: houses go on her plot, not in the village
  if (lo < WATER + 0.15) return R('във водата не може');
  if (par ? lo < y - 1.3 : hi - lo > 1.0) return R('тук е твърде стръмно');
  if (par && hi > y + 0.2) return R('земята тук е по-висока от пода на къщата');
  if (!par && K.door) { const [dx, dz] = sW(s, K.door.x, K.hz + 1.3); if (y + 0.2 - terrainH(dx, dz) > 1.7) return R('пред входа е твърде стръмно: завърти къщата'); }
  const inRect = (wx, wz, m) => { const [lx, lz] = sL(s, wx, wz); return Math.abs(lx) < K.hx + m && lz > -K.hz - m && lz < K.hz + K.front + m; };
  if (near(x, z, 5, (n) => !n.dead && !n.fall && (n.solid || n.type === 'tree' || n.type === 'rock') && inRect(n.x, n.z, 0.25 + (n.r || 0.3))).length) return R('пречи дърво, камък или нещо от селото');
  for (const p of pieces) if (Math.abs(p.x - x) < 6 && Math.abs(p.z - z) < 6 && inRect(p.x, p.z, p.key ? 0.3 : 1) && !siteInterior(p.x, p.z)) return R(p.mine ? 'пречи нещо, което вече си построила' : 'твърде близо до селото');
  const A = siteRect({ kind, x, z, rot });
  for (const o of SITES) { const B = siteRect(o), m = o === par ? -0.05 : 0.3; if (A[0] < B[2] + m && A[2] > B[0] - m && A[1] < B[3] + m && A[3] > B[1] - m) return R('пречи друг строеж'); }
  return R('');
}
function extSockets() {   // free sides of her houses where an extension can still go
  const out = [];
  for (const par of SITES) if (par.kind === 'house') for (const [sk, [lx, q]] of Object.entries(KIT.house.sock)) {
    if (SITES.some((o) => o.parent === par.id && o.socket === sk)) continue;
    const [x, z] = sW(par, lx, 0); out.push({ par, sk, x, z, rot: (par.rot + q) % 4 });
  }
  return out;
}

// models: two small GLBs, fetched the first time a blueprint is shown or a saved site exists
const KITM = {};
function loadKit(kind) {
  const k = KITM[kind] || (KITM[kind] = {});
  if (!k.p) k.p = loadModel(KIT[kind].file, 'k').then((g) => { k.scene = g.scene; return g.scene; }, (e) => { console.warn('kit model', kind, e); k.failed = true; return null; });   // the same CSP-safe path as the heroine: JSON in, GLB parsed in memory
  return k.p;
}
function siteMat(s, name) {   // the game's toon look in the kit's colours; one set per house so each can be cut open on its own
  return s.mats[name] || (s.mats[name] = clouds(new THREE.MeshToonMaterial({ color: KCOL[name] ?? 0xd8c8a8, gradientMap: grad, side: THREE.FrontSide, clippingPlanes: [s.plane], ...(name === 'kit_glass' ? { emissive: 0x24405a, emissiveIntensity: 0.4 } : {}) })));
}
function siteFallback(s) {   // the models did not arrive: plain slabs from the collision numbers, so the house still stands and works
  const K = KIT[s.kind], g = new THREE.Group(), part = (st) => { const p = new THREE.Group(); p.userData.kit_stage = st; g.add(p); return p; };
  const slab = (b, m, p) => box(b[2] - b[0], b[5] - b[4], b[3] - b[1], (b[0] + b[2]) / 2, (b[4] + b[5]) / 2, (b[1] + b[3]) / 2, m, p);
  slab([-K.hx, -K.hz, K.hx, K.hz, -0.5, 0.2], siteMat(s, 'kit_stone'), part(1));
  const w = part(3); for (const b of K.walls) slab(b, siteMat(s, 'kit_plaster'), w);
  const r = part(4); for (const sg of [-1, 1]) { const o = box(K.hx * 2 + 0.5, 0.16, K.hz * 1.36, 0, 2.8 + K.hz * 0.4, sg * K.hz * 0.5, siteMat(s, 'kit_roof'), r); o.rotation.x = sg * 0.675; }
  return g;
}
function siteModel(s) {
  const k = KITM[s.kind]; if (s.model || !k || (!k.scene && !k.failed)) return;
  let m;
  if (k.scene) { m = k.scene.clone(true); m.traverse((o) => { if (o.isMesh) { o.material = siteMat(s, o.material.name); o.castShadow = true; o.receiveShadow = true; } }); }
  else m = siteFallback(s);
  renderer.localClippingEnabled = true;
  s.model = m; s.g.add(m); s.leaf = m.getObjectByName('house_small_s5_door_leaf') || null;
}
function siteBoxes(s) {   // walls from stage 3 (the doorways stay open), the chimney when finished, and the plinth as a wall from below
  const K = KIT[s.kind], L = [];
  if (s.stage > 0) L.push([-K.hx, -K.hz, K.hx, K.hz, -3, -0.3]);
  if (s.stage >= 3) {
    L.push(...K.walls);
    for (const [sk, sg] of Object.entries(K.side || {})) {
      const a = sg > 0 ? 2.3 : -2.5, b = a + 0.2;
      if (SITES.some((o) => o.parent === s.id && o.socket === sk)) L.push([a, -2, b, -0.55, 0.2, 2.8], [a, 0.55, b, 2, 0.2, 2.8], [a, -0.55, b, 0.55, 2.35, 2.8]); else L.push([a, -2, b, 2, 0.2, 2.8]);
    }
  }
  if (s.stage >= 5 && K.last) L.push(...K.last);
  s.roofBox = null;
  if (s.stage >= 4) { const [ax, az] = sW(s, -K.hx - 0.3, -K.hz - 0.3), [bx, bz] = sW(s, K.hx + 0.3, K.hz + 0.3); s.roofBox = new THREE.Box3(new V3(Math.min(ax, bx), s.y + 2.75, Math.min(az, bz)), new V3(Math.max(ax, bx), s.y + 2.8 + Math.min(K.hx, K.hz) * 0.8, Math.max(az, bz))); }   // for the camera only
  s.boxes = L.map(([x0, z0, x1, z1, y0, y1]) => { const a = sW(s, x0, z0), b = sW(s, x1, z1); return new THREE.Box3(new V3(Math.min(a[0], b[0]), s.y + y0, Math.min(a[1], b[1])), new V3(Math.max(a[0], b[0]), s.y + y1, Math.max(a[1], b[1]))); });
}
function siteClear(s) {   // nothing grows through the floor: plants and loose things under the house are gone for good
  const K = KIT[s.kind], inR = (wx, wz) => { const [lx, lz] = sL(s, wx, wz); return Math.abs(lx) < K.hx + 0.25 && Math.abs(lz) < K.hz + 0.25; };
  for (const n of near(s.x, s.z, 5, (n) => !n.removed && inR(n.x, n.z))) {
    if (n.type === 'tree' || n.type === 'rock') { n.dead = true; n.fall = 0; n.removed = true; n.respawn = 0; unindex(n); if (n.type === 'tree') { setTree(n); hide(stumps, n.i); } else setRock(n); continue; }
    if (n.solid) continue;
    if (n.type === 'flower') { n.dead = true; setFlower(n); } else if (n.type === 'ground') { n.dead = true; setGround(n); } else if (n.type === 'bush') { n.dead = true; hide(bushM, n.i); hide(berriesM, n.i); } else if (n.type === 'tree' && n.dead) hide(stumps, n.i); else continue;
    n.removed = true; n.respawn = 0; unindex(n);
  }
  try { const m4 = new THREE.Matrix4(); for (let k = 0; k < tufts.count; k++) { tufts.getMatrixAt(k, m4); if (inR(m4.elements[12], m4.elements[14])) hide(tufts, k); } } catch (e) { /* grass is decoration */ }
}
function siteBuild(s) {   // everything a site shows and blocks, from its saved numbers alone
  if (!s.g) {
    s.g = new THREE.Group(); s.g.position.set(s.x, s.y, s.z); s.g.rotation.y = s.rot * Math.PI / 2; scene.add(s.g);
    s.plane = new THREE.Plane(new V3(0, -1, 0), s.y + 9); s.mats = {}; s.cut = 9; s.shown = s.stage; s.anim = 0; s.swing = 0;
    siteClear(s);
  }
  const K = KIT[s.kind];
  if (s.shown === 0 && !s.pegs) {   // pegs and a rope around the plot, two taller poles where the door will be
    const g = s.pegs = new THREE.Group(), dy = (lx, lz) => { const [wx, wz] = sW(s, lx, lz); return terrainH(wx, wz) - s.y; };
    for (const [lx, lz] of [[-K.hx, -K.hz], [K.hx, -K.hz], [K.hx, K.hz], [-K.hx, K.hz]]) { const b = dy(lx, lz); box(0.1, 0.75 - b, 0.1, lx, (0.75 + b) / 2, lz, DARK, g); }
    for (const [lx, lz, w, d] of [[0, -K.hz, K.hx * 2, 0.04], [0, K.hz, K.hx * 2, 0.04], [-K.hx, 0, 0.04, K.hz * 2], [K.hx, 0, 0.04, K.hz * 2]]) box(w, 0.04, d, lx, 0.62, lz, M.rope, g);
    if (K.door) for (const sg of [-1, 1]) { const lx = K.door.x + sg * 0.6, b = dy(lx, K.hz); box(0.12, 1.5 - b, 0.12, lx, (1.5 + b) / 2, K.hz, WOOD, g); }
    if (K.door) box(1.32, 0.12, 0.08, K.door.x, 1.42, K.hz, WOOD, g);
    g.traverse((o) => { o.castShadow = false; }); s.g.add(g);
  }
  if (s.shown > 0 && s.pegs) { s.g.remove(s.pegs); s.pegs = null; }
  if (s.shown > 0 && !s.under) {   // a stone skirt below the plinth, and stairs when the ground falls away in front of the door
    const g = s.under = new THREE.Group(); box(K.hx * 2 - 0.08, 1.4, K.hz * 2 - 0.08, 0, -1.15, 0, STONE, g).castShadow = false;
    if (s.ramp) { const n = s.ramp.n, drop = s.ramp.drop; for (let k = 1; k <= n; k++) { const top = 0.2 - k * drop / (n + 1), bot = 0.2 - drop - 0.5; tbox(1.4, top - bot, 0.4, K.door.x, (top + bot) / 2, K.hz + 0.3 + k * 0.4, M.brick, g); } }
    s.g.add(g);
  }
  siteModel(s);
  if (s.model) for (const c of s.model.children) {
    const st = c.userData.kit_stage, v = /_wall_([EW])_(solid|doorway)$/.exec(c.name);
    c.visible = st !== undefined && st <= s.shown && (!v || (v[2] === 'doorway') === SITES.some((o) => o.parent === s.id && o.socket === v[1]));
  }
  siteBoxes(s);
}
function siteRamp(s) {   // the kit has one stone step; where the ground in front of the door is lower, stairs lead down to it
  s.ramp = null; if (s.kind !== 'house') return;
  const K = KIT.house, at = (d) => { const [wx, wz] = sW(s, K.door.x, K.hz + d); return s.y + 0.2 - terrainH(wx, wz); };
  let drop = at(1.3); if (drop < 0.45) return;
  let n = Math.min(8, Math.ceil(drop / 0.22)), len = 0.7 + n * 0.4; drop = Math.max(drop, at(len)); n = Math.min(8, Math.ceil(drop / 0.22)); len = 0.7 + n * 0.4;
  s.ramp = { n, len, drop };
}
function addSite(o) { const s = { id: o.id, kind: o.kind, x: o.x, z: o.z, y: o.y, rot: o.rot, stage: o.stage, got: o.got, parent: o.parent ?? null, socket: o.socket ?? null }; SITES.push(s); siteRamp(s); siteBuild(s); const par = siteById(s.parent); if (par) siteBuild(par);
  loadKit(s.kind).then(() => { if (SITES.includes(s)) siteBuild(s); }); return s; }
const saveSites = () => SITES.map((s) => ({ id: s.id, kind: s.kind, x: s.x, z: s.z, y: s.y, rot: s.rot, stage: s.stage, got: s.got, parent: s.parent, socket: s.socket }));
function loadSites(list) {   // an old save has no sites; a damaged entry is skipped, never a reason to lose the rest
  if (!Array.isArray(list)) return;
  for (const o of list) {
    if (!o || !KIT[o.kind] || ![o.x, o.z, o.y].every(Number.isFinite) || SITES.some((s) => s.id === o.id)) continue;
    const stage = clamp(o.stage | 0, 0, 5), got = {};
    if (stage < 5) for (const [k, n] of Object.entries(KIT[o.kind].cost[stage])) { const v = Math.min(n, Math.max(0, (o.got && o.got[k]) | 0)); if (v) got[k] = v; }
    addSite({ id: o.id, kind: o.kind, x: o.x, z: o.z, y: o.y, rot: ((o.rot | 0) % 4 + 4) % 4, stage, got, parent: o.parent, socket: o.socket });
  }
}

// blueprint mode: a real-size ghost she moves, turns and then confirms with its own button; no touch on the world ever places it
const BP = { on: false, kind: 'house', rot: 0, pt: null, pin: false, hold: false, ghost: null, arrow: null, ok: false, why: '', x: 0, z: 0, y: 0, r: 0, par: null, sk: null, txt: '' };
const BPM = new THREE.MeshBasicMaterial({ color: 0x8fff8a, transparent: true, opacity: 0.32, depthWrite: false });
const BPL = new THREE.LineBasicMaterial({ color: 0x8fff8a, transparent: true, depthTest: false });
const BPD = new THREE.MeshBasicMaterial({ color: 0xffd65a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
function bpGhost() {
  if (BP.ghost) scene.remove(BP.ghost);
  const K = KIT[BP.kind], g = BP.ghost = new THREE.Group(); BP.arrow = null;
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(K.hx * 2, 2.8, K.hz * 2)), BPL); e.position.y = 1.4; e.renderOrder = 9; g.add(e);
  if (KITM[BP.kind]?.scene) {
    const m = KITM[BP.kind].scene.clone(true);
    m.traverse((o) => { if (o.isMesh) { o.material = BPM; o.castShadow = false; o.receiveShadow = false; } });
    for (const c of m.children) if (/_doorway$/.test(c.name)) c.visible = false;
    g.add(m);
  } else { const b = new THREE.Mesh(new THREE.BoxGeometry(K.hx * 2, 2.8, K.hz * 2), BPM); b.position.y = 1.4; g.add(b); }
  if (K.door) {   // the entrance: a bright door frame and an arrow on the ground walking into it
    const d = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.15, 0.3), BPD); d.position.set(K.door.x, 0.2 + 1.075, K.hz - 0.1); d.renderOrder = 10; g.add(d);
    const sh = new THREE.Shape(); sh.moveTo(0, 0.9); sh.lineTo(0.6, 0); sh.lineTo(0.24, 0); sh.lineTo(0.24, -1.1); sh.lineTo(-0.24, -1.1); sh.lineTo(-0.24, 0); sh.lineTo(-0.6, 0); sh.closePath();
    const a = BP.arrow = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), BPD); a.position.set(K.door.x, 0.35, K.hz + 1.5); a.renderOrder = 10; g.add(a);   // shape +y lies along -z: the tip points at the door
  } else { const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.15, 1.1), BPD); d.position.set(-K.hx, 0.2 + 1.075, 0); d.renderOrder = 10; g.add(d); }
  scene.add(g);
}
function startBlueprint(kind, at) {   // at: {x, z, rot} pins the spot (tests); in play the spot follows her aim
  if (!KIT[kind] || P.state !== 'play') return false;
  if (kind === 'ext' && !extSockets().length) { toast('Първо ти трябва къща', 'пристройката се долепя до Малката къща'); SFX.play('no'); return false; }
  if (BM.on) setBuild(false); closeOthers(); openBook(false); if (DR.on) openDraw(false); aimOff(); if (AUTO.on) setAuto(false);
  Object.assign(BP, { on: true, kind, rot: at ? ((at.rot | 0) % 4 + 4) % 4 : BP.rot, pt: at ? { x: at.x, z: at.z } : null, pin: !!at, hold: false, why: '', ok: false, txt: '' });
  ptr.ok = false; document.body.classList.add('blueprint'); $('bp')?.classList.add('on');
  bpGhost(); if (!KITM[kind]?.scene) loadKit(kind).then((sc) => { if (sc && BP.on && BP.kind === kind) bpGhost(); });
  updateBlueprint(); SFX.play('ui');
  toast(`Чертеж: ${KIT[kind].name}`, kind === 'ext' ? 'погледни към страната на къщата, после „Потвърди мястото“' : TOUCH ? 'докосни земята, завърти, после „Потвърди мястото“' : 'посочи мястото и кликни, за да го заковеш · R: завърти · Enter: потвърди');
  return true;
}
function endBlueprint() { if (!BP.on) return; BP.on = false; BP.pt = null; BP.pin = false; if (BP.ghost) { scene.remove(BP.ghost); BP.ghost = null; } document.body.classList.remove('blueprint'); $('bp')?.classList.remove('on'); }
function rotBlueprint() { if (!BP.on) return; if (BP.kind === 'ext') BP.alt = (BP.alt | 0) + 1; else BP.rot = (BP.rot + 1) % 4; SFX.play('ui'); updateBlueprint(); }   // an extension has no free turn: it goes to the next side of the house
function updateBlueprint() {
  if (!BP.on || !BP.ghost) return;
  if (!BP.pin && !BP.hold && !TOUCH && P.state === 'play' && (PL.on || ptr.mx >= 0)) { const r = PL.on ? pickWorld(innerWidth / 2, innerHeight / 2) : pickWorld(ptr.mx, ptr.my); if (r) BP.pt = { x: r.p.x, z: r.p.z }; }
  const f = fwdOf(P.yaw), a = BP.pt || { x: P.pos.x + f.x * 6, z: P.pos.z + f.z * 6 };
  let x = Math.round(a.x * 2) / 2, z = Math.round(a.z * 2) / 2, rot = BP.rot, par = null, sk = null;
  if (BP.kind === 'ext') {   // it jumps to the nearest free side of a house she looks at
    const L = extSockets().sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)), c = L[(BP.alt | 0) % Math.max(1, L.length)];
    if (!c) { endBlueprint(); return; }
    ({ x, z, rot, par, sk } = c);
  }
  const c = siteCheck(BP.kind, x, z, rot, par);
  Object.assign(BP, { x, z, y: c.y, r: rot, par, sk, why: c.why, ok: !c.why });
  BP.ghost.position.set(x, c.y, z); BP.ghost.rotation.y = rot * Math.PI / 2;
  const col = BP.ok ? 0x8fff8a : 0xff5a5a; BPM.color.set(col); BPL.color.set(col); BPM.opacity = (BP.ok ? 0.3 : 0.42) + Math.sin(clock * 5) * 0.06;
  if (BP.arrow) BP.arrow.position.z = KIT[BP.kind].hz + 1.5 + Math.sin(clock * 4) * 0.22;
  const txt = BP.why ? `✕ ${BP.why}` : BP.kind === 'ext' ? 'Жълтото е вратата към къщата' : 'Стрелката сочи входа';
  if (txt !== BP.txt && $('bpt')) { BP.txt = txt; $('bpt').textContent = txt; $('bpt').className = BP.why ? 'no' : ''; $('bp').querySelector('[data-a=ok]').disabled = !BP.ok; }
}
let siteN = 0;
function confirmSite() {   // the only way a blueprint becomes a site; the place is checked again here, and leaving the mode makes a second press do nothing
  if (!BP.on) return null;
  updateBlueprint(); if (!BP.on) return null;
  if (!BP.ok && BP.why === TOWN.WHY) { TOWN.toPlot(); return null; }   // v24
  if (!BP.ok) { toast('Тук не може', BP.why); SFX.play('no'); return null; }
  const id = Math.max(siteN, ...SITES.map((s) => s.id | 0)) + 1; siteN = id;
  const s = addSite({ id, kind: BP.kind, x: BP.x, z: BP.z, y: BP.y, rot: BP.r, stage: 0, got: {}, parent: BP.par ? BP.par.id : null, socket: BP.sk });
  endBlueprint(); save(); SFX.play('place'); burst(new V3(s.x, s.y + 0.6, s.z), [0xffd65a, 0xffffff], 16, { up: 2, life: 0.8 });
  toast('Мястото е отбелязано', `донеси материали при колчетата и натисни „${TOUCH ? 'Действие' : 'F'}“`);
  return s;
}
$('bp')?.addEventListener('mousedown', (e) => e.preventDefault());   // no focus on a button: Enter must only confirm
$('bp')?.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a === 'rot') rotBlueprint(); else if (a === 'ok') confirmSite(); else if (a === 'no') { endBlueprint(); SFX.play('ui'); } });

// the site: carry materials in, then build the stage. Every count comes from the saved numbers and each change is saved in the same call.
const SITE = { cur: null, room: null };
function deliver(s) {   // moves what she carries and the stage still needs; a second call finds nothing left to move
  if (!s || s.stage >= 5 || s.anim > 0) return 0;
  let moved = 0;
  for (const [k, n] of Object.entries(KIT[s.kind].cost[s.stage])) { const m = Math.min(inv[k] | 0, n - (s.got[k] | 0)); if (m > 0) { give(k, -m); s.got[k] = (s.got[k] | 0) + m; moved += m; } }
  if (moved) { save(); SFX.play('place'); burst(new V3(s.x, s.y + 0.8, s.z), [0xd59a62, 0xaaaeb8], 8, { up: 2, life: 0.5 }); }
  return moved;
}
function buildStage(s, now) {   // the stage counts as built, and is saved, before the hammering starts: a repeat or a reload cannot build or charge twice
  if (!s || s.stage >= 5 || s.anim > 0 || !siteReady(s)) return false;
  s.stage++; s.got = {}; s.anim = now ? 0.001 : 1.6; s.tick = 0; save(); siteBoxes(s);
  if (SITE.cur === s) openSite(null);
  return true;
}
function removeSite(s) {   // only a marked plot can be taken back; what was carried in returns to the bag
  if (!s || s.stage > 0 || siteKids(s).length) return false;
  for (const [k, n] of Object.entries(s.got)) give(k, n | 0);
  scene.remove(s.g); for (const m of Object.values(s.mats)) m.dispose(); SITES.splice(SITES.indexOf(s), 1);
  const par = siteById(s.parent); if (par) siteBuild(par);
  if (SITE.cur === s) openSite(null); save(); SFX.play('remove'); return true;
}
function renderSite() {
  const s = SITE.cur; if (!s || !$('site')) return;
  if (s.stage >= 5 || !SITES.includes(s)) { openSite(null); return; }
  const K = KIT[s.kind], need = K.cost[s.stage], n = s.stage + 1, ready = siteReady(s), can = Object.entries(need).some(([k, v]) => inv[k] > 0 && (s.got[k] | 0) < v);
  $('sitet').textContent = `${K.name} · етап ${n} от 5: ${STAGE[n]}`;
  $('siteb').innerHTML = `<div class="sdots">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= s.stage ? 'on' : k === n ? 'cur' : ''}">${STAGE[k]}</i>`).join('')}</div><ul id="sitel">`
    + Object.entries(need).map(([k, v]) => { const g = s.got[k] | 0; return `<li class="${g >= v ? 'ok' : ''}">${ic(k, 30)}<div><b>${Cap(ITEMS[k][1])}</b><small>внесено ${g} от ${v}${g >= v ? ' ✓' : ` · носиш ${Math.min(inv[k], 999)}`}</small></div></li>`; }).join('')
    + `</ul><div class="sbtn">${ready ? '<button class="btn" data-a="build">🔨 Построй етапа</button>' : `<button class="btn" data-a="give"${can ? '' : ' disabled'}>Внеси</button>`}${s.stage === 0 && !siteKids(s).length ? '<button class="btn alt" data-a="del">Махни чертежа</button>' : ''}</div>`
    + (ready || can ? '' : '<p class="sub">Нямаш от нужното в раницата. Донеси го и ела пак.</p>');
}
function openSite(s) {
  if (!$('site')) return;
  if (s) { closeOthers('site'); if (BM.on) setBuild(false); if (BP.on) endBlueprint(); aimOff(); }
  SITE.cur = s || null; $('site').classList.toggle('on', !!s); if (s) { renderSite(); SFX.play('ui'); }
}
$('siteclose')?.addEventListener('click', () => openSite(null));
$('siteb')?.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.a, s = SITE.cur; if (!a || !s) return;
  if (a === 'give') { if (deliver(s)) renderSite(); else SFX.play('no'); }
  else if (a === 'build') { if (!buildStage(s)) SFX.play('no'); }
  else if (a === 'del') { if (removeSite(s)) toast('Чертежът е махнат', 'внесеното се върна в раницата'); }
});
function siteConsider(consider) {   // an unfinished site answers the use action from anywhere along its edge
  for (const s of SITES) {
    if (s.stage >= 5 || s.anim > 0 || Math.abs(s.x - P.pos.x) > 8 || Math.abs(s.z - P.pos.z) > 8) continue;
    const K = KIT[s.kind], [lx, lz] = sL(s, P.pos.x, P.pos.z), [wx, wz] = sW(s, clamp(lx, -K.hx, K.hx), clamp(lz, -K.hz, K.hz));
    consider(s, wx, wz, 2.2, `Строеж: ${K.name} (${STAGE[s.stage + 1].toLowerCase()})`, () => openSite(s));
  }
}
const siteIn = (s) => { const K = KIT[s.kind], [lx, lz] = sL(s, P.pos.x, P.pos.z); return Math.abs(lx) < K.hx && Math.abs(lz) < K.hz && P.pos.y > s.y - 0.4 && P.pos.y < s.y + 2.7; };
function updateSites(dt) {
  if (!SITES.length) return;
  if (SITE.cur && Math.hypot(SITE.cur.x - P.pos.x, SITE.cur.z - P.pos.z) > 9) openSite(null);
  const inRoot = new Set(); let room = null;
  for (const s of SITES) if (s.stage >= 3 && siteIn(s)) { inRoot.add(s.parent ?? s.id); room = s; }
  for (const s of SITES) {
    s.inside = inRoot.has(s.parent ?? s.id);
    if (s.anim > 0) {   // hammering and dust, then the new stage stands
      s.anim -= dt; s.tick -= dt; const K = KIT[s.kind];
      if (s.tick <= 0 && s.anim > 0) { s.tick = 0.3; SFX.play('chop'); const [wx, wz] = sW(s, (rnd() - 0.5) * K.hx * 2, (rnd() - 0.5) * K.hz * 2); burst(new V3(wx, s.y + 0.4 + rnd() * 1.6, wz), [0xe6dcc8, 0xffffff, 0xd59a62], 9, { up: 1.5, life: 0.7 }); shake(0.04, s); }
      if (s.anim <= 0) {
        s.anim = 0; s.shown = s.stage; siteBuild(s); SFX.play(s.stage >= 5 ? 'quest' : 'place'); burst(new V3(s.x, s.y + 1.5, s.z), [0xffd65a, 0xffffff], 22, { up: 3, life: 0.9 });
        if (s.stage >= 5) toast(`${K.name}: готово!`, s.kind === 'house' ? 'влез през вратата и подреди с мебели от „Строй“' : 'стаята е свързана с къщата'); else toast(`Готово: ${STAGE[s.stage].toLowerCase()}`, `следва ${STAGE[s.stage + 1].toLowerCase()} · етап ${s.stage + 1} от 5`);
        if (BM.on) renderBuild();
      }
    }
    const want = 9;   // v22: the house stays whole when she is inside (no more cut at table height); the camera comes in with her
    if (Math.abs(s.cut - want) > 0.01) { s.cut = lerp(s.cut, want, Math.min(1, 7 * dt)); s.plane.constant = s.y + s.cut; }
    if (s.leaf) { const [dx, dz] = sW(s, KIT.house.door.x, KIT.house.hz), open = s.shown >= 5 && Math.hypot(dx - P.pos.x, dz - P.pos.z) < 2.4 ? 1 : 0; if (Math.abs(s.swing - open) > 0.005) { s.swing = lerp(s.swing, open, Math.min(1, 6 * dt)); s.leaf.rotation.y = -1.75 * s.swing; } }
  }
  SITE.room = room;
}
// build mode
const BM = { on: false, type: 'floor', rot: 0, ghost: null, ok: false, target: null, why: '', aim: null, aimT: 0 };
function renderBuild() {
  const L = Object.entries(PIECES).filter(([k]) => !CRAFT.locked(k)), btn = ([k, p]) => isFurn(k)
    ? `<button data-p="${k}" class="${BM.type === k ? 'sel' : ''} ${inv['f_' + k] > 0 ? '' : 'no'}">${icon('b_' + k, 18)}${p.name}<small>имаш ${inv['f_' + k]}</small></button>`
    : `<button data-p="${k}" class="${BM.type === k ? 'sel' : ''} ${has(p.cost) ? '' : 'no'}">${icon('b_' + k, 18)}${p.name}<small>${costHTML(p.cost, 13)}</small></button>`;
  const fu = L.filter(([k]) => isFurn(k)), stn = L.filter(([k]) => STATIONS_T.includes(k));
  $('build').innerHTML = L.filter(([k]) => !isFurn(k) && !STATIONS_T.includes(k)).map(btn).join('')
    + (fu.length ? `<span class="bsep">Мебели (от тезгяха)</span>` + fu.map(btn).join('') : '')
    + (stn.length ? `<span class="bsep">Работилници</span>` + stn.map(btn).join('') : '')
    + `<span class="bsep">Чертежи</span><button data-bp="house">🏠 ${KIT.house.name}<small>на етапи</small></button>${extSockets().length ? `<button data-bp="ext">🏡 ${KIT.ext.name}<small>до къщата</small></button>` : ''}`
    + `<button data-a="rot">↻ Завърти</button><button data-a="del">✕ Махни</button><button data-a="done">Готово</button>`;
}
$('build').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  SFX.play('ui');
  if (b.dataset.bp) { startBlueprint(b.dataset.bp); return; }
  if (b.dataset.p) { BM.type = b.dataset.p; BM.aim = null; makeGhost(); renderBuild(); }
  else if (b.dataset.a === 'rot') BM.rot = (BM.rot + 1) % 16;
  else if (b.dataset.a === 'del') removeAtTarget();
  else if (b.dataset.a === 'done') setBuild(false);
});
const GHOST = new THREE.MeshBasicMaterial({ color: 0x8fff8a, transparent: true, opacity: 0.45, depthWrite: false });
function makeGhost() {
  if (BM.ghost) scene.remove(BM.ghost);
  const g = new THREE.Group(); buildMesh(BM.type, g); g.traverse((o) => { if (o.isMesh) { o.material = GHOST; o.castShadow = false; } }); scene.add(g); BM.ghost = g;
}
function setBuild(on) {
  if (on && BP.on) endBlueprint(); BM.on = on; ptr.ok = false; BM.aim = null; BM.why = ''; $('build').classList.toggle('on', on); document.body.classList.toggle('building', on);
  const big = document.querySelector('.tb.big'), bb = document.querySelector('.tb[data-k=KeyB]');
  if (big) big.textContent = on ? 'Сложи' : 'Действие'; if (bb) bb.textContent = on ? 'Готово' : 'Строй';
  cellMark.visible = edgeMark.visible = false;
  if (on && TOWN.buildWhy(P.pos.x, P.pos.z)) setTimeout(() => BM.on && TOWN.toPlot(true), 1200);   // v24: in the village: show her the way to her plot
  if (on) { renderBuild(); makeGhost(); aimOff(); toast('Строене', TOUCH ? 'докосни мястото: първо се показва, второто докосване слага' : 'посочи и кликни · колелце: какво да строиш'); }
  else if (BM.ghost) { scene.remove(BM.ghost); BM.ghost = null; }
  SFX.play('ui');
}
const OBJR = [0, 1, 4, 5];   // R walks an object through four facings
function buildTarget() {
  const P0 = PIECES[BM.type], reach = P0.edge ? 1.3 : BM.type === 'roof' ? 0.6 : 2.4;   // walls go on the edge she faces, a roof over her head, the rest one step ahead
  const f = fwdOf(P.yaw);
  let tx = P.pos.x + f.x * reach, tz = P.pos.z + f.z * reach;
  if (ptrValid(16)) { tx = ptr.p.x; tz = ptr.p.z; }
  if (FREE(BM.type)) { const i = tx / CELL, j = tz / CELL; return { i, j, r: 10 + (BM.rot % 16), er: 0, tx, tz, k: `${BM.type}|${Math.round(tx * 2)}|${Math.round(tz * 2)}|${BM.rot % 16}`, free: true }; }   // v22: furniture goes exactly where she points, turned in sixteen steps
  const q = LAYER[BM.type] === 'obj' && siteInterior(tx, tz) ? 0.5 : CELL, i = Math.round(tx / q) * q / CELL, j = Math.round(tz / q) * q / CELL, dx = tx - i * CELL, dz = tz - j * CELL;
  const er = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 0 : 2);   // the edge of the cell nearest to the spot she points at; R never moves it
  const r = P0.edge ? er : LAYER[BM.type] === 'obj' ? OBJR[BM.rot % 4] : BM.rot % 2;
  return { i, j, r, er, tx, tz, k: `${BM.type}|${i}|${j}|${P0.edge ? er : ''}` };
}
function whyNot(t) {   // '' when the selected piece may stand on the target, else one short line that says why not
  const type = BM.type, P0 = PIECES[type], x = t.i * CELL, z = t.j * CELL;
  { const e = P0.edge ? edgePos(t.i, t.j, t.r) : null, w = TOWN.buildWhy(e ? e.x : t.free ? t.tx : x, e ? e.z : t.free ? t.tz : z); if (w) return w; }   // v24: in the village only on her own floor
  const blocked = (px, pz, r) => near(px, pz, r, (n) => !n.dead && !n.fall && (n.solid || n.type === 'tree' || n.type === 'rock')).length > 0;
  if (P0.edge) {
    const e = edgePos(t.i, t.j, t.r);
    if (pieces.some((p) => p.key === e.key)) return 'тук вече има нещо';
    if (floorOf(t.i, t.j, false) || floorOf(e.i2, e.j2, false)) return 'това е чужда къща';
    const sup = floorOf(t.i, t.j, true) || floorOf(e.i2, e.j2, true), ax = e.rot ? 0 : 0.8, az = e.rot ? 0.8 : 0, hs = [-1, 0, 1].map((k) => terrainH(e.x + ax * k, e.z + az * k));
    if (hs[1] < WATER + 0.2) return 'във водата не може';
    if ([-1, 0, 1].some((k) => blocked(e.x + ax * k, e.z + az * k, 0.25))) return 'пречи дърво, камък или нещо от селото';
    if (!sup && Math.max(...hs) - Math.min(...hs) > 0.9) return 'тук е твърде стръмно';
    return siteBlocks(e.x, e.z, false);
  }
  if (t.free) return whyNotFree(t);
  if (floorOf(t.i, t.j, false)) return 'това е чужда къща';
  if (pieces.some((p) => p.i === t.i && p.j === t.j && LAYER[p.type] === LAYER[type] && !PIECES[p.type].edge)) return 'тук вече има нещо';
  if (LAYER[type] === 'obj' && pieces.some((p) => LAYER[p.type] === 'obj' && Math.hypot(p.x - x, p.z - z) < 0.95)) return 'тук вече има нещо';
  const sb = siteBlocks(x, z, LAYER[type] === 'obj'); if (sb) return sb;
  if (type === 'roof') {
    const ks = [0, 1, 2, 3].map((k) => edgePos(t.i, t.j, k).key);
    return floorOf(t.i, t.j, true) || pieces.some((q) => q.mine && q.key && q.type !== 'fence' && ks.includes(q.key)) ? '' : 'покривът иска под или стена';
  }
  const inHouse = siteFloorAt(x, z) !== null;
  if (!inHouse && terrainH(x, z) < WATER + (type === 'path' ? 0.05 : 0.2)) return type === 'path' ? 'във водата не може: земната руна прави камък за стъпване' : 'във водата не може';
  if (!inHouse && blocked(x, z, 1.05)) return 'пречи дърво, камък или нещо от селото';
  if (type === 'floor') { const lo = cornersMin(x, z); if (cornersMax(x, z) - lo > 1.6 || floorLevel(t.i, t.j) - lo > 3) return 'тук е твърде стръмно'; }
  else if (type !== 'path' && !inHouse && !pieces.some((q) => q.i === t.i && q.j === t.j && (q.type === 'floor' || q.type === 'path')) && cornersMax(x, z, 0.7) - cornersMin(x, z, 0.7) > 1.0) return 'тук е твърде стръмно';
  return '';
}
const canPlace = (t) => !whyNot(t);
const footOf = (type, r) => { const ob = OBOX[type] || (type === 'rug' ? [0.9, 0.6] : [0.4, 0.4]), a = objYaw(r), cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)); return [cs * ob[0] + sn * ob[1], sn * ob[0] + cs * ob[1]]; };   // the box round it, turned
function whyNotFree(t) {   // v22: a piece of furniture or a workshop may stand anywhere it fits: not in a wall, not on another, not in water
  const type = t.k.split('|')[0], x = t.tx, z = t.tz, [hx, hz] = footOf(type, t.r), base = pieceBase(type, t.i, t.j, t.r);
  if (pieces.some((p) => !p.mine && (p.type === 'floor') && Math.abs(p.x - x) <= 1 && Math.abs(p.z - z) <= 1)) return 'това е чужда къща';
  const onSite = siteFloorAt(x, z) !== null;
  if (onSite) { if (!siteInterior(x, z, 0.22)) return SITES.some((q) => q.stage >= 5 && siteFloorAt(x, z) !== null) ? 'твърде близо до стената на къщата' : 'тук се строи къща'; }   // inside her house it may stand right against a wall
  else { const sb = siteBlocks(x, z, true); if (sb) return sb; }
  for (const p of pieces) {
    if (p.key || p.type === 'floor' || p.type === 'path' || p.type === 'roof' || (LAYER[p.type] === 'rug') !== (LAYER[type] === 'rug')) continue;
    const [ex, ez] = footOf(p.type, p.r); if (Math.abs(p.x - x) < hx + ex - 0.06 && Math.abs(p.z - z) < hz + ez - 0.06) return 'тук вече има нещо';
  }
  for (const b of boxesNear(x, z, 2)) if (b.max.y > base + 0.35 && b.min.y < base + 1.6 && b.max.y - b.min.y < 5.9 && x + hx > b.min.x + 0.04 && x - hx < b.max.x - 0.04 && z + hz > b.min.z + 0.04 && z - hz < b.max.z - 0.04 && !pieces.some((p) => !p.key && p.boxes.includes(b))) return 'пречи стена';
  if (!onSite) {
    if (terrainH(x, z) < WATER + 0.2) return 'във водата не може';
    if (near(x, z, Math.max(hx, hz) + 0.6, (n) => !n.dead && !n.fall && (n.solid || n.type === 'tree' || n.type === 'rock')).length) return 'пречи дърво, камък или нещо от селото';
    const fl = pieces.some((q) => (q.type === 'floor' || q.type === 'path') && Math.abs(q.x - x) <= 1 && Math.abs(q.z - z) <= 1);
    if (!fl && cornersMax(x, z, 0.7) - cornersMin(x, z, 0.7) > 1.0) return 'тук е твърде стръмно';
  }
  return '';
}
function updateGhost() {
  updateBlueprint();
  if (!BM.on || !BM.ghost) return;
  if (!TOUCH && P.state === 'play' && (PL.on || ptr.mx >= 0)) {   // she or the camera may have moved under a still mouse: pick again every frame
    const r = PL.on ? pickWorld(innerWidth / 2, innerHeight / 2) : pickWorld(ptr.mx, ptr.my);
    if (r) { ptr.p.copy(r.p); ptr.ok = true; ptr.src = 'mouse'; ptr.t = performance.now(); } else if (PL.on) ptr.ok = false;
  }
  const t = buildTarget(); BM.target = t; BM.why = whyNot(t); BM.ok = !BM.why && (isFurn(BM.type) ? inv['f_' + BM.type] > 0 : has(PIECES[BM.type].cost));
  GHOST.color.set(BM.ok ? 0x8fff8a : 0xff5a5a); GHOST.opacity = (BM.ok ? 0.38 : 0.5) + Math.sin(clock * 6) * 0.12;
  const base = pieceBase(BM.type, t.i, t.j, t.r);
  if (PIECES[BM.type].edge) { const e = edgePos(t.i, t.j, t.r); BM.ghost.position.set(e.x, base, e.z); BM.ghost.rotation.y = e.rot; edgeMark.position.set(e.x, base + 0.08, e.z); edgeMark.rotation.y = e.rot; edgeMark.visible = true; }
  else { BM.ghost.position.set(t.i * CELL, base, t.j * CELL); BM.ghost.rotation.y = objYaw(t.r); edgeMark.visible = false; }
  const cf = floorOf(t.i, t.j);
  cellMark.position.set(t.i * CELL, (cf ? cf.top : BM.type === 'floor' ? base + 0.2 : siteFloorAt(t.i * CELL, t.j * CELL) ?? cornersMax(t.i * CELL, t.j * CELL, 0.9)) + 0.06, t.j * CELL); cellMark.visible = true;
  cellMark.material.color.set(BM.ok ? 0xffffff : 0xff8a8a); edgeMark.material.color.set(BM.ok ? 0xffe07a : 0xff8a8a);
  if (t.free) cellMark.visible = false;
}
function placeAtTarget() {   // target and rules are read again in the call that pays: a repeat in the same frame finds the place taken and charges nothing
  if (!BM.on || BP.on) return false;
  const fu = isFurn(BM.type), t = buildTarget(), cost = fu ? { ['f_' + BM.type]: 1 } : PIECES[BM.type].cost, why = whyNot(t); BM.target = t; BM.aim = null; BM.aimPt = null;
  if (why === TOWN.WHY) { BM.ok = false; TOWN.toPlot(); return false; }   // v24: a friendly no, and the way to her plot
  if (why || !has(cost)) { BM.ok = false; toast(why ? 'Тук не може' : fu ? `Нямаш ${PIECES[BM.type].name.toLowerCase()}` : 'Не стигат материали', why || (fu ? 'прави се на тезгяха: твоя или на Тошо' : costHTML(cost, 18))); SFX.play('no'); return false; }
  const p = makePiece(BM.type, t.i, t.j, t.r, true); pay(cost); SFX.play('place');
  if (p.type === 'floor' || p.type === 'path') relevel();
  burst(new V3(p.x, p.base + 0.5, p.z), [0xd59a62, 0xffffff], 10, { up: 2, life: 0.6 });
  renderBuild(); renderQuest(); save(); return true;
}
function removeAtTarget() {   // the selected kind first, then what stands on the cell, the wall on the edge she points at, the roof, and last the floor
  if (!BM.on || BP.on) return;
  const t = buildTarget(), ek = edgePos(t.i, t.j, t.er).key, mine = pieces.filter((q) => q.mine), here = (q) => !q.key && q.i === t.i && q.j === t.j;
  const p = mine.find((q) => q.type === BM.type && (q.key ? q.key === ek : here(q))) || mine.find((q) => here(q) && LAYER[q.type] === 'obj') || mine.filter((q) => LAYER[q.type] === 'obj' && Math.hypot(q.x - t.tx, q.z - t.tz) < 0.7)[0] || mine.find((q) => LAYER[q.type] === 'rug' && (([hx, hz]) => Math.abs(q.x - t.tx) < hx && Math.abs(q.z - t.tz) < hz)(footOf(q.type, q.r))) || mine.find((q) => q.key === ek)
    || mine.find((q) => here(q) && q.type === 'roof') || mine.find((q) => here(q) && LAYER[q.type] === 'ground')
    || mine.filter((q) => q.key && Math.hypot(q.x - t.tx, q.z - t.tz) < 1.1).sort((a, b) => Math.hypot(a.x - t.tx, a.z - t.tz) - Math.hypot(b.x - t.tx, b.z - t.tz))[0];
  if (!p) { toast('Няма какво да махна', 'посочи построено от теб'); SFX.play('no'); return; }
  if (p.type === 'floor') {   // nothing may be left hanging: what stands on the floor, and walls that have no other floor to lean on, go first
    const ks = [0, 1, 2, 3].map((k) => edgePos(p.i, p.j, k)), dep = mine.some((q) => q !== p && !q.key && q.i === p.i && q.j === p.j) || ks.some((e) => !floorOf(e.i2, e.j2, true) && mine.some((q) => q.key === e.key && q.type !== 'fence'));
    if (dep) { toast('Първо махни каквото стои на пода', 'стени, врати, покрив и мебели върху него'); SFX.play('no'); return; }
  }
  SFX.play('remove'); burst(new V3(p.x, p.base + 0.6, p.z), [0xd59a62, 0xffffff], 10, { up: 2, life: 0.6 });
  if (isFurn(p.type)) give('f_' + p.type, 1);   // v22: furniture goes back into the bag, whole
  else if (!p.stone) Object.entries(PIECES[p.type].cost).forEach(([k, n]) => give(k, n));   // a stone conjured by the earth rune cost nothing
  if (STATIONS_T.includes(p.type)) CRAFT.stationGone(p);
  removePiece(p); if (p.type === 'floor' || p.type === 'path') relevel(); roofDirty = true; BM.aim = null; renderBuild(); save();
}


// ---------------- interaction ----------------
function startAct(name, dur, o = {}) {
  P.act = { name, t: 0, dur, at: o.at ?? 0.5, hit: o.hit, hits: o.hits || 1, n: 0, end: o.end, face: o.face, atk: o.atk, tool: o.tool, bow: o.bow, aim: o.aim, mob: !!o.mob, lock: o.lock, layer: false, tick: o.tick };
  if (o.face !== undefined) P.yaw = o.face;
  if (!o.mob) { P.vel.x = P.vel.z = 0; stopUp(0.1); }
  const moving = P.ride || Math.hypot(P.vel.x, P.vel.z) > 0.8;   // v23: on the move or in the saddle the blow is only in her arms; the legs go on
  if (o.mob && moving && actions[name + '@U']) { P.act.layer = true; playUp(name, { speed: o.speed ?? 1 }); }
  else { stopUp(0.1); play(name, { once: !o.loop, fade: 0.15, restart: true, speed: o.speed ?? 1 }); }
}
function interactTarget(skipLocked) {   // skipLocked: the auto mode does not stand in front of a tree she has no axe for
  const fw = fwdOf(P.yaw); let best = null, bs = 1e9;
  const ax = CRAFT.axe(), pk = CRAFT.pick();
  const consider = (o, x, z, reach, label, fn, pen = 0) => {
    const d = new V3(x - P.pos.x, 0, z - P.pos.z), L = d.length(); if (L > reach) return;
    const a = L < 0.4 ? 0 : Math.acos(clamp(d.dot(fw) / L, -1, 1)); if (a > 1.2) return;
    // a tree she cannot cut (pen) never gets the crosshair bonus, so the twig at its foot wins
    const aimed = CAM.mode === 'first' && (o === ptr.obj || (o.type === 'ground' && ptr.ok && Math.hypot(ptr.p.x - x, ptr.p.z - z) < 0.9));
    const s = L + a * 1.5 + pen - (aimed && !pen ? 3 : 0); if (s < bs) { bs = s; best = { o, x, z, label, fn }; }
  };
  if (npc.g) consider(npc, npc.pos.x, npc.pos.z, 2.6, 'Говори с Баба Роза', talk, DEMO.L && DEMO.a?.o === npc ? 2.5 : 0);   // while Роза teaches, the tree or the bed beside her comes first
  PETS.consider(consider); CRAFT.consider(consider); FOOD.consider(consider); if (!skipLocked) siteConsider(consider);
  if (!skipLocked) WHEAT.consider(consider);   // v24: reap the wheat field (not in the auto mode: it would reap on and on)
  for (const n of near(P.pos.x, P.pos.z, 3)) {
    if (n.type === 'tree' && !n.dead && !n.fall && !n.burn && (n.grow ?? 1) > 0.9) { if (ax || !skipLocked) consider(n, n.x, n.z, 1.7 + n.r, ax ? 'Отсечи дървото' : 'Отсечи дървото (трябва брадва)', () => chop(n), ax ? 0 : 1.6); }   // without the tool a twig beside the trunk wins
    else if (n.type === 'rock' && !n.dead && (n.grow ?? 1) > 0.9) { if (pk || !skipLocked) consider(n, n.x, n.z, 1.4 + n.r, pk ? 'Копай камъка' : 'Копай камъка (трябва кирка)', () => mine(n), pk ? 0 : 1.6); }
    else if (n.type === 'ground' && !n.dead) consider(n, n.x, n.z, 1.5, GK[n.kind].label, () => pick(n));
    else if (n.type === 'bush' && !n.dead) consider(n, n.x, n.z, 1.8, 'Обери боровинките', () => pick(n));
    else if (n.type === 'flower' && !n.dead && (n.grow ?? 1) > 0.9) consider(n, n.x, n.z, 1.4, 'Откъсни цветето', () => pick(n));
    else if (n.type === 'runestone') consider(n, n.x, n.z, 2.4, learned.has(n.rune) ? `Руна ${RUNES[n.rune].name} (знаеш я)` : 'Докосни светещия камък', () => learn(n));
    else if (n.type === 'spiritstone') consider(n, n.x, n.z, 2.4, SK.spiritLabel(), () => SK.touchSpirit(n));   // v24
    else if (n.type === 'clay' && !n.dead) consider(n, n.x, n.z, 1.8, 'Събери глината', () => pick(n));
    else if (n.type === 'treasure' && n.found && !n.open) consider(n, n.x, n.z, 1.8, 'Отвори сандъка', () => openChest(n));
  }
  for (const p of pieces) if ((p.type === 'hearth' || p.type === 'cot') && Math.abs(p.x - P.pos.x) < 2.6 && Math.abs(p.z - P.pos.z) < 2.6) {
    if (p.type === 'hearth') consider(p, p.x, p.z, 2.0, p.lit ? 'Угаси камината' : 'Запали камината', () => { lightFire(p, !p.lit); SFX.play(p.lit ? 'fire' : 'ui'); save(); }, p.lit ? 0.6 : 0);   // v24: a lit hearth is for cooking (FOOD); she puts it out from the cooking window
    else if (W.night > 0.5) consider(p, p.x, p.z, 2.2, 'Поспи до сутринта', () => { if (MG.skip) return; if (skipTo(0.26)) { MG.skip.sleep = true; ADV.S.home = [p.x, p.z]; toast('Лека нощ', 'сънят минава бързо'); } });
  }
  for (const p of pieces) if (p.type === 'bed' && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 2.4) {
    if (!p.crop) consider(p, p.x, p.z, 2.3, WHEAT.plantLabel(), () => plant(p));
    else if (p.crop.stage >= 3) consider(p, p.x, p.z, 2.3, p.crop.kind === 'wheat' ? 'Ожъни житото' : 'Обери тиквите', () => harvest(p));
    else if (!p.crop.watered) consider(p, p.x, p.z, 2.3, 'Полей', () => water(p));
  }
  return best;
}
const faceTo = (x, z) => Math.atan2(x - P.pos.x, z - P.pos.z);
let refuseT = -9;
function refuse(what, n) {   // no tool: nothing is chopped; she is told exactly what is missing and how to get it
  P.yaw = faceTo(n.x, n.z); if (clock - refuseT < 1.6) return; refuseT = clock; SFX.play('no'); shake(0.1);
  const ax = what === 'axe', key = ax ? 'axe0' : 'pick0', nm = ax ? 'брадва' : 'кирка', full = ax ? 'Каменна брадва' : 'Каменна кирка', ok = inv.twig >= 3 && inv.pebble >= 2;
  toast(`${ic(key, 26)} Трябва ти ${nm}`, ok ? (TOUCH ? 'имаш всичко: отвори 🎒 и натисни „Направи“' : 'Имаш всичко. Отвори раницата (E) и натисни „Направи“.')
    : TOUCH ? `${full}: 3 клонки + 2 камъчета (имаш ${inv.twig} и ${inv.pebble}) · 🎒` : `${full}: 3 клонки + 2 камъчета (имаш ${inv.twig} и ${inv.pebble}). Отвори раницата (E).`);
}
function chop(n) {
  const tool = CRAFT.axe(), iron = tool === 'axe'; if (!tool) return refuse('axe', n);
  startAct('TreeChopping_Loop', 1.15, { tool, at: 0.55, face: faceTo(n.x, n.z), loop: true, hit: () => {
    n.hp -= iron ? 1.5 : 1; n.shake = 1; hitstop(0.035); SFX.play('chop', n); burst(new V3(n.x, n.y + 1.0, n.z), [0xd59a62, 0x8a5d3b, 0x7ccc62], 8, { up: 2, life: 0.6 });
    if (n.hp <= 0) { const w = (iron ? 4 : 3) + (rnd() < (SYS.ml('chop') - 1) * 0.06 ? 1 : 0); fell(n, P.yaw); give('wood', w); SYS.mast('chop', 2); SYS.gain(1); if (rnd() < 0.4) give('seeds', 1); toast(`+${w} 🪵`); }
  } });
}
function mine(n) {
  const tool = CRAFT.pick(), iron = tool === 'pick'; if (!tool) return refuse('pick', n);
  startAct('Melee_Hook', 0.95, { tool, at: 0.45, face: faceTo(n.x, n.z), hit: () => {
    n.hp -= iron ? 1.5 : 1; n.shake = 1; hitstop(0.035); SFX.play('mine', n); burst(new V3(n.x, n.y + 0.5, n.z), [0xb8bcc8, 0x8f96a6], 10, { up: 2.5, life: 0.6 });
    if (n.hp <= 0) { SFX.play('crumble', n); n.dead = true; n.respawn = 150; setRock(n); const st = iron ? 3 : 2; give('stone', st); const far = Math.hypot(n.x, n.z), ore = (rnd() < 0.45 + far / 160 + (SYS.ml('mine') - 1) * 0.06 ? 1 : 0) + (far > 45 ? 1 : 0); if (ore) give('ore', ore); SYS.mast('mine', 2); SYS.gain(1); toast(`+${st} 🪨${ore ? ` +${ore} 🔶` : ''}`); }
  } });
}
function pick(n) {
  const quick = n.type === 'ground';
  startAct('Farm_Harvest', quick ? 0.8 : 1.2, { at: 0.5, speed: quick ? 1.5 : 1, face: faceTo(n.x, n.z), hit: () => {
    SFX.play('pick');
    if (quick && !n.dead) { const c = n.kind === 'twig' || n.kind === 'pebble' ? 1 + (rnd() < 0.3 ? 1 : 0) : 1; n.dead = true; n.respawn = 200 + rnd() * 120; setGround(n); give(n.kind, c); toast(`+${c} ${ITEMS[n.kind][0]}`, c === 1 ? ONE[n.kind] || ITEMS[n.kind][1] : ITEMS[n.kind][1]); renderQuest(); }
    if (n.type === 'bush') { n.dead = true; n.respawn = 70; setBush(n); give('berries', 3); toast('+3 🫐'); burst(new V3(n.x, n.y + 0.6, n.z), 0x6a5cff, 8, { up: 2, life: 0.5 }); }
    if (n.type === 'flower') { n.dead = true; n.respawn = 60; setFlower(n); give('flowers', 1); give('fiber', 1); if (rnd() < 0.45) { give('seeds', 1); toast('+1 🌸 +1 🌱'); } else toast('+1 🌸'); }
    if (n.type === 'clay') { n.dead = true; scene.remove(n.g); unindex(n); give('clay', 3); toast('+3 🟫'); }
  } });
}
function learn(n) {
  if (learned.has(n.rune)) { toast(`${RUNES[n.rune].icon} ${RUNES[n.rune].name}`, 'вече знаеш тази руна'); return; }
  startAct('Chest_Open', 1.4, { at: 0.5, face: faceTo(n.x, n.z), hit: () => {
    learned.add(n.rune); SFX.play('learn'); magicCircle(new V3(n.x, n.y, n.z), RUNES[n.rune].col, 3.5, 2.2); pillar(new V3(n.x, n.y, n.z), RUNES[n.rune].col, 7, 0.8, 1.6); burst(new V3(n.x, n.y + 1.5, n.z), RUNES[n.rune].col, 30, { up: 2, speed: 5, life: 1.2, g: 0, add: true });
    toast(`Нова руна: ${RUNES[n.rune].icon} ${RUNES[n.rune].name}`, `${TOUCH ? 'натисни „Руна“' : 'натисни Z'} и нарисувай ${GLYPH[n.rune]} ${GLYPH_NAME[n.rune]}`, 1.4); renderBook(); renderQuest(); save();
  } });
}
function openChest(n) {
  startAct('Chest_Open', 1.4, { at: 0.6, face: faceTo(n.x, n.z), hit: () => {
    n.open = true; n.g.children[1].rotation.x = -1.1; n.g.children[1].position.z -= 0.25; n.g.children[1].position.y += 0.2;
    SFX.play('quest'); give('glass', 3); give('seeds', 5); give('clay', 2); discover('treasure'); toast('Съкровище!', '+3 🔷 +5 🌱 +2 🟫');
    burst(new V3(n.x, n.y + 0.8, n.z), [0xffd24a, 0xffffff], 24, { up: 3, speed: 3, life: 1, add: true });
  } });
}
function plant(p) {
  if (WHEAT.seedKind() === 'wheat') return WHEAT.plantBed(p); else if (inv.seeds) ADV.S.seed = 'pumpkin';   // v24: wheat seeds when she chose them or has only those; remember what she sowed last
  if (!inv.seeds) { toast('Нямаш семена', 'бери цветя или сечи дървета'); return; }
  startAct('Farm_PlantSeed', 1.6, { at: 0.55, face: faceTo(p.x, p.z), hit: () => { SFX.play('pick'); give('seeds', -1); p.crop = { stage: 0, t: 0, watered: false }; setCrop(p); renderQuest(); save(); } });
}
function water(p) {
  startAct('Farm_Watering', 1.8, { at: 0.5, face: faceTo(p.x, p.z), hit: () => { SFX.play('splash', p); p.crop.watered = true; setCrop(p); if (CRAFT.has('can')) for (const q of pieces) if (q.crop && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 3) { q.crop.watered = true; setCrop(q); burst(new V3(q.x, q.base + 0.5, q.z), 0x6fd8ff, 8, { up: 1.5, life: 0.6 }); } burst(new V3(p.x, p.base + 0.5, p.z), 0x6fd8ff, 14, { up: 1.5, life: 0.6 }); } });
}
function harvest(p) {
  if (p.crop.kind === 'wheat') return WHEAT.harvestBed(p);   // v24
  startAct('Farm_Harvest', 1.2, { at: 0.5, face: faceTo(p.x, p.z), hit: () => { SFX.play('pick'); SFX.play('discover'); const gold = p.crop.gold ? 2 : 1; p.crop = null; setCrop(p); give('pumpkin', gold); give('seeds', 1 + (rnd() < 0.5)); stats.harvest++; toast(`+${gold} 🎃`, gold > 1 ? 'златна реколта' : ''); renderQuest(); save(); } });
}

// ---------------- player update ----------------
const R = 0.32, G = 15;
// ---------------- auto mode: she fights and gathers by herself while you rest your thumbs ----------------
const AUTO = { on: lsGet(LS('cozy_auto')) === '1', t: 0, moved: -9, manual: -9, walk: null, goal: null };
const AUTO_GATHER = new Set(['tree', 'rock', 'bush', 'flower', 'clay', 'ground']);
function setAuto(on) {
  AUTO.on = on; lsSet(LS('cozy_auto'), on ? '1' : '0'); AUTO.walk = null;
  const b = document.querySelector('.tb.au'); if (b) b.classList.toggle('on', on);
  toast(on ? '🤖 Авто: ВКЛ' : '🤖 Авто: ИЗКЛ', on ? 'сама удря сенките и събира' : 'ти командваш');
}
function updateAuto(dt) {
  if (AUTO.cls !== AUTO.on) { const b = document.querySelector('.tb.au'); if (b) { b.classList.toggle('on', AUTO.on); AUTO.cls = AUTO.on; } }
  AUTO.walk = null; if (!AUTO.on) return;
  if (clock - AUTO.moved < 0.8 || clock - AUTO.manual < 1.5 || BM.on || P.swim || P.air || AIM.on || document.querySelector('.dlg.on')) return;
  const S = ADV.S, ranged = S.eq === 'bow' || S.eq === 'staff';
  let foe = null, fd = 9;
  for (const e of ADV.foes) { if (e.gone || (e.dummy && SYS.drillKind() !== e.dummy)) continue; const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); if (d < fd) { fd = d; foe = e; } }
  if (foe) {
    const reach = ranged ? 8 : 1.9;
    if (fd > reach) { AUTO.walk = { x: foe.x, z: foe.z }; return; }
    if (!P.act && P.cd <= 0 && (AUTO.t -= dt) <= 0) { AUTO.t = 0.25; P.yaw = faceTo(foe.x, foe.z); ADV.attack(); }
    return;
  }
  if (P.ride) return;
  const t = interactTarget(true);
  const okT = t && ((t.o.type && AUTO_GATHER.has(t.o.type)) || /^(Обери|Полей|Ожъни ж)/.test(t.label));
  if (okT) { if (!P.act && (AUTO.t -= dt) <= 0) { AUTO.t = 0.3; t.fn(); } return; }
  if (P.act) return;
  // walk to the nearest thing worth gathering, within a short stroll
  let best = null, bd = 9;
  for (const n of near(P.pos.x, P.pos.z, 9)) {
    if (!AUTO_GATHER.has(n.type) || n.dead || n.fall || n.burn || (n.grow ?? 1) < 0.9 || n.type === 'treasure' || (n.type === 'tree' && !CRAFT.axe()) || (n.type === 'rock' && !CRAFT.pick())) continue;
    const d = Math.hypot(n.x - P.pos.x, n.z - P.pos.z); if (d < bd) { bd = d; best = n; }
  }
  if (best) AUTO.walk = { x: best.x, z: best.z };
}
// ---------------- smart villagers: they talk with Claude and can walk you somewhere ----------------
const ESC = { v: null, to: null, home: null, waitSay: 0, far: 0, back: false, meet: false };
const PERSONA = {
  rosa: { who: 'Баба Роза', role: 'мила възрастна жена, пазителка на селото; знае всяка пътека и всяка легенда на долината', lead: true },
  smith: { who: 'Мирко', role: 'ковачът – гръмогласен, весел, обича желязото и смелите хора; кове оръжия и сечива' },
  tailor: { who: 'Деси', role: 'шивачката – мечтателка, обича цветовете и цветята; шие дрехи, които дават сила' },
  carp: { who: 'Тошо', role: 'дърводелецът – спокоен и търпелив, говори малко и мъдро; прави лъкове, жезли и мебели' },
  train: { who: 'Яра', role: 'учителката в Залата – строга, но добра; учи на бой, лък и магия' },
  bank: { who: 'Бончо', role: 'банкерът – точен, малко стиснат, но добър; пази спестяванията на селото в обкования сандък; скоро ще пази и нейните неща' },   // v24
  chief: { who: 'Вела', role: 'кметицата – мъдра, грижовна, знае всеки в селото; даде на момичето парцела до южната порта, за да си построи дом там' },
};
function destinations() {
  const L = [{ k: 'square', name: 'Площада', x: 2, z: 6.5 }, { k: 'rosa', name: 'Гостилницата на Баба Роза', x: TOWN.ROSA.x, z: TOWN.ROSA.z + 1.4 }, TOWN.plotDest()];   // v24
  for (const [k, sh] of Object.entries(CRAFT.SHOPS)) if (sh.at) L.push({ k, name: sh.title || sh.who, x: sh.at[0], z: sh.at[1] });
  for (const p of ADV.PLACES) if (p.k !== 'village' && (GUIDED() || ADV.S.visited.includes(p.k))) L.push({ k: p.k, name: p.name, x: p.x, z: p.z });
  const st = GUIDED() && nearestNode(wantStone, 2000); if (st) L.push({ k: 'rune', name: 'Светещ камък', x: st.x, z: st.z });
  const bc = ZONES.find((z) => z.kind === 'beacon'); if (bc) L.push({ k: 'beacon', name: 'Моят маяк', x: bc.x, z: bc.z });
  return L;
}
const CHAT = { id: null, pos: null, t: 0, mem: {}, busy: false, calls: 0, lastCall: -9, sample: undefined };
(async () => { try { CHAT.sample = window.claude?.use ? await window.claude.use('sample') : null; } catch (e) { CHAT.sample = null; } })();
function openChat(id, pos) {
  CHAT.id = id; CHAT.pos = pos; CHAT.t = 30; document.body.classList.add('chatting'); if (PL.on) document.exitPointerLock();   // the chips need a cursor
  const el = $('chat'), P0 = PERSONA[id]; if (!el || !P0) return;
  el.innerHTML = '';
  const chip = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = (e) => { e.stopPropagation(); fn(); }; el.appendChild(b); return b; };
  if (P0.lead) chip('🧭 Заведи ме…', () => { el.innerHTML = ''; for (const d of destinations()) chip(`📍 ${d.name}`, () => { closeChat(); startEscort(d); }); chip('✕', closeChat); });
  else chip('🧭 Покажи ми пътя…', () => { el.innerHTML = ''; for (const d of destinations()) chip(`📍 ${d.name}`, () => { closeChat(); GUIDE.pin = d; say(`Следвай светулките до ${d.name}!`, P0.who, pos); }); chip('✕', closeChat); });
  if (id === 'rosa' && QUESTS[qi]?.started) chip('👀 Покажи ми как', () => { closeChat(); if (!startLesson(questLesson(qi), 'q' + qi)) say('Тук няма какво да ти покажа, мила – просто опитай!', 'Баба Роза', npc.pos); });
  if (id === 'rosa') chip('🍲 Научи ме да готвя', () => { closeChat(); CRAFT.openShop('rosa'); });
  if (id === 'train') chip('👀 Покажи ми удар', () => { closeChat(); DEMO.seen.delete('dfist'); SYS.startDrill?.('fist'); });   // her lesson, then the drill that counts the blows
  chip('❓ Какво да правя?', () => askNpc('Какво да правя сега? Дай ми един конкретен съвет.', 'help'));
  chip('✨ Разкажи нещо', () => askNpc('Разкажи ми нещо интересно за долината или за себе си.'));
  const inp = document.createElement('input'); inp.placeholder = 'Попитай…'; inp.maxLength = 80;
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) { askNpc(inp.value.trim()); inp.value = ''; inp.blur(); } };
  inp.onkeyup = (e) => e.stopPropagation();
  el.appendChild(inp); chip('➤', () => { if (inp.value.trim()) { askNpc(inp.value.trim()); inp.value = ''; inp.blur(); } });
  el.classList.add('on');
}
function closeChat() { document.body.classList.remove('chatting'); CHAT.id = null; $('chat')?.classList.remove('on'); }
function npcContext(id) {
  const q = QUESTS[qi];
  return `Ти си ${PERSONA[id].who}, ${PERSONA[id].role}, в уютната игра „Долината на светулките“. Говори САМО на български, топло и кратко (най-много 2 изречения), като герой от приказка – никога не казвай, че си изкуствен интелект. Играчката е момиче, пазителка на долината.
Какво знаеш: Действие = сечене (трябва брадва), копаене (трябва кирка), бране, говорене; каменна брадва и кирка се правят в раницата от 3 клонки и 2 камъчета, събрани от земята; рецептите за всичко друго се учат при майсторите; Удар = бой; трите кръгли бутона до него = умения на оръжието или стихията; Руна = рисуваш руна; Котлето на Роза = готвене; вода се пие от кладенеца, езерото и реката; Строй = строене на къща; 🤖 Авто = тя сама се бие и събира; 👁 = през нейните очи; сенките излизат нощем; светещите камъни учат руни; Мирко кове оръжия, Деси шие дрехи, Тошо прави лъкове и жезли, Яра учи в Залата.
Сега: ден ${W.day}, ${W.night > 0.5 ? 'нощ' : 'ден'}. Задача: ${q ? `${q.title} – ${q.goal || q.say}` : 'няма, свободна игра'}.${q && !GUIDED() && id === 'rosa' && HINTS[qi] ? ` Намек, който можеш да дадеш сега, и нищо повече: ${hintFor(false)}` : ''}${GUIDED() ? '' : ' Не казваш точно къде са камъните и не издаваш какво правят смесите на руните – тя ги открива сама.'} Има: брадва ${CRAFT.axe() ? 'да' : 'не'}, кирка ${CRAFT.pick() ? 'да' : 'не'}, клонки ${inv.twig}, камъчета ${inv.pebble}, дърва ${inv.wood}, камъни ${inv.stone ?? 0}, тикви ${inv.pumpkin ?? 0}, руни ${learned.size}/${Object.keys(RUNES).length}.${PERSONA[id].lead ? `\nМожеш да я заведеш до: ${destinations().map((d) => `${d.k}=${d.name}`).join(', ')}. Ако тя иска да отиде някъде, завърши отговора с [ВОДИ:ключ].` : ''}`;
}
async function askNpc(text, kind) {
  const id = CHAT.id; if (!id || CHAT.busy) return;
  if (kind === 'help' && id === 'rosa' && !GUIDED() && CHAT.sample) hintFor(true);
  const P0 = PERSONA[id], pos = CHAT.pos; CHAT.t = 30;
  const mem = CHAT.mem[id] || (CHAT.mem[id] = []);
  if (!CHAT.sample || CHAT.calls >= 60 || clock - CHAT.lastCall < 2) { say(fallbackLine(id, kind), P0.who, pos); return; }
  CHAT.busy = true; CHAT.calls++; CHAT.lastCall = clock; say('…', P0.who, pos);
  try {
    const input = [{ role: 'user', content: `${npcContext(id)}\n\nДосегашен разговор:\n${mem.join('\n') || '(няма)'}\n\nИграчката: ${text}\n${P0.who}:` }];
    const r = await Promise.race([CHAT.sample(input, { modelTier: 'quick' }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);
    let ans = (r?.text || '').trim(); const m = ans.match(/\[ВОДИ:\s*(\w+)\]/);
    ans = ans.replace(/\[ВОДИ:[^\]]*\]/g, '').trim() || fallbackLine(id);
    mem.push(`Играчката: ${text}`, `${P0.who}: ${ans}`); while (mem.length > 8) mem.shift();
    say(ans, P0.who, pos);
    if (m && P0.lead) { const d = destinations().find((q) => q.k === m[1]); if (d) setTimeout(() => startEscort(d), 1200); }
  } catch (e) { say(fallbackLine(id, kind), P0.who, pos); if (e?.code === 'not_granted') CHAT.sample = null; }
  CHAT.busy = false;
}
const STONE_AT = { water: 'Водата чака на южния бряг на Езерото.', growth: 'Растежът цъфти в Цветните ливади на запад.', earth: 'Земята е близо до Вятърната могила на изток.', fire: 'Огънят гори северозападно от селото.', wind: 'Вятърът вее при Руините на вятъра.',
  lightning: 'Мълнията обича Източните скали.', light: 'Светлината спи на поляната между селото и Езерото.', space: 'Космосът е далеч на североизток, където никой не ходи.', ice: 'Ледът е в подножието на Връх Снежанка.', shadow: 'Една руна пази Сенчестите хълмове – не ходи там без оръжие.', time: 'Времето чака на Южния плаж.' };
function stoneHint(list) {   // the nearest stone she still needs, by the name of a place, never in metres
  const left = RSN.filter((n) => list.includes(n.rune) && !learned.has(n.rune)).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z));
  return left.length ? STONE_AT[left[0].rune] : 'Ти вече ги знаеш, мила.';
}
const HINTS = {   // quest index: [a nudge, an idea, a landmark]
  1: () => ['Светещите камъни не се крият – просто светят там, където малко хора ходят.', 'Нощем се виждат отдалеч. Качи се високо, когато се стъмни, и се огледай.', stoneHint(BASE_RUNES)],
  4: () => ['Руните обичат компания. Нарисувай две една след друга и виж какво става.', 'Една и съща двойка прави различно нещо върху вода и върху суша. Пробвай навсякъде.', 'Запази всяка нова смес в лентата – книгата помни какво си открила.'],
  5: () => ['Добрият дом започва с хубав под. За покрива мисли отсега за глината.', 'Глината не се копае – тя се ражда, когато водата срещне земята.', learned.has('water') && learned.has('earth') ? 'Смеси руната на водата с руната на земята, на суша.' : 'Първо намери камъните на водата и на земята.'],
  7: () => ['Всеки камък пази своя кът от долината.', 'Нощем над камъните, които още не знаеш, стои тънък лъч светлина. Качи се високо и се огледай.', stoneHint(BASE_RUNES)],
  8: () => ['Далечните камъни са там, където свършва долината.', 'Нощем над тях стои лъч. От висок връх се виждат няколко наведнъж.', stoneHint(Object.keys(RUNES).filter((r) => RUNES[r].far))],
};
function hintFor(step) {   // the level goes up at most once per two minutes of game time, so tapping again and again does not give the answer away
  const L = HINTS[qi]?.(); if (!L) return null;
  const H = ADV.S.hint || (ADV.S.hint = { q: -1, lvl: 0, at: 0 }), now = (W.day + W.t) * DAY_LEN;
  if (H.q !== qi) Object.assign(H, { q: qi, lvl: 0, at: now });
  else if (step && now - H.at >= 120 && H.lvl < L.length - 1) { H.lvl++; H.at = now; }
  return L[H.lvl];
}
function fallbackLine(id, kind) {
  const q = QUESTS[qi];
  if (id === 'rosa' && q && !GUIDED()) return (kind === 'help' && hintFor(true)) || (q.goal || q.say);
  if (id === 'rosa') return q ? `${(q.goal || q.say).replace(/[.!?…]?\s*$/, '.')} Ако искаш, ще те заведа – натисни „Заведи ме“.` : 'Разходи се, мила, долината е твоя. Мога да те заведа, където поискаш.';
  const sh = CRAFT.SHOPS[id]; return sh ? sh.say[Math.random() * sh.say.length | 0] : 'Хубав ден!';
}
function rosaHome() {   // after greeting her in the field, Роза walks back to her own door unless a lesson took her along
  const h = npc.homePos; if (!h || DEMO.L || ESC.v || Math.hypot(npc.pos.x - h.x, npc.pos.z - h.z) < 2) return;
  ESC.v = npc; ESC.back = true; ESC.home = h.clone(); ESC.far = 0;
}

// ---------------- walking for people (v22): a real path round houses and through doors, never through a wall ----------------
// A grid of half-metre squares is laid over the stretch between her and where she goes; a square is tested only when the search
// reaches it (water, a wall or fence, a tree, a rock, a barrel); the path is then pulled straight wherever nothing is in the way
const NAV = (() => {
  const RES = 0.5, BODY = 0.34, MAXW = 150;
  function region(sx, sz, gx, gz) {
    let x0 = Math.min(sx, gx) - 14, z0 = Math.min(sz, gz) - 14, x1 = Math.max(sx, gx) + 14, z1 = Math.max(sz, gz) + 14;
    if (x1 - x0 > MAXW) { const c = clamp(gx, sx - MAXW / 2 + 14, sx + MAXW / 2 - 14); x0 = Math.min(sx, c) - 14; x1 = x0 + MAXW; }
    if (z1 - z0 > MAXW) { const c = clamp(gz, sz - MAXW / 2 + 14, sz + MAXW / 2 - 14); z0 = Math.min(sz, c) - 14; z1 = z0 + MAXW; }
    const W = Math.ceil((x1 - x0) / RES), H = Math.ceil((z1 - z0) / RES);
    const bx = boxesNear((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 2).concat(ruinBoxes((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 2));
    const bk = new Map(), K = (i, j) => i * 4096 + j;   // the boxes, sorted into 4 m buckets
    for (const b of bx) for (let i = Math.floor((b.min.x - 1) / 4); i <= Math.floor((b.max.x + 1) / 4); i++) for (let j = Math.floor((b.min.z - 1) / 4); j <= Math.floor((b.max.z + 1) / 4); j++) { const k = K(i, j); if (!bk.has(k)) bk.set(k, []); bk.get(k).push(b); }
    const cache = new Uint8Array(W * H);
    const free = (i, j) => {
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const c = cache[i + j * W]; if (c) return c === 1;
      const x = x0 + (i + 0.5) * RES, z = z0 + (j + 0.5) * RES, bh = bridgeAt(x, z), y = bh ?? terrainH(x, z); let bl = y < WATER - 0.15;
      if (!bl) for (const b of bk.get(K(Math.floor(x / 4), Math.floor(z / 4))) || []) if (x > b.min.x - BODY && x < b.max.x + BODY && z > b.min.z - BODY && z < b.max.z + BODY && b.max.y > y + 0.45 && b.min.y < y + 1.7) { bl = true; break; }
      if (!bl) bl = near(x, z, 1.4, (n) => (n.solid || (n.type === 'tree' && !n.dead && !n.fall) || (n.type === 'rock' && !n.dead)) && Math.hypot(n.x - x, n.z - z) < (n.type === 'tree' ? 0.45 : n.r || 0.5) + BODY).length > 0;
      cache[i + j * W] = bl ? 2 : 1; return !bl;
    };
    return { x0, z0, W, H, free, cell: (x, z) => [Math.floor((x - x0) / RES), Math.floor((z - z0) / RES)], at: (i, j) => ({ x: x0 + (i + 0.5) * RES, z: z0 + (j + 0.5) * RES }) };
  }
  function nearestFree(R, i, j, rad = 8) { if (R.free(i, j)) return [i, j]; for (let r = 1; r <= rad; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) if (R.free(i + di, j + dj)) return [i + di, j + dj]; return null; }
  function sight(R, a, b) {   // nothing in the way on the straight line between two squares
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L * 2.5);
    for (let k = 1; k < n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; const i = Math.floor(x + 0.5), j = Math.floor(z + 0.5);
      if (!R.free(i, j) || !R.free(Math.floor(x + 0.15), Math.floor(z + 0.15)) || !R.free(Math.floor(x + 0.85), Math.floor(z + 0.85))) return false; }
    return true;
  }
  function path(sx, sz, gx, gz) {
    const R = region(sx, sz, gx, gz); let s0 = R.cell(sx, sz), g0 = R.cell(clamp(gx, R.x0 + 1, R.x0 + R.W * RES - 1), clamp(gz, R.z0 + 1, R.z0 + R.H * RES - 1));
    s0 = nearestFree(R, s0[0], s0[1], 4) || s0; g0 = nearestFree(R, g0[0], g0[1], 10); if (!g0) return null;
    const W = R.W, N = W * R.H, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [], push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const hh = (i, j) => { const dx = Math.abs(i - g0[0]), dz = Math.abs(j - g0[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const sk = s0[0] + s0[1] * W, gk = g0[0] + g0[1] * W; gs[sk] = 0; push(sk, hh(s0[0], s0[1]));
    let it = 0, found = false;
    while (heap.length && it++ < 40000) {
      const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === gk) { found = true; break; }
      const i = k % W, j = (k - i) / W;
      for (const [di, dj, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
        const ni = i + di, nj = j + dj; if (!R.free(ni, nj) || (di && dj && (!R.free(i + di, j) || !R.free(i, j + dj)))) continue;   // no cutting a corner of a wall
        const nk = ni + nj * W, ng = gs[k] + c; if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(nk, ng + hh(ni, nj)); }
      }
    }
    if (!found) return null;
    const cells = []; for (let k = gk; k >= 0; k = from[k]) cells.push([k % W, Math.floor(k / W)]); cells.reverse();
    const out = []; let a = 0;   // pull the string: keep only the corners
    while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !sight(R, cells[a], cells[b])) b--; out.push(R.at(cells[b][0], cells[b][1])); a = b; }
    return out;
  }
  // one walker: keeps a path to a goal that may move, plans again when the goal has moved away or the walker is stuck
  function walk(w, pos, goal, sp, dt) {   // returns the heading to take, or null to stand
    w.t = (w.t || 0) - dt;
    const moved = !w.goal || Math.hypot(goal.x - w.goal.x, goal.z - w.goal.z) > 1.5, stuck = w.last && Math.hypot(pos.x - w.last.x, pos.z - w.last.z) < sp * 0.2 && w.t < 0;
    if (!w.path || moved || stuck || w.t < -3) { w.path = path(pos.x, pos.z, goal.x, goal.z) || [{ x: goal.x, z: goal.z }]; w.goal = { x: goal.x, z: goal.z }; w.t = 0.8; w.last = { x: pos.x, z: pos.z }; }
    if (w.t < 0) { w.last = { x: pos.x, z: pos.z }; w.t = 0.8; }
    while (w.path.length > 1 && Math.hypot(w.path[0].x - pos.x, w.path[0].z - pos.z) < 0.45) w.path.shift();
    const n = w.path[0]; if (!n) return null;
    return Math.atan2(n.x - pos.x, n.z - pos.z);
  }
  function blocked(x, z, y) {   // the last guard: a step that would end inside a wall is not taken
    for (const b of boxesNear(x, z, 0.6)) if (x > b.min.x - 0.22 && x < b.max.x + 0.22 && z > b.min.z - 0.22 && z < b.max.z + 0.22 && b.max.y > y + 0.45 && b.min.y < y + 1.7) return true;
    return false;
  }
  return { path, walk, blocked };
})();
function startEscort(d) {
  if (DEMO.L && DEMO.a?.o === npc) endLesson(true);   // she cannot teach and lead at once
  if (terrainH(d.x, d.z) < WATER + 0.3) {   // a place in the water (the lake): she leads to its nearest shore
    const sx = npc.pos.x, sz = npc.pos.z, L = Math.hypot(d.x - sx, d.z - sz) || 1;
    for (let k = 0; k <= L; k += 2) { const x = d.x + (sx - d.x) * k / L, z = d.z + (sz - d.z) * k / L; if (terrainH(x, z) > WATER + 0.4) { d = { ...d, x, z }; break; } }
  }
  if (P.ride) { say('Слез от животното и ела с мен.', 'Баба Роза', npc.pos); }
  ESC.v = npc; ESC.to = d; ESC.home = ESC.home || npc.pos.clone(); ESC.back = false; ESC.far = 0; ESC.waitSay = 0;
  say(`Следвай ме, мила! Отиваме до ${d.name}.`, 'Баба Роза', npc.pos); SFX.play('quest');
}
function updateEscort(dt) {   // Роза walks ahead, waits when you fall behind, and goes home after
  if (!ESC.v || !npc.g) return false;
  const goal = ESC.back ? { x: ESC.home.x, z: ESC.home.z } : ESC.meet ? P.pos : ESC.to;
  const dx = goal.x - npc.pos.x, dz = goal.z - npc.pos.z, dg = Math.hypot(dx, dz), dp = Math.hypot(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z);
  let sp = 0;
  if (ESC.back) sp = 2.4;
  else if (ESC.meet) {   // she comes over to say hello; if the girl runs far off she goes home and waits
    sp = dp > 60 || P.swim ? 0 : dp > 8 ? 2.8 : 1.8;
    if (dp > 60 && (ESC.far += dt) > 15) { ESC.meet = false; ESC.back = true; }
    if (dg < 2.2) { ESC.meet = false; ESC.v = null; ADV.S.met = true; npc.yaw = Math.atan2(dx, dz); npc.g.rotation.y = npc.yaw; P.yaw = faceTo(npc.pos.x, npc.pos.z); talk(); setTimeout(rosaHome, 14000); return false; }
  }
  else if (dp > 30) { if ((ESC.far += dt) > 20) { say('Ще те чакам у дома, мила.', 'Баба Роза', npc.pos); ESC.back = true; } }
  else { ESC.far = 0; sp = dp > 9 ? 0 : dp > 5 ? 1.6 : 2.8; if (dp > 9 && (ESC.waitSay -= dt) <= 0) { ESC.waitSay = 7; say('Хайде, тук съм!', 'Баба Роза', npc.pos); } }
  const stop = ESC.back ? 0.3 : 2.0;
  if (dg < stop) {
    if (ESC.back) { ESC.v = null; ESC.home = null; return false; }
    if (dp < 5) { say(`Пристигнахме – ${ESC.to.name}!`, 'Баба Роза', npc.pos); SFX.play('discover'); ESC.back = true; ESC.waitT = 3; }
    sp = 0;
  }
  if (ESC.waitT > 0) { ESC.waitT -= dt; sp = 0; }
  let want = dp > 9 && !ESC.back ? Math.atan2(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z) : Math.atan2(dx, dz);
  if (sp > 0) {   // a real path: round her house and through the door, never through a wall
    ESC.nav = ESC.nav || {};
    const h = NAV.walk(ESC.nav, npc.pos, goal, sp, dt);
    if (h !== null) { want = h; const nx = npc.pos.x + Math.sin(want) * sp * dt, nz = npc.pos.z + Math.cos(want) * sp * dt;
      if (!NAV.blocked(nx, nz, npc.pos.y)) { npc.pos.x = nx; npc.pos.z = nz; }
      else if (!NAV.blocked(nx, npc.pos.z, npc.pos.y)) npc.pos.x = nx; else if (!NAV.blocked(npc.pos.x, nz, npc.pos.y)) npc.pos.z = nz; }
  } else if (ESC.nav) ESC.nav.path = null;
  npc.pos.y = groundAt(npc.pos.x, npc.pos.z, npc.pos.y + 0.6);
  npc.yaw += angDiff(want, npc.yaw) * Math.min(1, 6 * dt); npc.g.rotation.y = npc.yaw; npc.g.position.copy(npc.pos);
  const name = sp > 0 ? 'Walk_Loop' : 'Idle_FoldArms_Loop';
  if (npc.cur !== name && npc.acts[name]) { const a = npc.acts[name], b = npc.acts[npc.cur]; a.reset().play(); if (b) a.crossFadeFrom(b, 0.3, false); npc.cur = name; }
  if (npc.acts.Walk_Loop) npc.acts.Walk_Loop.timeScale = sp / 1.6 || 1;
  return true;
}
function updateChat(dt) {
  if (!CHAT.id) return;
  CHAT.t -= dt;
  const p = CHAT.pos; if (CHAT.t <= 0 || (p && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) > 6)) closeChat();
}
// ---------------- lessons: a villager shows you first, then it is your turn ----------------
const DEMO = { L: null, a: null, phase: null, t: 0, fxT: 0, props: [], seen: new Set((() => { try { const a = JSON.parse(lsGet(LS('cozy_demo')) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } })()), casts: 0 };
function actorOf(who) {
  const o = who === 'rosa' ? npc : CRAFT.V.find((v) => v.k === who); if (!o?.g) return null;
  const rosa = who === 'rosa', nm = rosa ? 'Баба Роза' : o.sh.who;
  return { o, who, nm, get x() { return rosa ? o.pos.x : o.x; }, get z() { return rosa ? o.pos.z : o.z; },
    move(x, z) { if (rosa) { o.pos.set(x, groundAt(x, z, o.pos.y + 0.6), z); o.g.position.copy(o.pos); } else { o.x = x; o.z = z; o.g.position.set(x, groundAt(x, z, o.g.position.y + 0.6), z); } },
    face(a, dt, k = 6) { o.yaw += angDiff(a, o.yaw) * Math.min(1, k * dt); o.g.rotation.y = o.yaw; },
    play(name, ts = 1) { if (o.cur !== name && o.acts[name]) { const A = o.acts[name], B = o.acts[o.cur]; A.reset().play(); if (B) A.crossFadeFrom(B, 0.25, false); o.cur = name; } if (o.acts[name]) o.acts[name].timeScale = ts; },
    say(t) { say(t, nm, rosa ? o.pos : new V3(o.x, o.g.position.y, o.z)); } };
}
function demoProp(mesh, x, z, y) { mesh.position.set(x, y ?? terrainH(x, z), z); scene.add(mesh); DEMO.props.push(mesh); return mesh; }
const nearTree = () => nearestNode((n) => n.type === 'tree' && !n.dead && !n.fall && (n.grow ?? 1) > 0.9, 40);
const nearStone = () => nearestNode(wantStone, 2000);
const mineCount = () => pieces.filter((p) => p.mine).length;
const spotNear = (a, d = 2.5) => { const f = fwdOf(Math.atan2(P.pos.x - a.x, P.pos.z - a.z) + 0.9); return { x: a.x + f.x * d, z: a.z + f.z * d }; };
// each lesson: where to go, how long to show it, what it looks like, and how she knows you did it
function questLesson(i) {
  const L = {
    0: () => { const n = nearTree(); return n && { tgt: { x: n.x, z: n.z, name: 'Дърво' }, stand: 1.3, anim: 'TreeChopping_Loop', dur: 4.2,
      go: 'Ела, ще ти покажа как се секат дърва.', show: 'Заставаш близо до дървото… и замах, замах! Виждаш ли трески?', get turn() { return CRAFT.axe() ? 'Сега ти! Застани до дървото и натисни ' + KB('десен бутон или F', '„Отсечи“') + '.' : 'Сега ти! Първо брадва: 3 клонки и 2 камъчета от земята, после раницата (' + KB('E', '🎒') + ') и „Направи“. С нея дървото пада.'; }, base: () => inv.wood, done: (b) => inv.wood > b,
      fx: (t, a) => { burst(new V3(n.x, terrainH(n.x, n.z) + 1, n.z), [0xc98a4a, 0x8a5a2a], 5, { up: 2, life: 0.5 }); SFX.play('chop'); } }; },
    1: () => { const n = nearStone(); if (n && !GUIDED()) { const s = spotNear(npc, 2); return { tgt: { ...s, name: 'Тук' }, stand: 0, anim: 'Chest_Open', dur: 3.2, here: true,
      go: 'Гледай!', show: 'Когато намериш светещ камък, слагаш ръка на него ето така… и той ти шепне руната.', turn: 'Камъните светят най-силно нощем. Качи се някъде високо, огледай се – и докосни един с ' + KB('десен бутон или F', '„Докосни“') + '.', base: () => learned.size, done: (b) => learned.size > b,
      fx: () => { magicCircle(new V3(s.x, terrainH(s.x, s.z) + 0.05, s.z), 0x9ad8ff, 2.2, 1.2); SFX.play('learn'); } }; }
      return n && { tgt: { x: n.x, z: n.z, name: 'Светещ камък' }, stand: 1.6, anim: 'Chest_Open', dur: 3.2, lead: true,
      go: 'Хайде с мен – ще те заведа до светещ камък.', show: 'Слагаш ръка на камъка ето така… и той ти шепне руната.', turn: 'Твой ред – докосни камъка с ' + KB('десен бутон или F', '„Докосни“') + '.', base: () => learned.size, done: (b) => learned.size > b,
      fx: () => { magicCircle(new V3(n.x, terrainH(n.x, n.z) + 0.05, n.z), 0x9ad8ff, 2.2, 1.2); SFX.play('learn'); } }; },
    2: () => { const s = TOWN.spot('garden'); return { tgt: { ...s, name: 'Леха' }, lead: true, stand: 0.9, anim: 'Farm_PlantSeed', dur: 3.6, anim2: 'Farm_Watering',
      go: 'Ела – ще ти покажа как се прави градина.', show: 'Копаеш дупчица, слагаш семенце… и поливаш. Ето, поникна!', turn: 'Сега ти: влез в ' + KB('строене (B)', '„Строй“') + ', сложи леха и засади семена с ' + KB('десен бутон или F', '„Засади“') + '.', base: () => 0, done: () => QUESTS[2].need(),
      fx: (t, a) => { const g = new V3(s.x, terrainH(s.x, s.z) + 0.2, s.z);
        if (t < 1.8) burst(g, [0x8a5a2a, 0x6a4020], 4, { up: 1.2, life: 0.4 }); else { if (!DEMO.sprout) { DEMO.sprout = demoProp(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), toon(0x6fcf5a)), s.x, s.z, terrainH(s.x, s.z) + 0.12); DEMO.sprout.scale.setScalar(0.1); } burst(g.setY(g.y + 0.6), 0x7ac8ff, 4, { up: -1, life: 0.5 }); SFX.play('water'); } } }; },
    3: () => { const s = TOWN.spot('garden'); return { tgt: { ...s, name: 'Лехата' }, lead: true, stand: 0.9, anim: 'Farm_Watering', dur: 3.2, anim2: 'Farm_Harvest',
      go: 'Ела, да ти покажа как расте тиква.', show: 'Поливаш всеки ден… и когато узрее, я откъсваш ето така!', turn: 'Сега ти – поливай лехата си, а когато тиквата узрее, обери я.', base: () => inv.pumpkin || 0, done: (b) => (inv.pumpkin || 0) > b,
      fx: (t) => { const g = new V3(s.x, terrainH(s.x, s.z) + 0.6, s.z); if (t < 1.6) { burst(g, 0x7ac8ff, 4, { up: -1, life: 0.5 }); SFX.play('water'); } else { if (!DEMO.pump) DEMO.pump = demoProp(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), toon(0xff9a3a)), s.x, s.z, terrainH(s.x, s.z) + 0.22); DEMO.pump.position.y += 0.02; burst(g, 0xffc04a, 3, { up: 1.5, life: 0.4 }); } } }; },
    4: () => ({ tgt: { ...spotNear(npc, 2), name: 'Тук' }, stand: 0, anim: 'Spell_Simple_Shoot', dur: 3.4, here: true,
      go: 'Гледай внимателно!', show: 'Рисуваш една руна… после втора… и те се смесват в нещо ново!', turn: 'Сега ти – натисни ' + KB('Z', '„Руна“') + ', нарисувай руна, запази я и я хвърли.', base: () => DEMO.casts, done: (b) => DEMO.casts > b,
      fx: (t, a) => { const f = fwdOf(a.o.yaw), p = new V3(a.x + f.x * 1.6, terrainH(a.x, a.z) + 1.1, a.z + f.z * 1.6); magicCircle(p.clone().setY(p.y - 1.05), t < 1.7 ? 0xff8ad8 : 0x8ad8ff, 1.6, 0.8); burst(p, [0xff8ad8, 0x8ad8ff, 0xfff27a], 6, { up: 1.5, life: 0.6, add: true }); SFX.play(t < 1.7 ? 'charge' : 'discover'); } }),
    5: () => { const s = TOWN.spot('house'); return { tgt: { ...s, name: 'Твоят парцел' }, lead: true, stand: 1.1, anim: 'Melee_Hook', dur: 4, ts: 0.8,
      go: 'Ела, ще ти покажа как се строи.', show: 'Първо под, после стена… чук-чук! Ето – стои здраво.', turn: 'Сега ти – натисни ' + KB('B', '„Строй“') + ' и сложи под, стени, врата и покрив.', base: mineCount, done: (b) => mineCount() > b,
      fx: (t) => { burst(new V3(s.x, terrainH(s.x, s.z) + 0.8, s.z), [0xc98a4a, 0xe8c090], 5, { up: 1.6, life: 0.45 }); SFX.play('place');
        if (!DEMO.wall) { DEMO.wall = demoProp(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.2), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.55 })), s.x, s.z); } DEMO.wall.scale.y = Math.min(22, DEMO.wall.scale.y + 4); DEMO.wall.position.y = terrainH(s.x, s.z) + DEMO.wall.scale.y * 0.05; } }; },
    6: () => { const s = TOWN.spot('fire'); return { tgt: { ...s, name: 'Твоят парцел' }, lead: true, stand: 1.8, anim: 'Spell_Simple_Shoot', dur: 3,
      go: 'Ела – ще ти покажа как се пали огън с руна.', show: 'Огнището чака… искра – и пламва!', turn: 'Сега ти – построй огнище и го запали с руна, когато се стъмни.', base: () => 0, done: () => QUESTS[6].need(),
      fx: (t) => { const g = new V3(s.x, terrainH(s.x, s.z) + 0.3, s.z); burst(g, [0xffc04a, 0xff7a2a, 0xffffff], 7, { up: 2.4, life: 0.5, add: true, size: 0.4 }); if (t > 1) SFX.play('fire'); } }; },
    7: () => { const l = questLesson(1); return l; },
  };
  return L[i]?.() || null;
}
function drillLesson(k, start) {
  const D = { fist: ['Punch_Jab', 'Punch_Cross'], sword: ['Sword_Regular_A', 'Sword_Regular_B'], bow: ['Spell_Simple_Shoot'], magic: ['Spell_Simple_Shoot'] }[k];
  if (!D) return null;   // v24: a drill without a demonstration starts at once
  const kind = k === 'bow' ? 'target' : k === 'magic' ? 'crystal' : 'straw';
  const e = ADV.foes.filter((f) => f.dummy === kind && !f.gone).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0];
  if (!e) return null;
  const txt = { fist: ['Гледай: краката здраво, юмрукът напред – раз, два!', 'Сега ти – ' + KB('ляв бутон', '„Удар“') + ' до чучелото!'], sword: ['Мечът следва тялото – замах отляво, замах отдясно.', 'Твой ред – удряй с меча!'],
    bow: ['Цели се спокойно… пусни… в центъра!', 'Сега ти – стреляй по мишената с ' + KB('ляв бутон', '„Удар“') + '!'], magic: ['Рисуваш руната и я пращаш право в кристала.', 'Сега ти – избери магия от лентата и я хвърли в кристала!'] }[k];
  const far = k === 'bow' || k === 'magic';
  return { who: 'train', tgt: { x: e.x, z: e.z, name: 'Чучелото' }, stand: far ? 6 : 1.2, anim: D[0], anim2: D[1], dur: 4, ts: 1,
    go: 'Чакай – първо гледай мен.', show: txt[0], turn: txt[1], base: () => 0, done: () => (SYS.drillN?.() || 0) >= 1, praise: 'Браво! Продължавай така!', onShown: start, quick: true,
    fx: (t, a) => { const p = new V3(e.x, (e.y ?? terrainH(e.x, e.z)) + (e.hy || 0.9), e.z); e.wob = 1; burst(p, far ? [0x9ad8ff, 0xffffff] : [0xffffff, 0xffe0a0], 6, { up: 1.5, life: 0.4, add: far }); if (far) magicCircle(p.clone().setY(p.y - 0.8), 0x9ad8ff, 1.2, 0.6); SFX.play(far ? 'throw' : 'pick'); } };
}
function startLesson(L, key) {
  if (!L) return false;
  const wasRosa = DEMO.L && DEMO.a?.o === npc; clearTimeout(lessonT);
  endLesson(true); if (wasRosa && L.who && L.who !== 'rosa') setTimeout(rosaHome, 0);   // a lesson elsewhere does not leave her standing in a field
  const a = actorOf(L.who || 'rosa'); if (!a) { L.onShown?.(); return false; }
  if (L.who !== 'train' && ESC.v) ESC.v = null;
  if (a.o === npc && P.ride && !L.here) a.say('Слез от животното, мила, и гледай.');
  DEMO.L = L; DEMO.a = a; DEMO.key = key; DEMO.home = a.o === npc && npc.homePos ? { x: npc.homePos.x, z: npc.homePos.z } : { x: a.x, z: a.z }; DEMO.phase = L.here ? 'show' : 'go'; DEMO.t = 0; DEMO.fxT = 0; DEMO.far = 0; DEMO.b0 = null;
  if (!L.here) a.say(L.go); else a.say(L.show);
  if (key) { DEMO.seen.add(key); lsSet(LS('cozy_demo'), JSON.stringify([...DEMO.seen])); }
  a.o.demo = true; return true;
}
function endLesson(silent) {
  for (const m of DEMO.props) scene.remove(m); DEMO.props = []; DEMO.sprout = DEMO.pump = DEMO.wall = null;
  if (!DEMO.L) return;
  if (DEMO.phase !== 'home' && DEMO.phase !== 'turn' && DEMO.L.onShown) DEMO.L.onShown();
  if (DEMO.a) DEMO.a.o.demo = false;
  DEMO.L = null; DEMO.a = null; DEMO.phase = null;
}
function walkTo(a, gx, gz, sp, dt) {   // a teacher walks a real path (NAV): round houses, through doors
  a.nav = a.nav || {}; const pos = { x: a.x, z: a.z }, y = a.o.g.position.y;
  const want = NAV.walk(a.nav, pos, { x: gx, z: gz }, sp, dt); if (want === null) return;
  let nx = a.x + Math.sin(want) * sp * dt, nz = a.z + Math.cos(want) * sp * dt;
  if (NAV.blocked(nx, nz, y)) { if (!NAV.blocked(nx, a.z, y)) nz = a.z; else if (!NAV.blocked(a.x, nz, y)) nx = a.x; else { nx = a.x; nz = a.z; } }
  a.move(nx, nz); a.face(want, dt); a.play('Walk_Loop', sp / 1.6);
}
function updateDemo(dt, who) {   // returns true while this villager is busy teaching
  const L = DEMO.L, a = DEMO.a; if (!L || !a || a.who !== who) return false;
  a.o.mixer.update(0);   // (the caller already advanced the mixer)
  DEMO.t += dt;
  const T = L.tgt, dT = Math.hypot(T.x - a.x, T.z - a.z), dp = Math.hypot(P.pos.x - a.x, P.pos.z - a.z);
  if (DEMO.phase === 'go') {
    if (dT <= L.stand + 0.3) { DEMO.phase = 'show'; DEMO.t = 0; DEMO.fxT = 0.4; a.say(L.show); return true; }
    let sp = L.lead ? (dp > 9 ? 0 : dp > 5 ? 1.6 : 2.8) : 2.6;
    if (dp > 30) { if ((DEMO.far += dt) > 20) { a.say('Ще те чакам, мила.'); DEMO.phase = 'home'; } } else DEMO.far = 0;
    if (L.lead && dp > 9 && (DEMO.waitSay = (DEMO.waitSay || 0) - dt) <= 0) { DEMO.waitSay = 7; a.say('Хайде, ела с мен!'); }
    if (sp > 0) { const s = L.stand ? Math.max(0, dT - L.stand) / dT : 1; walkTo(a, a.x + (T.x - a.x) * (s < 1 ? 1 : 1), a.z + (T.z - a.z), sp, dt); } else { a.face(Math.atan2(P.pos.x - a.x, P.pos.z - a.z), dt); a.play('Idle_FoldArms_Loop'); }
    return true;
  }
  if (DEMO.phase === 'show') {
    a.face(L.here ? a.o.yaw : Math.atan2(T.x - a.x, T.z - a.z), dt, 10);
    a.play(L.anim2 && DEMO.t > L.dur / 2 ? L.anim2 : L.anim, L.ts || 1);
    if ((DEMO.fxT -= dt) <= 0) { DEMO.fxT = 0.55; L.fx?.(DEMO.t, a); }
    if (DEMO.t > L.dur) { DEMO.phase = 'turn'; DEMO.t = 0; DEMO.b0 = L.base(); a.say(L.turn); toast(`👀 ${a.nm} ти показа`, 'сега опитай ти'); for (const m of DEMO.props) if (m === DEMO.wall) scene.remove(m); L.onShown?.(); L.onShown = null; }
    return true;
  }
  if (DEMO.phase === 'turn') {
    a.face(Math.atan2(P.pos.x - a.x, P.pos.z - a.z), dt); a.play('Idle_FoldArms_Loop');
    if (L.done(DEMO.b0)) { a.say(L.praise || 'Браво, мила! Точно така!'); SFX.play('quest'); burst(new V3(a.x, a.o.g.position.y + 2.2, a.z), [0xff8ad8, 0xfff27a], 8, { up: 2, life: 0.8, add: true }); DEMO.phase = 'home'; DEMO.t = -1.5; return true; }
    if ((DEMO.hint = (DEMO.hint ?? 25) - dt) <= 0) { DEMO.hint = 25; a.say(L.turn); }
    if (DEMO.t > (L.quick ? 25 : 90) || dp > 40) { if (!L.quick) a.say('Ще те чакам у дома, ако ти трябва помощ.'); DEMO.phase = 'home'; DEMO.t = 0; }
    return true;
  }
  if (DEMO.phase === 'home') {
    if (DEMO.t < 0) { a.play('Idle_FoldArms_Loop'); a.face(Math.atan2(P.pos.x - a.x, P.pos.z - a.z), dt); return true; }
    const H = DEMO.home; if (Math.hypot(H.x - a.x, H.z - a.z) < 0.35) { endLesson(true); return false; }
    walkTo(a, H.x, H.z, 2.4, dt); return true;
  }
  return false;
}
function demoTarget() { return DEMO.L && DEMO.phase === 'turn' && !DEMO.L.here ? DEMO.L.tgt : null; }
// ---------------- guide: fireflies lead the way to what you should do next ----------------
const GUIDE = { pin: null, last: null, dots: [], reachedT: 0 };
for (let i = 0; i < 10; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(0.5); sp.visible = false; scene.add(sp); GUIDE.dots.push(sp); }
function nearestNode(f, r = 60) { let b = null, bd = r; for (const n of nodes) { if (!f(n)) continue; const d = Math.hypot(n.x - P.pos.x, n.z - P.pos.z); if (d < bd) { bd = d; b = n; } } return b; }
function guideTarget() {
  const t = TUT.target(); if (t) return t;
  if (DEMO.L) return demoTarget();
  if (ESC.v) return null;   // someone is walking you there
  if (GUIDE.pin) return { ...GUIDE.pin, name: GUIDE.pin.name || 'Целта' };
  const q = QUESTS[qi]; if (!q) return null;
  if ((q.started && q.need()) || (!q.started && GUIDED())) return { x: npc.pos.x, z: npc.pos.z, name: 'Баба Роза' };
  if (!GUIDED() && qi !== 3) return null;   // a new world: she finds trees and stones herself; only her own garden bed is shown
  if (qi === 0) { const n = nearestNode((n) => n.type === 'tree' && !n.dead && !n.fall && (n.grow ?? 1) > 0.9); return n && { x: n.x, z: n.z, name: 'Дърво' }; }
  if (qi === 1 || qi === 7 || qi === 8) { const n = nearestNode(wantStone, 2000); return n && { x: n.x, z: n.z, name: 'Светещ камък' }; }
  if (qi === 3) { const b = pieces.find((p) => p.mine && p.type === 'bed' && p.crop); return b && { x: b.x, z: b.z, name: 'Лехата' }; }
  return null;
}
function updateGuide(dt) {
  const t = guideTarget(), ar = $('garrow');
  const d = t ? Math.hypot(t.x - P.pos.x, t.z - P.pos.z) : 0, show = t && d > 3 && !BM.on;
  document.body.classList.toggle('saying', sayT > 0);
  for (let i = 0; i < GUIDE.dots.length; i++) {
    const sp = GUIDE.dots[i], k = 1.6 + i * 2.2 + ((clock * 1.2) % 2.2);
    sp.visible = !!show && k < d - 1;
    if (!sp.visible) continue;
    const x = P.pos.x + (t.x - P.pos.x) * k / d, z = P.pos.z + (t.z - P.pos.z) * k / d;
    sp.position.set(x, Math.max(terrainH(x, z), WATER) + 1.0 + Math.sin(clock * 3 + i) * 0.15, z);
    sp.material.opacity = 0.9 * (1 - i / GUIDE.dots.length) * (0.6 + 0.4 * Math.sin(clock * 6 + i * 1.7));
  }
  if (ar) {
    ar.style.display = show ? 'flex' : 'none';
    if (show) { const a = Math.atan2(t.x - P.pos.x, t.z - P.pos.z) - camYaw + Math.PI; ar.firstChild.style.transform = `rotate(${-a}rad)`; const txt = `${t.name} · ${d | 0} м`; if (ar.lastChild.textContent !== txt) ar.lastChild.textContent = txt; }
  }
  if (GUIDE.pin && t && d < 3 && t.x === GUIDE.pin.x && t.z === GUIDE.pin.z) { toast('📍 Пристигна!', GUIDE.pin.name || ''); GUIDE.pin = null; }
}
// ---------------- tutorial: learn by playing ----------------
const TUT = { i: (() => { const v = parseInt(lsGet(LS('cozy_tut')) || '0', 10); return v >= 0 && v <= 99 ? v : 0; })(), s0: null, yaw0: 0, look: 0, w0: 0, foe: null, a0: null };   // the step she reached is kept, so opening the game again does not start the lessons over
const TUT_STEPS = [
  { title: 'Разходка', touch: 'Плъзни левия кръг, за да вървиш.', keys: 'Ходи с W A S D.', start: () => { TUT.s0 = P.pos.clone(); }, done: () => P.pos.distanceTo(TUT.s0) > 6 },
  { title: 'Огледай се', touch: 'Плъзни с пръст по дясната половина, за да завъртиш камерата.', keys: 'Кликни в играта и мърдай мишката, за да се огледаш. Esc пуска мишката.', start: () => { TUT.yaw0 = camYaw; TUT.look = 0; }, done: () => { if (performance.now() - lastMouse < 250) TUT.look += Math.abs(angDiff(camYaw, TUT.yaw0)); TUT.yaw0 = camYaw; return TUT.look > 1.5; } },
  { title: 'Брадва и дърва', live: true, get touch() { return tutAxe('„Вземи“', '🎒', '„Отсечи“'); }, get keys() { return tutAxe('десен бутон или F', 'E', 'десен бутон или F'); }, start: () => { TUT.w0 = inv.wood; }, done: () => inv.wood >= TUT.w0 + 2 || (!!CRAFT.axe() && (inv.wood >= 2 || qi > 0)),
    target: () => { if (!GUIDED()) return null; const k = CRAFT.axe() ? null : inv.twig < 3 ? 'twig' : inv.pebble < 2 ? 'pebble' : 'bag'; if (k === 'bag') return null;
      const n = nearestNode(k ? (n) => n.type === 'ground' && n.kind === k && !n.dead : (n) => n.type === 'tree' && !n.dead && !n.fall && (n.grow ?? 1) > 0.9); return n && { x: n.x, z: n.z, name: k ? Cap(ITEMS[k][1]) : 'Дърво' }; } },
  { title: 'Баба Роза', get touch() { return GUIDED() ? 'Иди при Баба Роза и натисни „Говори“. Тя ще ти даде задачи.' : 'Някой идва към теб… Изчакай я.'; }, get keys() { return GUIDED() ? 'Иди при Баба Роза и натисни десен бутон или F.' : 'Някой идва към теб… Изчакай я.'; }, done: () => QUESTS[0].started || qi > 0, target: () => GUIDED() ? { x: npc.pos.x, z: npc.pos.z, name: 'Баба Роза' } : null },
  { title: 'Строене', touch: 'На открито място натисни „Строй“, избери нещо, докосни земята и натисни „Сложи“. „Готово“ излиза.', keys: 'На открито място натисни B, избери с колелцето и кликни на земята. B пак излиза.', start: () => { if (lsGet(LS('cozy_tutw')) !== '1') { give('wood', 2); lsSet(LS('cozy_tutw'), '1'); toast('+2 🪵', 'за първото ти строене – дървата за Роза си остават'); } }, done: () => pieces.some((p) => p.mine) || SITES.length > 0, end: () => { if (BP.on) endBlueprint(); if (BM.on) setBuild(false); } },
  { title: 'Битка', touch: 'Сянка! Натисни „Удар“ – тя сама се цели в най-близката.', keys: 'Сянка! Удряй с ляв бутон – тя сама се цели в най-близката.',
    start: () => { TUT.foe = null; TUT.foeT = 0; }, done: () => TUT.foeT > 0 && (!TUT.foe || TUT.foe.hp <= 0),
    tick: (dt) => {   // the first shadow is a gentle one: it waits until she is not busy, stays in the day and inside the village, and dies in two blows
      if (TUT.foe) { if (TUT.foe.gone && TUT.foe.hp > 0) TUT.foe = null; return; }
      if (P.state !== 'play' || P.swim || P.ride || DEMO.L || ESC.v || CHAT.id || BM.on) return;
      let x = null, z = null; for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.4, -2.4, Math.PI]) { const f = fwdOf(camYaw + Math.PI + off), tx = P.pos.x + f.x * 5, tz = P.pos.z + f.z * 5; if (terrainH(tx, tz) > WATER + 0.4 && !boxesNear(tx, tz, 0.6).some((b) => tx > b.min.x - 0.6 && tx < b.max.x + 0.6 && tz > b.min.z - 0.6 && tz < b.max.z + 0.6)) { x = tx; z = tz; break; } }
      if (x === null) return; TUT.foe = ADV.spawnFoe(x, z);
      if (TUT.foe) { Object.assign(TUT.foe, { born: 1, tut: true, hp: 1.6, max: 1.6, cd: 1.6 }); TUT.foeT++; }
    },
    target: () => TUT.foe && !TUT.foe.gone ? { x: TUT.foe.x, z: TUT.foe.z, name: 'Сянка' } : null },
  { title: 'Авто', touch: 'Натисни „🤖 Авто“ – тя сама ще събира и ще се бие. Натисни пак, за да спре.', keys: 'Натисни T – тя сама ще събира и ще се бие. Пак T, за да спре.', start: () => { TUT.a0 = AUTO.on; }, done: () => AUTO.on !== TUT.a0 },
  { title: 'Камера', touch: 'Натисни 👁: през очите ѝ, отзад, отпред. Точката в средата цели.', keys: 'Натисни F5 (или C): през очите ѝ, отзад, отпред. Точката в средата цели.', start: () => { TUT.c0 = CAM.mode; }, done: () => CAM.mode !== TUT.c0 },
];
// v24: in the village she does not build: the step sends her to her plot by the south gate, and the fireflies show the way while she is in the village
Object.assign(TUT_STEPS.find((q) => q.title === 'Строене'), { touch: 'Твоят парцел е до южната порта: следвай светулките. Там натисни „Строй“, избери нещо, докосни земята и натисни „Сложи“. „Готово“ излиза.',
  keys: 'Твоят парцел е до южната порта: следвай светулките. Там натисни B, избери с колелцето и кликни на земята. B пак излиза.', target: () => TOWN.why(P.pos.x, P.pos.z) ? TOWN.plotDest() : null });
function tutAxe(use, bag, cut) {   // the wood step walks her through her first tool
  if (CRAFT.axe()) return GUIDED() ? `Имаш брадва! Светулките водят до дърво. Застани до него и натисни ${cut}.` : `Имаш брадва! Застани до някое дърво и натисни ${cut}.`;
  if (inv.twig >= 3 && inv.pebble >= 2) return `Имаш всичко. Отвори раницата (${bag}) и натисни „Направи“ до каменната брадва.`;
  return `За дърво трябва брадва. ${GUIDED() ? 'Светулките водят до клонки и камъчета: събери' : 'Огледай тревата за клонки и камъчета и събери'} 3 клонки и 2 камъчета с ${use}. (${Math.min(inv.twig, 3)}/3 и ${Math.min(inv.pebble, 2)}/2)`;
}
TUT.target = () => { const st = TUT_STEPS[TUT.i]; return st?.target ? st.target() : null; };
function tutShow() {
  const el = $('tut'), st = TUT_STEPS[TUT.i]; if (!el) return;
  el.classList.toggle('on', !!st); document.body.classList.toggle('tuton', !!st); if (!st) return;
  el.querySelector('b').textContent = `${TUT.i + 1}/${TUT_STEPS.length} · ${st.title}`;
  el.querySelector('span').textContent = TOUCH ? st.touch : st.keys;
}
setTimeout(() => { const b = $('tutskip'); if (b) b.onclick = (e) => { e.stopPropagation(); tutEnd(); toast('Обучението е пропуснато'); }; }, 0);
function tutEnd() { TUT.i = 99; lsSet(LS('cozy_tut'), '99'); tutShow(); }
function updateTut() {
  const st = TUT_STEPS[TUT.i]; if (!st || P.state === 'load') return;
  const busy = TUT.i >= 4 && (!!DEMO.L || !!ESC.v || !!CHAT.id); document.body.classList.toggle('tutwait', busy); if (busy) return;   // one voice at a time: Роза first, then the tutorial
  if (!st.started) { st.started = true; st.start?.(); tutShow(); }
  else if (st.live) { const sp = $('tut').querySelector('span'), tx = TOUCH ? st.touch : st.keys; if (sp.textContent !== tx) sp.textContent = tx; }   // a step whose advice follows what she has in the bag
  st.tick?.();
  if (!st.done()) return;
  st.end?.(); SFX.play('quest'); TUT.i++;
  if (TUT.i >= TUT_STEPS.length) { toast('🌟 Готова си!', GUIDED() ? 'светулките ще те водят до следващата задача' : 'нататък долината е твоя – разглеждай'); tutEnd(); return; }
  lsSet(LS('cozy_tut'), String(TUT.i));
  toast('Браво!', 'следва: ' + TUT_STEPS[TUT.i].title); tutShow();
}
let bigBtn = null;
function moveInput() {
  const mv = moveInputRaw(); if (mv.lengthSq() > 0.01) { AUTO.moved = clock; return mv; }
  if (AUTO.walk) { const d = new V3(AUTO.walk.x - P.pos.x, 0, AUTO.walk.z - P.pos.z); if (d.lengthSq() > 1.4) return d.normalize().multiplyScalar(0.75); }
  return mv;
}
function moveInputRaw() {
  const f = new V3(Math.sin(camYaw), 0, Math.cos(camYaw)).negate(), r = new V3(f.z, 0, -f.x);
  if (CAM.mode === 'front') { f.negate(); r.negate(); }   // the camera looks back at her: forward is where she faces, not where the lens points
  if (P.joy) return f.multiplyScalar(-P.joy[1]).add(r.multiplyScalar(-P.joy[0]));
  const v = new V3();
  if (keys.has('KeyW') || keys.has('ArrowUp')) v.add(f);
  if (keys.has('KeyS') || keys.has('ArrowDown')) v.sub(f);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) v.add(r);
  if (keys.has('KeyD') || keys.has('ArrowRight')) v.sub(r);
  return v.lengthSq() ? v.normalize() : v;
}
function pushOut(p) {
  for (const n of near(p.x, p.z, 1.5, (n) => n.solid && !n.dead && (n.grow ?? 1) > 0.5 && !n.fall)) {
    const dx = p.x - n.x, dz = p.z - n.z, d = Math.hypot(dx, dz), m = R + n.r;
    if (d < m && d > 1e-4) { p.x = n.x + dx / d * m; p.z = n.z + dz / d * m; }
  }
  const d = Math.hypot(p.x - npc.pos.x, p.z - npc.pos.z); if (npc.g && d < 0.7 && d > 1e-4) { p.x = npc.pos.x + (p.x - npc.pos.x) / d * 0.7; p.z = npc.pos.z + (p.z - npc.pos.z) / d * 0.7; }
  for (const b of boxesNear(p.x, p.z, 1)) {
    if (p.y + 1.6 < b.min.y || p.y + 0.2 > b.max.y) continue;
    const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z), dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz);
    if (dd < R) {
      if (dd > 1e-4) { p.x = cx + dx / dd * R; p.z = cz + dz / dd * R; }
      else { const ex = [b.min.x - R - p.x, b.max.x + R - p.x], ez = [b.min.z - R - p.z, b.max.z + R - p.z]; const mx = Math.abs(ex[0]) < Math.abs(ex[1]) ? ex[0] : ex[1], mz = Math.abs(ez[0]) < Math.abs(ez[1]) ? ez[0] : ez[1]; if (Math.abs(mx) < Math.abs(mz)) p.x += mx; else p.z += mz; }
    }
  }
  for (const b of ruinBoxes(p.x, p.z, R)) {
    if (p.y + 1.6 < b.min.y || p.y + 0.55 > b.max.y) continue;
    const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z), dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz);
    if (dd < R) {
      if (dd > 1e-4) { p.x = cx + dx / dd * R; p.z = cz + dz / dd * R; }
      else { const ex = [b.min.x - R - p.x, b.max.x + R - p.x], ez = [b.min.z - R - p.z, b.max.z + R - p.z]; const mx = Math.abs(ex[0]) < Math.abs(ex[1]) ? ex[0] : ex[1], mz = Math.abs(ez[0]) < Math.abs(ez[1]) ? ez[0] : ez[1]; if (Math.abs(mx) < Math.abs(mz)) p.x += mx; else p.z += mz; }
    }
  }
  p.x = clamp(p.x, -600, 600); p.z = clamp(p.z, -600, 600);
}
// ---------------- parkour: the moves from the parkour game, the Wind Ruins to use them on, a vine to swing up with ----------------
// boxes she can climb, vault and run along: the ruins, built walls and fences, house walls
function pkBoxes(x, z, r) { return ruinBoxes(x, z, r).concat(boxesNear(x, z, r)); }
function probe(p, dx, dz, maxD, y0, y1) {   // the nearest box face along a horizontal ray, between two heights above her feet
  let best = null;
  for (const b of pkBoxes(p.x, p.z, maxD + 0.6)) {
    if (b.max.y < p.y + y0 || b.min.y > p.y + y1) continue;
    let tmin = -1e9, tmax = 1e9, nx = 0, nz = 0, ok = true;
    for (const [o, d, lo, hi, ax] of [[p.x, dx, b.min.x, b.max.x, 'x'], [p.z, dz, b.min.z, b.max.z, 'z']]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) ok = false; continue; }
      let t1 = (lo - o) / d, t2 = (hi - o) / d, n = -1;
      if (t1 > t2) { [t1, t2] = [t2, t1]; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = ax === 'x' ? n : 0; nz = ax === 'z' ? n : 0; }
      tmax = Math.min(tmax, t2);
    }
    if (!ok || tmin > tmax || tmin < -0.05 || tmin > maxD) continue;
    if (!best || tmin < best.t) best = { b, t: Math.max(0, tmin), nx, nz };
  }
  return best;
}
function faceInfo(h, p) {
  const b = h.b, faceX = h.nx > 0 ? b.max.x : b.min.x, faceZ = h.nz > 0 ? b.max.z : b.min.z;
  const d = h.nx ? (p.x - faceX) * h.nx : (p.z - faceZ) * h.nz, thick = h.nx ? b.max.x - b.min.x : b.max.z - b.min.z;
  const fx = h.nx ? faceX : clamp(p.x, b.min.x + 0.3, b.max.x - 0.3), fz = h.nz ? faceZ : clamp(p.z, b.min.z + 0.3, b.max.z - 0.3);
  return { d, thick, top: b.max.y, fx, fz, yaw: Math.atan2(-h.nx, -h.nz) };
}
function freeColumn(x, z, y0, y1, r = 0.25) {
  for (const b of pkBoxes(x, z, r + 0.4)) if (b.max.y > y0 && b.min.y < y1 && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) return false;
  return true;
}
const narrow = (b) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 1.9;   // a post is not a wall to run along

const PK = (() => {
  let st = null, a = null, w = null, sl = null, vn = null, flip = null, airJ = 0, hint = '', trailT = 0, leftB = null, leftAt = -9, stepT = 0, target = null, fovNow = 0;
  const NAMES = { vault: 'Прескачане', climb: 'Изкачване', pullup: 'Издърпване нагоре', mantle: 'Катерене по скала', wallrun: 'Бягане по стена', walljump: 'Отскок стена-стена', wallclimb: 'Нагоре по стената', slide: 'Плъзгане', roll: 'Претъркаляне при кацане', hero: 'Кацане на героиня', airjump: 'Скок във въздуха', vine: 'Лиана' };
  const seen = new Set((() => { try { return JSON.parse(localStorage.getItem(LS('cozy_moves')) || '[]'); } catch { return []; } })());
  function mark(k) {   // every new move is a small discovery
    if (seen.has(k)) return; seen.add(k);
    try { localStorage.setItem(LS('cozy_moves'), JSON.stringify([...seen])); } catch { /* storage may be blocked */ }
    toast('Ново движение', NAMES[k]); SFX.play('discover');
  }
  // the vine: a green rope from her hand to a rune ring
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), new THREE.MeshToonMaterial({ color: 0x8fe05a, emissive: 0x2f7a1a, emissiveIntensity: 0.6, gradientMap: grad }));
  rope.visible = false; rope.frustumCulled = false; scene.add(rope);
  const UP = new V3(0, 1, 0);
  function ropeTo(from, to, k) { const d = to.clone().sub(from), L = d.length(); if (L < 1e-3) { rope.visible = false; return; } rope.visible = true; rope.position.copy(from); rope.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L)); rope.scale.set(1, L * k, 1); }
  const hips = () => P.pos.clone().add(new V3(0, 0.95, 0));
  const handPos = () => { const v = new V3(); if (handBone && CAM.mode !== 'first') handBone.getWorldPosition(v); else v.copy(P.pos).add(new V3(0, 1.5, 0)).addScaledVector(fwdOf(P.yaw), 0.3); return v; };
  const hsNow = () => Math.hypot(P.vel.x, P.vel.z);

  // ---- root-motion moves: the clip carries her (vault, climb, pull-up, roll, landings) ----
  function startAct(name, o = {}) {
    if (!clipInfo[name]) return false;
    st = 'act'; w = sl = vn = null;
    a = { name, t: 0, dur: clipInfo[name].duration, k: o.k ?? 1, ky: o.ky ?? 1, bump: o.bump || 0, peak: o.peak ?? 0.5, origin: (o.origin || P.pos).clone(), p0: P.pos.clone(), yaw: o.yaw ?? P.yaw, rate: o.rate || 1, exit: o.exit || 0, blend: o.blend ?? 0.15, collide: !!o.collide, from: o.from || 0 };
    a.t = a.from; P.yaw = a.yaw; P.vel.set(0, 0, 0); P.air = false;
    const ac = play(name, { once: true, fade: o.fade ?? 0.12, speed: a.rate, restart: true }); if (ac && a.from) ac.time = a.from;
    if (o.mark) mark(o.mark);
    if (o.sfx) SFX.play(o.sfx);
    return true;
  }
  function afterMixer() {   // called after the mixer has moved the root bone
    if (st !== 'act' || !rootBone) return;
    const ac = actions[a.name], rp = ac.paused && a.lastRp ? a.lastRp : (a.lastRp = rootBone.position.clone());
    const lx = rp.x * a.k, lz = rp.z * a.k, bumpv = a.bump * Math.sin(Math.PI * clamp((a.t - a.peak + 0.3) / 0.6, 0, 1));
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
    const to = new V3(a.origin.x + lx * c + lz * s, a.origin.y + rp.y * a.ky + bumpv, a.origin.z - lx * s + lz * c);
    if (a.startT === undefined) a.startT = a.t;
    P.pos.lerpVectors(a.p0, to, smooth((a.t - a.startT) / a.blend));
    if (a.collide) {
      const before = P.pos.clone(); pushOut(P.pos); const dx = P.pos.x - before.x, dz = P.pos.z - before.z; a.origin.x += dx; a.origin.z += dz; a.p0.x += dx; a.p0.z += dz;   // a wall stops the roll, it does not fight it
      const gy = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.55);   // the roll follows the ground
      if (gy - P.pos.y > 0.6) a.t = a.dur;
      else if (P.pos.y - gy > 0.6) { st = null; a = null; P.air = true; P.vel.y = 0; play('Jump_Loop', { fade: 0.2 }); return; }
      else { const dy = gy - P.pos.y; a.origin.y += dy; a.p0.y += dy; P.pos.y = gy; }
    }
    if (a.t >= a.dur - 1e-3) {
      if (a.ky !== 0 && actions[a.name]) { actions[a.name].stop(); play('Idle_Loop', { fade: 0 }); }   // the root-motion pose ends standing: no pop when the body offset goes
      const f = fwdOf(P.yaw); P.vel.set(f.x * a.exit, 0, f.z * a.exit); st = null; a = null;
      const g = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.3);
      if (P.pos.y - g > 0.3) { P.air = true; play('Jump_Loop', { fade: 0.2 }); } else { P.pos.y = Math.max(P.pos.y, g); P.air = false; }
    }
  }
  // ---- a ledge or a low wall in front: vault, climb, pull up ----
  function contextual(fromAir) {
    const fw = fwdOf(P.yaw), h = probe(P.pos, fw.x, fw.z, fromAir ? 0.9 : 1.15, 0.25, 3.0);
    if (!h) return terrainMantle(fromAir);
    const f = faceInfo(h, P.pos), top = f.top - P.pos.y;
    const freeTop = freeColumn(f.fx - h.nx * 0.35, f.fz - h.nz * 0.35, f.top + 0.05, f.top + 1.6);
    if (top <= 0.55 || !freeTop && top > 1.2) return false;
    if (!fromAir) {
      const along = new V3(-h.nx, 0, -h.nz), beyond = P.pos.clone().addScaledVector(along, f.d + f.thick + 0.5);
      const canVault = top <= 1.2 && f.thick <= 1.2 && freeColumn(beyond.x, beyond.z, P.pos.y + 0.3, P.pos.y + 1.6) && groundAt(beyond.x, beyond.z, f.top - 0.05) > P.pos.y - 3.5;
      if (canVault) return startAct('PK_Vault', { yaw: f.yaw, k: clamp((f.d + f.thick / 2) / 1.101, 0.6, 1.5), bump: Math.max(0, top + 0.14 - 0.8), peak: 0.433, exit: 3.6, mark: 'vault', sfx: 'grab', collide: false });
    }
    if (!freeTop) return false;
    if (f.thick < 0.6 || groundAt(f.fx - h.nx * 0.45, f.fz - h.nz * 0.45, f.top + 0.05) < f.top - 0.1) return false;   // a thin wall or fence: not a place to stand
    if (top <= 1.45) return startAct('ClimbUp_1m_RM', { yaw: f.yaw, origin: new V3(f.fx + h.nx * 0.42, P.pos.y, f.fz + h.nz * 0.42), ky: top, mark: 'climb', blend: 0.2, sfx: 'grab' });
    if (top < (fromAir ? 2.4 : 2.3)) return startAct('PK_PullUp', { yaw: f.yaw, origin: new V3(f.fx + h.nx * 0.32, f.top - 2.0, f.fz + h.nz * 0.32), from: 0.3, mark: 'pullup', blend: 0.25, fade: 0.2, sfx: 'grab' });
    return false;
  }
  function terrainMantle(fromAir) {   // a rock step of the hill itself, too high to walk up
    const fw = fwdOf(P.yaw), y0 = P.pos.y; let hit = null;
    for (const d of [0.5, 0.75, 1.0]) { const h = terrainH(P.pos.x + fw.x * d, P.pos.z + fw.z * d) - y0; if (h > 1.55) return false; if (h > 0.6) { hit = { d, h }; break; } }
    if (!hit) return false;
    const over = terrainH(P.pos.x + fw.x * (hit.d + 0.6), P.pos.z + fw.z * (hit.d + 0.6)) - y0;
    if (over < hit.h - 0.4 || over > hit.h + 0.6 || P.pos.y + hit.h < WATER + 0.2) return false;
    return startAct('ClimbUp_1m_RM', { yaw: P.yaw, origin: P.pos.clone().addScaledVector(fw, Math.max(0, hit.d - 0.42)), ky: hit.h, mark: 'mantle', blend: 0.2, sfx: 'grab' });
  }
  // ---- running along a wall ----
  function wallRun(o = {}) {
    const fw = fwdOf(P.yaw), dist = o.dist || 1.6;
    const dirs = [[1, Math.cos(P.yaw), -Math.sin(P.yaw)], [-1, -Math.cos(P.yaw), Math.sin(P.yaw)]];
    if (o.auto) for (const sd of [1, -1]) dirs.push([sd, (fw.x + Math.cos(P.yaw) * sd) * 0.7071, (fw.z - Math.sin(P.yaw) * sd) * 0.7071]);   // flying at a wall at an angle
    for (const [side, sx, sz] of dirs) {   // side = +1 left, -1 right
      const h = probe(P.pos, sx, sz, dist, 0.6, 2.0);
      if (!h || h.b.max.y - P.pos.y < 1.9 || narrow(h.b)) continue;
      if (h.b === leftB && clock - leftAt < 0.7) continue;   // not straight back onto the wall just left
      const n = new V3(h.nx, 0, h.nz);
      if (Math.abs(fw.dot(n)) > (o.auto ? 0.82 : 0.6)) continue;
      const t = fw.clone().addScaledVector(n, -fw.dot(n)).normalize(), f = faceInfo(h, P.pos);
      const inward = clamp(-moveInput().dot(n) * 1.6, 0, 1);   // steering into the wall runs up it
      const chain = clock - leftAt < 1.6 && leftB && leftB !== h.b;
      w = { b: h.b, n, t, side, time: 0, up: inward }; st = 'wall'; flip = null; airJ = 0;
      if (h.nx) P.pos.x = f.fx + n.x * 0.34; else P.pos.z = f.fz + n.z * 0.34;
      const sp = Math.max(7, hsNow()), vy = (o.auto ? Math.max(P.vel.y * 0.4, 2.4) : 3.6) + 3.2 * inward;
      P.vel.set(t.x * sp, vy, t.z * sp); P.yaw = Math.atan2(t.x, t.z); P.air = true;
      play('Sprint_Loop', { fade: 0.12, speed: 1.2 });
      mark(chain ? 'walljump' : 'wallrun'); SFX.play('wallkick');
      return true;
    }
    return false;
  }
  function wallUpdate(dt) {
    w.time += dt;
    P.vel.y -= G * (0.38 - 0.22 * w.up) * dt;
    const wy = P.pos.y; P.pos.addScaledVector(P.vel, dt);
    { const c = P.pos.clone(); pushOut(c); if (Math.abs((c.x - P.pos.x) * w.t.x + (c.z - P.pos.z) * w.t.z) > 0.01) { P.pos.x = c.x; P.pos.z = c.z; P.vel.x = P.vel.z = 0; P.vel.addScaledVector(w.n, 1.8); leftB = w.b; leftAt = clock; w = null; st = null; P.air = true; play('Jump_Loop', { fade: 0.25 }); return; } P.pos.x = c.x; P.pos.z = c.z; }   // a crossing wall ends the run
    const left = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    tilt.rotation.z = lerp(tilt.rotation.z, -Math.sign(w.n.dot(left)) * 0.62, Math.min(1, 10 * dt));
    stepT -= dt; if (stepT < 0) { stepT = 0.11; SFX.play('wallstep'); }
    const off = () => { leftB = w.b; leftAt = clock; w = null; st = null; P.air = true; P.flyT = clock + 0.5; play('Jump_Loop', { fade: 0.25 }); };
    const topLeft = w.b.max.y - P.pos.y;
    if ((w.up > 0.3 ? topLeft < 1.5 : topLeft < 0.9) && P.vel.y > -0.5) {   // at the top: over it and onto it
      const thick = w.n.x ? w.b.max.x - w.b.min.x : w.b.max.z - w.b.min.z;
      if (thick >= 0.5 && freeColumn(P.pos.x - w.n.x * 0.55, P.pos.z - w.n.z * 0.55, w.b.max.y + 0.05, w.b.max.y + 1.7, 0.2)) {
        const vy = Math.sqrt(2 * G * (Math.max(0, topLeft) + 0.25)), tA = vy / G + Math.sqrt(0.5 / G), inw = clamp((R + thick * 0.5) / tA, 0.4, 3);
        P.vel.set(w.t.x * 1.5 - w.n.x * inw, vy, w.t.z * 1.5 - w.n.z * inw);
        P.yaw = Math.atan2(P.vel.x, P.vel.z); flip = { t: 0, dur: 0.55, ax: 'x', dir: 1 };
        mark('wallclimb'); SFX.play('airjump'); off(); return;
      }
    }
    if (pressed.has('Space')) {   // kick off the wall, spinning towards the other side
      P.vel.set(w.t.x * 6.2 + w.n.x * 4.4, 5.6, w.t.z * 6.2 + w.n.z * 4.4);
      P.yaw = Math.atan2(P.vel.x, P.vel.z); flip = { t: 0, dur: 0.6, ax: 'z', dir: w.side };
      SFX.play('wallkick'); off(); return;
    }
    const still = probe(P.pos, -w.n.x, -w.n.z, 0.8, 0.6, 1.6);
    if (!still || w.time > (w.up > 0.3 ? 1.1 : 1.45)) { P.vel.addScaledVector(w.n, 1.8); off(); return; }
    const g = groundAt(P.pos.x, P.pos.z, Math.max(wy, P.pos.y));
    if (P.pos.y <= g) { P.pos.y = g; w = null; st = null; P.air = false; P.vel.y = 0; }
    hint = TOUCH ? 'Скок: отскочи · джойстик към стената: нагоре' : 'Space: отскочи · натисни към стената: нагоре';
  }
  // ---- slide: low and fast, keeps the run's speed, faster downhill ----
  function slide() {
    const hs = hsNow(); if (hs < 1e-3) return false;
    const k = Math.max(hs, 7.6) / hs; P.vel.x *= k; P.vel.z *= k; P.vel.y = 0;
    P.yaw = Math.atan2(P.vel.x, P.vel.z); st = 'slide'; sl = { t: 0, dust: 0 };
    play('Slide_Start', { once: true, fade: 0.1, restart: true }); mark('slide'); SFX.play('slide');
    return true;
  }
  function slideUpdate(dt) {
    sl.t += dt;
    if (hsNow() < 0.05) { st = sl = null; P.vel.x = P.vel.z = 0; return; }
    const hs = hsNow(), dir = new V3(P.vel.x / hs, 0, P.vel.z / hs);
    const dh = terrainH(P.pos.x + dir.x * 0.4, P.pos.z + dir.z * 0.4) - terrainH(P.pos.x - dir.x * 0.4, P.pos.z - dir.z * 0.4);   // downhill speeds her up
    const ns = clamp(hs - (4.2 + dh / 0.8 * G * 0.45) * dt, 0, 13); P.vel.x = dir.x * ns; P.vel.z = dir.z * ns;
    const np = P.pos.clone().addScaledVector(P.vel, dt); np.y = P.pos.y; pushOut(np);
    const g = groundAt(np.x, np.z, np.y);
    if (g > P.pos.y + 0.6) { st = sl = null; P.vel.x = P.vel.z = 0; return; }   // a step too high is a wall, as when walking
    if (np.y - g > 0.45) { P.pos.copy(np); st = sl = null; P.air = true; P.vel.y = 0; play('Jump_Loop', { fade: 0.25 }); return; }
    if (g < WATER - 0.6) { st = sl = null; return; }   // into the water: swimming takes over
    np.y = g; P.pos.copy(np);
    sl.dust -= dt; if (sl.dust < 0) { sl.dust = 0.05; burst(P.pos.clone().addScaledVector(dir, 0.3), 0xe8e0c8, 2, { up: 0.8, speed: 1.2, life: 0.45 }); }
    if (sl.t > 0.8 && curName === 'Slide_Start') play('Slide_Loop', { fade: 0.15 });
    if (pressed.has('Space')) { st = sl = null; P.vel.y = 6.4; P.air = true; play('PK_LongJump', { once: true, fade: 0.1, restart: true }); SFX.play('jump'); return; }
    if ((ns < 2.2 && sl.t > 0.5) || ns <= 0.01) { sl = null; startAct('Slide_Exit', { k: 0, ky: 0, exit: 2.5, fade: 0.12 }); }
    hint = TOUCH ? 'Скок: скок от плъзгането' : 'Space: скок от плъзгането';
  }
  // ---- the vine: aim at a rune ring, jump, jump again in the air ----
  function startVine(an) {
    st = 'vine'; vn = { an, t: 0, last: P.pos.clone(), stuck: 0 }; flip = null; airJ = 0;
    play(actions.PK_Hang_Loop ? 'PK_Hang_Loop' : 'Jump_Loop', { fade: 0.12 });
    SFX.play('vine'); mark('vine');
  }
  function vineUpdate(dt) {
    const v = vn, an = v.an; v.t += dt;
    const ext = clamp(v.t / 0.14, 0, 1);
    if (ext < 1) { P.vel.y -= G * 0.3 * dt; P.pos.addScaledVector(P.vel, dt * 0.5); return; }   // the vine flies out first
    const c = hips(), d = an.p.clone().sub(c), L = d.length();
    if (!v.zip) { v.zip = 1; SFX.play('zip'); }
    const sp = Math.min(20, 7 + (v.t - 0.14) * 42);
    P.vel.copy(d.multiplyScalar(sp / Math.max(L, 1e-3)));
    P.yaw = Math.atan2(P.vel.x, P.vel.z);
    const np = P.pos.clone().addScaledVector(P.vel, dt); pushOut(np);
    v.stuck = np.distanceTo(P.pos) < sp * dt * 0.35 ? v.stuck + dt : 0; P.pos.copy(np);
    const done = L < 1.5, cancel = v.stuck > 0.25 || v.t > 2.2 || pressed.has('Space');
    if (done || cancel) {
      if (done) {   // a little hop that ends on top of the pillar the ring floats over
        const T = 0.55, R0 = P.pos, Lt = an.land;
        P.vel.set((Lt.x - R0.x) / T, (Lt.y - R0.y + 0.5 * G * T * T) / T, (Lt.z - R0.z) / T);
      } else P.vel.y = Math.max(P.vel.y, 3);
      P.yaw = Math.atan2(P.vel.x, P.vel.z); flip = { t: 0, dur: 0.55, ax: 'x', dir: 1 };
      st = vn = null; P.air = true; P.flyT = clock + 0.6; rope.visible = false; play('Jump_Loop', { fade: 0.2 }); SFX.play('airjump');
      return;
    }
    hint = TOUCH ? 'Скок: пусни лианата' : 'Space: пусни лианата';
  }
  // ---- rune rings: the closest one she looks at turns green ----
  function pickTarget() {
    target = null; if (P.swim || P.ride || !RUINS.anchors.length) return;
    const cd = camera.getWorldDirection(new V3()); let best = 0.9;
    for (const an of RUINS.anchors) {
      const d = an.p.clone().sub(hips()), L = d.length();
      if (L > 19 || L < 2 || an.p.y < P.pos.y - 0.5) continue;
      const tc = an.p.clone().sub(camera.position).normalize(), ang = Math.acos(clamp(tc.dot(cd), -1, 1));
      if (ang < best) { best = ang; target = an; }
    }
  }
  function pose(dt) {   // flips, the lean on a wall, the vine, the rings, the glowing trail
    if (flip) { flip.t += dt; const u = clamp(flip.t / flip.dur, 0, 1), ang = smooth(u) * Math.PI * 2 * flip.dir; spin.rotation.set(flip.ax === 'x' ? ang : 0, 0, flip.ax === 'z' ? ang : 0); if (u >= 1 || !P.air) { flip = null; spin.rotation.set(0, 0, 0); } }
    if (st !== 'wall') tilt.rotation.z = lerp(tilt.rotation.z, 0, Math.min(1, 8 * dt));
    if (st === 'vine') ropeTo(handPos(), vn.an.p, clamp(vn.t / 0.14, 0, 1)); else rope.visible = false;
    pickTarget();
    for (const an of RUINS.anchors) {
      const d = an.p.distanceTo(P.pos), on = an === target;
      an.g.visible = d < 34; if (!an.g.visible) continue;
      an.g.quaternion.copy(camera.quaternion);
      an.ring.material.color.setHex(on ? 0x7dff6a : 0xfff4d8); an.glow.material.color.setHex(on ? 0x7dff6a : 0xffe8a0);
      an.g.scale.setScalar((on ? 1.25 : 1) * (1 + Math.sin(clock * 4 + an.p.x) * 0.06) * (0.8 + d * 0.025));
    }
    trailT -= dt;
    if (trailT < 0 && (st === 'wall' || st === 'vine' || flip || (st === 'slide' && hsNow() > 6))) { trailT = 0.028; burst(hips(), [0xf8ff9a, 0xd8ff6a, 0xfff0a0], 1, { up: 0, speed: 0.25, life: 0.55, g: 0, add: true, size: 0.8 }); }
    // speed: a wider lens, streaks at the edge, more wind
    const sp = P.vel.length(), base = CAM.mode === 'first' ? 62 : 60, want = base + clamp((sp - 6.5) * 1.3, 0, 11) * (st || P.air || sp > 6.6 ? 1 : 0);
    fovNow = lerp(fovNow || base, want, Math.min(1, 6 * dt));
    if (Math.abs(camera.fov - fovNow) > 0.05) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    const sf = $('spd'); if (sf) { const o = clamp((sp - 9) / 8, 0, 0.75); if (Math.abs((+sf.style.opacity || 0) - o) > 0.02) sf.style.opacity = o.toFixed(2); if (o > 0) sf.style.transform = `rotate(${(Math.random() * 6).toFixed(1)}deg) scale(1.1)`; }
    if (st === 'act' && /^(Roll|NinjaJump)/.test(a.name) === false) { /* root-motion moves keep the body still */ }
  }
  return {
    on: () => !!st,
    rm: () => st === 'act' && a.ky !== 0,
    hint: () => hint,
    target: () => target,
    afterMixer, pose, contextual, slide,
    // the ground: Space next to a wall or ledge
    groundSpace(hs, run) {
      if (run && hs > 4.5 && wallRun()) return true;
      return contextual(false);
    },
    // the ground: running into something low climbs or vaults it on its own
    autoGround(hs) {
      if (hs < 0.6) return false;
      const yaw = P.yaw; P.yaw = Math.atan2(P.vel.x, P.vel.z);
      const fw = fwdOf(P.yaw), low = probe(P.pos, fw.x, fw.z, hs > 2.4 ? 0.35 + hs * 0.16 : 0.55, 0.25, 0.6);
      if (low) { const top = low.b.max.y - P.pos.y; if (top > 0.55 && top <= 1.45 && contextual(false)) return true; }
      P.yaw = yaw; return false;
    },
    // the air: Space is the vine when a ring is green, else a wall to run on, else one more jump
    airSpace() {
      if (target && !P.bubble) { startVine(target); return true; }
      if (hsNow() > 4 && wallRun()) return true;
      if (airJ === 0) { airJ = 1; P.vel.y = Math.max(P.vel.y, 0) * 0.3 + 6.0; flip = { t: 0, dur: 0.5, ax: 'x', dir: 1 }; play('Jump_Loop', { fade: 0.1 }); SFX.play('airjump'); burst(P.pos.clone(), [0xf8ff9a, 0xd8ff6a], 8, { up: 0.2, speed: 2.2, life: 0.4, g: 0, add: true }); mark('airjump'); return true; }
      return false;
    },
    airAuto() {
      if (keys.has('Space') && P.vel.y < 2.5 && contextual(true)) return true;
      if (hsNow() > 3.8 && clock - leftAt > 0.18 && P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y) > 0.45 && wallRun({ auto: true })) return true;
      return false;
    },
    land(vy, hs) {   // a hard landing turns into a roll or a hero landing
      airJ = 0;
      if (vy < -12.5) { startAct('NinjaJump_Land', { k: 0, ky: 0, rate: 1.35, mark: 'hero', sfx: 'heroland' }); shake(0.32); burst(P.pos.clone(), 0xe8e0c8, 18, { up: 1.4, speed: 4, life: 0.7 }); return true; }
      if (vy < -8.2 && hs > 2.4) { startAct('Roll_RM', { k: 1, exit: Math.min(Math.max(hs, 3), 5.5), mark: 'roll', fade: 0.06, collide: true, sfx: 'roll' }); return true; }
      return false;
    },
    landed() { airJ = 0; },
    update(dt) {
      hint = '';
      if (st === 'act') a.t += dt * a.rate;
      else if (st === 'wall') wallUpdate(dt);
      else if (st === 'slide') slideUpdate(dt);
      else if (st === 'vine') vineUpdate(dt);
      if (!st) return;
      const g = groundAt(P.pos.x, P.pos.z, P.pos.y);
      if (st !== 'act' && P.pos.y < g) P.pos.y = g;
    },
    stop() { if (!st) return; st = a = w = sl = vn = null; P.air = P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y + 0.3) > 0.3; play(P.air ? 'Jump_Loop' : 'Idle_Loop', { fade: 0 }); flip = null; rope.visible = false; spin.rotation.set(0, 0, 0); tilt.rotation.set(0, 0, 0); },
    // a hint for the ledge or ring in front of her
    lookHint() {
      if (target && P.air) return TOUCH ? 'Скок: лиана към зелената руна' : 'Space: лиана към зелената руна';
      if (target && target.p.distanceTo(P.pos) < 12) return TOUCH ? 'Скок, после пак скок: лиана към руната' : 'Space, после пак Space: лиана към руната';
      const fw = fwdOf(P.yaw), h = probe(P.pos, fw.x, fw.z, 1.2, 0.25, 3.0); if (!h) return '';
      const top = h.b.max.y - P.pos.y, k = TOUCH ? 'Скок' : 'Space';
      return top <= 0.55 ? '' : top <= 1.2 ? `${k}: прескочи` : top <= 1.45 ? `${k}: изкачи се` : top < 2.3 ? `${k}: издърпай се нагоре` : top > 3 && !narrow(h.b) ? 'тичай и скочи покрай стената: бягане по нея' : '';
    },
  };
})();
function update(dt) {
  P.cd = Math.max(0, P.cd - dt);
  if (pressed.has('KeyZ') || pressed.has('Draw')) { if (DR.on) saveSpell(DR.power); openDraw(!DR.on); }
  if (pressed.has('KeyC')) camNext();
  for (let n = 0; n < 9; n++) if (pressed.has('Digit' + (n + 1))) hbSelect(n);
  hbTick();
  if (pressed.has('KeyE')) CRAFT.openInv(!BAG.on);
  const endF = () => { for (const k of pressed) tapped.add(k); pressed.clear(); };
  if (PK.on()) { PK.update(dt); const ph = PK.hint(); if ($('hint').textContent !== ph) $('hint').textContent = ph; const keep = [...pressed].filter((k) => /^(KeyB|KeyK|KeyT|KeyG)$/.test(k)); endF(); keep.forEach((k) => pressed.add(k)); return; }   // a parkour move owns her until it ends
  if (pressed.has('KeyG') && !BP.on) primary(true);   // KeyG is the primary action: left mouse button, the touch button, G
  if (AIM.on && !keys.has('KeyG')) primary(false);
  if (pressed.has('KeyT')) { if (P.ride) { if (CHAT.id === 'trip') closeChat(); else PETS.tripMenu(); } else setAuto(!AUTO.on); }
  updateTut(); updateGuide(dt); updateChat(dt);
  if (pressed.has('KeyG') || pressed.has('Use')) AUTO.manual = clock;
  updateAuto(dt);
  if (pressed.has('KeyK')) openBook(!$('book').classList.contains('on'));
  if (pressed.has('KeyB')) { if (BP.on) endBlueprint(); else setBuild(!BM.on); }
  if (pressed.has('Escape')) { openBook(false); if (BP.on) endBlueprint(); if (BM.on) setBuild(false); openSite(null); aimOff(); if (BAG.on) CRAFT.openInv(false); }
  if (BM.on && pressed.has('KeyR')) BM.rot = (BM.rot + 1) % 16;
  if (BP.on) { if (pressed.has('KeyR')) rotBlueprint(); if (pressed.has('Enter') || pressed.has('NumpadEnter')) confirmSite(); }
  if (BM.on && pressed.has('KeyX')) removeAtTarget();
  if (pressed.has('Delete') && !BM.on && !panelOpen()) hbRemove(HB.i);
  if (pressed.has('Use')) {
    if (BP.on) { /* a blueprint is placed only by its own button or Enter */ } else if (BM.on) placeAtTarget();
    else if (!P.act && !P.air && !P.swim) { const t = interactTarget(); if (t) t.fn(); }
  }
  // work holds her in place; blows and casts (mob) let her keep moving
  if (P.act) {
    const a = P.act; a.t += dt; a.tick?.(dt, a);
    const hitT = a.dur * a.at + a.n * a.dur;
    if (a.hit && a.t >= hitT && a.n < a.hits) { a.n++; a.hit(); }
    if (P.act === a && a.t >= a.dur * a.hits) { P.act = null; if (a.layer) stopUp(0.25); a.end?.(); }
  }
  const canPK = !P.act && !P.swim && !P.ride && !(P.bubble > 0) && !BM.on && !BP.on && !DR.on && !AIM.on;
  if (canPK && !P.air && Math.hypot(P.vel.x, P.vel.z) > 5 && (pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('Slide')) && PK.slide()) { endF(); return; }   // Shift on the run: slide
  const inp = P.act && !P.act.mob ? new V3() : moveInput();
  if ((!P.act || P.act.mob) && P.autoDir && inp.lengthSq() < 0.01 && !P.joy) inp.copy(P.autoDir);
  const mag = P.joy ? joyMag : inp.length();
  const sneak = P.sneak = !P.joy && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !P.swim && !P.ride && !P.air;
  const run = P.joy ? joyMag > 0.92 : !sneak && (keys.has('ControlLeft') || keys.has('ControlRight') || !!P.sprint || (!!P.autoRun && !!P.autoDir));
  const walk = P.joy && joyMag < 0.55;
  const speed = (P.swim ? 2.6 * CRAFT.swimMul() : (run ? 7 : sneak ? 1.98 : walk ? 2.0 : 4.4) * CRAFT.walkMul() * SYS.speedMul() * (MG.haste > 0 ? 1.55 : 1)) * (P.ride ? 1.9 * CRAFT.rideMul() : 1);
  const want = inp.clone().normalize().multiplyScalar(mag ? speed * (P.act?.mob && !P.ride ? 0.85 : 1) * SK.speedMul() : 0);
  if (P.act?.mob && !P.act.layer && (mag > 0.05 || P.ride) && actions[P.act.name + '@U']) { const t0 = cur?.time || 0, ts = cur?.timeScale ?? 1; P.act.layer = true; const ua = playUp(P.act.name, { speed: ts, fade: 0.12 }); if (ua) ua.time = Math.min(t0, ua.getClip().duration); }   // she starts moving mid-blow: the legs take over
  const k = P.air ? ((P.flyT || 0) > clock || mag < 0.05 ? 0.25 : 2.5) : 12;   // a kick off a wall or the vine's hop keeps its momentum for a moment
  P.vel.x = lerp(P.vel.x, want.x, Math.min(1, k * dt)); P.vel.z = lerp(P.vel.z, want.z, Math.min(1, k * dt));
  if (P.dashT > clock) { P.vel.x = P.dashV.x; P.vel.z = P.dashV.z; }   // v23: a skill's dash carries her; walls still stop her
  if (P.act?.mob && P.act.lock && !P.act.lock.gone) P.yaw += angDiff(Math.atan2(P.act.lock.x - P.pos.x, P.act.lock.z - P.pos.z), P.yaw) * Math.min(1, 14 * dt);   // she keeps her eyes on the one she fights
  if (mag > 0.05 && (!P.act || (P.act.mob && !P.act.lock))) { const ty = Math.atan2(inp.x, inp.z); P.yaw += angDiff(ty, P.yaw) * Math.min(1, (P.air ? 4 : 12) * dt); }
  if (pressed.has('Space') && !P.air && !P.act && !P.subm) {
    if (canPK && PK.groundSpace(Math.hypot(P.vel.x, P.vel.z), run)) { endF(); return; }   // a ledge, a wall to vault or to run along
    const wasSwim = P.swim; P.vel.y = wasSwim ? 4.5 : P.ride ? 8.5 : 6.2; P.air = true; P.swim = false; play('Jump_Start', { once: true, fade: 0.08, restart: true }); if (wasSwim) splash(P.pos, 4, true); else SFX.play('jump');   // the splash sound never played: swim was cleared first
  } else if (pressed.has('Space') && P.air && canPK && PK.airSpace()) { endF(); return; }   // in the air: the vine, a wall, one more jump
  // bubble: float up, then drift
  if (P.bubble > 0) { P.bubble -= dt; P.vel.y = lerp(P.vel.y, P.bubble > 4 ? 2.4 : -0.6, Math.min(1, 2 * dt)); P.air = true; }
  else P.vel.y -= G * dt;
  const np = P.pos.clone().addScaledVector(P.vel, dt);
  pushOut(np);
  const g = groundAt(np.x, np.z, P.pos.y);
  const floatY = WATER - 1.1;
  let landVy = 0;
  if (np.y <= Math.max(g, floatY)) {
    if (g < floatY + 0.05) {   // deep water: swim; Shift or the dive button takes her under, Space brings her up, let go and she floats up
      if (!P.swim) { P.swimY = floatY - (P.vel.y < -3 ? Math.min(1.6, -P.vel.y * 0.12) : 0); P.swimV = 0; splash(np, -P.vel.y); }   // a jump in carries her under for a moment
      const down = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Slide');
      P.swimV = lerp(P.swimV, down ? -2.2 : keys.has('Space') ? 2.6 : 1.4, Math.min(1, 4 * dt));
      P.swimY = clamp(P.swimY + P.swimV * dt, Math.min(floatY, g - 0.5), floatY);
      np.y = P.swimY; P.swim = true; P.air = false; P.vel.y = 0; P.bubble = 0;
    } else {
      if (np.y < g - 0.6 && P.pos.y < g - 0.6) { np.x = P.pos.x; np.z = P.pos.z; np.y = Math.max(P.pos.y, groundAt(P.pos.x, P.pos.z, P.pos.y)); }   // a step too high is a wall
      else np.y = g;
      if (P.air && P.vel.y < -9) burst(np, 0xe8e0c8, 8, { up: 1, life: 0.5 });
      if (P.air && P.vel.y < -4) SFX.play('land');
      if (P.air) landVy = P.vel.y;
      if (P.air && P.vel.y < -6) P.squash = clamp(-P.vel.y / 45, 0, 0.2);
      P.air = false; P.swim = false; P.vel.y = 0; P.bubble = 0;
    }
  } else if (!P.swim && np.y > g + 0.35) P.air = true;
  if (P.swim && g > floatY + 0.15) { P.swim = false; np.y = Math.max(np.y, g); }
  { const hs = Math.hypot(np.x - P.pos.x, np.z - P.pos.z) / dt;   // footsteps
    if (!P.air && !P.act && hs > 0.5) { P.stepAcc = (P.stepAcc || 0) + hs * dt; const stride = P.swim ? 1.4 : hs > 5.6 ? 1.6 : hs > 2.8 ? 1.2 : 0.8;
      if (P.stepAcc > stride) { P.stepAcc = 0; const surf = P.swim ? null : surfAt(np.x, np.z, np.y); P.foot = !P.foot; SFX.play('step', null, { water: P.swim, surf, foot: P.foot, run: hs > 5.6, soft: P.sneak });
        if (surf === 'wade') { burst(new V3(np.x, WATER + 0.1, np.z), [0xffffff, 0xdff6ff], 3, { up: 1.6, speed: 1, life: 0.4, g: 12, size: 0.4 }); if (P.foot) wake(np, 0.9, 0.5, 0.45); }
        if (!P.swim && hs > 4) { const gh = terrainH(np.x, np.z); if (gh > 0.9 && ART.pathAt(np.x, np.z) < 0.3 && Math.abs(np.y - gh) < 0.1) { groundCol(cA, np.x, np.z); burst(np.clone().setY(np.y + 0.15), [cA.getHex(), 0x4a7a4a], 3, { up: 1.6, speed: 1.4, life: 0.45, g: 10, size: 0.3 }); } } } } }   // grass bits kicked up on the run
  P.pos.copy(np);
  P.subm = P.swim && P.pos.y < (P.subm ? WATER - 1.25 : WATER - 1.45);   // her head is under the water
  if (landVy) { PK.landed(); if (canPK && PK.land(landVy, Math.hypot(P.vel.x, P.vel.z))) { endF(); return; } }   // a hard landing: roll, or land like a heroine
  if (canPK && P.air && PK.airAuto()) { endF(); return; }   // a ledge in reach, a wall alongside
  if (canPK && !P.air && Math.hypot(P.vel.x, P.vel.z) > 5.5 && PK.autoGround(Math.hypot(P.vel.x, P.vel.z))) { endF(); return; }   // running into something low: over it
  // animation
  if (!P.act || P.act.layer) {
    const hs = Math.hypot(P.vel.x, P.vel.z), L = P.act?.layer ? '@L' : '', pl = (n, o) => play(L && actions[n + L] ? n + L : n, o);   // during a blow on the move only the legs follow the walk
    if (P.ride) pl('Crouch_Idle_Loop', { fade: 0.2 });
    else if (P.swim) play(hs > 0.4 ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop', { fade: 0.3 });
    else if (P.air) { if (L || curName !== 'Jump_Start' || cur.time > 0.25) pl('Jump_Loop', { fade: 0.2 }); }
    else if (hs < 0.3) pl(P.sneak && actions.Crouch_Idle_Loop ? 'Crouch_Idle_Loop' : 'Idle_Loop', { fade: 0.25 });
    else if (hs < 2.8) pl('Walk_Loop', { speed: hs / 1.6, fade: 0.25 });
    else if (hs < 5.6) pl('Jog_Fwd_Loop', { speed: hs / 4.2, fade: 0.25 });
    else pl('Sprint_Loop', { speed: hs / 6.5, fade: 0.25 });
  }
  // hint
  let h = '', verb = '';
  if (BP.on) h = BP.why ? `✕ ${BP.why}` : `${KIT[BP.kind].name}: стрелката сочи входа · ${TOUCH ? 'докосни земята, за да го преместиш' : 'клик: закови тук · R: завърти · Enter: потвърди · Esc: отказ'}`;
  else if (BM.on && BM.why) h = `✕ ${PIECES[BM.type].name}: ${BM.why}`;
  else if (BM.on) h = `${PIECES[BM.type].name} ${costText(PIECES[BM.type].cost)} · ${TOUCH ? 'докосни мястото, после пак него или „Сложи“' : 'клик: сложи · колелце: избор · R: завърти · X: махни'}`;
  else if (AIM.on) h = `${spellIcons(HB.slots[AIM.slot]?.runes || [])} → ${updateAim.label || '…'} · ${TOUCH ? 'пусни: хвърляш · плъзни встрани: отказ' : 'пусни: хвърляш · десен бутон: отказ'}`;
  else if (P.swim && !TOUCH) h = P.subm ? 'Space: нагоре' : 'Shift: гмурни се · Space: скок';
  else if (!P.act && !P.air && !P.swim) { const t = interactTarget(); if (t) h = `${TOUCH ? '' : 'десен бутон / F: '}${t.label}`; verb = t ? t.label.split(' ')[0].replace(/[^\p{L}]/gu, '') : ''; }
  if (!h && !BM.on && !BP.on && !AIM.on && canPK) h = PK.lookHint();
  if ($('hint').textContent !== h) $('hint').textContent = h;
  if (TOUCH && !BM.on && !BP.on) { const big = bigBtn || (bigBtn = document.querySelector('.tb.big')), tx = verb && verb.length <= 9 ? verb : 'Действие'; if (big && big.textContent !== tx) big.textContent = tx; }   // the big button says what it will do
  for (const k of pressed) tapped.add(k); pressed.clear();
}

// ---------------- world update ----------------
function updateWorld(dt, t) {
  W.t = (W.t + dt / DAY_LEN) % 1; if (W.t < dt / DAY_LEN) W.day++;
  mistT = Math.max(0, mistT - dt); mistBoost = lerp(mistBoost, mistT > 0 ? 1 : 0, Math.min(1, dt * 0.8));
  applyLook();
  cloudU.uT.value = t;
  for (const n of nodes) {
    if (n.shake) { n.shake = Math.max(0, n.shake - dt * 2.5); (n.type === 'rock' ? setRock : setTree)(n); }
    if (n.fall) {
      n.fall = Math.min(1, n.fall + dt * 1.4); setTree(n);
      if (n.fall >= 1) { n.fall = 0; n.dead = true; n.respawn = 180; setTree(n); const f = new V3(n.x, n.y + 0.4, n.z).addScaledVector(new V3(Math.sin(n.fallDir), 0, Math.cos(n.fallDir)), 2.5); burst(f, [0x7ccc62, 0x5fb556, 0xd59a62], 16, { up: 2, speed: 4, life: 0.9 }); }
    }
    if (n.burn) {
      n.burn -= dt; if (rnd() < 0.6) burst(new V3(n.x, n.y + 1 + rnd() * 2.5, n.z), [0xff6a2a, 0xffc04a, 0xff9a3a], 2, { up: 2, speed: 1.2, life: 0.7, g: -2, add: true });
      if (n.burn <= 0) { n.burn = 0; n.dead = true; n.respawn = 200; setTree(n); give('coal', 2); toast('+2 ⚫', 'дървото изгоря на въглен'); burst(new V3(n.x, n.y + 1, n.z), 0x555560, 18, { up: 1.5, life: 1.6, g: -1, grow: 2 }); }
    }
    if (n.respawn) { n.respawn -= dt + SIMX; if (n.respawn <= 0 && Math.hypot(n.x - P.pos.x, n.z - P.pos.z) > 8) { n.respawn = 0; if (n.type === 'tree') regrowTree(n, true); else { n.dead = false; n.hp = 3; if (n.type === 'rock') { n.grow = 0.02; growing.push(n); setRock(n); } if (n.type === 'bush') setBush(n); if (n.type === 'ground') setGround(n); if (n.type === 'flower') { n.grow = 0.02; growing.push(n); setFlower(n); } } } }
    if (n.type === 'runestone') { n.crystal.position.y = 1.5 + Math.sin(t * 1.6 + n.x) * 0.15; n.crystal.rotation.y = t * 0.8; n.crystal.material.emissiveIntensity = 0.7 + W.night * 1.2 + Math.sin(t * 3) * 0.15; }
  }
  for (let k = growing.length - 1; k >= 0; k--) {
    const n = growing[k]; n.grow = Math.min(1, (n.grow ?? 1) + dt * (n.type === 'tree' ? 0.5 : 1.2));
    if (n.type === 'tree') setTree(n); else if (n.type === 'rock') setRock(n); else setFlower(n);
    if (n.grow >= 1) growing.splice(k, 1);
  }
  for (let k = rains.length - 1; k >= 0; k--) {
    const r = rains[k]; r.t -= dt;
    for (let j = 0; j < 3; j++) { const x = r.x + (rnd() - 0.5) * 9, z = r.z + (rnd() - 0.5) * 9; burst(new V3(x, Math.max(terrainH(x, z), WATER) + 6, z), 0x9fdcff, 1, { up: -9, speed: 0.1, life: 0.6, g: 6, size: 0.6 }); }
    if (!r.cloud) { r.cloud = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 1).scale(1.4, 0.45, 1.4), toon(0xe8eef6, { transparent: true, opacity: 0.85, flatShading: true })); r.cloud.position.set(r.x, Math.max(terrainH(r.x, r.z), WATER) + 6.8, r.z); scene.add(r.cloud);
      for (const p of pieces) if (p.type === 'bed' && p.crop && Math.hypot(p.x - r.x, p.z - r.z) < 6) { p.crop.watered = true; if (p.crop.stage < 3) p.crop.stage++; setCrop(p); }
      for (let j = 0; j < 8; j++) reviveFlower(r.x + (rnd() - 0.5) * 9, r.z + (rnd() - 0.5) * 9); }
    if (r.t <= 0) { scene.remove(r.cloud); rains.splice(k, 1); }
  }
  for (const p of pieces) {
    if (p.lit) { const f = p.g.userData.flame; f.children.forEach((c, i) => { if (!c.isSprite) c.scale.y = 0.85 + Math.sin(t * (9 + i * 3) + i) * 0.18; }); }
  }
  fireLights(t); BEAM.update(dt);
  LAMPM.emissiveIntensity = 0.15 + W.night * 1.6;
  HALO.opacity = 0.18 + W.night * 0.5;
  { const v = W.night * (ROOM.in ? 0.12 : 1);   // lit rooms glow amber from outside at night; from inside the panes stay dark glass
    M.glass.emissive.copy(GLASS_DAY).lerp(AMBER, v); M.glass.emissiveIntensity = 0.4 + v;
    for (const s of SITES) { const gm = s.mats && s.mats.kit_glass, u = s.shown >= 5 ? v : 0; if (gm) { gm.emissive.copy(GLASS_DAY).lerp(AMBER, u); gm.emissiveIntensity = 0.4 + u; } } }
  for (const g of glowers) g.material.emissiveIntensity = 0.6 + W.night * 1.8 + Math.sin(t * 4) * 0.2;
  growCrops(dt + SIMX * 0.17);
}

// ---------------- v22: a day in the village: work, a meal at noon, friends by the fire, their own bed at night ----------------
const LIFE = (() => {
  const hour = () => ((W.t * 24) % 24 + 24) % 24;
  const SEAT = { smith: 'E1', carp: 'E2', tailor: 'W1', train: 'W2', rosa: 'S', bank: 'N1', chief: 'N2' };
  const PAIR = { smith: 'carp', carp: 'smith', tailor: 'train', train: 'tailor', bank: 'chief', chief: 'bank' };
  const TALK = { smith: [10.4, 10.2], carp: [11.3, 10.8], tailor: [-6.0, 9.6], train: [-5.1, 10.2], bank: [8.8, -6.4], chief: [9.7, -5.8] };   // v24: by the market, in the square, by the town hall
  const CHAT = {   // the first line is always said by the first of the pair, then they take turns
    'smith|carp': [['Тошо, пак ли ми взе чука?', 'Взех го назаем… само за малко.'], ['Видя ли новата къща на момичето?', 'Видях я. Здрава работа!'], ['Утре паля пещта рано.', 'Тогава аз ще ти нося дърва.'], ['Някой изяде последната питка.', 'Не гледай мен… гледай Яра!']],
    'tailor|train': [['Как мина денят ти, Яра?', 'Сто удара по чувала! А твоят?', 'Сто бода с иглата.'], ['Светулките тази вечер са много.', 'Значи утре ще е хубав ден.'], ['Ушила съм ти нов колан.', 'Ох, благодаря! Червен ли е?', 'Червен, със звездички.'], ['Ще дойдеш ли утре да пробваш роклята?', 'Само ако ти дойдеш на зала!']],
    'bank|chief': [['Добър вечер, кметице!', 'Добър вечер, Бончо. Как са сметките?', 'Всичко е наред, до последната монета.'], ['Момичето ще си строи къща на парцела.', 'Хубаво! Селото расте.'], ['Утре е пазарен ден.', 'Ще кажа на Роза да сготви повече.']],   // v24
  };
  const FIRE = ['Хубаво пука огънят тази вечер.', 'Кой иска чай от мащерка?', 'Чухте ли совата в гората?', 'На младини и аз танцувах около огъня.', 'Утре пак на работа… а сега — почивка.', 'Звездите тук са по-ярки от всякъде.'];
  const MEAL = ['Мм, топъл хляб с мед!', 'Приятен апетит!', 'Супата на баба Роза е най-хубавата.', 'Една ябълка и пак съм като нова.'];
  const keyOf = (o) => o === npc ? 'rosa' : o.k, posOf = (o) => o === npc ? o.pos : o;
  const actor = (o) => o.A || (o.A = actorOf(keyOf(o)));
  const all = () => CRAFT.V.concat(npc.g ? [npc] : []);
  const A1 = new V3(), A2 = new V3(), A3 = new V3(), K1 = new V3(), F1 = new V3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
  function goalOf(k, h) {
    if (h >= 22 || h < 6) return 'bed';
    if (k === 'rosa') return h >= 19.5 ? 'fire' : 'day';
    if (h >= 12 && h < 14) return 'lunch';
    if (h >= 18 && h < 20) return 'talk';
    if (h >= 20) return 'fire';
    return 'work';
  }
  function spotOf(o, k, g) {
    if (g === 'bed') { const s = VHOME[k].side; return { x: s[0], z: s[1] }; }
    if (g === 'lunch' || g === 'fire') { const s = VSEATS[SEAT[k]]; if (s) return { x: s.fx, z: s.fz }; }
    if (g === 'talk') return { x: TALK[k][0], z: TALK[k][1] };
    if (g === 'day') return { x: npc.homePos.x, z: npc.homePos.z };
    return { x: o.sh.at[0], z: o.sh.at[1] };
  }
  function bones(o) { const f = (n) => o.g.getObjectByName(n); o.B = { th: [f('thigh_l'), f('thigh_r')], ca: [f('calf_l'), f('calf_r')], ft: [f('foot_l'), f('foot_r')] }; o.head = f('Head'); o.g.rotation.order = 'YXZ'; }
  function aimTo(b, child, target) {   // turn bone b (in world space) so that its child lies on the line to target
    b.getWorldPosition(A1); child.getWorldPosition(A2);
    Q1.setFromUnitVectors(A2.sub(A1).normalize(), A3.copy(target).sub(A1).normalize()).multiply(b.getWorldQuaternion(Q2));
    b.parent.getWorldQuaternion(Q2).invert(); b.quaternion.copy(Q2.multiply(Q1)); b.updateMatrixWorld(true);
  }
  function sitPose(o) {   // there is no sitting clip: the thighs go forward over the seat, the shins hang down
    o.g.updateMatrixWorld(true); F1.set(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    for (let i = 0; i < 2; i++) {
      const th = o.B.th[i], ca = o.B.ca[i], ft = o.B.ft[i]; if (!th || !ca || !ft) return;
      th.getWorldPosition(A1); const hip = A1.clone(); ca.getWorldPosition(A2); const l1 = hip.distanceTo(A2); ft.getWorldPosition(A3); const l2 = A2.distanceTo(A3);
      K1.copy(hip).addScaledVector(F1, l1 * 0.98); K1.y -= l1 * 0.1; aimTo(th, ca, K1);
      ca.getWorldPosition(K1); K1.addScaledVector(F1, 0.05); K1.y -= l2; aimTo(ca, ft, K1);
    }
  }
  function bubble(o, text, t = 3.4) {   // a little speech balloon over the head (read from up to ~16 m)
    if (!o.bub) { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      o.bub = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false })); o.bub.renderOrder = 30; o.bub.center.set(0.5, 0.02); o.bub.userData = { cv, tex }; scene.add(o.bub); }   // the tail sits on the head
    const { cv, tex } = o.bub.userData, x = cv.getContext('2d'); x.clearRect(0, 0, 640, 96);
    x.font = 'bold 30px Nunito, sans-serif'; const w = Math.min(624, x.measureText(text).width + 44);
    x.fillStyle = 'rgba(255,252,244,.95)'; x.beginPath(); x.roundRect((640 - w) / 2, 6, w, 64, 28); x.fill(); x.beginPath(); x.moveTo(306, 68); x.lineTo(320, 90); x.lineTo(334, 68); x.fill();
    x.fillStyle = '#3a2a40'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 320, 39, 600); tex.needsUpdate = true;
    const hy = Math.min(62, Math.max(44, innerHeight * 0.13)) / innerHeight * 2 / camera.projectionMatrix.elements[5];   // the same size on the screen near or far: easy to read on the phone
    o.bub.scale.set(hy * 640 / 96, hy, 1); o.bubT = t; o.bub.visible = true;
  }
  let zzTex = null;
  function fx(o, dt, d) {
    if (!o.head) return;
    if (o.bub?.visible) { o.bubT -= dt; o.head.getWorldPosition(A1); o.bub.position.set(A1.x, A1.y + 0.32, A1.z); if (o.bubT <= 0 || d > 22) o.bub.visible = false; }
    const zz = o.mode === 'bed' && o.lt >= 1 && d < 24;
    if (zz && !o.zz) { zzTex = zzTex || canvasTex(128, 128, (x) => { x.fillStyle = '#ffffff'; x.strokeStyle = 'rgba(40,30,70,.85)'; x.lineWidth = 7; x.font = 'bold 44px sans-serif'; for (const [t, px, py, sz] of [['z', 20, 110, 34], ['z', 52, 76, 44], ['Z', 82, 44, 56]]) { x.font = `bold ${sz}px sans-serif`; x.strokeText(t, px, py); x.fillText(t, px, py); } });
      o.zz = new THREE.Sprite(new THREE.SpriteMaterial({ map: zzTex, transparent: true, depthWrite: false })); o.zz.scale.setScalar(0.55); scene.add(o.zz); }
    if (o.zz) { o.zz.visible = zz; if (zz) { o.head.getWorldPosition(A1); const t = (clock * 0.45 + (o.x || 0)) % 1; o.zz.position.set(A1.x, A1.y + 0.3 + t * 0.45, A1.z); o.zz.material.opacity = Math.sin(t * Math.PI); } }
  }
  function quilt(o, k) {   // the blanket over a sleeper
    if (o.quilt) return o.quilt;
    const H = VHOME[k], [bx, bz, yaw] = H.bed, top = groundAt(bx, bz, 99) + H.top, g = new THREE.Group();
    tbox(1.0, 0.32, 1.32, 0, 0, 0, toon(H.quilt), g); tbox(1.02, 0.07, 0.24, 0, 0.14, -0.6, toon(0xfff4e6), g); tbox(0.66, 0.44, 0.36, 0, 0.06, 0.48, toon(H.quilt), g);   // the toes lift the blanket
    g.position.set(bx + Math.sin(yaw) * 0.31, top + 0.17, bz + Math.cos(yaw) * 0.31); g.rotation.y = yaw; g.visible = false; scene.add(g); return (o.quilt = g);
  }
  function lie(o, k) {
    const H = VHOME[k], [bx, bz, yaw] = H.bed;
    o.mode = 'bed'; o.lt = 0; o.yaw = yaw;
    o.from = { x: o.g.position.x, y: o.g.position.y, z: o.g.position.z };
    o.to = { x: bx + Math.sin(yaw) * 0.84, y: groundAt(bx, bz, 99) + H.top + 0.1, z: bz + Math.cos(yaw) * 0.84 };
    if (o === npc) o.pos.set(bx, groundAt(bx, bz, 99), bz); else { o.x = bx; o.z = bz; }   // she talks to them at the bedside
  }
  function sleep(o, k, dt) {
    actor(o).play('Idle_Loop', 0.35);
    o.lt = Math.min(1, o.lt + dt / 1.1); const u = o.lt * o.lt * (3 - 2 * o.lt);
    o.g.position.set(lerp(o.from.x, o.to.x, u), lerp(o.from.y, o.to.y, u) + Math.sin(u * Math.PI) * 0.3, lerp(o.from.z, o.to.z, u));
    o.g.rotation.y = o.yaw; o.g.rotation.x = -1.45 * u;   // a little short of flat: the head rests up on the pillow
    quilt(o, k).visible = o.lt >= 1;
  }
  function sit(o, k) {
    const s = VSEATS[SEAT[k]]; actor(o).move(s.x, s.z); o.yaw = s.yaw; o.g.rotation.y = s.yaw; o.mode = 'sit'; o.seat = s;
    o.g.updateMatrixWorld(true); o.hipH = o.B.th[0] ? o.B.th[0].getWorldPosition(A1).y - o.g.position.y : 0.85;
  }
  function sitting(o, dt) {
    const s = o.seat; o.speakT = (o.speakT || 0) - dt;
    const nm = o.speakT > 0 ? 'Yes' : o.goal === 'lunch' ? 'Consume' : 'Idle_Loop'; actor(o).play(nm, nm === 'Consume' ? 0.6 : 1);
    o.g.position.y = s.y + 0.07 - o.hipH; o.g.rotation.y = o.yaw = s.yaw; sitPose(o);
  }
  function rise(o) {   // up from the bed or the bench, back onto her feet beside it
    if (!o.mode) return; const k = keyOf(o), was = o.mode; o.mode = null; o.g.rotation.x = 0;
    if (o.quilt) o.quilt.visible = false; if (o.zz) o.zz.visible = false; if (o.marker) o.marker.position.set(0, 2.25, 0);
    const T = was === 'bed' ? { x: VHOME[k].side[0], z: VHOME[k].side[1] } : { x: o.seat.fx, z: o.seat.fz };
    actor(o)?.move(T.x, T.z);
  }
  function pairChat(a, b, dt, d) {
    if (!b || !a.atTalk || !b.atTalk || d > 16) return;
    const s = a.pc || (a.pc = { ex: null, i: 0, t: 1.2 }); s.t -= dt; if (s.t > 0) return;
    if (!s.ex || s.i >= s.ex.length) { const L = CHAT[a.k + '|' + b.k]; s.ex = L[(Math.random() * L.length) | 0]; s.i = 0; }
    const who = s.i % 2 ? b : a; bubble(who, s.ex[s.i]); who.speakT = 2.3; s.i++; s.t = s.i >= s.ex.length ? 6.5 : 3.3;
  }
  function step(o, dt, d) {   // false: she is where her day puts her and does the usual (works, or Роза waits by her door)
    const k = keyOf(o), A = actor(o); if (!A) return false; if (!o.B) bones(o);
    fx(o, dt, d);
    const g = goalOf(k, hour());
    if (o.mode && o.goal !== g) rise(o);
    o.goal = g;
    if (o.mode === 'bed') { sleep(o, k, dt); return true; }
    if (o.mode === 'sit') { sitting(o, dt); return true; }
    if ((o.talkT || 0) > 0) { A.face(Math.atan2(P.pos.x - A.x, P.pos.z - A.z), dt); A.play('Idle_TalkingPhone_Loop'); return true; }   // she is talking to them: they stop
    const T = spotOf(o, k, g), dist = Math.hypot(T.x - A.x, T.z - A.z);
    if (dist > 0.3) {
      o.atTalk = false;
      const pr = o.prog || (o.prog = { t: 0, d: dist }); pr.t += dt;
      if (pr.t > 2) { o.stuck = pr.d - dist < 0.3 ? (o.stuck || 0) + 2 : 0; o.prog = { t: 0, d: dist }; }
      if ((o.stuck || 0) >= 8) { A.move(T.x, T.z); o.stuck = 0; }   // caught on something for long: take the last step over it
      else walkTo(A, T.x, T.z, 1.5, dt);
      return true;
    }
    o.prog = null; o.stuck = 0;
    if (g === 'bed') { lie(o, k); return true; }
    if ((g === 'lunch' || g === 'fire') && VSEATS[SEAT[k]]) { sit(o, k); return true; }
    if (g === 'talk') {
      const mate = CRAFT.V.find((q) => q.k === PAIR[k]); o.atTalk = true; o.speakT = (o.speakT || 0) - dt;
      const want = d < 3 ? Math.atan2(P.pos.x - A.x, P.pos.z - A.z) : mate?.atTalk ? Math.atan2(mate.x - A.x, mate.z - A.z) : Math.atan2(-A.x, 2 - A.z);
      A.face(want, dt, 4); A.play(o.speakT > 0 ? 'Yes' : k === 'smith' || k === 'carp' ? 'Idle_FoldArms_Loop' : 'Idle_Loop');
      if (k === 'smith' || k === 'tailor' || k === 'bank') pairChat(o, mate, dt, d);
      return true;
    }
    return false;
  }
  let chatT = 5;
  function tick(dt) {   // by the fire and at the noon meal somebody says something now and then
    chatT -= dt; if (chatT > 0) return; chatT = 5 + Math.random() * 4;
    const near = all().filter((o) => o.mode === 'sit' && Math.hypot(P.pos.x - posOf(o).x, P.pos.z - posOf(o).z) < 16); if (!near.length) return;
    const o = near[(Math.random() * near.length) | 0], L = o.goal === 'lunch' ? MEAL : FIRE; bubble(o, L[(Math.random() * L.length) | 0]); o.speakT = 2.2;
  }
  function rosa(dt) {   // Роза lives her day too, once she has met the girl and is not busy teaching or leading her
    const busy = !ADV.S.met || ESC.v === npc || (DEMO.L && DEMO.a?.o === npc);
    if (busy) { rise(npc); return false; }
    const r = step(npc, dt, Math.hypot(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z)); if (r) npc.talkT -= dt; return r;
  }
  return { step, rise, rosa, tick, bubble, hour, goalOf };
})();

// ---------------- NPC ----------------
function updateNPC(dt) {
  if (!npc.g) return;
  npc.mixer.update(dt);
  if (ESC.v === npc || (DEMO.L && DEMO.a?.o === npc)) LIFE.rise(npc);
  if (!ESC.v && !GUIDED() && !ADV.S.met && qi === 0 && !QUESTS[0].started && !DEMO.L && !CHAT.id && P.state === 'play' && !P.swim && !P.ride && (TUT.i >= 3 || clock > 180) && clock - (ESC.meetAt ?? -999) > 60) {
    ESC.meetAt = clock; npc.homePos = npc.homePos || npc.pos.clone(); ESC.v = npc; ESC.meet = true; ESC.home = npc.homePos.clone(); ESC.back = false; ESC.far = 0; ESC.waitT = 0;
    say('Ей, мила! Почакай!', 'Баба Роза', npc.pos); SFX.play('discover');
  }
  if (updateDemo(dt, 'rosa')) { npc.marker.visible = false; return; }
  if (updateEscort(dt)) { npc.marker.visible = false; return; }
  if (LIFE.rosa(dt)) { npc.marker.visible = !!QUESTS[qi] && (!QUESTS[qi].started || QUESTS[qi].need()); if (npc.mode === 'bed') npc.marker.position.set(0, 0.95, 1.2); else npc.marker.position.set(0, 2.25 + Math.sin(performance.now() / 300) * 0.06, 0); return; }
  const d = Math.hypot(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z);
  const want = d < 6 ? Math.atan2(P.pos.x - npc.pos.x, P.pos.z - npc.pos.z) : npc.home;
  npc.yaw += angDiff(want, npc.yaw) * Math.min(1, 3 * dt); npc.g.rotation.y = npc.yaw;
  npc.talkT -= dt;
  const name = npc.talkT > 0 ? 'Idle_TalkingPhone_Loop' : 'Idle_FoldArms_Loop';
  if (npc.cur !== name) { const a = npc.acts[name], b = npc.acts[npc.cur]; a.reset().play(); if (b) a.crossFadeFrom(b, 0.3, false); npc.cur = name; }
  npc.marker.visible = !!QUESTS[qi] && (!QUESTS[qi].started || QUESTS[qi].need());
  npc.marker.position.y = 2.25 + Math.sin(performance.now() / 300) * 0.06;
  if (sayAt && Math.hypot(P.pos.x - sayAt.x, P.pos.z - sayAt.z) > 7 && sayT > 0) sayT = Math.min(sayT, 0.5);
}

// ---------------- hair ----------------
const tmpA = new V3(), tmpB = new V3();
function updateHair(dt) {
  if (!hair.length) return;
  headBone.getWorldPosition(tmpA); neckBone.getWorldPosition(tmpB);
  const up = tmpA.clone().sub(tmpB).normalize(), fw = fwdOf(P.yaw);
  const cap = hair[0];
  cap.position.copy(tmpA).addScaledVector(up, 0.1).addScaledVector(fw, -0.01);
  cap.quaternion.setFromUnitVectors(new V3(0, 1, 0), up);
  let prev = cap.position.clone().addScaledVector(up, 0.05).addScaledVector(fw, -0.12);
  for (let i = 1; i < hair.length; i++) {
    const h = hair[i];
    if (!h.init) { h.p.copy(prev).addScaledVector(fw, -0.07 * i); h.q.copy(h.p); h.init = true; }
    const v = h.p.clone().sub(h.q).multiplyScalar(0.9); h.q.copy(h.p);
    h.p.add(v).add(new V3(0, -9.8 * dt * dt * 1.2, 0));
    const seg = i === 1 ? 0.06 : 0.075, d = h.p.clone().sub(prev), L = d.length() || 1;
    h.p.copy(prev).addScaledVector(d, seg / L);
    const th = h.p.clone().sub(tmpA), hl = th.length(); if (hl < 0.13) h.p.copy(tmpA).addScaledVector(th.normalize(), 0.13);
    h.mesh.position.copy(h.p); prev = h.p;
  }
}

// ---------------- save ----------------
const SAVE = TEST ? 'firefly-valley-test' : 'firefly-valley-v1';
const PREVW = 'firefly-valley-prev';   // the world she left with „Нов свят“
let SAVE_OFF = false;
let saveT = 0;
function save() {
  try {
    if (SAVE_OFF) return;
    if (![P.pos.x, P.pos.y, P.pos.z, W.t, W.day].every(Number.isFinite)) return;   // something went wrong this frame: keep the last good save
    hbTick();
    localStorage.setItem(SAVE, JSON.stringify({ inv, learned: [...learned], found: [...found], qi, started: QUESTS[qi]?.started, t: W.t, day: W.day, pos: P.pos.toArray(), stats,
      pieces: pieces.filter((p) => p.mine).map((p) => [p.type, p.i, p.j, p.r, p.crop, p.lit, p.stone ? 1 : 0]), chests: treasures.map((t) => t.open ? 1 : 0), adv: ADV.state(), hb: { i: HB.i, slots: HB.slots }, known: [...KNOWN], seen: [...SEEN], sites: saveSites() }));
    if (!save.asked && !TEST && (qi >= 1 || pieces.some((p) => p.mine))) { save.asked = true; navigator.storage?.persisted?.().then((p) => p || navigator.storage.persist()).catch(() => {}); }   // a home-screen game she has played in is not cache to be cleared
  } catch (e) { /* storage may be blocked */ }
}
function loadSave() {
  PK.stop();
  let s; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { return; }
  if (!s) TOWN.start(null);   // v24: a new world is born on the new village plan
  if (!s) { if (TEST) { for (const r of Object.keys(RUNES)) learned.add(r); for (const k of Object.keys(inv)) { inv[k] = 99; SEEN.add(k); } CRAFT.testAll(); } return; }   // a fresh test world starts rich; the real game never does
  if (TEST) for (const k of Object.keys(inv)) if (s.inv[k] === undefined) inv[k] = 99;
  Object.assign(inv, s.inv); for (const k of Object.keys(ITEMS)) { inv[k] = Math.max(0, +inv[k] || 0); if (inv[k] > 0) SEEN.add(k); }
  if (Array.isArray(s.known)) s.known.forEach((k) => typeof k === 'string' && KNOWN.add(k)); if (Array.isArray(s.seen)) s.seen.forEach((k) => ITEMS[k] && SEEN.add(k)); s.learned.forEach((r) => learned.add(r)); s.found.forEach((f) => found.add(f)); qi = s.qi; if (QUESTS[qi]) QUESTS[qi].started = s.started;
  TOWN.migrate(s); TOWN.start(s);   // v24: what of hers stands where the new village is goes to her plot, and she does not wake up inside a wall
  W.t = s.t; W.day = s.day; P.pos.fromArray(s.pos); Object.assign(stats, s.stats || {});
  loadSites(s.sites);
  for (const [type, i, j, r, crop, lit, stone] of s.pieces) { if (!PIECES[type]) continue; const p = makePiece(type, i, j, r, true); if (stone) { p.g.position.y = WATER - 0.02; p.top = WATER + 0.03; p.stone = true; } if (crop) { p.crop = crop; setCrop(p); } if (lit) lightFire(p, true); }
  relevel();
  ADV.load(s.adv); if (!s.adv || !s.adv.mode) ADV.S.mode = 'guided'; try { hbLoad(s.hb); } catch (e) { console.warn(e); }
  CRAFT.migrate(); if (TEST) CRAFT.testAll();
  (s.chests || []).forEach((o, k) => { if (o && treasures[k]) { treasures[k].open = treasures[k].found = true; treasures[k].g.visible = true; } });
  TOWN.afterLoad();
}

// v22: everybody has a bed at home. bed: centre x, z and yaw (the head lies toward -z turned by yaw); side: where they step up to it; top: the mattress
// v24: the new village, each in their own house round the square
const VHOME = {
  rosa: { bed: [-26.0, -9.7, 0], side: [-25.0, -9.2], quilt: 0xf28fa8, top: 0.62 },
  smith: { bed: [22.3, 14.15, Math.PI / 2], side: [22.3, 13.1], quilt: 0xa8452e, top: 0.58 },
  tailor: { bed: [-11.7, 20.15, Math.PI / 2], side: [-11.7, 19.1], quilt: 0xb38ad6, top: 0.58 },
  carp: { bed: [8.3, 20.15, Math.PI / 2], side: [8.3, 19.1], quilt: 0x6aa84a, top: 0.58 },
  train: { bed: [-26.0, 9.7, Math.PI], side: [-25.0, 9.2], quilt: 0x3a7ad0, top: 0.58 },
  bank: { bed: [22.35, -10.2, Math.PI / 2], side: [22.35, -9.15], quilt: 0xd8b04a, top: 0.58 },
  chief: { bed: [8.0, -17.7, 0], side: [9.0, -17.2], quilt: 0x8a5ac8, top: 0.58 },
};
const VSEATS = {};   // the places by the fire, filled when the village is built
function interiors() {   // every house tells you who lives there
  const cot = (g, Y, h) => { const [x, z, yaw] = h.bed, c = new THREE.Group(); c.position.set(x, Y(x, z), z); c.rotation.y = yaw; g.add(c);   // a wooden bed: frame, mattress, quilt, pillow, head- and footboard
    tbox(1.0, 0.3, 1.95, 0, 0.27, 0, M.timber, c); tbox(0.94, 0.14, 1.88, 0, 0.48, 0, toon(0xfff4e6), c);
    tbox(0.97, 0.1, 1.2, 0, 0.56, 0.32, toon(h.quilt), c); for (let k = 0; k < 3; k++) tbox(0.98, 0.11, 0.07, 0, 0.56, -0.1 + k * 0.4, toon(0xffd36a), c);
    tbox(0.66, 0.15, 0.34, 0, 0.6, -0.68, toon(0xffffff), c); tbox(1.04, 0.74, 0.12, 0, 0.5, -0.99, M.timber, c); tbox(1.04, 0.44, 0.1, 0, 0.36, 0.98, M.timber, c); };
  const cotSolid = (h) => { const [x, z, yaw] = h.bed; for (const s of [-0.48, 0.48]) addNode({ type: 'deco', x: x - Math.sin(yaw) * s, z: z - Math.cos(yaw) * s, y: groundAt(x, z, 99), r: 0.55, solid: true }); };
  const room = (fill) => { const g = new THREE.Group(); scene.add(g); fill(g, (x, z) => groundAt(x, z, 99)); bakeGroup(g); return g; };
  const solidAt = (x, z, r) => addNode({ type: 'deco', x, z, y: groundAt(x, z, 99), r, solid: true });
  const lampAt = (g, x, z) => { const s = new THREE.Group(); s.position.set(x, groundAt(x, z, 99), z); buildMesh('candle', s); g.add(s); GLOWS.push({ x: x + 0.28, y: s.position.y + 1.3, z }); solidAt(x, z, 0.22); };   // a standing lamp in a free corner
  const rug = (g, x, y, z, rx, rz, c1, c2) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 28), toon(c1)); a.scale.set(rx, 1, rz); a.position.set(x, y + 0.02, z); a.receiveShadow = true; g.add(a); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.035, 28), toon(c2)); b.scale.set(rx, 1, rz); b.position.set(x, y + 0.03, z); g.add(b); };
  const jar = (g, x, y, z, c) => { cyl(0.11, 0.13, 0.26, x, y + 0.13, z, toon(c), g, 10); cyl(0.07, 0.07, 0.06, x, y + 0.29, z, M.timber, g, 8); };
  const stool = (g, Y, x, z) => cyl(0.2, 0.2, 0.45, x, Y(x, z) + 0.22, z, M.plank, g, 10);
  const COAL = new THREE.MeshBasicMaterial({ color: 0xff7a2a });
  const hearth = (g, Y, x, z, back) => { const y = Y(x, z); tbox(1.3, 0.9, 1.1, x, y + 0.45, z, M.brick, g); tbox(1.0, 0.12, 0.8, x, y + 0.93, z, COAL, g); tbox(1.4, 1.6, 0.5, x, y + 1.7, z + back * 0.35, M.brick, g);
    halo(g, x, y + 1.05, z, 1.5); GLOWS.push({ x, y: y + 1.4, z: z - back * 0.7, fire: true }); solidAt(x, z, 0.9); };   // the coals glow and drive the firelight
  const R = TOWN.rooms;
  // Баба Роза's cottage: her quilted bed, a little table with a stool, jam jars, a lantern
  R.rosa = room((g, Y) => {
    cot(g, Y, VHOME.rosa); rug(g, -24.8, Y(-24.8, -8.4), -8.4, 1.0, 0.7, 0xe86a7a, 0xffd2a6);
    decoTable(g, -23.9, Y(-23.9, -10.0), -10.0, Math.PI / 2, null); stool(g, Y, -24.75, -9.7);
    const ty = Y(-23.9, -10.0) + 0.9; jar(g, -23.85, ty, -10.45, 0xe85a6a); jar(g, -23.75, ty, -10.1, 0xffb347);
    tbox(1.3, 0.08, 0.3, -25.0, Y(-25, -10.6) + 1.5, -10.6, M.timber, g); for (let k = 0; k < 4; k++) jar(g, -25.5 + k * 0.32, Y(-25, -10.6) + 1.54, -10.6, [0x9a5ad8, 0xe85a6a, 0x7ac46a, 0xffb347][k]);
    lantern(g, -23.9, ty + 0.13, -9.55, 0.55); halo(g, -23.9, ty + 0.13, -9.55, 0.8); GLOWS.push({ x: -23.9, y: ty + 0.4, z: -9.55 });
  });
  solidAt(-23.9, -10.0, 0.6);
  // the inn: a hearth with the soup pot, two tables with stools, barrels and a shelf of jars
  R.inn = room((g, Y) => {
    hearth(g, Y, -9.4, -18.2, -1); cyl(0.32, 0.26, 0.4, -9.4, Y(-9.4, -18.2) + 1.18, -18.2, M.iron, g, 12);
    for (const [tx, tz] of [[-9.6, -15.4], [-14.4, -16.6]]) { decoTable(g, tx, Y(tx, tz), tz, 0, null); for (const [sx, sz] of [[-0.45, -0.75], [0.45, -0.75], [-0.45, 0.75], [0.45, 0.75]]) stool(g, Y, tx + sx, tz + sz);
      const y = Y(tx, tz) + 0.9; for (const [bx, c] of [[-0.35, 0xf4efe0], [0.3, 0xe8c56a]]) cyl(0.13, 0.09, 0.1, tx + bx, y + 0.05, tz, toon(c), g, 10); solidAt(tx, tz, 0.65); }   // bowls on the tables
    decoBarrel(g, -16.2, Y(-16.2, -14.0), -14.0, 0.85); decoBarrel(g, -16.2, Y(-16.2, -18.2), -18.2, 0.85); decoBarrel(g, -15.3, Y(-15.3, -18.3), -18.3, 0.8);
    tbox(2.2, 0.08, 0.3, -12.6, Y(-12.6, -18.6) + 1.5, -18.6, M.timber, g); for (let k = 0; k < 6; k++) jar(g, -13.5 + k * 0.36, Y(-12.6, -18.6) + 1.54, -18.6, [0x9a5ad8, 0xe85a6a, 0x7ac46a, 0xffb347, 0xe85a6a, 0x7ac46a][k]);
    { const y = Y(-9.6, -15.4) + 0.9; lantern(g, -9.6, y + 0.13, -15.4, 0.55); halo(g, -9.6, y + 0.13, -15.4, 0.8); }
  });
  for (const [x, z] of [[-16.2, -14.0], [-16.2, -18.2], [-15.3, -18.3]]) solidAt(x, z, 0.4);
  // Кметицата Вела: her desk with papers, a bookcase, a bed and a rug
  R.chief = room((g, Y) => {
    cot(g, Y, VHOME.chief); rug(g, 10.0, Y(10, -15.8), -15.8, 1.3, 0.9, 0x8a5ac8, 0xffe9a6);
    decoTable(g, 11.6, Y(11.6, -17.9), -17.9, 0, null); stool(g, Y, 10.5, -17.4);
    const dy = Y(11.6, -17.9) + 0.9; tbox(0.42, 0.02, 0.3, 11.25, dy + 0.01, -17.8, toon(0xfff8ec), g); tbox(0.3, 0.02, 0.4, 11.8, dy + 0.02, -17.95, toon(0xf4ead6), g); jar(g, 12.1, dy, -18.1, 0x3a4a8a);   // papers and an inkpot
    const by = Y(12.45, -15.2); tbox(0.06, 1.9, 1.6, 12.68, by + 0.95, -15.2, M.timber, g); for (const s of [-1, 1]) tbox(0.4, 1.9, 0.06, 12.48, by + 0.95, -15.2 + s * 0.78, M.timber, g);   // a bookcase on the east wall
    for (let s = 0; s < 3; s++) { tbox(0.4, 0.05, 1.56, 12.48, by + 0.12 + s * 0.6, -15.2, M.timber, g); for (let k = 0; k < 6; k++) tbox(0.26, 0.38 - (k % 3) * 0.04, 0.16, 12.5, by + 0.34 + s * 0.6 - (k % 3) * 0.02, -15.8 + k * 0.24, toon([0xc0503a, 0x3a6ac0, 0x6aa84a, 0xe8c56a][(k + s) % 4]), g); }
    lampAt(g, 7.7, -13.8);
  });
  solidAt(11.6, -17.9, 0.65); solidAt(12.45, -15.6, 0.4); solidAt(12.45, -14.8, 0.4);
  // Бончо's bank: a counter with money bags, the big iron-bound chest, his bed in the back
  R.bank = room((g, Y) => {
    cot(g, Y, VHOME.bank); decoTable(g, 25.4, Y(25.4, -8.9), -8.9, 0, null);
    const cy = Y(25.4, -8.9) + 0.9; for (const [x, z] of [[24.95, -8.8], [25.25, -9.05]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), toon(0xc9a24a)); m.scale.y = 1.2; m.position.set(x, cy + 0.14, z); g.add(m); }
    for (let k = 0; k < 4; k++) cyl(0.07, 0.07, 0.025, 25.85, cy + 0.02 + k * 0.026, -8.85, toon(0xffd24a), g, 10);   // a stack of coins
    const vx = 26.45, vz = -9.6, vy = Y(vx, vz); tbox(0.6, 0.7, 1.0, vx, vy + 0.35, vz, M.plank, g); tbox(0.64, 0.12, 1.04, vx, vy + 0.76, vz, M.timber, g);   // the vault on the east wall: one day it keeps her things
    for (const s of [-0.35, 0, 0.35]) tbox(0.63, 0.76, 0.06, vx, vy + 0.38, vz + s, M.iron, g); tbox(0.04, 0.16, 0.14, vx - 0.32, vy + 0.55, vz, toon(0xffd24a), g);
    rug(g, 23.6, Y(23.6, -8.3), -8.3, 0.9, 0.6, 0xd8b04a, 0xfff1a6); lampAt(g, 21.6, -7.6);
  });
  solidAt(25.4, -8.9, 0.6); solidAt(26.45, -9.6, 0.5);
  // Мирко: a brick hearth with glowing coals
  R.smith = room((g, Y) => {
    hearth(g, Y, 26.0, 14.0, 1); cot(g, Y, VHOME.smith);
    decoBarrel(g, 23.9, Y(23.9, 14.3), 14.3, 0.8); decoCrate(g, 21.8, Y(21.8, 11.8), 11.8, 0.8, 0.3);
    rug(g, 24.2, Y(24.2, 12.8), 12.8, 0.9, 0.7, 0x8a5a3a, 0xc9874a);
  });
  solidAt(23.9, 14.3, 0.4); solidAt(21.8, 11.8, 0.4);
  // Тошо: a workbench with a vice, a stack of planks
  R.carp = room((g, Y) => {
    decoTable(g, 11.9, Y(11.9, 19.6), 19.6, Math.PI / 2, null); tbox(0.2, 0.12, 0.5, 11.9, Y(11.9, 19.6) + 0.95, 19.1, M.iron, g);
    for (let k = 0; k < 5; k++) tbox(1.2, 0.1, 0.3, 8.4, Y(8.4, 17.8) + 0.05 + k * 0.11, 17.8 + (k % 2) * 0.04, M.plank, g);
    cot(g, Y, VHOME.carp); rug(g, 10.4, Y(10.4, 19.6), 19.6, 0.9, 0.6, 0x86c86a, 0xfff4e6); lampAt(g, 12.4, 17.6);
  });
  solidAt(11.9, 19.6, 0.6); solidAt(8.4, 17.8, 0.6);
  // Деси: dress forms, a fabric table and a cosy rug
  R.tailor = room((g, Y) => {
    decoDressForm(g, -8.0, Y(-8.0, 20.2), 20.2, 0xffa6c8); decoDressForm(g, -8.9, Y(-8.9, 20.3), 20.3, 0x8fd0f0); cot(g, Y, VHOME.tailor);
    decoTable(g, -7.9, Y(-7.9, 18.4), 18.4, Math.PI / 2, 'cloth');
    rug(g, -10.0, Y(-10.0, 19.0), 19.0, 1.1, 0.8, 0xb38ad6, 0xfff1a6); lampAt(g, -12.4, 17.6);
  });
  solidAt(-8.0, 20.2, 0.4); solidAt(-8.9, 20.3, 0.4); solidAt(-7.9, 18.4, 0.6);
  // Яра: a bed, a sword rack, a chest and a blue rug
  R.train = room((g, Y) => {
    cot(g, Y, VHOME.train); rug(g, -24.6, Y(-24.6, 8.6), 8.6, 0.85, 0.55, 0x5fa8e8, 0xfff1a6);
    decoCrate(g, -23.9, Y(-23.9, 10.2), 10.2, 0.7, 0.2);
    tbox(0.1, 1.1, 1.1, -23.38, Y(-23.38, 8.6) + 0.75, 8.6, M.timber, g); for (const k of [-0.3, 0.05, 0.4]) { tbox(0.06, 0.85, 0.07, -23.5, Y(-23.5, 8.6 + k) + 0.72, 8.6 + k, M.iron, g); tbox(0.08, 0.06, 0.22, -23.5, Y(-23.5, 8.6 + k) + 0.32, 8.6 + k, M.timber, g); }
    lampAt(g, -26.4, 7.6);
  });
  solidAt(-23.9, 10.2, 0.35);
  for (const k of Object.keys(VHOME)) cotSolid(VHOME[k]);
  // by the fire in front of the inn: three log benches and Роза's stump. At noon the village eats here, in the evening it talks
  const F = TOWN.FIRE;
  room((g, Y) => {
    const bench = (cx, cz, yaw, ids) => { const t = new THREE.Group(); t.position.set(cx, Y(cx, cz), cz); t.rotation.y = yaw; g.add(t);
      for (const s of [-0.62, 0.62]) cyl(0.17, 0.2, 0.36, s, 0.18, 0, M.timber, t, 9);
      tbox(1.8, 0.1, 0.46, 0, 0.41, 0, M.plank, t); tbox(1.8, 0.05, 0.07, 0, 0.47, 0.2, M.timber, t);
      ids.forEach((id, i) => { const lx = i ? 0.45 : -0.45, c = Math.cos(yaw), s = Math.sin(yaw), x = cx + c * lx, z = cz - s * lx;
        VSEATS[id] = { x, z, y: Y(cx, cz) + 0.46, yaw, fx: x + s * 0.75, fz: z + c * 0.75 }; }); };
    bench(F.x - 2.7, F.z + 0.2, Math.PI / 2, ['W1', 'W2']); bench(F.x + 2.6, F.z + 0.2, -Math.PI / 2, ['E1', 'E2']); bench(F.x, F.z - 2.6, 0, ['N1', 'N2']);
    { const x = F.x - 1.2, z = F.z + 2.4, yaw = Math.atan2(F.x - x, F.z - z); cyl(0.26, 0.3, 0.42, x, Y(x, z) + 0.21, z, M.timber, g, 12); cyl(0.235, 0.235, 0.02, x, Y(x, z) + 0.425, z, M.plank, g, 12);
      VSEATS.S = { x, z, y: Y(x, z) + 0.43, yaw, fx: x + Math.sin(yaw) * 0.7, fz: z + Math.cos(yaw) * 0.7 }; }
  });
  for (const [x, z] of [[F.x - 2.7, F.z - 0.25], [F.x - 2.7, F.z + 0.65], [F.x + 2.6, F.z - 0.25], [F.x + 2.6, F.z + 0.65], [F.x - 0.45, F.z - 2.6], [F.x + 0.45, F.z - 2.6], [F.x - 1.2, F.z + 2.4]]) solidAt(x, z, 0.3);
}
// ---------------- the village (v24) ----------------
// A paved square round a fountain, four streets to the gates, a house for each villager with a board over the door,
// workshops in the yards of their masters, and outside the south-east her own plot: the one place in the valley kept for her home.
const TOWN = (() => {
  const C = { x: 2, z: 2 };   // the middle of the square: the fountain
  // the houses in cells: i0, j0, size w x d, door [i, j, side], roof direction, the board over the door
  const B = {
    inn: { i0: -8, j0: -9, w: 5, d: 3, door: [-6, -7, 0], rr: 0, sign: ['🍲 Гостилница', 'при Баба Роза'], sp: [-9.4, -11.6] },   // sp: the signboard by the door
    rosa: { i0: -13, j0: -5, w: 2, d: 2, door: [-12, -4, 0], rr: 1, sign: ['🏡 Баба Роза', 'тук живее'], sp: [-21.4, -5.4] },
    chief: { i0: 4, j0: -9, w: 3, d: 3, door: [5, -7, 0], rr: 1, sign: ['🔔 Кметство', 'кметицата Вела'], sp: [12.8, -11.6] },
    bank: { i0: 11, j0: -5, w: 3, d: 2, door: [12, -4, 0], rr: 0, sign: ['💰 Банка', 'при Бончо'], sp: [26.3, -5.4] },
    smith: { i0: 11, j0: 6, w: 3, d: 2, door: [12, 6, 2], rr: 0, sign: ['🔨 Ковачница', 'Мирко'], sp: [26.4, 9.8] },
    carp: { i0: 4, j0: 9, w: 3, d: 2, door: [5, 9, 2], rr: 0, sign: ['🪚 Дърводелна', 'Тошо'], sp: [12.4, 15.6] },
    tailor: { i0: -6, j0: 9, w: 3, d: 2, door: [-5, 9, 2], rr: 0, sign: ['🧵 Шивачница', 'Деси'], sp: [-7.6, 15.6] },
    train: { i0: -13, j0: 4, w: 2, d: 2, door: [-12, 4, 2], rr: 0, sign: ['🏡 Яра', 'учителката'], sp: [-21.8, 5.6] },
  };
  const FIRE = { x: -6, z: -6 }, ROSA = { x: -13.9, z: -10.2 }, HALL = { x: -26, z: 21 };   // HALL: Яра's training yard, SYS builds it there
  const rect = (b, m = 0) => [b.i0 * 2 - 1 - m, b.j0 * 2 - 1 - m, (b.i0 + b.w) * 2 - 1 + m, (b.j0 + b.d) * 2 - 1 + m];
  const inR = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
  // what the village keeps clear: the houses, the square, the streets, the yards
  const HARD = [...Object.values(B).map((b) => rect(b, 0.6)), [-11, -11, 15, 15], [-1.4, -66, 5.4, 66], [-66, -1.4, 66, 5.4], [18.5, 5.5, 29, 11], [13, 16.5, 20.5, 24], [-18.5, 15.5, -13, 25], [-32, 15.5, -20, 26.5], [-22, -12, -18, -6]];
  const inTown = (x, z) => (x > -40 && x < 44 && z > -40 && z < 32) || (Math.abs(x - 2) < 5 && Math.abs(z) < 68) || (Math.abs(z - 2) < 5 && Math.abs(x) < 68);
  const onPlot = (x, z, m = 0) => x > PLOT.x0 - m && x < PLOT.x1 + m && z > PLOT.z0 - m && z < PLOT.z1 + m;
  const lane = (x, z) => (Math.abs(x - 2) < 3.4 && Math.abs(z) < 66) || (Math.abs(z - 2) < 3.4 && Math.abs(x) < 66);   // the walking line of a street: nothing stands on it
  const WHY = 'в селото не се строи: твоят парцел е до южната порта';
  const safe = (x, z) => inTown(x, z) || onPlot(x, z, 8);   // no shadows come into the village or onto her plot at night
  const why = (x, z) => inTown(x, z) && !onPlot(x, z) ? WHY : '';
  const plotDest = () => ({ k: 'plot', name: '🏡 Моят парцел', x: PLOT.gx + 3, z: PLOT.gz });
  const ownHere = (x, z) => pieces.some((p) => p.mine && p.type === 'floor' && Math.abs(p.x - x) <= 1.05 && Math.abs(p.z - z) <= 1.05) || siteFloorAt(x, z) !== null;   // her own house kept in the village
  const buildWhy = (x, z) => why(x, z) && !ownHere(x, z) ? WHY : '';
  function toPlot(soft) {   // a friendly no: the fireflies take her to her plot
    GUIDE.pin = plotDest(); if (!soft) SFX.play('no');
    if (BM.on) toast('🏡 Следвай светулките');   // in build mode the line under it already says why: one line, no overlap
    else toast('🏡 Тук е селото', 'строиш на своя парцел до южната порта: следвай светулките');
  }
  function spot(kind) {   // where Роза shows the garden, the house and the fire: on her plot, away from what she has built there
    const L = { garden: [[16, 42], [16, 54], [24, 40]], house: [[22, 48], [30, 46], [30, 56]], fire: [[16, 52], [18, 58], [26, 58]] }[kind] || [[20, 48]];
    for (const [x, z] of L) if (!pieces.some((p) => p.mine && Math.hypot(p.x - x, p.z - z) < 3) && !SITES.some((s) => Math.hypot(s.x - x, s.z - z) < 6)) return { x, z };
    return { x: L[0][0], z: L[0][1] };
  }
  const rooms = {}, BAT = [], msgs = [];
  // ---- building it ----
  function clear() {   // no tree, rock or bush grows in a house, on the square, the streets, the yards or her plot
    const R = [...HARD, [-12.5, -12.5, 16.5, 16.5], [PLOT.x0 - 1.5, PLOT.z0 - 1.5, PLOT.x1 + 1.5, PLOT.z1 + 1.5], [5, PLOT.gz - 2.5, PLOT.x0, PLOT.gz + 2.5], ...Object.values(B).map((b) => rect(b, 2.2))];
    for (const r of R) {
      const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, rad = Math.hypot(r[2] - r[0], r[3] - r[1]) / 2 + 1.5;
      for (const n of near(cx, cz, rad, (n) => !n.removed && n.x > r[0] - 1.2 && n.x < r[2] + 1.2 && n.z > r[1] - 1.2 && n.z < r[3] + 1.2)) {
        if (n.type === 'tree' || n.type === 'rock') { n.dead = true; n.fall = 0; n.removed = true; n.respawn = 0; unindex(n); if (n.type === 'tree') { setTree(n); hide(stumps, n.i); } else setRock(n); continue; }
        if (n.type === 'flower') { n.dead = true; setFlower(n); } else if (n.type === 'bush') { n.dead = true; hide(bushM, n.i); hide(berriesM, n.i); } else continue;
        n.removed = true; n.respawn = 0; unindex(n);
      }
    }
  }
  function cottage(b) {   // floors, a wall on every outer edge (a window on every other one), the door, the roof
    const { i0, j0, w, d, door, rr } = b;
    for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + d; j++) makePiece('floor', i, j, 0, false);
    const edges = [];
    for (let i = i0; i < i0 + w; i++) edges.push([i, j0, 2], [i, j0 + d - 1, 0]);
    for (let j = j0; j < j0 + d; j++) edges.push([i0, j, 3], [i0 + w - 1, j, 1]);
    for (const [i, j, r] of edges) makePiece(i === door[0] && j === door[1] && r === door[2] ? 'door' : (i + j + r) % 2 ? 'window' : 'wall', i, j, r, false);
    for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + d; j++) makePiece('roof', i, j, rr, false);
  }
  const BOARDS = [];   // [title, line, x, y, z, yaw, w, h]
  function boards() {   // every board of the village in one texture and one mesh: a single draw call for all the signs
    const N = BOARDS.length, RH = 128, cv = document.createElement('canvas'); cv.width = 512; cv.height = RH * N; const x = cv.getContext('2d');
    BOARDS.forEach(([t1, t2], k) => { const y = k * RH;
      x.fillStyle = '#e8c27a'; x.fillRect(0, y, 512, RH); x.fillStyle = '#5b3a22'; x.fillRect(8, y + 8, 496, RH - 16);   // a dark board in a light frame: light letters read from afar
      x.fillStyle = 'rgba(0,0,0,.18)'; for (let q = 1; q < 4; q++) x.fillRect(10, y + q * 30, 492, 3);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#2a170c';
      x.font = '900 60px sans-serif'; x.lineWidth = 8; x.strokeText(t1, 256, y + 47, 480); x.fillStyle = '#fff3d0'; x.fillText(t1, 256, y + 47, 480);
      x.font = 'bold 36px sans-serif'; x.lineWidth = 6; x.strokeText(t2, 256, y + 99, 480); x.fillStyle = '#ffd98a'; x.fillText(t2, 256, y + 99, 480); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const geos = [];
    BOARDS.forEach(([, , bx, by, bz, yaw, w, h], k) => { for (const back of [0, 1]) {   // a front and a back, each readable from its own side
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setY(q, 1 - (k + 1 - uv.getY(q)) / N);
      g.rotateY(yaw + back * Math.PI); g.translate(bx, by, bz); geos.push(g); } });
    const m = new THREE.Mesh(mergeGeometries(geos), tm(tex, 0xffffff, { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 })); m.name = 'boards'; m.receiveShadow = true; scene.add(m);   // a little light of their own: readable in the shade and at dusk
  }
  function build() {
    const Y = (x, z) => terrainH(x, z), solid = (x, z, r) => addNode({ type: 'deco', x, z, y: Y(x, z), r, solid: true });
    const grp = () => { const g = new THREE.Group(); scene.add(g); return g; }, G = [];
    const at = (g, x, z, yaw = 0) => { const t = new THREE.Group(); t.position.set(x, Y(x, z), z); t.rotation.y = yaw; g.add(t); return t; };
    const piece = (g, type, x, z, yaw, r = 0.4) => { buildMesh(type, at(g, x, z, yaw)); if (r) solid(x, z, r); };
    const face = (x, z) => Math.atan2(C.x - x, C.z - z);   // turned to the fountain
    const halos = (g, x, z, yaw) => halo(g, x + Math.cos(yaw) * 0.52, Y(x, z) + 1.8, z - Math.sin(yaw) * 0.52, 1.1);
    // the square: flagstones, a stone kerb, the fountain in the middle
    { const PAVE = clouds(tm(TX.brick, 0xf0e4cc, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), geo = new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 10, uv.getY(k) * 10);
      const m = new THREE.Mesh(geo, PAVE); m.position.set(C.x, Y(C.x, C.z) + 0.03, C.z); m.receiveShadow = true; m.name = 'square'; scene.add(m); }
    const pl = grp(); G.push(pl);
    for (const [x, z, w, d] of [[C.x, C.z - 13, 26.4, 0.3], [C.x, C.z + 13, 26.4, 0.3], [C.x - 13, C.z, 0.3, 26.4], [C.x + 13, C.z, 0.3, 26.4]]) tbox(w, 0.12, d, x, Y(x, z) + 0.04, z, M.brick, pl).castShadow = false;
    { const x = C.x, z = C.z, y = Y(x, z), st = toon(0xc3c6cf), dk = toon(0x9aa0ae), wt = toon(0x5fb8e0, { emissive: 0x1a4a66, emissiveIntensity: 0.3 });
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, m = tbox(0.95, 0.55, 0.42, x + Math.cos(a) * 2.05, y + 0.28, z + Math.sin(a) * 2.05, k % 2 ? st : dk, pl); m.rotation.y = -a - Math.PI / 2; }
      cyl(1.9, 1.9, 0.05, x, y + 0.42, z, wt, pl, 28).castShadow = false;
      cyl(0.42, 0.55, 1.3, x, y + 0.65, z, st, pl, 12); cyl(0.95, 0.42, 0.3, x, y + 1.42, z, st, pl, 16); cyl(0.84, 0.84, 0.04, x, y + 1.56, z, wt, pl, 16).castShadow = false;
      cyl(0.15, 0.2, 0.55, x, y + 1.82, z, st, pl, 8); const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), dk); top.position.set(x, y + 2.15, z); pl.add(top);
      const jet = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.55, depthWrite: false });
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, j = cyl(0.035, 0.05, 1.2, x + Math.cos(a) * 1.18, y + 1.0, z + Math.sin(a) * 1.18, jet, pl, 5); j.castShadow = false; j.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32); }   // water spilling from the bowl
      solid(x, z, 2.45); fountain.x = x; fountain.z = z; fountain.y = y; }
    // lamps at the corners of the square and along the streets; benches and flower boxes; nothing on the walking lines
    for (const [x, z] of [[-10.3, -10.3], [14.3, -10.3], [-10.3, 14.3], [14.3, 14.3]]) { const yaw = face(x, z) - Math.PI / 2; piece(pl, 'lamp', x, z, yaw, 0.25); halos(pl, x, z, yaw); }
    for (const [x, z] of [[9.4, -3.4], [-5.4, 7.4]]) piece(pl, 'bench', x, z, face(x, z), 0); for (const [x, z] of [[9.4, -3.4], [-5.4, 7.4]]) { const a = face(x, z); for (const s of [-0.6, 0.6]) solid(x + Math.cos(a) * s, z - Math.sin(a) * s, 0.35); }
    for (const [x, z, yaw] of [[-2.6, -12.3, 0], [6.6, -12.3, 0], [-2.6, 16.3, 0], [6.6, 16.3, 0], [-12.3, -2.6, Math.PI / 2], [-12.3, 6.6, Math.PI / 2], [16.3, -2.6, Math.PI / 2], [16.3, 6.6, Math.PI / 2]]) piece(pl, 'planter', x, z, yaw, 0.45);
    // the market corner: three stalls, crates and barrels, its board; the village well stands here too (FOOD builds it)
    decoStall(pl, 13.4, Y(13.4, 8.6), 8.6, -Math.PI / 2, 0); decoStall(pl, 13.4, Y(13.4, 12.2), 12.2, -Math.PI / 2, 1); decoStall(pl, 7.9, Y(7.9, 13.7), 13.7, Math.PI, 0);
    for (const [x, z] of [[13.4, 8.1], [13.4, 9.1], [13.4, 11.7], [13.4, 12.7], [7.4, 13.7], [8.4, 13.7]]) solid(x, z, 0.6);
    decoCrate(pl, 12.9, Y(12.9, 14.2), 14.2, 0.8, 0.4); decoCrate(pl, 14.2, Y(14.2, 14.4), 14.4, 0.6, 1.1); decoBarrel(pl, 14.6, Y(14.6, 10.4), 10.4, 0.9); solid(12.9, 14.2, 0.45); solid(14.2, 14.4, 0.35); solid(14.6, 10.4, 0.42);
    const post = (g, x, z, yaw, t1, t2, w = 2.5) => { const c = Math.cos(yaw), s = Math.sin(yaw), y = Y(x, z), h = w / 4;   // a board hung from a crossbar on two posts, at her eye level
      for (const k of [-w / 2 - 0.05, w / 2 + 0.05]) { tbox(0.14, 2.6, 0.14, x + c * k, y + 1.3, z - s * k, M.timber, g); solid(x + c * k, z - s * k, 0.2); }
      tbox(w + 0.5, 0.12, 0.16, x, y + 2.52, z, M.timber, g).rotation.y = yaw;
      for (const k of [-w / 2 + 0.25, w / 2 - 0.25]) tbox(0.03, 0.26, 0.03, x + c * k, y + 2.33, z - s * k, M.iron, g);
      BOARDS.push([t1, t2, x, y + 2.2 - h / 2, z, yaw, w, h]); };
    post(pl, 7.4, 11.4, face(7.4, 11.4), '🍎 Пазар', 'плодове, платове, сечива');
    // the inn: the cooking pot by its door (CRAFT puts the pot there), barrels; Роза's garden and fence beside her cottage
    const inn = grp(); G.push(inn);
    decoBarrel(inn, -13.7, Y(-13.7, -12.45), -12.45, 0.8); decoBarrel(inn, -7.7, Y(-7.7, -12.45), -12.45, 0.75); solid(-13.7, -12.45, 0.38); solid(-7.7, -12.45, 0.36);
    piece(inn, 'planter', -25.4, -6.4, 0, 0.45); piece(inn, 'planter', 21.9, -6.4, 0, 0.45);   // flowers by Роза's door and the bank's
    // Мирко's yard: the forge (her furnace station), the anvil, barrels
    const sy = grp(); G.push(sy);
    decoForge(sy, 20.4, Y(20.4, 8.0), 8.0, 0); solid(20.0, 8.0, 0.6); solid(20.8, 8.0, 0.6);
    decoAnvil(sy, 22.3, Y(22.3, 7.6), 7.6, 0.2); solid(22.3, 7.6, 0.35);
    decoBarrel(sy, 19.0, Y(19.0, 9.9), 9.9); solid(19.0, 9.9, 0.42); decoCrate(sy, 28.3, Y(28.3, 8.0), 8.0, 0.8, 0.3); solid(28.3, 8.0, 0.4);   // the quench barrel by the forge
    // Тошо's yard: the sawhorse (the saw station), a wagon, a barrel; his bench comes from CRAFT
    const cy = grp(); G.push(cy);
    decoSawhorse(cy, 15.6, Y(15.6, 18.2), 18.2, Math.PI / 2); solid(15.6, 17.7, 0.35); solid(15.6, 18.7, 0.35);
    decoWagon(cy, 19.2, Y(19.2, 22.0), 22.0, 1.3); solid(19.0, 21.2, 0.75); solid(19.4, 22.8, 0.75); decoBarrel(cy, 14.2, Y(14.2, 22.6), 22.6, 0.85); solid(14.2, 22.6, 0.4);
    // Деси's yard: her fabric table, a dress form, the clothesline; her loom comes from CRAFT
    const ty = grp(); G.push(ty);
    decoTable(ty, -15.6, Y(-15.6, 18.0), 18.0, Math.PI / 2, 'cloth'); solid(-15.6, 17.5, 0.45); solid(-15.6, 18.5, 0.45);
    decoDressForm(ty, -16.9, Y(-16.9, 16.4), 16.4, 0xff8fb8); solid(-16.9, 16.4, 0.3); decoClothesline(ty, -16.0, Y(-16.0, 24.0), 24.0, 0, 3.2);
    // the town hall: a flag by Вела's door
    { const x = 14.6, z = -12.6, y = Y(x, z); cyl(0.07, 0.09, 4.6, x, y + 2.3, z, M.timber, inn, 8); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), toon(0xd84a4a, { side: THREE.DoubleSide })); f.position.set(x + 0.62, y + 4.1, z); inn.add(f);
      tbox(1.2, 0.2, 0.012, x + 0.62, y + 4.1, z, toon(0xffd36a), inn).castShadow = false; solid(x, z, 0.2); }
    // street lamps, each over the street
    const st = grp(); G.push(st);
    for (const [x, z, yaw] of [[-1.9, -22, 0], [5.9, -38, Math.PI], [-1.9, -54, 0], [5.9, 26, Math.PI], [-1.9, 42, 0], [5.9, 57, Math.PI], [32, -1.9, -Math.PI / 2], [46, 5.9, Math.PI / 2], [57, -1.9, -Math.PI / 2], [-32, 5.9, Math.PI / 2], [-46, -1.9, -Math.PI / 2], [-57, 5.9, Math.PI / 2]]) piece(st, 'lamp', x, z, yaw, 0.25);
    // the four gates: an arch over each street with a lantern, 3 m inside the gate point (the roads' fingerpost stands just outside it)
    for (const [x, z, along] of [[2, -61, 1], [2, 61, 1], [-61, 2, 0], [61, 2, 0]]) { const g = grp(); G.push(g); const y = Y(x, z), ax = along ? 1 : 0, az = along ? 0 : 1;
      for (const s of [-3.7, 3.7]) { tbox(0.32, 3.8, 0.32, x + ax * s, y + 1.9, z + az * s, M.timber, g); solid(x + ax * s, z + az * s, 0.3); }
      tbox(along ? 8.2 : 0.34, 0.3, along ? 0.34 : 8.2, x, y + 3.75, z, M.timber, g); tbox(along ? 7.6 : 0.2, 0.18, along ? 0.2 : 7.6, x, y + 3.45, z, M.timber, g);
      lantern(g, x, y + 3.1, z, 0.9); halo(g, x, y + 3.1, z, 1.2); }
    // her plot: low stones round it, tall stakes at the corners, a little gate towards the street with its board
    const pg = grp(); G.push(pg);
    { const stone = toon(0xaab0bc), geo = new THREE.DodecahedronGeometry(0.26, 0), { x0, z0, x1, z1, gx, gz } = PLOT;
      const mark = (x, z) => { if (x === gx && Math.abs(z - gz) < 2.2) return; const m = new THREE.Mesh(geo, stone); m.scale.set(1.1, 0.7, 1); m.position.set(x, Y(x, z) + 0.12, z); m.rotation.y = x * 1.7 + z; m.castShadow = true; pg.add(m); };
      for (let t = 0; t <= 30; t += 3) { mark(x0 + t, z0); mark(x0 + t, z1); if (t > 0 && t < 30) { mark(x0, z0 + t); mark(x1, z0 + t); } }
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { tbox(0.14, 1.3, 0.14, x, Y(x, z) + 0.65, z, M.timber, pg); tbox(0.18, 0.12, 0.18, x, Y(x, z) + 1.18, z, toon(0xff8fb8), pg); }
      const y = Y(gx, gz); for (const s of [-1.7, 1.7]) { tbox(0.2, 3.2, 0.2, gx, y + 1.6, gz + s, M.timber, pg); solid(gx, gz + s, 0.22); }
      tbox(0.24, 0.2, 3.8, gx, y + 3.15, gz, M.timber, pg); for (const s of [-0.75, 0.75]) tbox(0.03, 0.26, 0.03, gx - 0.05, y + 2.95, gz + s, M.iron, pg);
      BOARDS.push(['🏡 Твоят парцел', 'тук строиш своя дом', gx - 0.06, y + 2.55, gz, -Math.PI / 2, 2.0, 0.56]);
      for (const s of [-1, 1]) { const f = new THREE.Group(); f.position.set(gx - 0.35, y, gz + s * 2.6); pg.add(f); flowerBox(f, 0, 0.12, 0, 1.0); } }
    // the training hall has a board on the street side too
    post(st, -19.4, 13.2, face(-19.4, 13.2), '🥋 Залата на Яра', 'бой, лък и магия');
    // a signboard by every door, turned to the street
    for (const b of Object.values(B)) { const n = [[0, 1], [1, 0], [0, -1], [-1, 0]][b.door[2]]; post(inn, b.sp[0], b.sp[1], Math.atan2(n[0], n[1]), b.sign[0], b.sign[1]); }
    // chimneys over the hearths (cut away with their house)
    const ch = new THREE.Group(); scene.add(ch);
    for (const [x, z, h] of [[-9.4, -19.45, 6.2], [26.0, 15.45, 5.6], [-27.45, -8.6, 5.0], [13.45, -17.0, 5.4]]) decoChimney(ch, x, Y(x, z), z, h);
    for (const c of chimneys) if (c.g.parent === ch) bakeGroup(c.g);
    boards();
    for (const g of G) { g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); bakeGroup(g); }
  }
  const fountain = { x: C.x, z: C.z, y: 2 };
  // ---- the far village: a house nobody is near is drawn as one mesh per material, the same shapes; near her it opens up again ----
  function collect(o, bk) {
    if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.userData.dress || !o.geometry?.attributes?.position) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.clearGroups(); geo.applyMatrix4(o.matrixWorld);
    const k = o.material.uuid + '|' + o.castShadow; if (!bk.has(k)) bk.set(k, { mat: o.material, shadow: o.castShadow, geos: [] }); bk.get(k).geos.push(geo);
  }
  function batch() {
    if (roofDirty) fitRoofs();
    for (const [k, b] of Object.entries(B)) {
      const key = `${b.i0},${b.j0}`, h = houses.find((q) => q.cells.has(key)); if (!h) continue;
      const parts = pieces.filter((p) => !p.mine && p.house === h), hg = new THREE.Group(); scene.add(hg);
      for (const p of parts) { hg.add(p.g); if (p.steps) hg.add(p.steps); }
      for (const c of h.chim) hg.add(c);
      if (rooms[k]) hg.add(rooms[k]);
      hg.updateMatrixWorld(true);
      const bk = new Map(); for (const p of parts) p.g.traverse((o) => collect(o, bk)); for (const c of h.chim) c.traverse((o) => collect(o, bk));
      const far = new THREE.Group(); far.visible = false; scene.add(far);
      for (const q of bk.values()) { const geo = mergeGeometries(q.geos, false); if (!geo) continue; const m = new THREE.Mesh(geo, q.mat); m.castShadow = q.shadow; m.receiveShadow = true; far.add(m); }
      BAT.push({ k, key, hg, far, box: h.box.clone(), near: true });
    }
  }
  let tk = 0; const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SPH = new THREE.Sphere();
  function update(dt) {
    if (!BAT.done) { BAT.done = true; batch(); }
    if (msgs.length && P.state === 'play') { const [a, b] = msgs.shift(); toast(a, b, 6); }
    if ((tk -= dt) > 0) return; tk = 0.12;
    const cx = camera.position.x, cz = camera.position.z, px = P.pos.x, pz = P.pos.z;
    for (const b of BAT) {
      const d = (x, z) => Math.hypot(Math.max(b.box.min.x - x, 0, x - b.box.max.x), Math.max(b.box.min.z - z, 0, z - b.box.max.z));
      const near = d(cx, cz) < 9 || d(px, pz) < 8 || !!houses.find((q) => q.cells.has(b.key))?.open;
      if (near !== b.near) { b.near = near; b.hg.visible = near; b.far.visible = !near; }
    }
  }
  function cull() {   // the villagers' bodies are never frustum-culled (they walk about), so one behind the camera costs as much as one in view: draw only those she could see
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const cx = camera.position.x, cz = camera.position.z, far = TOUCH ? 50 : 72;   // on the phone a villager 50 m off is a few pixels tall
    for (const o of CRAFT.V.concat(npc.g ? [npc] : [])) { const g = o.g; if (!g.visible) continue; const q = g.position, d = Math.hypot(q.x - cx, q.z - cz); SPH.center.set(q.x, q.y + 0.9, q.z); SPH.radius = 3.5;
      if (d > far || (d > 5 && !FR.intersectsSphere(SPH))) { g.visible = false; if (g.userData.ink) g.userData.ink.visible = false; } }
  }
  // ---- old saves: her things that stand where the new village is now go to her plot, in the same order; nothing is lost ----
  function migrate(s) {
    if (!s || (s.adv && s.adv.townV >= 24)) return;
    const items = [], cellsOf = (x0, z0, x1, z1) => { const o = []; for (let i = Math.floor((x0 - 1) / 2) + 1; i <= Math.ceil((x1 + 1) / 2) - 1; i++) for (let j = Math.floor((z0 - 1) / 2) + 1; j <= Math.ceil((z1 + 1) / 2) - 1; j++) o.push([i, j]); return o; };
    (Array.isArray(s.pieces) ? s.pieces : []).forEach((a) => { if (!Array.isArray(a) || !PIECES[a[0]]) return; const [type, i, j, r] = a;
      if (PIECES[type].edge) { const e = edgePos(i, j, r); items.push({ a, type, x: e.x, z: e.z, cells: [[i, j], [e.i2, e.j2]] }); }
      else items.push({ a, type, x: i * CELL, z: j * CELL, cells: [[Math.round(i), Math.round(j)]] }); });
    (Array.isArray(s.sites) ? s.sites : []).forEach((o) => { if (!o || !KIT[o.kind] || ![o.x, o.z].every(Number.isFinite)) return; const q = siteRect({ kind: o.kind, x: o.x, z: o.z, rot: ((o.rot | 0) % 4 + 4) % 4 });
      items.push({ o, x: o.x, z: o.z, cells: cellsOf(q[0], q[1], q[2], q[3]) }); });
    const key = (c) => c[0] + ',' + c[1], mov = new Set(items.filter((it) => why(it.x, it.z)));
    for (let grow = true; grow;) { grow = false; const near8 = new Set(); for (const it of mov) for (const [i, j] of it.cells) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near8.add((i + a) + ',' + (j + b));   // what touches a thing that moves goes with it
      for (const it of items) if (!mov.has(it) && it.cells.some((c) => near8.has(key(c)))) { mov.add(it); grow = true; }
      for (const it of items) if (!mov.has(it) && it.o && it.o.parent != null && [...mov].some((m) => m.o && m.o.id === it.o.parent)) { mov.add(it); grow = true; } }
    if (!mov.size) return;
    // groups that touch each other move as one
    const L = [...mov], par = L.map((_, k) => k), root = (k) => par[k] === k ? k : (par[k] = root(par[k]));
    const own = new Map(); L.forEach((it, k) => it.cells.forEach((c) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = (c[0] + a) + ',' + (c[1] + b); if (own.has(q)) par[root(k)] = root(own.get(q)); } own.set(key(c), k); }));
    const groups = new Map(); L.forEach((it, k) => { const r = root(k); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(it); });
    // the plot in cells, without what of hers already stands there and the way in by the gate
    const I0 = (PLOT.x0 + 1) / 2, I1 = (PLOT.x1 - 1) / 2, J0 = (PLOT.z0 + 1) / 2, J1 = (PLOT.z1 - 1) / 2, busy = new Set();
    for (const it of items) if (!mov.has(it)) for (const c of it.cells) busy.add(key(c));
    for (let j = PLOT.gz / 2 - 1; j <= PLOT.gz / 2 + 1; j++) for (let i = I0; i <= I0 + 1; i++) busy.add(i + ',' + j);   // the way in by the gate stays open
    const fit = (cells, di, dj, gap) => cells.every(([i, j]) => { const a = i + di, b = j + dj; if (a < I0 || a > I1 || b < J0 || b > J1) return false; for (let x = -gap; x <= gap; x++) for (let y = -gap; y <= gap; y++) if (busy.has((a + x) + ',' + (b + y))) return false; return true; });
    const place = (cells) => { const i0 = Math.min(...cells.map((c) => c[0])), i1 = Math.max(...cells.map((c) => c[0])), j0 = Math.min(...cells.map((c) => c[1])), j1 = Math.max(...cells.map((c) => c[1]));
      const ci = Math.round((I0 + I1 - i0 - i1) / 2), cj = Math.round((J0 + J1 - j0 - j1) / 2), opts = [];
      for (let di = I0 - i0; di <= I1 - i1; di++) for (let dj = J0 - j0; dj <= J1 - j1; dj++) opts.push([di, dj]);
      opts.sort((p, q) => Math.hypot(p[0] - ci, p[1] - cj) - Math.hypot(q[0] - ci, q[1] - cj));
      for (const gap of [1, 0]) for (const [di, dj] of opts) if (fit(cells, di, dj, gap)) return [di, dj];
      return null; };
    const moveBy = (list, di, dj) => {
      for (const it of list) {
        for (const c of it.cells) busy.add((c[0] + di) + ',' + (c[1] + dj));
        if (it.a) { const [type, i, j] = it.a; if (STATIONS_T.includes(type) && s.adv && s.adv.q) { const o = `p:${type}:${(i * CELL).toFixed(2)},${(j * CELL).toFixed(2)}`, n = `p:${type}:${((i + di) * CELL).toFixed(2)},${((j + dj) * CELL).toFixed(2)}`; if (s.adv.q[o]) { s.adv.q[n] = s.adv.q[o]; delete s.adv.q[o]; } }
          it.a[1] = i + di; it.a[2] = j + dj; }
        else { it.o.x += di * CELL; it.o.z += dj * CELL; }
      }
      for (const it of list) if (it.o) { const p = it.o.parent != null && list.find((q) => q.o && q.o.id === it.o.parent); if (p) continue; const K = KIT[it.o.kind], sx = { x: it.o.x, z: it.o.z, rot: ((it.o.rot | 0) % 4 + 4) % 4 }; let hi = -1e9;
        for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { const [wx, wz] = sW(sx, a * K.hx, b * K.hz); hi = Math.max(hi, terrainH(wx, wz)); } it.o.y = Math.round(hi * 100) / 100; }
      for (const it of list) if (it.o && it.o.parent != null) { const p = list.find((q) => q.o && q.o.id === it.o.parent); if (p) it.o.y = p.o.y; }
      const h = s.adv && s.adv.home; if (Array.isArray(h) && list.some((it) => it.a && it.a[0] === 'cot' && Math.hypot(it.x - h[0], it.z - h[1]) < 2.5)) { h[0] += di * CELL; h[1] += dj * CELL; }
      if (Array.isArray(s.pos) && list.some((it) => Math.hypot(it.x - s.pos[0], it.z - s.pos[2]) < 3)) { s.pos[0] += di * CELL; s.pos[2] += dj * CELL; s.pos[1] = 9; }
    };
    let moved = 0, kept = 0, gone = 0; const back = {}, refund = (cost, m = 1) => { for (const [k, n] of Object.entries(cost || {})) if (ITEMS[k]) back[k] = (back[k] || 0) + n * m; };
    const all = [].concat(...groups.values()), whole = place([].concat(...all.map((it) => it.cells)));
    if (whole) { moveBy(all, whole[0], whole[1]); moved = all.length; }
    else for (const g of [...groups.values()].sort((a, b) => b.length - a.length)) {
      const off = place([].concat(...g.map((it) => it.cells)));
      if (off) { moveBy(g, off[0], off[1]); moved += g.length; continue; }
      if (!g.some((it) => HARD.some((r) => inR(it.x, it.z, r)) || Math.hypot(it.x - C.x, it.z - C.z) < 3)) { kept += g.length; continue; }   // out of the way: it stays, still hers
      for (const it of g) {   // in a house or on the square: taken down, everything back in her bag
        if (it.a) { const [type, , , , , , stone] = it.a; if (isFurn(type)) back['f_' + type] = (back['f_' + type] || 0) + 1; else if (!stone) refund(PIECES[type].cost); if (STATIONS_T.includes(type)) gone_st.push({ type, x: it.a[1] * CELL, z: it.a[2] * CELL }); s.pieces.splice(s.pieces.indexOf(it.a), 1); }
        else { const K = KIT[it.o.kind]; for (let st = 0; st < Math.min(5, it.o.stage | 0); st++) refund(K.cost[st]); refund(it.o.got); s.sites.splice(s.sites.indexOf(it.o), 1); }
        gone++;
      }
    }
    for (const [k, n] of Object.entries(back)) give(k, n);
    msgs.push(['🏡 Селото е подредено наново', [moved && `${moved} твои неща са вече на парцела ти до южната порта`, kept && `${kept} остават на мястото си`, gone && `${gone} не се побраха на парцела: прибрани са, материалите са в раницата ти`].filter(Boolean).join(' · ')]);
    if (moved) GUIDE.pin = plotDest();
    TOWN.report = { moved, kept, gone, back };
  }
  const gone_st = [];
  function afterLoad() { for (const p of gone_st) CRAFT.stationGone(p); gone_st.length = 0; ADV.S.townV = 24; }   // what a removed workshop held comes back, and the save knows the new village
  function start(s) {   // a new world, or a save from before the new village: where she stands must not be inside a house or the fountain
    if (!s) { ADV.S.townV = 24;   // a new world: she wakes on the square by the fire, Роза in front of her, as close as in the old village
      const x = -8.6, z = 0.6, dx = ROSA.x - x, dz = ROSA.z - z; P.pos.set(x, terrainH(x, z) + 0.1, z); P.yaw = Math.atan2(dx, dz); camYaw = Math.atan2(-dx, -dz); return; }
    const p = s.pos; if (!Array.isArray(p) || (s.adv && s.adv.townV >= 24)) return;
    if (Object.values(B).some((b) => inR(p[0], p[2], rect(b, 0.8))) || Math.hypot(p[0] - C.x, p[2] - C.z) < 3) { p[0] = C.x; p[1] = 9; p[2] = C.z + 7; }
  }
  // ---- the two new villagers ----
  const bankRows = () => '<li class="hd">Бончо пази спестяванията на селото в големия обкован сандък. „Скоро ще можеш да оставяш тук нещата си на сигурно място, мила. Сандъкът вече те чака.“</li>'
    + '<li><span class="ic">🧰</span><div><b>Сейф в банката</b><small>място за твоите неща: идва скоро</small></div><em>скоро</em></li>';
  const chiefRows = () => '<li class="hd">Кметицата Вела: „Добре дошла в селото, мила! Тук всеки има своето място, и ти също: парцелът до южната порта е твой. Там си строиш дом, градина и каквото пожелаеш.“</li>'
    + '<li><span class="ic">🏡</span><div><b>Твоят парцел</b><small>30 на 30 метра, до южната порта</small></div><button class="btn" data-plot="1">📍 Покажи ми</button></li>'
    + '<li class="hd">„Скоро ще имам и задачи за теб. Ела пак!“</li>';
  function bindChief(el) { el.querySelectorAll('[data-plot]').forEach((b) => b.onclick = () => { CRAFT.openShop(null); GUIDE.pin = plotDest(); say('Следвай светулките до южната порта. Парцелът е твой, мила!', 'Вела', CRAFT.V.find((v) => v.k === 'chief')?.g.position); }); }
  function drawMap(cx, T, q) {   // her plot on the map: a dashed square with its name
    const [a, b] = T(PLOT.x0, PLOT.z0), [c, d] = T(PLOT.x1, PLOT.z1); cx.save(); cx.setLineDash([4, 3]); cx.strokeStyle = '#ffe07a'; cx.lineWidth = 2; cx.strokeRect(a, b, c - a, d - b); cx.restore();
    if (q > 2) { cx.font = `${Math.min(14, q * 3) | 0}px sans-serif`; cx.fillStyle = '#ffe07a'; cx.fillText('🏡', (a + c) / 2, (b + d) / 2); }
  }
  return { C, B, FIRE, ROSA, HALL, HARD, rooms, fountain, inTown, onPlot, lane, safe, why, buildWhy, WHY, toPlot, plotDest, spot, clear, cottage, build, update, migrate, afterLoad, start, cull, bankRows, chiefRows, bindChief, drawMap, report: null, get far() { return BAT.map((b) => ({ k: b.k, near: b.near })); } };
})();
function buildVillage() {   // v24: the new plan: houses round the square, the garden by Роза's cottage, the fire by the inn
  TOWN.clear();
  for (const b of Object.values(TOWN.B)) TOWN.cottage(b);
  const b1 = makePiece('bed', -10, -5, 0, false), b2 = makePiece('bed', -10, -4, 0, false);
  b1.crop = { stage: 3, t: 0, watered: true }; b2.crop = { stage: 2, t: 0, watered: false }; setCrop(b1); setCrop(b2);
  for (const [i, j, r] of [[-10, -5, 2], [-10, -5, 1], [-10, -4, 1], [-10, -5, 3], [-10, -4, 3]]) makePiece('fence', i, j, r, false);
  const f = makePiece('fire', TOWN.FIRE.x / CELL, TOWN.FIRE.z / CELL, 0, false); lightFire(f, true);
  npc.pos.set(TOWN.ROSA.x, groundAt(TOWN.ROSA.x, TOWN.ROSA.z, 9), TOWN.ROSA.z); npc.home = 0.4; npc.homePos = npc.pos.clone();
  TOWN.build();
  interiors();
}

// ---------------- loading ----------------
const loader = new GLTFLoader();
const prog = { a: 0, c: 0, b: 0 };
const showProg = () => { const el = $('loadp'); if (el) el.textContent = `${Math.round((prog.b * 0.25 + prog.a * 0.25 + prog.c * 0.5) * 100)}%`; };
const sizes = { 'assets/heroine.gltf.json': 1917814, 'assets/cozy_anims.json': 5546405 };
async function loadJSON(url, k = 'c') {
  const r = await fetch(AV(url)); const n = +r.headers.get('content-length') || sizes[url] || 4000000;
  const rd = r.body.getReader(); const parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; prog[k] = Math.min(1, got / n); showProg(); }
  return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
}
async function loadModel(url, k = 'a') {
  const g = await loadJSON(url, k);
  const raw = atob(g.buffers[0].uri.split(',')[1]); delete g.buffers[0].uri;
  const bin = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
  const js = new TextEncoder().encode(JSON.stringify(g)), jl = (js.length + 3) & ~3, bl = (bin.length + 3) & ~3;
  const out = new Uint8Array(28 + jl + bl), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); out.set(bin, 28 + jl);
  return new Promise((res, rej) => loader.parse(out.buffer, '', res, rej));
}
// ---- painted props (Higgsfield: clay sculpt -> Seedream paint -> Rodin 3D): placed now, drawn when they arrive ----
function clearSpot(x, z, r) {
  for (const n of near(x, z, r, (n) => n.solid || n.type === 'bush' || n.type === 'flower')) { if (n.type !== 'tree' && n.type !== 'rock') { if (n.type === 'deco' || n.type === 'runestone') continue; } n.dead = true; n.removed = true; unindex(n); if (n.type === 'tree') { setTree(n); if (n.i >= 0) hide(stumps, n.i); } else if (n.type === 'rock') setRock(n); }
}
function placeProps() {
  const pr = mulberry(5150), list = [];
  const spot = (x, z, r, maxSl = 0.35) => { for (let k = 0; k < 40; k++) { const a = k * 2.4, d = k * 1.3, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = terrainH(px, pz); if (h > 1.2 && h < 110 && (r > 5 || REG.village(px, pz) < 0.05) && slopeAt(px, pz) < maxSl && roadD(px, pz) > r + 2 && riverD(px, pz) > r + 6 && !near(px, pz, r + 1, (n) => n.type === 'deco' || n.type === 'runestone').length) return [px, pz]; } return null; };
  const put = (kind, x, z, size, yaw, solidR, clear = solidR) => { const s = spot(x, z, Math.max(clear, 1)); if (!s) return; [x, z] = s; if (clear > 0) clearSpot(x, z, clear); if (solidR > 0) addNode({ type: 'deco', x, z, y: terrainH(x, z), r: solidR, solid: true }); list.push({ kind, x, z, y: terrainH(x, z), size, yaw }); };
  put('windmill', 240, 170, 15, Math.atan2(-240, -170), 3.2, 7);
  for (const [x, z] of [[206, 138], [272, 206], [184, 190], [290, 146]]) put('cottage', x, z, 7.5, Math.atan2(240 - x, 170 - z) + Math.PI, 3.0, 6.5);
  for (let k = 0; k < 16; k++) { const a = pr() * 6.28, d = 20 + pr() * 150, inMeadow = k < 10, cx = inMeadow ? -300 : -330, cz = inMeadow ? 150 : -260; put('oak', cx + Math.cos(a) * d, cz + Math.sin(a) * d, 10 + pr() * 4, pr() * 6.28, 1.2, 4); }
  for (let k = 0; k < 44; k++) { const a = pr() * 6.28, d = 10 + pr() * 170; put('mushrooms', -330 + Math.cos(a) * d, -260 + Math.sin(a) * d, 1.3 + pr() * 1.2, pr() * 6.28, 0, 1.2); }
  for (let k = 0; k < 34; k++) { const a = pr() * 6.28, d = 40 + pr() * 420, sz = 4 + pr() * 4; put('boulders', Math.cos(a) * d, Math.sin(a) * d, sz, pr() * 6.28, sz * 0.42, sz * 0.5); }
  const groups = {};
  for (const it of list) (groups[it.kind] ||= []).push(it);
  const far = { windmill: 1e9, cottage: 420, oak: 360, mushrooms: TOUCH ? 70 : 110, boulders: TOUCH ? 220 : 320 }, objs = [];
  for (const kind of Object.keys(groups)) loadModel(`assets/props/${kind}.gltf.json`, 'p').then((gl) => {
    let src = null; gl.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) return;
    const geo = src.geometry; geo.computeBoundingBox(); const bb = geo.boundingBox, hgt = bb.max.y - bb.min.y;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); geo.computeBoundingSphere();
    const map = new THREE.TextureLoader().load(`assets/props/${kind}.jpg`); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;   // a plain file: the page's rules refuse textures packed inside the model
    const mat = clouds(new THREE.MeshToonMaterial({ map, gradientMap: grad }));
    for (const it of groups[kind]) {
      const m = new THREE.Mesh(geo, mat), k = it.size / hgt; m.scale.setScalar(k); m.position.set(it.x, it.y - 0.12, it.z); m.rotation.y = it.yaw;
      m.castShadow = kind !== 'mushrooms'; m.receiveShadow = true; m.userData.far = far[kind]; scene.add(m); objs.push(m);
    }
  }).catch((e) => console.warn('prop', kind, e));
  setInterval(() => { const c = camera.position; for (const m of objs) m.visible = Math.hypot(m.position.x - c.x, m.position.z - c.z) < m.userData.far; }, 400);
  window.__props = { list, objs };
}
// downloads start before the world is built, and the bar moves while it builds
const assetsP = Promise.all([loadModel('assets/heroine.gltf.json'), loadJSON('assets/cozy_anims.json')]);
const buildStep = async (f) => { prog.b = f; showProg(); await new Promise((r) => setTimeout(r, 0)); };
await buildStep(0.05);
window.__czT.n0 = performance.now(); genNature(); window.__czT.n1 = performance.now();
await buildStep(0.45);
const RS = [['water', -50, -215], ['growth', -300, 150], ['earth', 210, 95], ['fire', -200, -100], ['wind', 392, -168], ['lightning', 520, 40], ['light', -120, -170], ['space', 420, -420], ['ice', 60, -420], ['shadow', SHADOWZ.x - 9, SHADOWZ.z + 9], ['time', 30, 520]];
const RSN = RS.map(([r, x, z]) => makeRunestone(r, x, z));
const BEAM = (() => {   // at night a thin column of light stands over every stone she still needs: something to spot from a hill, not a trail to follow
  const geos = RSN.map((n) => {
    const g = new THREE.CylinderGeometry(0.55, 1.5, 70, 8, 2, true); g.translate(n.x, n.y + 36, n.z); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const c = new THREE.Color(RUNES[n.rune].col), p = g.attributes.position, a = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) a.set([c.r, c.g, c.b, 0], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(a, 4)); return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'beams'; scene.add(mesh);   // drawn (all clear) in the first frames so its shader is built at load, not at dusk
  const col = mesh.geometry.attributes.color, pos = mesh.geometry.attributes.position, per = geos[0].attributes.position.count;
  const fade = new Float32Array(pos.count); for (let v = 0; v < pos.count; v++) { const n = RSN[(v / per) | 0]; fade[v] = 1 - clamp((pos.getY(v) - n.y - 1) / 70, 0, 1); }   // bright at the foot, gone at the top
  const last = new Float32Array(RSN.length).fill(-1); let tk = 0, warm = 3;
  return {
    mesh,
    update(dt) {
      if (warm > 0) { warm--; return; }
      tk -= dt; if (tk > 0) return; tk = 0.25;
      const on = W.night > 0.05; mesh.visible = on; if (!on) return;
      let ch = false;
      for (let i = 0; i < RSN.length; i++) {
        const n = RSN[i], d = Math.hypot(P.pos.x - n.x, P.pos.z - n.z), a = wantStone(n) ? Math.round(W.night * 0.5 * sstep(25, 90, d) * 50) / 50 : 0;
        if (a === last[i]) continue; last[i] = a; ch = true;
        for (let v = i * per; v < (i + 1) * per; v++) col.array[v * 4 + 3] = a * fade[v];
      }
      if (ch) col.needsUpdate = true;
    },
  };
})();
makeTreasures();
await buildStep(0.65);
buildVillage();
makeBridges();
genGround();
buildRuins();
// placeProps();   // v17f: AI props off until the 4-view versions are ready (blurry, not enterable, rocks not minable)
await buildStep(1);

assetsP.then(async ([hero, mine]) => {
  const model = hero.scene;
  const clips = mine.clips.map((j) => { j.uuid = THREE.MathUtils.generateUUID(); return THREE.AnimationClip.parse(j); });
  const npcModel = skClone(model);
  model.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; o.material = bodyMat(...HERO_LOOK); HERO_MESH.push(o); } });
  { const sk = []; model.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); }); sk.forEach(inkOutline); }
  anchor.add(model);
  handBone = model.getObjectByName('hand_r'); HANDS.init(model); rootBone = model.getObjectByName('root'); headBone = model.getObjectByName('Head'); neckBone = model.getObjectByName('neck_01');
  mixer = new THREE.AnimationMixer(model);
  for (const c of clips) { actions[c.name] = mixer.clipAction(c); clipInfo[c.name] = c; }
  {   // v23: split copies of the clips: the legs of a walk, the chest and arms of a blow, so she can fight on the move
    const UPB = /^(spine_0[123]|neck_01|Head|clavicle_|upperarm_|lowerarm_|hand_)/, LOB = /^(root|pelvis|thigh_|calf_|foot_|ball_)/, LOCO = /^(Idle_Loop|Walk_Loop|Jog_Fwd_Loop|Sprint_Loop|Crouch_Idle_Loop|Crouch_Fwd_Loop|Jump_Loop)$/;
    for (const c of clips) {
      const part = (re, tag) => { const k = new THREE.AnimationClip(c.name + tag, c.duration, c.tracks.filter((t) => re.test(t.name.split('.')[0]))); actions[k.name] = mixer.clipAction(k); clipInfo[k.name] = k; };
      part(UPB, '@U'); if (LOCO.test(c.name)) part(LOB, '@L');
    }
  }
  const hm = toon(0xe8562a);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 12), hm); cap.scale.set(1, 0.9, 1.08); cap.castShadow = true; scene.add(cap);
  hair = [cap];
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.06 - i * 0.008, 12, 8), hm); s.castShadow = true; scene.add(s); hair.push({ mesh: s, p: new V3(), q: new V3() }); }
  // Баба Роза
  npcModel.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; o.material = bodyMat('0.72,0.6,0.92', '0.35,0.25,0.22', '0.98,0.8,0.68', '0.95,0.95,0.95'); } });
  { const sk = []; npcModel.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); }); sk.forEach(inkOutline); }
  const ng = new THREE.Group(); ng.add(npcModel); ng.scale.setScalar(0.93); ng.position.copy(npc.pos); scene.add(ng);
  npc.g = ng; npc.mixer = new THREE.AnimationMixer(npcModel);
  for (const c of clips) npc.acts[c.name] = npc.mixer.clipAction(c);
  const nh = npcModel.getObjectByName('Head');
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 10), toon(0xe6e6ee)); bun.scale.set(1, 0.92, 1.08); bun.position.set(0, 0.12, -0.01); nh.add(bun);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), toon(0xe6e6ee)); knot.position.set(0, 0.2, -0.1); nh.add(knot);
  const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 16), toon(0xff8fb0)); shawl.rotation.x = Math.PI / 2; const neck = npcModel.getObjectByName('neck_01'); neck.add(shawl);
  npc.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: 0xffd65a })); ng.add(npc.marker);
  npc.yaw = npc.home; ng.rotation.y = npc.yaw;
  CRAFT.spawn(model, clips);
  $('mute').textContent = SFX.muted ? '🔇' : '🔊';
  $('mute').onclick = (e) => { e.stopPropagation(); $('mute').textContent = SFX.toggle() ? '🔇' : '🔊'; };
  loadSave(); CRAFT.dress(); hbSync(); hbSelect(HB.i, true);
  streamGround(true); streamNature(true); tuftRing(true);
  if (!QUESTS[qi]?.started && qi === 0 && TUT.i === 0) toast('Добре дошла в долината!', !GUIDED() ? 'разходи се и се огледай' : TOUCH ? 'иди при Баба Роза и натисни „Говори“' : 'иди при Баба Роза: десен бутон или F');
  else if (qi > 0) { const r = bedRecap(); if (r) toast('Добре дошла отново', r); }
  renderInv(); renderQuest(); renderBook();
  P.pos.y = groundAt(P.pos.x, P.pos.z, 99); P.state = 'play';
  play('Idle_Loop');
  { const hid = []; scene.traverse((o) => { if (!o.visible && (o.isMesh || o.isGroup)) { hid.push(o); o.visible = true; } });   // build every shader now, not mid-fight
    try { $('loadp').textContent = '…'; await renderer.compileAsync(scene, camera); } catch (e) { console.warn(e); }
    for (const o of hid) o.visible = false; }
  guard('farBake', () => FAR.bake()); setTimeout(() => guard('farBake', () => FAR.bake()), 3000); setTimeout(() => guard('farBake', () => FAR.bake()), 12000);   // again once the painted leaves have arrived
  $('load').remove();
  requestAnimationFrame(loop);
}).catch((e) => { $('load').textContent = 'Грешка при зареждане: ' + e.message; console.error(e); });


// ---------------- hands: a real fist around what she holds, and a bow drawn with both hands ----------------
// Item space for everything held: the handle runs along +Y (the head or blade up, out of the thumb side of the fist),
// the edge or the bow's back points along +Z (where the knuckles point), +X is the flat side. GRIP_Q turns that into hand space.
const HANDS = (() => {
  const GRIP_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, 1, 0)));
  const POSE = {   // curl in radians for knuckle 1, 2, 3 of the fingers, then of the thumb
    fist: [1.3, 1.5, 0.95, 0.35, 0.55, 0.7],
    pinch: [0.35, 1.2, 0.8, 0.5, 0.7, 0.5],   // three fingers hooked on the string
  };
  const H = {}, A = {}, saved = [];
  let yawOff = 0, ready = false;
  const X = new V3(1, 0, 0), UP = new V3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new V3(), v2 = new V3(), v3 = new V3(), sc = new V3();
  function init(root) {
    for (const s of ['r', 'l']) {
      const hand = root.getObjectByName('hand_' + s); if (!hand) continue;
      const th = root.getObjectByName('thumb_01_' + s), palm = th && th.position.x < 0 ? -1 : 1;   // the thumb sits on the palm side
      const f = [];
      for (const n of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const i of [1, 2, 3]) {
        const b = root.getObjectByName(`${n}_0${i}_${s}`); if (!b) continue;
        const rest = b.quaternion.clone();
        // which way round X closes this finger toward the palm: test the tip of the first knuckle
        let sg = 1;
        if (n !== 'thumb') { const t = new V3(0, 1, 0).applyQuaternion(q1.setFromAxisAngle(X, 0.5)).applyQuaternion(root.getObjectByName(`${n}_01_${s}`).quaternion); sg = Math.sign(t.x) === palm ? 1 : -1; }
        else sg = palm < 0 ? 1 : -1;
        f.push({ b, rest, i, th: n === 'thumb', sg, base: new THREE.Quaternion() });
      }
      H[s] = { hand, f, w: 0, pose: 'fist' };
      A[s] = { up: root.getObjectByName('upperarm_' + s), lo: root.getObjectByName('lowerarm_' + s), hand };
    }
    A.spine = root.getObjectByName('spine_03'); A.neck = root.getObjectByName('neck_01'); A.head = root.getObjectByName('Head');
    ready = !!(A.r?.up && A.l?.up && A.spine);
  }
  function mount(obj, side) { return mountOn(H[side]?.hand, obj, side); }
  function mountOn(h, obj, side) {   // put an item (built in item space) in the fist of that hand
    if (!h) return false;
    h.add(obj); const sg = side === 'r' ? -1 : 1;
    obj.position.set(0.033 * sg, 0.11, -0.004); obj.quaternion.copy(GRIP_Q);
    h.getWorldScale(sc); obj.scale.setScalar(1 / (sc.x || 1)); return true;
  }
  // ---- world-space helpers for bones ----
  const wpos = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
  const wquat = (o, q) => { o.matrixWorld.decompose(v3, q, sc); return q; };
  function keep(b) { if (!b.userData.hk) { b.userData.hk = { q: new THREE.Quaternion() }; } if (!saved.includes(b)) { b.userData.hk.q.copy(b.quaternion); saved.push(b); } }
  function setWorldQuat(b, qw) { keep(b); b.parent.matrixWorld.decompose(v3, q2, sc); b.quaternion.copy(q2.invert().multiply(qw)); b.updateMatrixWorld(true); }
  function aimBone(b, child, target) {   // turn bone b so that child lies on the line toward target
    const o = wpos(b, new V3()), c = wpos(child, new V3()).sub(o).normalize(), t = target.clone().sub(o).normalize();
    q1.setFromUnitVectors(c, t); setWorldQuat(b, q1.multiply(wquat(b, new THREE.Quaternion())));
  }
  function ik(arm, target, pole) {   // two bones: shoulder, elbow, wrist onto target, the elbow bending toward pole
    const S = wpos(arm.up, new V3()), E = wpos(arm.lo, new V3()), W = wpos(arm.hand, new V3());
    const a = S.distanceTo(E), b = E.distanceTo(W), T = target.clone(); let d = T.distanceTo(S);
    const mx = (a + b) * 0.998, mn = Math.abs(a - b) + 0.01; if (d > mx || d < mn) { d = clamp(d, mn, mx); T.sub(S).setLength(d).add(S); }
    const dir = T.clone().sub(S).normalize(), ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const pl = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (pl.lengthSq() < 1e-6) pl.set(0, -1, 0); pl.normalize();
    const E2 = S.clone().addScaledVector(dir, a * ca).addScaledVector(pl, a * sa);
    aimBone(arm.up, arm.lo, E2); aimBone(arm.lo, arm.hand, T);
  }
  function handFrame(fwd, up, side) {   // a world rotation for the hand: fingers along fwd, the index side up
    const y = fwd.clone().normalize(), z = up.clone().addScaledVector(y, -up.dot(y)).normalize(), x = new V3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }
  const smooth = (a, b, t) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  // ---- the bow ----
  const B = { on: false, w: 0, draw: 0, aim: new V3(0, 0, 1), arrow: null, nockW: new V3(), loosed: false };
  function bowState() {   // what the current shot is doing, from P.act
    const a = P.act; if (!a || !a.bow) return null;
    const t = a.t, rel = a.dur * a.at;
    return { w: smooth(0, 0.14, t) * (1 - smooth(a.dur - 0.16, a.dur, t)), draw: t < rel ? smooth(0.1, rel - 0.04, t) : 0, after: t >= rel };
  }
  function restore() { for (const b of saved) b.quaternion.copy(b.userData.hk.q); saved.length = 0; for (const s in H) for (const f of H[s].f) if (f.dirty) { f.b.quaternion.copy(f.base); f.dirty = false; } }
  function apply(dt, want, held) {   // after the mixer and scene.updateMatrixWorld()
    if (!ready) return;
    // fingers: a fist around a handle, a hook on the string
    for (const s of ['r', 'l']) {
      const h = H[s], wp = want[s]; h.w += ((wp ? 1 : 0) - h.w) * Math.min(1, 14 * dt); if (wp) h.pose = wp;
      if (h.w < 0.01) continue;
      const P6 = POSE[h.pose];
      for (const f of h.f) { f.base.copy(f.b.quaternion); f.dirty = true; const ang = (f.th ? P6[2 + f.i] : P6[f.i - 1]) * f.sg; q1.setFromAxisAngle(X, ang); q2.copy(f.rest).multiply(q1); f.b.quaternion.slerp(q2, h.w); }
    }
    // the archer's stance: left side to the target, bow arm out, the string to the cheek
    const bs = bowState();
    yawOff += ((bs ? -0.85 * bs.w : 0) - yawOff) * Math.min(1, 14 * dt);
    B.w = bs ? bs.w : 0; B.draw = bs ? bs.draw : 0;
    if (bs && bs.w > 0.01) {
      const w = bs.w, D = B.aim.clone().normalize();
      const turn = (rad, b) => { q1.setFromAxisAngle(UP, rad); setWorldQuat(b, q1.multiply(wquat(b, new THREE.Quaternion()))); };
      turn(0.35 * w, A.spine); turn(0.5 * w, A.neck);   // chest and head come back round to look along the arrow
      const right = new V3().crossVectors(D, UP).normalize();   // her right, looking along the shot
      const shL = wpos(A.l.up, new V3()), headP = wpos(A.head, new V3());
      const lw = wpos(A.l.hand, new V3()), rw = wpos(A.r.hand, new V3());
      const lT = shL.clone().addScaledVector(D, 0.5).addScaledVector(UP, 0.02);
      const anchor = headP.clone().addScaledVector(UP, -0.06).addScaledVector(right, 0.07).addScaledVector(D, 0.02);   // under the right cheek
      const atString = lT.clone().addScaledVector(D, -0.2).addScaledVector(right, 0.03);
      const rT = atString.clone().lerp(anchor, B.draw).addScaledVector(D, -0.09).addScaledVector(right, 0.02);
      ik(A.l, lw.lerp(lT, w), right.clone().negate().addScaledVector(UP, -0.6));
      ik(A.r, rw.lerp(rT, w), D.clone().negate().addScaledVector(UP, 0.15).addScaledVector(right, 0.4));
      q1.copy(wquat(A.l.hand, new THREE.Quaternion())); setWorldQuat(A.l.hand, q1.slerp(handFrame(D, UP), w));
      q1.copy(wquat(A.r.hand, new THREE.Quaternion())); setWorldQuat(A.r.hand, q1.slerp(handFrame(D.clone().addScaledVector(right, -0.25), UP), w));
    }
    // the string and the arrow follow the right hand
    if (held && held.userData.bow) {
      const st = held.userData.string, bow = held, pos = st.geometry.attributes.position;
      bow.updateMatrixWorld(true);
      if (B.draw > 0.01 && A.r) {
        A.r.hand.localToWorld(B.nockW.set(0, 0.105, 0));   // between the hooked fingers
        const loc = bow.worldToLocal(B.nockW.clone()), rest = new V3(0, 0.02, -0.15);
        loc.lerp(rest, 1 - B.draw); pos.setXYZ(1, loc.x, loc.y, loc.z);
      } else pos.setXYZ(1, 0, 0.02, -0.15);
      pos.needsUpdate = true;
      const ar = held.userData.arrow, showA = bs && bs.w > 0.3 && !bs.after;
      ar.visible = !!showA;
      if (showA) {   // tail on the string, the shaft resting on the bow by the fist
        const tail = new V3().fromBufferAttribute(pos, 1), restP = new V3(0, 0.03, 0.02), dir = restP.clone().sub(tail).normalize();
        ar.position.copy(tail); ar.quaternion.setFromUnitVectors(new V3(0, 0, 1), dir);
      }
    }
  }
  function makeBow(m) {   // a recurve: limbs curl back toward the archer, a leather grip, a string and an arrow on it
    const g = new THREE.Group(), wood = m(0x9a6a3a), dark = m(0x5a3a22);
    const curve = new THREE.CatmullRomCurve3([new V3(0, -0.62, -0.11), new V3(0, -0.5, -0.15), new V3(0, -0.25, -0.06), new V3(0, 0, 0), new V3(0, 0.25, -0.06), new V3(0, 0.5, -0.15), new V3(0, 0.62, -0.11)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.017, 6, false), wood));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 8), dark); g.add(grip);
    const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.62, -0.11, 0, 0.02, -0.15, 0, -0.62, -0.11]), 3));
    const str = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0xf4ecd8 })); str.frustumCulled = false; g.add(str);
    const ar = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 5).rotateX(Math.PI / 2).translate(0, 0, 0.36), m(0xd9b98a));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 5).rotateX(Math.PI / 2).translate(0, 0, 0.75), m(0x8a8f9a));
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.035, 0.09).translate(0, 0, 0.06), m(0xe8e2f4)); ar.add(shaft, tip, fl); ar.visible = false; g.add(ar);
    g.userData = { bow: true, string: str, arrow: ar };
    return g;
  }
  return { init, mount, mountOn, apply, restore, makeBow, B, get yawOff() { return yawOff; }, GRIP_Q, wpos };
})();

// ---------------- adventure: hearts, weapons, shadows to fight, side missions, places, map ----------------
const ADV = (() => {
  const S = { hp: 5, max: 5, owned: [], eq: null, kills: 0, big: 0, fireKills: 0, visited: [], done: [], seenZone: false, mode: 'discover', seenSt: [], seenPet: [], hint: { q: -1, lvl: 0, at: 0 }, met: false, woke: -1, home: null };   // mode: 'discover' (a new world) or 'guided' (a world begun before v19)
  const WEAP = {
    sword: { name: 'Дървен меч', icon: '🗡️', cost: { wood: 4 }, dmg: 1, range: 2.5, col: 0xfff3c4, desc: 'удар отблизо' },
    spear: { name: 'Копие', icon: '🔱', cost: { wood: 4, stone: 2 }, dmg: 1.3, range: 3.4, col: 0xfff3c4, desc: 'дълъг удар напред, държи сенките настрани' },
    hammer: { name: 'Боен чук', icon: '🔨', cost: { wood: 3, stone: 5 }, dmg: 1.8, range: 2.6, col: 0xf0d8a8, desc: 'бавен и тежък, третият удар зашеметява' },
    bow: { name: 'Лък', icon: '🏹', cost: { wood: 5, flowers: 2 }, dmg: 1.2, range: 24, col: 0xffe08a, desc: 'стреля надалеч' },
    staff: { name: 'Жезъл на светулките', icon: '🪄', cost: { wood: 3, glass: 1, shard: 3 }, dmg: 0.9, range: 20, col: 0xb6f0ff, desc: 'магиите стават по-силни, пуска светулка' },
    crystal: { name: 'Кристален меч', icon: '⚔️', cost: { stone: 3, glass: 1, shard: 5 }, dmg: 2.6, range: 2.9, col: 0xc59bff, desc: 'най-силният удар' },
    dagger: { name: 'Кинжали', icon: '🔪', cost: { wood: 2, stone: 4 }, dmg: 0.7, range: 2.2, col: 0xe8eef6, desc: 'два бързи кинжала: удряш често и отскачаш' },   // v24
  };
  const FIST = { name: 'Юмруци', icon: '👊', dmg: 0.8, range: 2.0, col: 0xffe6c4 };
  const PLACES = [
    { k: 'village', name: 'Селото', x: 2, z: 2, r: 30 },   // v24: the bigger village
    { k: 'lake', name: 'Езерото', x: LAKE.x, z: LAKE.z, r: 60 },
    { k: 'peak', name: 'Връх Снежанка', x: 40, z: -470, r: 14 },
    { k: 'beach', name: 'Южният плаж', x: 0, z: 500, r: 30 },
    { k: 'shadow', name: 'Сенчестите хълмове', x: SHADOWZ.x, z: SHADOWZ.z, r: SHADOWZ.r },
    { k: 'ruins', name: 'Руините на вятъра', x: RUINS.c.x, z: RUINS.c.z, r: 20 },
    { k: 'windmill', name: 'Вятърната могила', x: 240, z: 170, r: 20 },
    { k: 'forest', name: 'Боровата гора', x: -330, z: -260, r: 60 },
    { k: 'meadow', name: 'Цветните ливади', x: -300, z: 150, r: 60 },
    { k: 'cliffs', name: 'Източните скали', x: 540, z: 60, r: 20 },
  ];
  const owned = (k) => S.owned.includes(k);
  const MISSIONS = [
    { k: 'arm', title: 'Първото оръжие', get text() { return GUIDED() ? 'Изкови си оръжие при ковача Мирко (на изток от площада).' : 'Изкови си оръжие при ковача Мирко. Работилницата му е някъде в селото.'; }, need: () => S.owned.length >= 1, prog: () => `${Math.min(S.owned.length, 1)}/1`, reward: { seeds: 2, wood: 3 } },
    { k: 'map', title: 'Картографка', text: 'Посети 4 места от картата.', need: () => S.visited.length >= 4, prog: () => `${Math.min(S.visited.length, 4)}/4`, reward: { glass: 1 }, where: () => GUIDED() && PLACES.find((p) => !S.visited.includes(p.k)) },
    { k: 'zone', title: 'Сенчестите хълмове', get text() { return GUIDED() ? 'Иди до Сенчестите хълмове на запад. Там сенките не спят дори денем.' : 'Казват, че има хълмове, където сенките не спят дори денем. Намери ги.'; }, need: () => S.visited.includes('shadow'), prog: () => S.visited.includes('shadow') ? '1/1' : '0/1', reward: { shard: 2 }, where: () => GUIDED() && PLACES[4] },
    { k: 'hunt', title: 'Лов на сенки', text: 'Победи 5 сенки. Нощем излизат и извън хълмовете.', need: () => S.kills >= 5, prog: () => `${Math.min(S.kills, 5)}/5`, reward: { shard: 2, berries: 4 } },
    { k: 'fire', title: 'Огън срещу мрака', text: 'Победи 3 сенки с огнена магия.', need: () => S.fireKills >= 3, prog: () => `${Math.min(S.fireKills, 3)}/3`, reward: { glass: 2 } },
    { k: 'crystal', title: 'Кристален меч', text: 'Събери сенчести кристали 🔮 и изкови Кристален меч.', need: () => owned('crystal'), prog: () => owned('crystal') ? '1/1' : `🔮 ${inv.shard || 0}/5`, reward: { clay: 3 } },
    { k: 'pet', title: 'Пухкав приятел', text: 'Опитоми някое от пухкавите същества: приближи се бавно, нахрани го и стой мирно. Виж 🐾.', need: () => Object.entries(S.pets || {}).some(([k, p]) => (p.kind || k) !== 'deer'), prog: () => Object.entries(S.pets || {}).some(([k, p]) => (p.kind || k) !== 'deer') ? '1/1' : '0/1', reward: { seeds: 3 } },
    { k: 'ride', title: 'Облачна езда', text: 'Опитоми облачен елен и го язди 300 м.', need: () => (S.rode || 0) >= 300, prog: () => `${Math.min(300, Math.round(S.rode || 0))}/300 м`, reward: { glass: 2, shard: 2 } },
    { k: 'big', title: 'Голямата сянка', text: 'В Сенчестите хълмове живее Голяма сянка. Победи я.', need: () => S.big >= 1, prog: () => `${Math.min(S.big, 1)}/1`, reward: { shard: 4, pumpkin: 2 }, where: () => GUIDED() && S.visited.includes('shadow') && PLACES[4] },
  ];
  const isDone = (m) => S.done.includes(m.k);
  const inZone = (x, z, pad = 0) => Math.hypot(x - SHADOWZ.x, z - SHADOWZ.z) < SHADOWZ.r + pad;

  // ---- hearts ----
  let invul = 0, calm = 0;
  function renderHearts() { const h = $('hearts'); if (h) h.innerHTML = Array.from({ length: S.max }, (_, i) => `<i class="${i < S.hp ? '' : 'e'}">${i < S.hp ? '❤️' : '🤍'}</i>`).join(''); }
  function hurt(n, from) {
    if (invul > 0 || P.state === 'load') return;
    if (wardBlocks(from)) { invul = 0.4; return; }   // inside a dome of light nothing reaches her
    n = SK.absorb(n, from); n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);   // v23: a block, stone skin or a shield take part of the blow
    if (n <= 0) { invul = 0.6; shockRing(P.pos, 0xfff3c4, 1.4, 0.3); return; }
    if (!P.ride && !P.swim && !P.act && !PK.on()) startAct('Hit_Chest', 0.35, { speed: 1 });
    S.hp = Math.max(0, S.hp - n); invul = 1.1; calm = 0; renderHearts();
    const d = new V3(P.pos.x - from.x, 0, P.pos.z - from.z).normalize(); P.vel.x = d.x * 7; P.vel.z = d.z * 7; P.vel.y = 4; P.air = true;
    shake(0.35); flash(P.pos, 0x8a5cff, 14); SFX.play('hurt'); burst(P.pos.clone().add(new V3(0, 1, 0)), 0xff6b8a, 10, { up: 1, speed: 3, life: 0.5, add: true });
    $('hurt').classList.remove('on'); void $('hurt').offsetWidth; $('hurt').classList.add('on');
    if (S.hp <= 0) faint();
  }
  function faint() {
    PK.stop();
    const h = S.home, cot = h && pieces.find((q) => q.type === 'cot' && Math.hypot(q.x - h[0], q.z - h[1]) < 2.5);
    if (cot) { toast('Събуди се в леглото си', 'почини си и опитай пак'); P.pos.set(cot.x, groundAt(cot.x, cot.z, (cot.base ?? terrainH(cot.x, cot.z)) + 1.2) + 0.05, cot.z); }
    else { toast('Баба Роза те намери', 'и те доведе да си починеш в селото'); P.pos.set(npc.pos.x + 1.5, terrainH(npc.pos.x + 1.5, npc.pos.z + 3) + 1.5, npc.pos.z + 3); }
    P.vel.set(0, 0, 0);
    S.hp = S.max; renderHearts(); for (const e of foes) if (!e.dummy) e.hp = 0, e.gone = true; save();
  }

  // ---- weapon in her hand ----
  let held = null, heldK = null;
  function makeHeld(k) {
    const g = new THREE.Group();
    const m = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, emissive: e ? c : 0x000000, emissiveIntensity: e });
    if (k.startsWith('T:')) {   // the axe or pick she takes out for one job: held low on the handle, the head up out of the fist
      const ax = k.includes('axe'), stone = k.endsWith('0'), hm = m(stone ? 0xa9adba : 0x6a6c78);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.66, 7), m(0x8a5a32)); h.position.y = 0.2; g.add(h);
      if (ax) {   // the blade looks where her knuckles look: the way she swings
        const sh = new THREE.Shape(); sh.moveTo(0, -0.05); sh.lineTo(0.12, -0.09); sh.quadraticCurveTo(0.16, 0, 0.12, 0.09); sh.lineTo(0, 0.05); sh.lineTo(-0.04, 0.035); sh.lineTo(-0.04, -0.035); sh.closePath();
        const bl = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateY(-Math.PI / 2), hm); bl.position.y = 0.46; g.add(bl);
      } else {   // the pick: a curved head with a point to the front and one behind
        const c = new THREE.CatmullRomCurve3([new V3(0, -0.06, -0.21), new V3(0, 0.02, -0.1), new V3(0, 0.04, 0), new V3(0, 0.02, 0.1), new V3(0, -0.06, 0.21)]);
        const hd = new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.022, 6, false), hm); hd.position.y = 0.48; g.add(hd);
      }
    } else if (k === 'sword' || k === 'crystal') {   // the edge along the knuckles, the flat to the sides
      const bm = m(k === 'crystal' ? 0xb98cff : 0xd9a86a, k === 'crystal' ? 0.55 : 0);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.72, 0.065), bm); bl.position.y = 0.47; g.add(bl);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.13, 4).scale(0.45, 1, 1).rotateY(Math.PI / 4), bm); tip.position.y = 0.895; g.add(tip);
      const gd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.22), m(0x7a5230)); gd.position.y = 0.095; g.add(gd);
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.2, 7), m(0x5a3a22)); hd.position.y = 0; g.add(hd);
      const pm = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), m(0x7a5230)); pm.position.y = -0.11; g.add(pm);
    } else if (k === 'spear') {   // v23: a long shaft held a third of the way down, a leaf blade and a red tassel
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.7, 7), m(0x8a5a32)); sh.position.y = 0.35; g.add(sh);
      const bl = new THREE.Mesh(new THREE.OctahedronGeometry(0.1).scale(0.45, 1.9, 0.16), m(0xd9dee6)); bl.position.y = 1.36; g.add(bl);
      const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.07, 7), m(0x6a6c78)); cl.position.y = 1.18; g.add(cl);
      const ts = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 7), m(0xd94a3a)); ts.position.y = 1.08; ts.rotation.x = Math.PI; g.add(ts);
    } else if (k === 'hammer') {   // v23: a short handle and a heavy stone head bound with iron
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.8, 7), m(0x8a5a32)); h.position.y = 0.22; g.add(h);
      const hd = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.36), m(0x9aa1ad)); hd.position.y = 0.64; g.add(hd);
      for (const z of [-0.12, 0.12]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.185, 0.035), m(0x5a5f6b)); b.position.set(0, 0.64, z); g.add(b); }
    } else if (k === 'dagger') {   // v24: two short blades, one in each fist; the left one rides along as the twin
      const one = () => { const d = new THREE.Group(), bm = m(0xd9dee6);
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.26, 0.05), bm); bl.position.y = 0.22; d.add(bl);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.08, 4).scale(0.45, 1, 1).rotateY(Math.PI / 4), bm); tip.position.y = 0.39; d.add(tip);
        const gd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.13), m(0x6a6c78)); gd.position.y = 0.085; d.add(gd);
        const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.16, 7), m(0x5a3a22)); d.add(hd);
        const pm = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), m(0x6a6c78)); pm.position.y = -0.09; d.add(pm);
        d.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return d; };
      g.add(one()); g.userData.twin = one();
    } else if (k === 'bow') {
      return HANDS.makeBow(m);
    } else {   // the staff: held a third of the way up
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1.3, 7), m(0x8a5a32)); st.position.y = 0.2; g.add(st);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), m(0x9ff0ff, 0.9)); gem.position.y = 0.92; g.add(gem);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9ff0ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(0.5); gl.position.y = 0.92; g.add(gl);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function updateHeld() {
    if (!handBone) return;
    const want = P.act?.tool ? 'T:' + P.act.tool : S.eq;   // a job with a tool shows the tool; the moment it ends her own weapon is back and the hotbar never moved
    if (heldK !== want && held?.userData.twin) held.userData.twin.parent?.remove(held.userData.twin);   // v24: the left dagger goes with the right
    if (heldK !== want) { if (held) held.parent?.remove(held); held = want ? makeHeld(want) : null; heldK = want; if (held) HANDS.mount(held, want === 'bow' ? 'l' : 'r'); }
    if (held?.userData.twin && !held.userData.twin.parent) HANDS.mount(held.userData.twin, 'l');
    if (held) held.visible = !P.swim;
    if (held?.userData.twin) held.userData.twin.visible = held.visible;
    document.body.classList.toggle('armed', !!S.eq);
  }
  function handsWant() {   // which hand closes, and how
    const a = P.act, punch = a && /Punch|Melee_Hook/.test(a.name), k = heldK;
    return { r: a?.bow ? 'pinch' : punch || (k && k !== 'bow') ? 'fist' : null, l: punch || k === 'bow' || k === 'dagger' ? 'fist' : null };
  }

  // ---- shadows ----
  const foes = [];
  const foeMat = new THREE.MeshToonMaterial({ color: 0x3b2a63, gradientMap: grad, emissive: 0x24104a, emissiveIntensity: 0.5 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff1a6 });
  const bodyGeo = new THREE.SphereGeometry(0.5, 16, 12), eyeGeo = new THREE.SphereGeometry(0.1, 10, 8);
  function spawnFoe(x, z, big = false) {
    const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo, foeMat.clone()); body.castShadow = true; body.position.y = 0.42; body.scale.set(1, 0.82, 1);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(s * 0.17, 0.55, 0.4); e.scale.set(1, 1.5, 0.6); g.add(e); }
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7a3cff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); aura.scale.setScalar(2.2); aura.position.y = 0.4;
    g.add(body, aura); const sc = big ? 2.3 : 0.8 + rnd() * 0.35; g.scale.setScalar(0.01); scene.add(g);
    const e = { g, body, aura, x, z, y: terrainH(x, z), vy: 0, hp: big ? 9 : 3, max: big ? 9 : 3, big, sc, born: 0, t: rnd() * 6, hit: 0, stun: 0, slow: 0, root: 0, blind: 0, sleep: 0, frozen: 0, kb: new V3(), cd: 0, wander: rnd() * 6.28, gone: false };
    foes.push(e); burst(new V3(x, e.y + 0.6, z), 0x7a3cff, 12, { up: 1.4, speed: 2, life: 0.8, add: true }); SFX.play('foeSpawn', e); return e;
  }
  function damage(e, n, from, kind, src) {
    if (e.hp <= 0 && !e.dummy) return;
    if (src) n *= SYS.dmgMul(src);
    if (kind !== 'dot') n = SK.onDeal(e, n, src);   // v24: aged shadows break easier; the first blow out of hiding lands hard
    if (e.sleep > 0) { e.sleep = 0; if (e.big) n *= 2; }   // a hit wakes it; a sleeping giant takes it twice as hard
    if (e.frozen > 0 && n > 0.05) { e.frozen = 0; n *= 1.5; burst(new V3(e.x, e.y + 0.6 * e.sc, e.z), [0xffffff, 0x8ff5ea], 8, { up: 2, speed: 4, life: 0.5, size: 0.7 }); }   // frozen things are brittle
    if (e.dummy) {   // training targets: they wobble and flash, never break, never hit back
      e.hit = 0.2; e.wob = 1; e.mat.emissive.setHex(0xffffff); e.mat.emissiveIntensity = 0.7;
      burst(new V3(e.x, e.y + e.hy, e.z), e.dummy === 'crystal' ? [0xb18cff, 0xffffff] : e.dummy === 'target' ? [0xffffff, 0xe94b4b] : [0xf2d27a, 0xc99a3a], 8, { up: 1.5, speed: 3, life: 0.5, add: e.dummy === 'crystal' });
      SFX.play(e.dummy === 'crystal' ? 'discover' : 'chop', new V3(e.x, e.y, e.z));
      SYS.onHit(src || kind, n, e); return;
    }
    if (kind === 'dot') { e.hp -= n; e.hit = Math.max(e.hit, 0.06); if (e.hp <= 0) kill(e, kind); return; }   // v23: fire, poison, bleeding: a quiet nibble, no push
    e.hp -= n; e.hit = 0.18; e.body.material.emissive.setHex(0xffffff); e.body.material.emissiveIntensity = 1.2;
    const d = new V3(e.x - from.x, 0, e.z - from.z); if (d.lengthSq() < 1e-4) d.set(rnd() - 0.5, 0, rnd() - 0.5); d.normalize(); e.kb.copy(d).multiplyScalar(e.big ? 4 : kind === 'skill' ? 3.5 : 9); e.vy = e.big ? 2 : kind === 'skill' ? 2.5 : 5;
    burst(new V3(e.x, e.y + 0.6 * e.sc, e.z), 0xb38cff, 8, { up: 1, speed: 3, life: 0.45, add: true });
    SFX.play('mine', new V3(e.x, e.y, e.z));
    if (src) SYS.onHit(src, n, e);
    if (e.hp <= 0) kill(e, kind);
  }
  function addDummy(kind, x, z, g, mesh, hy) {
    const y = terrainH(x, z); g.position.set(x, y, z);
    const mat = Array.isArray(mesh.material) ? mesh.material[1] : mesh.material;
    const e = { dummy: kind, g, body: mesh, mat, x, z, y, hy, sc: hy / 0.45, hp: 99, max: 99, big: false, t: rnd() * 6, hit: 0, wob: 0, stun: 0, slow: 0, root: 0, blind: 0, sleep: 0, frozen: 0, kb: new V3(), cd: 0, vy: 0, gone: false, baseE: 0, baseEI: 0 };
    foes.push(e); addNode({ type: 'deco', x, z, y, r: 0.35, solid: true }); return e;
  }
  function tickDummy(e, dt) {
    e.t += dt; e.stun = e.slow = e.root = e.blind = e.sleep = e.frozen = 0; e.kb.set(0, 0, 0);
    if (e.hit > 0) { e.hit -= dt; if (e.hit <= 0) { e.mat.emissive.setHex(e.baseE); e.mat.emissiveIntensity = e.baseEI; } }
    e.wob = Math.max(0, e.wob - dt * 2.5); e.g.rotation.x = Math.sin(e.t * 22) * 0.14 * e.wob;
    if (e.dummy === 'crystal') { e.body.rotation.y += dt * 1.2; e.body.position.y = 1.7 + Math.sin(e.t * 2) * 0.12; }
  }
  function kill(e, kind) {
    e.gone = true; if (hitStop <= 0) hitstop(e.big ? 0.12 : 0.06); S.kills++; SYS.gain(e.big ? 30 : 6); if (e.big) S.big++; if (kind === 'fire') S.fireKills++;
    const p = new V3(e.x, e.y + 0.6 * e.sc, e.z);
    burst(p, 0x7a3cff, e.big ? 40 : 18, { up: 2, speed: 5, life: 0.9, add: true }); burst(p, 0xfff1a6, 6, { up: 2, speed: 3, life: 0.7, add: true });
    shockRing(new V3(e.x, e.y, e.z), 0xa77bff, e.big ? 5 : 2.4, 0.5); SFX.play('crumble', p); if (e.big) { shake(0.4); flash(p, 0xa77bff, 20); }
    const n = e.big ? 4 : 1; give('shard', n); toast(`+${n} 🔮`, e.big ? 'Голямата сянка изчезна!' : kind === 'peace' ? 'сянката си тръгна с мир' : 'сенчест кристал'); checkMissions(); save();
  }
  let spawnT = 0;
  function updateFoes(dt) {
    const px = P.pos.x, pz = P.pos.z, nearZone = inZone(px, pz, 22), night = W.night > 0.5, villageR = Math.hypot(px, pz);
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = 2.2;
      const alive = foes.filter((e) => !e.gone && !e.dummy).length, want = nearZone ? 5 : night && villageR > 22 && !TOWN.safe(px, pz) ? 3 : 0;
      if (alive < want) for (let tries = 0; tries < 8; tries++) {
        const a = rnd() * 6.283, r = 15 + rnd() * 10, x = nearZone ? SHADOWZ.x + Math.cos(a) * rnd() * SHADOWZ.r : px + Math.cos(a) * r, z = nearZone ? SHADOWZ.z + Math.sin(a) * rnd() * SHADOWZ.r : pz + Math.sin(a) * r;
        if (Math.hypot(x - px, z - pz) < 10 || Math.hypot(x, z) < 26 || TOWN.safe(x, z) || terrainH(x, z) < 0.6) continue;
        const big = nearZone && !foes.some((f) => f.big && !f.gone) && S.big < 1 + Math.floor(S.kills / 12) && rnd() < 0.35;
        spawnFoe(x, z, big); break;
      }
    }
    for (let k = foes.length - 1; k >= 0; k--) {
      const e = foes[k];
      if (e.dummy) { tickDummy(e, dt); continue; }
      const dP = Math.hypot(px - e.x, pz - e.z);
      if (!e.gone && (e.tut ? dP > 40 : dP > 60 || (!night && !inZone(e.x, e.z, 8) && dP > 6))) { e.gone = true; burst(new V3(e.x, e.y + 0.5, e.z), 0x7a3cff, 8, { up: 1, life: 0.6, add: true }); }
      if (e.gone) { e.g.scale.multiplyScalar(Math.pow(0.002, dt)); if (e.g.scale.x < 0.03) { scene.remove(e.g); e.body.material.dispose(); e.aura.material.dispose(); foes.splice(k, 1); } else e.g.position.y += dt * 1.5; continue; }
      e.born = Math.min(1, e.born + dt * 2); e.t += dt; e.cd -= dt; e.stun -= dt; e.slow -= dt; e.root -= dt; e.blind -= dt; e.frozen -= dt; if (e.slow <= 0) e.slowK = 0;
      if (e.sleep > 0) {   // asleep: it does nothing, and a small one left in peace simply drifts away
        e.sleep -= dt; if (rnd() < dt * 1.6) burst(new V3(e.x, e.y + 1.1 * e.sc, e.z), 0xd9c8ff, 1, { up: 0.7, speed: 0.2, life: 1.1, g: -0.3, add: true, size: 0.8 });
        if (e.sleep <= 0 && !e.big) { discover('peace'); kill(e, 'peace'); continue; }
      }
      if (e.hit > 0) { e.hit -= dt; if (e.hit <= 0) { e.body.material.emissive.setHex(0x24104a); e.body.material.emissiveIntensity = 0.5; } }
      let vx = 0, vz = 0; const sp = (e.big ? 2.2 : 3.1) * (e.slow > 0 ? (e.slowK || 0.4) : 1);
      const chase = dP < (e.big ? 20 : 14) && (e.tut || Math.hypot(px, pz) > 20) && P.state !== 'load' && !(e.blind > 0);   // the tutorial shadow is the only one that may follow her into the village
      if (chase && !e.chased && e.t - (e.noticeT ?? -9) > 6) { SFX.play('foeNotice', e); e.noticeT = e.t; } e.chased = chase;
      if (e.stun <= 0 && e.root <= 0 && !(e.sleep > 0)) {
        if (chase) { vx = (px - e.x) / dP * sp; vz = (pz - e.z) / dP * sp; }
        else { e.wander += (rnd() - 0.5) * dt * 2; vx = Math.cos(e.wander) * sp * 0.35; vz = Math.sin(e.wander) * sp * 0.35; }
      }
      { const o = SK.foeAI(e, dt, dP, sp); if (o) { vx = o[0]; vz = o[1]; } }   // v24: fear, calm, her veil and a golem's taunt steer it
      e.kb.multiplyScalar(Math.pow(0.02, dt));
      let nx = e.x + (vx + e.kb.x) * dt, nz = e.z + (vz + e.kb.z) * dt;
      if (terrainH(nx, nz) < 0.4 || (!e.tut && Math.hypot(nx, nz) < 20)) { nx = e.x; nz = e.z; e.wander += Math.PI; }
      e.x = nx; e.z = nz;
      const gy = terrainH(e.x, e.z), hop = e.stun > 0 || e.root > 0 || e.sleep > 0 ? 0 : Math.abs(Math.sin(e.t * (e.big ? 4 : 6.5))) * (chase ? 0.45 : 0.2);
      e.vy -= 18 * dt; e.y = Math.max(gy, e.y + e.vy * dt); if (e.y <= gy) e.vy = 0;
      e.g.position.set(e.x, e.y + hop * e.sc, e.z); e.g.scale.setScalar(e.sc * e.born * (1 + (e.hit > 0 ? 0.15 : 0)));
      e.body.scale.set(1 + hop * 0.25, 0.82 - hop * 0.3, 1 + hop * 0.25);
      if (dP > 0.01) e.g.rotation.y = Math.atan2(px - e.x, pz - e.z);
      e.aura.material.opacity = 0.35 + Math.sin(e.t * 3) * 0.15 + (e.root > 0 ? 0 : 0);
      e.body.material.color.setHex(e.frozen > 0 ? 0x9fe8ff : e.sleep > 0 ? 0x2a2350 : 0x3b2a63); if (e.sleep > 0) e.body.scale.set(1.12, 0.62, 1.12);
      if (e.blind > 0 && rnd() < dt * 5) burst(new V3(e.x, e.y + 0.9 * e.sc, e.z), 0xfff2b8, 1, { up: 0.4, speed: 1.5, life: 0.4, g: 0, add: true, size: 0.6 });
      if (e.root > 0 && rnd() < dt * 6) burst(new V3(e.x, e.y + 0.2, e.z), 0x7ee06a, 1, { up: 1, life: 0.6 });
      if (e.slow > 0 && rnd() < dt * 6) burst(new V3(e.x, e.y + 0.6, e.z), 0x4cc9ff, 1, { up: 0.5, life: 0.5, add: true });
      if (rnd() < dt * 3) burst(new V3(e.x + (rnd() - 0.5) * 0.6 * e.sc, e.y + 0.8 * e.sc, e.z + (rnd() - 0.5) * 0.6 * e.sc), 0x6a3cff, 1, { up: 0.6, life: 0.9, g: -0.5, add: true, size: 0.6 });
      const reach = 0.55 * e.sc + 0.45;
      if (dP < reach && Math.abs(P.pos.y - e.y) < 1.6 && e.cd <= 0 && e.stun <= 0 && !(e.sleep > 0) && !(e.blind > 0)) { e.cd = e.tut ? 2.6 : 1.2; hurt(e.big ? 2 : 1, e); }
    }
  }

  // ---- attacks ----
  const shots = [];
  const wrongDummy = (e) => { const k = e.dummy && typeof SYS !== 'undefined' ? SYS.drillKind() : null; return !!k && e.dummy !== k; };
  function nearestFoe(maxD, cone = 1.2) {
    let best = null, bd = maxD;
    for (const e of foes) { if (e.gone || wrongDummy(e)) continue; const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); if (d > bd) continue; const a = Math.abs(angDiff(Math.atan2(e.x - P.pos.x, e.z - P.pos.z), P.yaw)); if (d > 3 && a > cone) continue; best = e; bd = d; }
    return best;
  }
  function slash(col, big) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, big ? 2.6 : 2.2, 26, 1, -1.1, 2.2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.userData.temp = true; m.rotation.x = -Math.PI / 2; const holder = new THREE.Group(); holder.add(m); holder.position.copy(P.pos).add(new V3(0, 1.0, 0)); holder.rotation.y = P.yaw - Math.PI / 2; holder.position.addScaledVector(fwdOf(P.yaw), 0.25); holder.userData.temp = true;   // the arc sweeps in front of her
    addFx(holder, 0.28, (o, u) => { m.material.opacity = 0.85 * (1 - u); m.rotation.z = -0.8 + u * 1.6; o.scale.setScalar(0.8 + u * 0.4); });
  }
  // the shadow (or training target) she means: near the pointer, else in front of her, else close by
  function aimFoe(maxD, nearP, strict) {   // strict: she is aiming by hand, so only a shadow close to her aim point pulls the throw
    let best = null, bs = 1e9;
    for (const e of foes) {
      if (e.gone || wrongDummy(e)) continue;
      const dx = e.x - P.pos.x, dz = e.z - P.pos.z, d = Math.hypot(dx, dz); if (d > maxD) continue;
      const a = Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)); let s;
      if (nearP) { const q = Math.hypot(e.x - nearP.x, e.z - nearP.z); if (q > 3.2) continue; s = q * 3 + d * 0.2; }
      else { if (d > 10 && a > 1.0) continue; s = d + a * 4; }
      if (s < bs) { bs = s; best = e; }
    }
    if (!best && nearP && TOUCH && !strict) return aimFoe(maxD, null);
    return best;
  }
  const foeAim = (e) => new V3(e.x, e.y + (e.dummy ? e.hy : 0.45 * e.sc), e.z);
  let combo = 0, lastAtk = -9, buffered = 0;
  function attack() {
    if (BM.on || P.swim) return;
    if (P.act || P.cd > 0) { if (!P.act || P.act.atk) buffered = 0.7; return; }
    buffered = 0;
    const k = S.eq || 'fist', w = k === 'fist' ? FIST : WEAP[k], ranged = k === 'bow' || k === 'staff', gm = k === 'fist' ? 1 : CRAFT.gearMul(k);
    const pov = CAM.mode === 'first' && ptr.ok, pf = pov && ptr.foe && !ptr.foe.gone && Math.hypot(ptr.foe.x - P.pos.x, ptr.foe.z - P.pos.z) < (ranged ? w.range : 5.5) ? ptr.foe : null;
    const tgt = pf || (ranged ? aimFoe(w.range, pov ? ptr.p : null) || (pov ? null : nearestFoe(w.range)) : nearestFoe(P.ride ? 4 : 5.5, pov ? 0.6 : 1.6));
    const face = tgt ? Math.atan2(tgt.x - P.pos.x, tgt.z - P.pos.z) : P.yaw;
    if (typeof PETS !== 'undefined') PETS.scare(P.pos, 6);
    const now = clock; combo = now - lastAtk < 1.1 ? (combo + 1) % 3 : 0; lastAtk = now;
    if (!ranged) {
      const fist = k === 'fist', fin = combo === 2;
      const spear = k === 'spear', ham = k === 'hammer';
      const [an, dur, at, sp] = fist ? (combo === 1 ? ['Punch_Cross', 0.62, 0.42, 1.6] : fin ? ['Melee_Hook', 0.55, 0.36, 1.8] : ['Punch_Jab', 0.5, 0.42, 1.7])
        : spear ? (fin ? ['Sword_Attack', 0.8, 0.42, 1.7] : combo === 1 ? ['Punch_Cross', 0.5, 0.42, 1.5] : ['Punch_Jab', 0.45, 0.42, 1.5])
        : ham ? (fin ? ['Sword_Attack', 1.0, 0.5, 1.3] : combo === 1 ? ['Sword_Regular_B', 0.62, 0.55, 0.85] : ['Sword_Regular_A', 0.58, 0.55, 0.8])
        : k === 'dagger' ? (fin ? ['Sword_Regular_A', 0.4, 0.45, 1.3] : combo === 1 ? ['Punch_Cross', 0.34, 0.4, 2.4] : ['Punch_Jab', 0.3, 0.4, 2.5])   // v24: quick jabs left and right, a slash to end
        : fin ? ['Sword_Attack', 0.85, 0.42, 1.8] : combo === 1 ? ['Sword_Regular_B', 0.5, 0.5, 1.05] : ['Sword_Regular_A', 0.45, 0.5, 1.0];
      const reachB = P.ride ? 1.2 : 0;
      startAct(an, dur, { at, speed: sp, face, atk: true, mob: true, lock: tgt, hit: () => {
        if (tgt && !tgt.gone && !P.ride && !P.act?.layer) {   // step in: a short dash so the blow lands
          const dx = tgt.x - P.pos.x, dz = tgt.z - P.pos.z, d = Math.hypot(dx, dz), want = w.range * 0.75 + 0.3 * tgt.sc;
          if (d > want) { const m = Math.min(d - want, 2.4); P.pos.x += dx / d * m; P.pos.z += dz / d * m; P.pos.y = Math.max(P.pos.y, groundAt(P.pos.x, P.pos.z, P.pos.y + 0.5)); burst(P.pos.clone().add(new V3(0, 0.6, 0)), 0xffffff, 6, { up: 0.3, speed: 2, life: 0.3, add: true }); }
          P.yaw = Math.atan2(tgt.x - P.pos.x, tgt.z - P.pos.z);
        }
        if (spear && !fin) SK.thrust(w.col, w.range + 0.4); else slash(w.col, k === 'crystal' || (fin && !fist)); SFX.play('throw');
        const f = fwdOf(P.yaw); let n = 0; const cone = fist ? 0.2 : spear && !fin ? 0.75 : -0.2, src = fist ? 'fist' : k === 'crystal' ? 'sword' : k;
        if (ham && fin) { shockRing(P.pos.clone().addScaledVector(f, 1.2), 0xc99a62, 2.6, 0.5); burst(P.pos.clone().addScaledVector(f, 1.3).add(new V3(0, 0.2, 0)), [0xb08a5a, 0x7a6248], 10, { up: 3, speed: 2, life: 0.6, size: 1, g: 14 }); SFX.play('mine'); }
        for (const e of foes) { if (e.gone || wrongDummy(e)) continue; const dx = e.x - P.pos.x, dz = e.z - P.pos.z, d = Math.hypot(dx, dz); if (d < w.range + reachB + 0.4 * e.sc && (e === tgt || (dx * f.x + dz * f.z) / (d || 1) > cone)) { damage(e, w.dmg * gm * FOOD.dmgMul() * (fin ? 1.5 : 1), P.pos, 'melee', src); if (ham && fin && !e.dummy) { e.stun = Math.max(e.stun, e.big ? 0.6 : 1.3); } n++; } }
        if (n) { shake(fin || ham ? 0.2 : 0.12); flash(P.pos.clone().addScaledVector(f, 1.5), w.col, 8); hitstop(fin ? 0.09 : ham ? 0.08 : 0.05); }   // a tiny freeze on every blow, a longer one on the last of the combo
        if (k === 'crystal') burst(P.pos.clone().add(new V3(0, 1, 0)).addScaledVector(f, 1.4), 0xc59bff, 10, { up: 0.6, speed: 3, life: 0.4, add: true });
      } });
    } else if (k === 'bow') {   // left arm out, the right hand draws the string to her cheek, the arrow leaves the bow
      const aim = () => tgt && !tgt.gone ? foeAim(tgt) : CAM.mode === 'first' && ptr.ok ? ptr.p.clone() : P.pos.clone().add(new V3(0, 1.35, 0)).addScaledVector(fwdOf(P.yaw), 20).setY(P.pos.y + 1.1);
      startAct('Idle_Loop', 0.78, { at: 0.55, face, atk: true, bow: true, aim, mob: true, lock: tgt, hit: () => {
        const bow = held; let from;
        if (bow && bow.userData.bow) { bow.updateMatrixWorld(true); from = bow.localToWorld(new V3(0, 0.03, 0.1)); } else from = P.pos.clone().add(new V3(0, 1.35, 0)).addScaledVector(fwdOf(P.yaw), 0.5);
        const to = aim(), v = to.clone().sub(from).normalize().multiplyScalar(30);
        if (tgt) v.y += 6 * (to.distanceTo(from) / 30) / 2;   // lift for the arrow's drop
        const m = new THREE.Group(), mm = (c) => new THREE.MeshBasicMaterial({ color: c });
        m.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 5).rotateX(Math.PI / 2), mm(0xd9b98a)), new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 5).rotateX(Math.PI / 2).translate(0, 0, 0.39), mm(0x8a8f9a)), new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.04, 0.1).translate(0, 0, -0.3), mm(0xe8e2f4)));
        m.userData.temp = true; m.position.copy(from); m.lookAt(from.clone().add(v)); scene.add(m); shots.push({ m, v, t: 0, tgt, dmg: w.dmg * gm, bow: true, src: k });
        SFX.play('throw');
      } });
    } else {
      startAct('Spell_Simple_Shoot', 0.6, { at: 0.45, speed: 0.9, face, atk: true, mob: true, lock: tgt, hit: () => {
        const from = P.pos.clone().add(new V3(0, 1.35, 0)).addScaledVector(fwdOf(P.yaw), 0.5), to = tgt ? foeAim(tgt) : CAM.mode === 'first' && ptr.ok ? ptr.p.clone() : from.clone().addScaledVector(fwdOf(P.yaw), 20).setY(from.y - 1);
        const v = to.clone().sub(from).normalize().multiplyScalar(16);
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb6f0ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(0.8);
        m.position.copy(from); scene.add(m); shots.push({ m, v, t: 0, tgt, dmg: w.dmg * gm, bow: false, src: k });
        SFX.play('charge');
      } });
    }
    P.cd = 0.15;
  }
  function updateShots(dt) {
    for (let k = shots.length - 1; k >= 0; k--) {
      const s = shots[k]; s.t += dt;
      if (s.tgt && !s.tgt.gone) { const want = foeAim(s.tgt).sub(s.m.position).normalize().multiplyScalar(s.bow ? 30 : 16); s.v.lerp(want, Math.min(1, (s.bow ? 3 : 5) * dt)); }   // arrows curve gently onto the target too
      else if (s.bow) s.v.y -= 6 * dt;
      const prev = s.m.position.clone();
      s.m.position.addScaledVector(s.v, dt); if (s.bow) s.m.lookAt(s.m.position.clone().add(s.v));
      if (!s.bow && rnd() < 0.6) burst(s.m.position, 0xb6f0ff, 1, { up: 0, speed: 0.4, life: 0.35, g: 0, add: true, size: 0.6 });
      let hit = null; for (const e of foes) { if (e.gone || wrongDummy(e)) continue; const c = new V3(e.x, e.y + 0.45 * e.sc, e.z), seg = s.m.position.clone().sub(prev), L2 = seg.lengthSq() || 1e-6, tt = clamp(c.clone().sub(prev).dot(seg) / L2, 0, 1); if (prev.clone().addScaledVector(seg, tt).distanceTo(c) < 0.55 * e.sc + 0.3) { hit = e; break; } }   // swept test: no tunnelling at low fps
      const gy = terrainH(s.m.position.x, s.m.position.z);
      if (hit || s.t > 2.5 || s.m.position.y < gy) {
        if (hit) damage(hit, s.dmg, s.m.position, 'shot', s.src); else burst(s.m.position, 0xffe9b0, 4, { up: 0.6, life: 0.4 });
        scene.remove(s.m); s.m.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); shots.splice(k, 1);
      }
    }
  }
  // spells hurt shadows: fire burns, water slows, growth roots, earth stuns, wind throws,
  // lightning jolts and jumps on, light blinds, space pulls together, ice freezes, shadow puts to sleep, time slows almost to a stop
  const POW = { fire: 2.2, lightning: 1.6, light: 1.5, space: 1.4, ice: 0.8, time: 0.5, shadow: 0 };
  function spellHit(runes, p, power) {
    const has = (r) => runes.includes(r), combo = runes.length > 1, fresh = runes.some((r) => RUNES[r].far);
    if (typeof PETS !== 'undefined' && !runes.every((r) => r === 'shadow' || r === 'time' || r === 'light')) PETS.scare(p, 9);
    const R = (combo ? 4.2 : 3.4) * power + (has('space') ? 1.6 : 0), staff = S.eq === 'staff' ? 1.8 : 1, hit = [];
    const mul = Math.max(...runes.map((r) => POW[r] ?? 1)) * (combo && fresh ? 1.15 : 1);
    for (const e of foes) {
      if (e.gone) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d > R + 0.4 * e.sc) continue;
      const wet = e.slow > 0, half = e.big ? 0.5 : 1;   // the big one shakes things off twice as fast
      if (has('water')) e.slow = 4; if (has('growth')) e.root = 3; if (has('earth')) e.stun = 2;
      if (has('wind')) { e.kb.set(e.x - p.x, 0, e.z - p.z).normalize().multiplyScalar(14); e.vy = 8; }
      if (has('time')) { e.slow = Math.max(e.slow, 5); e.slowK = 0.25; }
      if (has('lightning')) e.stun = Math.max(e.stun, wet ? 1.4 : 0.8);   // wet things carry the shock
      if (has('light')) e.blind = 3 * half;
      if (mul > 0 || e.dummy) damage(e, Math.max(mul, 0.01) * (has('lightning') && wet ? 1.5 : 1) * power * staff, p, has('fire') ? 'fire' : 'spell', 'magic');
      if (e.gone) continue;
      if (has('wind')) { e.kb.set(e.x - p.x, 0, e.z - p.z).normalize().multiplyScalar(14); e.vy = 8; }
      if (has('ice')) { e.stun = Math.max(e.stun, 2.5 * half); e.frozen = e.stun; e.slow = Math.max(e.slow, e.stun + 3); }
      if (has('shadow') && !e.dummy) e.sleep = Math.max(e.sleep || 0, 4 * half);
      if (has('space')) { e.kb.set(p.x - e.x, 0, p.z - e.z).multiplyScalar(e.big ? 2 : 3.9); e.vy = 3; e.stun = Math.max(e.stun, 1.1); }
      hit.push(e);
    }
    if (has('lightning')) {   // the bolt jumps to up to three more shadows, weaker each time
      let prev = hit[0] ? foeAim(hit[0]) : new V3(p.x, groundY(p.x, p.z) + 0.6, p.z); const seen = new Set(hit), D = [1.1, 0.8, 0.55];
      for (let j = 0; j < 3; j++) {
        let best = null, bd = 6.5; for (const e of foes) { if (e.gone || seen.has(e)) continue; const d = Math.hypot(e.x - prev.x, e.z - prev.z); if (d < bd) { bd = d; best = e; } }
        if (!best) break; seen.add(best); const q = foeAim(best); bolt(prev, q, 0xffe53b, 0.24, 0.12, { fork: 0, delay: 0.06 * (j + 1) }); best.stun = Math.max(best.stun, 0.6); damage(best, D[j] * power * staff, prev, 'spell', 'magic'); prev = q;
      }
    }
  }
  function blast(p, R, dmg, o = {}) {   // a plain round hit for the spells that strike later or more than once
    const staff = S.eq === 'staff' ? 1.8 : 1; let n = 0;
    for (const e of [...foes]) {
      if (e.gone) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d > R + 0.4 * e.sc) continue; n++;
      if (o.swallow && !e.big && !e.dummy) { burst(new V3(e.x, e.y + 0.5, e.z), [0xa070ff, 0x7b7dff], 8, { up: -1, speed: 2, life: 0.5, add: true }); kill(e, 'spell'); continue; }
      if (dmg > 0 || e.dummy) damage(e, Math.max(dmg, 0.01) * staff, p, o.kind || 'spell', 'magic'); if (e.gone) continue;
      const half = e.big ? 0.5 : 1;
      if (o.stun) e.stun = Math.max(e.stun, o.stun * half); if (o.root) e.root = Math.max(e.root, o.root * half); if (o.slow) e.slow = Math.max(e.slow, o.slow); if (o.blind) e.blind = o.blind * half;
      if (o.pull) e.kb.set(p.x - e.x, 0, p.z - e.z).multiplyScalar(e.big ? 2 : 3.9);
    }
    return n;
  }
  const spellPower = () => (S.eq === 'staff' ? 1.3 : 1);

  // ---- missions and places ----
  function checkMissions() {
    for (const m of MISSIONS) if (!isDone(m) && m.need()) {
      S.done.push(m.k); Object.entries(m.reward).forEach(([k, n]) => give(k, n));
      setTimeout(() => { toast('Мисията е изпълнена!', `${m.title} · ${costText(m.reward)}`); SFX.play('quest'); }, 300);
    }
    if (missionsOpen) renderMissions();
  }
  let placeT = 0;
  function checkPlaces(dt) {
    placeT -= dt; if (placeT > 0) return; placeT = 0.5;
    for (const n of stones) if (!S.seenSt.includes(n.rune) && Math.hypot(P.pos.x - n.x, P.pos.z - n.z) < 45) S.seenSt.push(n.rune);   // the map marks a stone once she has been near it
    if (typeof PETS !== 'undefined') for (const [k, c] of Object.entries(PETS.C)) if (!S.seenPet.includes(k) && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 30) S.seenPet.push(k);
    for (const pl of PLACES) if (!S.visited.includes(pl.k) && Math.hypot(P.pos.x - pl.x, P.pos.z - pl.z) < pl.r) { S.visited.push(pl.k); toast('Ново място', pl.name); SFX.play('discover'); checkMissions(); save(); }
    const z = inZone(P.pos.x, P.pos.z); document.body.classList.toggle('inzone', z);
  }
  let missionsOpen = false;
  function renderMissions() {
    const q = QUESTS[qi];
    const main = q ? `<li class="main"><b>Баба Роза: ${q.title}</b><span>${q.started ? q.prog?.() || '' : 'говори с нея'}</span></li>` : '';
    $('mlist').innerHTML = main + MISSIONS.map((m) => `<li class="${isDone(m) ? 'done' : ''}"><b>${isDone(m) ? '✅' : '◻️'} ${m.title}</b><small>${m.text}</small><span>${isDone(m) ? 'готово' : m.prog()} · награда ${costText(m.reward)}</span></li>`).join('');
  }
  function openMissions(on) { missionsOpen = on; $('missions').classList.toggle('on', on); if (on) { closeOthers('missions'); renderMissions(); SFX.play('ui'); } }

  // ---- weapons panel ----
  function renderArms() {
    $('alist').innerHTML = Object.entries(WEAP).map(([k, w]) => {
      const o = owned(k), eq = S.eq === k;
      const at = k === 'bow' || k === 'staff' ? 'дърводелеца Тошо' : 'ковача Мирко';   // spear and hammer: Мирко too
      return `<li class="${eq ? 'eq' : ''}"><span class="ic">${ic('w_' + k, 30)}</span><div><b>${w.name}</b><small>${w.desc}</small></div>${o ? `<button class="btn ${eq ? 'alt' : ''}" data-eq="${k}">${eq ? 'Прибери' : 'Вземи'}</button>` : `<small class="where">${KNOWN.has('w_' + k) ? `прави се при ${at}<br>${costHTML(w.cost)}` : `${ic('lock', 14)} научи рецептата при ${at}`}</small>`}</li>`;
    }).join('');
    $('alist').insertAdjacentHTML('beforeend', SK.armsHTML()); SK.bindArms($('alist'));   // v23: the skills of every weapon and element she has
    $('alist').querySelectorAll('[data-eq]').forEach((b) => b.onclick = () => { S.eq = S.eq === b.dataset.eq ? null : b.dataset.eq; SFX.play('pick'); renderArms(); save(); });
    $('alist').querySelectorAll('[data-mk]').forEach((b) => b.onclick = () => { const k = b.dataset.mk, w = WEAP[k]; if (!has(w.cost)) { SFX.play('no'); return; } pay(w.cost); S.owned.push(k); S.eq = k; SFX.play('learn'); toast(`${w.icon} ${w.name}`, TOUCH ? 'натисни Удар' : 'ляв бутон: удар'); magicCircle(P.pos, w.col, 2, 1.2); checkMissions(); renderArms(); save(); });
  }
  function openArms(on) { $('arms').classList.toggle('on', on); if (on) { closeOthers('arms'); renderArms(); SFX.play('ui'); } }

  // ---- map ----
  const MAPW = WORLD, MAPN = 512, base = document.createElement('canvas'); base.width = base.height = MAPN;
  {
    const x = base.getContext('2d'), img = x.createImageData(MAPN, MAPN), c = new THREE.Color();
    const sea = new THREE.Color(0x3fb4d0), deep = new THREE.Color(0x2a8fb4), sand = new THREE.Color(0xf0d9a0), g1 = new THREE.Color(0x8fd56a), g2 = new THREE.Color(0x4f9e4c), rock = new THREE.Color(0xa7a3b0), snow = new THREE.Color(0xe9eef2), shadow = new THREE.Color(0x5b4a86);
    for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) {
      const wx = (i / MAPN - 0.5) * MAPW, wz = (j / MAPN - 0.5) * MAPW, h = terrainH(wx, wz);
      if (h < WATER) c.copy(sea).lerp(deep, clamp(-h / 5, 0, 1));
      else if (h < 0.9) c.copy(sand);
      else { biomeColor(c, wx, wz, h, slopeAt(wx, wz), true); c.lerp(rock, sstep(55, 95, h) * 0.6); if (h > 118) c.lerp(snow, 0.7); }
      if (h >= WATER) { const sh = terrainH(wx - 3, wz - 3) - h; c.multiplyScalar(clamp(1 + sh * 0.05, 0.7, 1.25)); }
      if (h >= WATER && inZone(wx, wz, 2)) c.lerp(shadow, 0.5);
      const o = (i + j * MAPN) * 4; img.data[o] = c.r * 255; img.data[o + 1] = c.g * 255; img.data[o + 2] = c.b * 255; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    roadMap(x, MAPN);   // v24: bridges and the pier over the water
  }
  const stones = []; for (const a of cells.values()) for (const n of a) if (n.type === 'runestone') stones.push(n);
  const w2m = (x, z, s) => [(x / MAPW + 0.5) * s, (z / MAPW + 0.5) * s];
  function drawMarks(cx, s, zoom = 1, ox = 0, oy = 0) {   // ox, oy: map pixel at the canvas centre when zoomed
    const T = (x, z) => { const [a, b] = w2m(x, z, s * zoom); return [a - ox * zoom + (zoom > 1 ? s / 2 : 0), b - oy * zoom + (zoom > 1 ? s / 2 : 0)]; };
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const dot = (x, z, col, r) => { const [a, b] = T(x, z); cx.fillStyle = col; cx.beginPath(); cx.arc(a, b, r, 0, 7); cx.fill(); cx.strokeStyle = 'rgba(0,0,0,.45)'; cx.lineWidth = 1.5; cx.stroke(); };
    const icon = (x, z, ch, sz) => { const [a, b] = T(x, z); cx.font = `${sz}px sans-serif`; cx.fillText(ch, a, b); };
    // houses
    for (const p of pieces) if (p.type === 'roof') { const [a, b] = T(p.x ?? p.i * CELL, p.z ?? p.j * CELL); cx.fillStyle = p.mine ? '#ff9a5c' : '#d9643a'; const q = CELL / MAPW * s * zoom; cx.fillRect(a - q / 2, b - q / 2, q, q); }
    TOWN.drawMap(cx, T, CELL / MAPW * s * zoom);   // v24: her plot
    for (const n of stones) { if (learned.has(n.rune)) dot(n.x, n.z, '#' + new THREE.Color(RUNES[n.rune].col).getHexString(), 4 * Math.min(zoom, 2)); else if (GUIDED() || S.seenSt.includes(n.rune)) icon(n.x, n.z, '❔', 9 * Math.min(zoom, 1.6)); }
    for (const t of treasures) if (t.found) icon(t.x, t.z, '💰', 9 * Math.min(zoom, 1.6));
    icon(npc.pos.x, npc.pos.z, '👵', 11 * Math.min(zoom, 1.4));
    if (typeof PETS !== 'undefined') for (const [k, c] of Object.entries(PETS.C)) { if ((PETS.riding() && c === PETS.mountC()) || c.gone) continue; if (!S.pets?.[k] && !GUIDED() && !S.seenPet.includes(k)) continue; icon(c.x, c.z, S.pets?.[k] ? c.K.icon : '🐾', 10 * Math.min(zoom, 1.4)); }
    const m = MISSIONS.find((q) => !isDone(q) && q.where?.()); if (m) { const pl = m.where(); const [a, b] = T(pl.x, pl.z); const pulse = 1 + Math.sin(performance.now() / 250) * 0.25; cx.strokeStyle = '#ffd54a'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(a, b, 7 * pulse * Math.min(zoom, 1.5), 0, 7); cx.stroke(); }
    if (zoom >= 1.5) for (const e of foes) if (!e.gone && !e.dummy) dot(e.x, e.z, '#7a3cff', e.big ? 4.5 : 2.6);
    // her arrow
    const [a, b] = T(P.pos.x, P.pos.z); cx.save(); cx.translate(a, b); cx.rotate(-P.yaw + Math.PI); cx.fillStyle = '#ff5f95'; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, -8); cx.lineTo(6, 6); cx.lineTo(0, 3); cx.lineTo(-6, 6); cx.closePath(); cx.fill(); cx.stroke(); cx.restore();
  }
  let mapOpen = false;
  function openMap(on) {
    mapOpen = on; $('mapp').classList.toggle('on', on);
    if (on) { closeOthers('mapp'); SFX.play('ui'); $('places').innerHTML = PLACES.map((p) => `<span class="${S.visited.includes(p.k) ? 'v' : ''}">${S.visited.includes(p.k) ? '📍' : '❔'} ${S.visited.includes(p.k) ? p.name : '???'}</span>`).join(''); }
  }
  function drawBig() {
    const c = $('mapc'), cx = c.getContext('2d'), s = c.width;
    cx.clearRect(0, 0, s, s); cx.imageSmoothingEnabled = true; cx.drawImage(base, 0, 0, s, s);
    cx.font = 'bold 12px Nunito, sans-serif'; cx.textAlign = 'center';
    for (const pl of PLACES) { if (!S.visited.includes(pl.k) && !(pl.k === 'shadow' && GUIDED())) continue; const [a, b] = w2m(pl.x, pl.z, s); cx.fillStyle = 'rgba(20,24,44,.7)'; const tw = cx.measureText(pl.name).width + 10; cx.fillRect(a - tw / 2, b + 9, tw, 16); cx.fillStyle = pl.k === 'shadow' ? '#d7b8ff' : '#fff'; cx.fillText(pl.name, a, b + 18); }
    drawMarks(cx, s);
    if (typeof GUIDE !== 'undefined' && GUIDE.pin) { const [a, b] = w2m(GUIDE.pin.x, GUIDE.pin.z, s); cx.font = '22px sans-serif'; cx.fillText('📍', a, b); }
  }
  let miniT = 0;
  function drawMini() {
    const c = $('minic'), cx = c.getContext('2d'), s = c.width, zoom = 14;
    const [mx, my] = w2m(P.pos.x, P.pos.z, s);
    cx.clearRect(0, 0, s, s); cx.save(); cx.beginPath(); cx.arc(s / 2, s / 2, s / 2 - 1, 0, 7); cx.clip();
    cx.drawImage(base, s / 2 - mx * zoom, s / 2 - my * zoom, s * zoom, s * zoom);
    drawMarks(cx, s, zoom, mx, my); cx.restore();
    cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(s / 2, s / 2, s / 2 - 1, 0, 7); cx.stroke();
    cx.fillStyle = '#fff'; cx.font = 'bold 10px sans-serif'; cx.fillText('С', s / 2, 8);
  }
  function placeSide() { const t = $('title').getBoundingClientRect(); $('side').style.top = (t.bottom + 6) + 'px'; }

  // ---- shadow-hill motes ----
  const motes = [];
  for (let k = 0; k < 40; k++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8a5cff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); const a = rnd() * 6.28, r = rnd() * SHADOWZ.r; m.position.set(SHADOWZ.x + Math.cos(a) * r, 0, SHADOWZ.z + Math.sin(a) * r); m.userData.ph = rnd() * 6; m.scale.setScalar(0.35 + rnd() * 0.3); scene.add(m); motes.push(m); }

  function update(dt) {
    if (invul > 0) invul -= dt;
    calm += dt; if (calm > CRAFT.regen() * FOOD.regenMul() && S.hp < S.max) { S.hp++; calm = CRAFT.regen() * 2 / 3; renderHearts(); }
    if (buffered > 0) { buffered -= dt; if (!P.act && P.cd <= 0) attack(); }
    if (tapped.has('KeyM')) openMap(!mapOpen);
    if (tapped.has('KeyJ')) openMissions(!missionsOpen);
    if (tapped.has('KeyI')) openArms(!$('arms').classList.contains('on'));
    if (tapped.has('Escape')) { openMap(false); openMissions(false); openArms(false); }
    updateHeld(); updateFoes(dt); updateShots(dt); checkPlaces(dt);
    for (const m of motes) { m.userData.ph += dt; m.position.y = terrainH(m.position.x, m.position.z) + 0.8 + Math.sin(m.userData.ph * 0.7) * 0.6 + 0.6; m.position.x += Math.sin(m.userData.ph * 0.4) * dt * 0.4; }
    miniT -= dt; if (miniT <= 0) { miniT = 0.12; drawMini(); placeSide(); }
    if (mapOpen) drawBig();
  }
  // ui wiring
  $('bmap').onclick = () => openMap(!mapOpen); $('minic').onclick = () => openMap(true);
  $('bmis').onclick = () => openMissions(!missionsOpen); $('barm').onclick = () => openArms(!$('arms').classList.contains('on'));
  $('mapc').addEventListener('click', (e) => {   // tap the map: the fireflies will lead you there
    const c = $('mapc'), r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width - 0.5) * MAPW, z = ((e.clientY - r.top) / r.height - 0.5) * MAPW;
    if (GUIDE.pin && Math.hypot(GUIDE.pin.x - x, GUIDE.pin.z - z) < 6) { GUIDE.pin = null; toast('📍 Целта е махната'); drawBig(); return; }
    const pl = PLACES.find((q) => Math.hypot(q.x - x, q.z - z) < Math.max(8, q.r * 0.6));
    GUIDE.pin = { x, z, name: pl ? pl.name : 'Отбелязаното място' }; toast('📍 Светулките ще те водят', 'докосни пак, за да махнеш целта'); SFX.play('ui'); drawBig();
  });
  $('mapclose').onclick = () => openMap(false); $('misclose').onclick = () => openMissions(false); $('armclose').onclick = () => openArms(false);
  addEventListener('resize', placeSide);
  renderHearts();
  return {
    S, WEAP, renderArms: () => renderArms(), damage, update, spellHit, blast, aimFoe, foeAim, nearestFoe, wrongDummy, addDummy, spellPower, hurt, spawnFoe, foes, attack, checkMissions, openMap, openMissions, openArms, renderHearts,
    PLACES, state: () => S, held: () => held, handsWant,
    load: (s) => { if (!s) return; Object.assign(S, s); S.hp = clamp(S.hp, 1, S.max); renderHearts(); },
  };
})();


// ---------------- pets and mounts ----------------
// Soft fluffy creatures. What makes them feel alive (ideas from game-dev talks, all built here from scratch):
// fur clumps that lean with acceleration, rim light through the fur, "whisker" feelers that steer around trees,
// looking down before a drop and leaping if it is safe, popping in behind you only when the camera can't see,
// and a mount that keeps trotting along a path on its own.
const PETS = (() => {
  // species: each wild animal is one of these, in one of three colourings (the third is rare)
  const KINDS = {
    fox: { what: 'светулкова лисица', icon: '🦊', food: { berries: 3 }, mount: false, len: 0.62, h: 0.42, speed: 7.5, follow: 2.6, scale: 1.25, shy: 1.0, night: true,
      names: ['Искрица', 'Пламъчко', 'Лунка', 'Жарчо', 'Мъгла', 'Звездичка'], gift: ['fluff', 1],
      hint: 'Лисиците живеят край езерото и в горите. Тичането ги плаши: приближи се бавно и спри.', perk: 'хапе сенките и надушва съкровища',
      vars: [[0xf08a4c, 0xf6dfbd, 0xffe27a, 'огнена'], [0xb9c3d6, 0xf4f6ff, 0x9fe6ff, 'сребърна'], [0x6a58b0, 0xd9ccff, 0xb18cff, 'нощна']] },
    moss: { what: 'мъхесто топче', icon: '🌿', food: { flowers: 2 }, mount: false, len: 0.5, h: 0.45, speed: 6.5, follow: 2.2, scale: 1.15, shy: 0.6,
      names: ['Мъхчо', 'Детелинка', 'Кокиче', 'Пъпчо', 'Росица', 'Боровинка'], gift: ['fiber', 3],
      hint: 'Мъхестите топчета са любопитни. Стой мирно и ще дойдат сами да те подушат.', perk: 'полива лехите ти и те лекува; откъдето мине, никнат цветя',
      vars: [[0x86c86a, 0x5c9d55, 0xffa6c8, 'зелено'], [0xf2a8c8, 0xd07aa5, 0xfff1a6, 'цъфнало'], [0xe8c35a, 0xc0952f, 0xffffff, 'златно']] },
    deer: { what: 'облачен елен', icon: '🦌', food: { pumpkin: 1, berries: 3 }, mount: true, len: 2.1, h: 1.5, speed: 6, follow: 5, saddle: 1.86, scale: 1.45, shy: 1.4,
      names: ['Облачко', 'Пухчо', 'Зорница', 'Снежко', 'Мечтан'], gift: ['fluff', 3],
      hint: 'Облачните елени пасат на големите поляни. Много са плашливи: никакво тичане наблизо.', perk: 'носи те по пътищата и до знака на картата; усеща сенките',
      vars: [[0xf1ecff, 0xd9ccff, 0, 'облачен'], [0xd9c4ff, 0xb89cff, 0, 'люляков'], [0xffe6b8, 0xffc27a, 0, 'зорен']] },
  };
  // where the wild ones live: id, species, home, colouring
  const SPAWN = [['fox', 'fox', 60, -40, 0], ['fox2', 'fox', -90, 60, 1], ['fox3', 'fox', 150, 20, 2], ['moss', 'moss', -260, -180, 0], ['moss2', 'moss', -320, -300, 1], ['moss3', 'moss', -200, -240, 2], ['deer', 'deer', -220, 200, 0], ['deer2', 'deer', 180, 200, 1]];
  const S = ADV.S; S.pets = S.pets || {}; S.pet = S.pet ?? null; S.trust = S.trust || {};
  const rimU = { uRim: { value: new THREE.Color(0xfff2d6) }, uRimK: { value: 0.55 } };
  function furMat(color) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: grad });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = rimU.uRim; sh.uniforms.uRimK = rimU.uRimK;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;')
        .replace('#include <dithering_fragment>', 'float fr = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.2);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.15 + uRim * 0.35, 0.25) + uRim * fr * uRimK;\n#include <dithering_fragment>');
    };
    return m;
  }
  const blk = new THREE.MeshBasicMaterial({ color: 0x1b1626 }), wht = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tuftGeo = new THREE.SphereGeometry(0.5, 8, 6); tuftGeo.scale(1, 1.5, 0.75); tuftGeo.translate(0, 0.45, 0);
  function ball(r, mat, x, y, z, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; }
  function eyes(parent, x, y, z, r) { for (const s of [-1, 1]) { const e = ball(r, blk, s * x, y, z); e.castShadow = false; const hl = ball(r * 0.35, wht, s * x + r * 0.3, y + r * 0.35, z + r * 0.7); hl.castShadow = false; parent.add(e, hl); } }
  // fur clumps over an ellipsoid; they belong to a group that leans with acceleration
  function fluff(group, cx, cy, cz, rx, ry, rz, n, mat, size, back = 0.5) {
    const im = new THREE.InstancedMesh(tuftGeo, mat, n), d = new THREE.Object3D(), up = new V3(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u), nx = s * Math.cos(a), ny = u, nz = s * Math.sin(a);
      if (ny < -0.55) { k--; continue; }
      const nrm = new V3(nx, ny, nz).add(new V3(0, 0.15, -back)).normalize();
      d.position.set(cx + nx * rx * 0.92, cy + ny * ry * 0.92, cz + nz * rz * 0.92);
      d.quaternion.setFromUnitVectors(up, nrm); d.scale.setScalar(size * (0.7 + rnd() * 0.6)); d.updateMatrix(); im.setMatrixAt(k, d.matrix);
    }
    im.castShadow = true; group.add(im); return im;
  }
  function leg(parent, x, z, len, r, mat) { const pv = new THREE.Group(); pv.position.set(x, 0, z); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat); m.position.y = -len / 2; m.castShadow = true; pv.add(m); parent.add(pv); return pv; }

  function build(kind, v = 0) {
    const VC = KINDS[kind].vars[v];
    const root = new THREE.Group(), body = new THREE.Group(), fur = new THREE.Group(); root.add(body); body.add(fur);
    const c = { kind, root, body, fur, legs: [], ears: [], tail: null, head: null, glow: null };
    if (kind === 'fox') {
      const cream = furMat(VC[1]), ora = furMat(VC[0]);
      body.position.y = 0.34; c.baseY = 0.34;
      body.add(ball(0.26, ora, 0, 0.02, 0, 1, 0.85, 1.45), ball(0.2, cream, 0, -0.06, 0.12, 1, 0.8, 1.2));
      const head = new THREE.Group(); head.position.set(0, 0.2, 0.36); body.add(head); c.head = head;
      head.add(ball(0.19, ora, 0, 0, 0, 1.05, 0.95, 1), ball(0.13, cream, 0, -0.05, 0.1, 1.1, 0.8, 1));
      const sn = ball(0.06, cream, 0, -0.04, 0.24, 1, 0.8, 1.4); head.add(sn); head.add(ball(0.028, blk, 0, -0.02, 0.32));
      eyes(head, 0.085, 0.04, 0.16, 0.035);
      for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.11, 0.13, -0.02); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 8), ora); cone.position.y = 0.11; cone.castShadow = true; const inner = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.15, 6), cream); inner.position.set(0, 0.09, 0.025); e.add(cone, inner); e.rotation.z = -s * 0.25; head.add(e); c.ears.push(e); }
      const tail = new THREE.Group(); tail.position.set(0, 0.05, -0.36); body.add(tail); c.tail = tail;
      tail.add(ball(0.12, ora, 0, 0.06, -0.12, 1, 1, 1.4), ball(0.15, ora, 0, 0.14, -0.3, 1, 1, 1.3), ball(0.11, cream, 0, 0.22, -0.46, 1, 1, 1.2));
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: VC[2], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.position.set(0, 0.24, -0.5); g.scale.setScalar(0.7); tail.add(g); c.glow = g;
      fluff(fur, 0, 0.04, 0, 0.26, 0.22, 0.38, 46, ora, 0.09); fluff(fur, 0, 0.2, 0.36, 0.17, 0.16, 0.15, 16, ora, 0.07, 0.2);
      for (const [x, z] of [[-0.12, 0.2], [0.12, 0.2], [-0.12, -0.2], [0.12, -0.2]]) c.legs.push(leg(body, x, z, 0.2, 0.045, cream));
      c.legLen = 0.32;
    } else if (kind === 'moss') {
      const moss = furMat(VC[0]), dark = furMat(VC[1]), pink = furMat(VC[2]);
      body.position.y = 0.38; c.baseY = 0.38;
      body.add(ball(0.38, moss, 0, 0, 0, 1.05, 0.95, 1.05));
      eyes(body, 0.13, 0.08, 0.33, 0.06);
      body.add(ball(0.05, pink, -0.21, -0.02, 0.3, 1, 0.6, 0.5), ball(0.05, pink, 0.21, -0.02, 0.3, 1, 0.6, 0.5));
      for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.2, 0.3, 0); const leaf = ball(0.12, dark, 0, 0.12, 0, 0.45, 1.2, 0.2); e.add(leaf); e.rotation.z = -s * 0.5; body.add(e); c.ears.push(e); }
      for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; const f = ball(0.04, k % 2 ? pink : furMat(0xfff1a6), Math.cos(a) * 0.18, 0.34, Math.sin(a) * 0.18 - 0.05); body.add(f); }
      fluff(fur, 0, 0, 0, 0.38, 0.36, 0.38, 70, moss, 0.1, 0.3);
      const tail = new THREE.Group(); tail.position.set(0, -0.05, -0.36); tail.add(ball(0.09, dark, 0, 0, 0)); body.add(tail); c.tail = tail;
      for (const [x, z] of [[-0.16, 0.12], [0.16, 0.12], [-0.16, -0.14], [0.16, -0.14]]) c.legs.push(leg(body, x, z, 0.12, 0.06, dark));
      c.legLen = 0.27;
    } else {
      const wool = furMat(VC[0]), lil = furMat(VC[1]), hoof = toon(0x6d5a7a), ant = toon(0xe9dcc6);
      body.position.y = 0.86; c.baseY = 0.86;
      body.add(ball(0.55, wool, 0, 0, 0, 0.95, 0.85, 1.75), ball(0.48, wool, 0, 0.12, 0.55, 1, 1, 1));   // body and chest ruff
      const neck = new THREE.Group(); neck.position.set(0, 0.35, 0.85); body.add(neck);
      neck.add(ball(0.24, wool, 0, 0.18, 0.05, 1, 1.4, 1));
      const head = new THREE.Group(); head.position.set(0, 0.62, 0.22); neck.add(head); c.head = head;
      head.add(ball(0.22, wool, 0, 0, 0, 0.95, 0.95, 1.2), ball(0.13, lil, 0, -0.07, 0.24, 1, 0.85, 1.2), ball(0.04, blk, 0, -0.02, 0.38));
      eyes(head, 0.13, 0.05, 0.14, 0.045);
      for (const s of [-1, 1]) {
        const e = new THREE.Group(); e.position.set(s * 0.2, 0.08, -0.04); e.add(ball(0.08, lil, s * 0.08, 0, 0, 1.6, 0.6, 0.6)); head.add(e); c.ears.push(e);
        const a = new THREE.Group(); a.position.set(s * 0.1, 0.18, -0.02); head.add(a);
        const seg = (p, len, rz, rx) => { const g = new THREE.Group(); g.rotation.set(rx, 0, rz); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, len, 6), ant); m.position.y = len / 2; m.castShadow = true; g.add(m); g.position.y = p.userData.len || 0; p.add(g); g.userData.len = len; return g; };
        const a1 = seg(a, 0.34, -s * 0.5, -0.2), a2 = seg(a1, 0.26, -s * 0.35, -0.3), b1 = seg(a1, 0.18, s * 0.7, 0.2), a3 = seg(a2, 0.16, s * 0.5, 0);
        for (const tip of [a3, b1, a2]) { const fl = ball(0.05, furMat(tip === a2 ? 0xffb3d9 : 0xfff1a6), 0, tip.userData.len, 0); tip.add(fl); const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd6f0, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); gs.scale.setScalar(0.3); gs.position.y = tip.userData.len; tip.add(gs); }
      }
      const tail = new THREE.Group(); tail.position.set(0, 0.15, -0.92); tail.add(ball(0.2, wool, 0, 0.05, -0.08, 1, 1.1, 1)); body.add(tail); c.tail = tail;
      fluff(fur, 0, 0, 0, 0.53, 0.47, 0.95, 150, wool, 0.16); fluff(fur, 0, 0.12, 0.55, 0.46, 0.46, 0.46, 60, wool, 0.15, 0.2); fluff(neck, 0, 0.18, 0.05, 0.24, 0.32, 0.24, 30, wool, 0.11, 0.4);
      // saddle: a soft woven blanket
      // v23: the saddle sits ON the back (the old cloth was turned on its side and hung off the left flank)
      const sad = new THREE.Group(); sad.position.set(0, 0, -0.04);
      const arc = (r, len, z, m) => { const k = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 22, 1, true, -1.2, 2.4).rotateX(-Math.PI / 2).translate(0, 0, z), m); m.side = THREE.DoubleSide; k.castShadow = true; sad.add(k); return k; };
      arc(0.6, 0.72, 0, toon(0xd8566f)); arc(0.607, 0.07, 0.34, toon(0xfff1d6)); arc(0.607, 0.07, -0.34, toon(0xfff1d6));
      const lea = toon(0x8a5a3a), dk = toon(0x5e3a22), bx = (w, h, d, x, y, z, m) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); k.castShadow = true; sad.add(k); return k; };
      bx(0.46, 0.1, 0.56, 0, 0.62, 0, lea); bx(0.44, 0.16, 0.08, 0, 0.7, -0.27, dk); const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 8), dk); pm.position.set(0, 0.72, 0.26); sad.add(pm);
      for (const sx of [-1, 1]) { bx(0.025, 0.46, 0.05, sx * 0.6, 0.3, 0.02, dk); const st = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 14), toon(0xc8b27a)); st.position.set(sx * 0.62, 0.05, 0.02); st.rotation.y = Math.PI / 2; sad.add(st); }
      body.add(sad); c.saddle = sad; sad.visible = false;
      for (const [x, z] of [[-0.27, 0.58], [0.27, 0.58], [-0.27, -0.6], [0.27, -0.6]]) { const l = leg(body, x, z, 0.62, 0.11, wool); l.add(ball(0.2, wool, 0, -0.12, 0, 1, 1.3, 1)); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 8), hoof); h.position.y = -0.8; l.add(h); c.legs.push(l); }
      c.legLen = 0.9;
    }
    root.traverse((o) => { if (o.isMesh) o.userData.critter = c; });
    scene.add(root); return c;
  }


  const C = {};
  for (const [id, kind, hx0, hz0, v] of SPAWN) {
    const K = KINDS[kind], rad = Math.max(0.3, K.len * 0.45); let [hx, hz] = findLand(hx0, hz0, 1.3);
    for (let t = 0; t < 30 && blocked(hx, hz, terrainH(hx, hz), rad + 0.4); t++) [hx, hz] = findLand(hx0 + (rnd() - 0.5) * (4 + t), hz0 + (rnd() - 0.5) * (4 + t), 1.3);
    const c = build(kind, v); c.id = id; c.rad = rad; c.kind = kind; c.K = K; c.v = v; c.home = [hx, hz];
    c.x = hx; c.z = hz; c.y = terrainH(hx, hz); c.yaw = rnd() * 6.28; c.vel = new V3(); c.pv = new V3(); c.lean = new V3(); c.leanV = new V3();
    c.phase = 0; c.sleep = false; c.vy = 0; c.air = false; c.biteT = 0; c.sniffT = 4; c.sniff = 0; c.state = 'roam'; c.stT = 0; c.goal = null; c.scare = 0; c.calm = 0; c.petCd = 0; c.trust = 0;
    c.root.scale.setScalar(K.scale || 1);
    // the trust hearts over a wild animal's head
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 40; c.tcv = cv; c.ttex = new THREE.CanvasTexture(cv); c.ttex.colorSpace = THREE.SRGBColorSpace;
    c.tsp = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.ttex, transparent: true, depthWrite: false, depthTest: false })); c.tsp.scale.set(1.2, 0.3, 1); c.tsp.renderOrder = 5; c.tsp.visible = false; scene.add(c.tsp); c.tshown = -1;
    C[id] = c;
  }
  const tamed = (id) => !!S.pets[id];
  const nameOf = (id) => S.pets[id]?.name || C[id].K.names[0];
  const mountC = () => (S.mount && C[S.mount]) || null;
  const following = (id) => tamed(id) && id === S.pet;   // v24: the mount no longer trails her: it waits where she got off (stay)
  let ride = false;
  const riding = () => ride;
  let fixed = false;
  function normalize() {   // older saves knew only one fox, one moss ball and one deer
    fixed = true;
    for (const [id, p] of Object.entries(S.pets)) { if (!C[id]) { delete S.pets[id]; continue; } p.kind = C[id].kind; if (!p.name) p.name = C[id].K.names[0]; if (p.bond === undefined) p.bond = 0; }
    if (S.mount === undefined) S.mount = S.pets.deer ? 'deer' : null;
    if (S.mountOut === undefined) S.mountOut = true;
    for (const c of Object.values(C)) c.trust = S.trust[c.id] || 0;
    if (S.mountGone === undefined) S.mountGone = S.mountOut === false;   // v24: an old "sent home" mount is simply away in the woods until she calls it
    placeMount();
  }

  function blocked(x, z, y, rad = 0.9) {
    const bh = bridgeAt(x, z); if (bh !== null) return Math.abs(bh - y) > 1.6;   // a bridge carries a mount too
    if (terrainH(x, z) < WATER + 0.25) return true;
    if (near(x, z, rad, (n) => n.solid && !n.dead).length) return true;
    for (const p of pieces) if (p.boxes.length && Math.hypot(p.x - x, p.z - z) < 1.3) return true;
    return terrainH(x, z) - y > 1.1;
  }
  function steer(c, dx, dz, reach) {   // whiskers: try the wanted direction, then fan out left and right
    const base = Math.atan2(dx, dz);
    for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) {
      const a = base + off, fx = Math.sin(a), fz = Math.cos(a);
      let ok = true; for (const r of [reach * 0.5, reach]) if (blocked(c.x + fx * r, c.z + fz * r, c.y, c.rad)) { ok = false; break; }
      if (ok) return a;
    }
    return null;
  }
  const frus = new THREE.Frustum(), pm = new THREE.Matrix4();
  function onScreen(x, y, z) { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm); return frus.containsPoint(new V3(x, y + 0.5, z)); }
  function popBehind(c) {
    for (let k = 0; k < 10; k++) {
      const a = P.yaw + Math.PI + (rnd() - 0.5) * 1.6, r = 4 + rnd() * 3, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      if (!blocked(x, z, terrainH(x, z)) && !onScreen(x, terrainH(x, z), z)) { c.x = x; c.z = z; c.y = terrainH(x, z); c.vel.set(0, 0, 0); return true; }
    }
    return false;
  }
  function isPath(x, z) {
    if (TOWN.lane(x, z) || (Math.abs(x - TOWN.C.x) < 13 && Math.abs(z - TOWN.C.z) < 13)) return true;   // v24: the streets and the square of the village
    if (roadD(x, z) < 0.4) return true;   // v22: the roads of the valley, not only the paths she lays
    for (const p of pieces) if (p.type === 'path' && Math.abs(p.x - x) < 1.05 && Math.abs(p.z - z) < 1.05) return true;
    return false;
  }
  let autoT = 0, autoOn = false, lastDry = null;
  const TRIP = { r: null, name: '' };
  const deep = (x, z) => bridgeAt(x, z) === null && terrainH(x, z) < WATER - 0.8;   // swimming deep: a mount does not go there
  const pinDest = () => GUIDE.pin && { k: 'pin', name: GUIDE.pin.name || 'Отбелязаното място', x: GUIDE.pin.x, z: GUIDE.pin.z };
  function shore(gx, gz, sx, sz) {   // v24: a place in the water (the lake, a pin on a pond): the dry ground nearest it on her side
    if (bridgeAt(gx, gz) !== null || terrainH(gx, gz) > WATER + 0.2) return [gx, gz];
    const L = Math.hypot(gx - sx, gz - sz) || 1;
    for (let k = 1.5; k <= L; k += 1.5) { const x = gx + (sx - gx) * k / L, z = gz + (sz - gz) * k / L; if (bridgeAt(x, z) !== null || terrainH(x, z) > WATER + 0.5) return [x, z]; }
    return [sx, sz];
  }
  function travel(d) {   // the mount takes her there along the roads
    if (!ride || !d) return false;
    const [gx, gz] = shore(d.x, d.z, P.pos.x, P.pos.z);
    const raw = ROADNET.route(P.pos.x, P.pos.z, gx, gz), r = []; let px = P.pos.x, pz = P.pos.z;
    for (const q of raw) {   // v24: short legs (the path finder stays cheap on a phone), and none in deep water: a point in a lake moves to its shore
      const L = Math.hypot(q.x - px, q.z - pz), n = Math.max(1, Math.ceil(L / 12));
      for (let k = 1; k <= n; k++) { const x = px + (q.x - px) * k / n, z = pz + (q.z - pz) * k / n, w = deep(x, z) ? dryNear(x, z) : [x, z]; if (w) r.push({ x: w[0], z: w[1] }); }
      px = q.x; pz = q.z;
    }
    if (!r.length || Math.hypot(r[r.length - 1].x - gx, r[r.length - 1].z - gz) > 0.5) r.push({ x: gx, z: gz });
    TRIP.r = r;
    TRIP.name = d.name; TRIP.pin = d.k === 'pin'; TRIP.stuck = 0; TRIP.lost = 0; TRIP.left = TRIP.r.length; TRIP.dmin = 1e9; TRIP.nav = {}; document.body.classList.add('trip');
    toast(`🧭 Към ${TRIP.pin ? 'знака' : d.name}`, `по пътищата, сам · ${Math.round(Math.hypot(gx - P.pos.x, gz - P.pos.z))} м · ${TOUCH ? 'пипни джойстика' : 'натисни W A S D'}, за да поемеш юздите`); SFX.play('quest'); return true;
  }
  function endTrip(msg, arrived) { if (!TRIP.r) return; TRIP.r = null; TRIP.pin = false; P.autoRun = false; P.autoDir = null; document.body.classList.remove('trip'); if (msg) toast(arrived ? '📍 ' + msg : '🐴 ' + msg, ''); if (arrived) SFX.play('discover'); }
  function tripMenu() {   // the places she can ride to, as chips; a pin on the map comes first
    const el = $('chat'); if (!el || !ride) return; el.innerHTML = ''; el.classList.add('on'); document.body.classList.add('chatting'); CHAT.id = 'trip'; CHAT.pos = null; CHAT.t = 30;   // v24: no "walked away" close: at a gallop she leaves 6 m behind in half a second
    if (PL.on) document.exitPointerLock();   // the chips need a cursor
    const chip = (txt, fn, cls) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; el.appendChild(b); };
    const pd = pinDest(); if (pd) chip(`📍 Към знака · ${Math.round(Math.hypot(pd.x - P.pos.x, pd.z - P.pos.z))} м`, () => { closeChat(); travel(pd); }, 'go');
    for (const d of destinations()) chip(`📍 ${d.name}`, () => { closeChat(); travel(d); });
    if (TRIP.r) chip('✋ Спри', () => { closeChat(); endTrip('Спряхте.'); });
    chip('✕', closeChat);
  }
  function dryNear(x, z) { for (let rr = 3; rr <= 30; rr += 3) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, qx = x + Math.sin(a) * rr, qz = z + Math.cos(a) * rr; if (!deep(qx, qz) && terrainH(qx, qz) > WATER + 0.3) return [qx, qz]; } return null; }
  function dryHeading(a) {   // v24: round a lake or a deep river, never into it (a narrow stream is leapt at a gallop)
    if (P.swim || deep(P.pos.x, P.pos.z)) return a;
    const ok = (b) => { const sx = Math.sin(b), sz = Math.cos(b); return !deep(P.pos.x + sx * 2.2, P.pos.z + sz * 2.2) || !deep(P.pos.x + sx * 4.6, P.pos.z + sz * 4.6); };
    for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8, 2.3, -2.3]) if (ok(a + off)) return a + off;
    return a;
  }
  function pathAssist(dt) {
    P.autoDir = null;
    if (!ride) return;
    {   // at a gallop it leaps by itself over rocks, fences and streams in its way
      const hs = Math.hypot(P.vel.x, P.vel.z);
      if (hs > 5 && !P.air && !P.act) {
        const f = new V3(P.vel.x / hs, 0, P.vel.z / hs), ax = P.pos.x + f.x * 1.8, az = P.pos.z + f.z * 1.8, bx = P.pos.x + f.x * 4.2, bz = P.pos.z + f.z * 4.2;
        const wall = blocked(ax, az, P.pos.y, 0.5), wet = bridgeAt(ax, az) === null && terrainH(ax, az) < WATER - 0.3 && terrainH(bx, bz) > WATER - 0.1;
        if ((wall || wet) && !blocked(bx, bz, P.pos.y + 1, 0.5) && Math.abs(terrainH(bx, bz) - P.pos.y) < 2.2) { P.vel.y = 8.5; P.air = true; SFX.play('jump'); }
      }
    }
    const moving = Math.hypot(P.vel.x, P.vel.z) > 2, inp = moveInput();
    if (TRIP.r) {   // travelling to a place she picked: along the roads, by itself; any steering of hers takes the reins back
      AUTO.manual = clock;   // v24: the auto mode does not pull the reins toward a shadow while the mount travels
      if (moveInputRaw().lengthSq() > 0.01 || P.joy) { endTrip('Пое юздите.'); autoT = 0.8; autoOn = false; return; }   // her own keys only: the auto mode's walk once ended every trip near a shadow
      const r = TRIP.r; while (r.length > 1 && Math.hypot(r[0].x - P.pos.x, r[0].z - P.pos.z) < 4.5) r.shift();
      const g = r[0], d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z);
      if (r.length === 1 && d < (TRIP.pin ? 2.2 : 3.5)) { if (TRIP.pin) GUIDE.pin = null; endTrip(TRIP.pin ? 'Пристигнахте при знака' : `Пристигнахте: ${TRIP.name}`, true); return; }
      if (r.length < TRIP.left || d < TRIP.dmin - 1) { TRIP.left = r.length; TRIP.dmin = d; TRIP.lost = 0; } else if ((TRIP.lost += dt) > 14) { endTrip(`${nameOf(S.mount)} не намира път оттук. Поеми юздите.`); return; }
      TRIP.nav = TRIP.nav || {}; TRIP.navT = (TRIP.navT || 0) - dt;
      if (TRIP.navT <= 0) { TRIP.navT = 0.5; TRIP.navOn = !(TRIP.navOff > clock) && (boxesNear(P.pos.x, P.pos.z, 22).length > 0 || ruinBoxes(P.pos.x, P.pos.z, 22).length > 0); }   // v24: the path finder only where there are walls; in open country trees slide by
      let h = null; if (TRIP.navOn) { const t0 = performance.now(); h = NAV.walk(TRIP.nav, P.pos, g, 8, dt); if (performance.now() - t0 > 20) TRIP.navOff = clock + 3; }   // round houses, forges and fences; a slow plan (a phone, a goal over the river) rests it a moment
      const a = dryHeading(h ?? Math.atan2(g.x - P.pos.x, g.z - P.pos.z)); P.autoDir = new V3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.7); P.autoRun = (r.length > 2 || d > 14) && roadD(P.pos.x, P.pos.z) < 6;
      if (r.length === 1 && d < 4) P.autoRun = false;
      TRIP.stuck = Math.hypot(P.vel.x, P.vel.z) < 1 && !P.air ? (TRIP.stuck || 0) + dt : 0;
      if (TRIP.stuck > 2.5) { P.vel.y = 8.5; P.air = true; TRIP.stuck = 0; }   // a hop over what stands in the way
      return;
    }
    if (inp.lengthSq() > 0.01) { autoT = 0.8; autoOn = inp.length() > 0.9; return; }
    autoT -= dt;
    if (!autoOn || (!moving && autoT < 0)) return;   // only keeps going if you let go at a full run
    if (!isPath(P.pos.x, P.pos.z)) return;
    let best = null, bs = -1;
    for (let off = -1.2; off <= 1.21; off += 0.2) {
      const a = P.yaw + off, x = P.pos.x + Math.sin(a) * 3, z = P.pos.z + Math.cos(a) * 3;
      if (!isPath(x, z) || blocked(x, z, P.pos.y)) continue;
      const sc = 2 - Math.abs(off); if (sc > bs) { bs = sc; best = a; }
    }
    if (best !== null) P.autoDir = new V3(Math.sin(best), 0, Math.cos(best)).multiplyScalar(0.7);
  }

  function animate(c, dt, speed) {
    const K = c.K;
    c.phase += dt * (speed > 0.2 ? 3 + speed * (K.mount ? 1.1 : 2.2) : 0);
    const amp = clamp(speed / K.speed, 0, 1) * (K.mount ? 0.7 : 0.9);
    c.legs.forEach((l, i) => { const ph = c.phase + (i === 0 || i === 3 ? 0 : Math.PI) + (speed > K.speed * 0.8 ? (i < 2 ? 0 : 0.6) : 0); l.rotation.x = Math.sin(ph) * amp; });
    const gal = K.mount ? clamp((speed - K.speed * 0.55) / (K.speed * 0.5), 0, 1) : 0;   // a big bounding gallop when it runs fast
    const bob = Math.abs(Math.sin(c.phase)) * amp * (K.mount ? 0.08 + gal * 0.14 : 0.05);
    const sit = c.sleep ? 1 : c.sitK || 0;
    c.body.position.y = c.baseY + bob - sit * (K.mount ? 0.55 : 0.14);
    if (K.mount) {
      const air = ride && c === mountC() && P.air;
      c.body.rotation.x = air ? clamp(-P.vel.y * 0.04, -0.3, 0.3) : Math.sin(c.phase) * 0.1 * gal;   // nose up on take-off, down on landing
      if (air) c.legs.forEach((l, i) => { l.rotation.x = i < 2 ? -0.9 : 0.8; });   // stretched out in the leap
      c.rideBob = bob; c.ridePitch = c.body.rotation.x; c.gal = gal;
    }
    c.legs.forEach((l) => { l.scale.y = 1 - sit * 0.55; });
    const acc = c.vel.clone().sub(c.pv).divideScalar(Math.max(dt, 1e-3)); c.pv.copy(c.vel);
    const f = fwdOf(c.yaw), side = new V3(f.z, 0, -f.x);
    const tgt = new V3(-acc.dot(f) * 0.02, 0, acc.dot(side) * 0.02).clampLength(0, 0.25);
    c.leanV.addScaledVector(tgt.sub(c.lean), 60 * dt).multiplyScalar(Math.pow(0.0008, dt)); c.lean.addScaledVector(c.leanV, dt);
    c.fur.rotation.x = c.lean.x; c.fur.rotation.z = c.lean.z;
    const now = performance.now();
    if (c.tail) { c.tail.rotation.x = 0.4 * amp + c.lean.x * 2 + Math.sin(now / 300) * 0.08 - sit * 0.3; c.tail.rotation.y = Math.sin(now / (speed > 0.5 || c.happy > 0 ? 150 : 420)) * (0.25 + amp * 0.3 + (c.happy > 0 ? 0.35 : 0)) + c.lean.z * 3; }
    const alert = c.state === 'alert' || c.state === 'flee' ? 1 : 0;
    c.ears.forEach((e, i) => { e.rotation.x = -c.lean.x * 3 - amp * 0.3 + (c.sleep ? 0.5 : 0) - alert * 0.35; e.rotation.y = Math.sin(now / 700 + i) * 0.1 + (c.state === 'alert' ? Math.sin(now / 160 + i) * 0.15 : 0); });
    if (c.head) c.head.rotation.x = c.sleep ? 0.45 : (c.sniff > 0 ? 0.5 + Math.sin(now / 90) * 0.06 : -amp * 0.1 - alert * 0.15);
    if (c.glow) { const n = W.night; c.glow.material.opacity = 0.35 + n * 0.55 + Math.sin(now / 260) * 0.08; c.glow.scale.setScalar(0.5 + n * 0.5); }
    c.root.position.set(c.x, c.y, c.z); c.root.rotation.y = c.yaw;
  }
  function moveCreature(c, dt, tx, tz, wantSpeed) {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    let vx = 0, vz = 0;
    if (wantSpeed > 0.05 && d > 0.3) {
      const a = steer(c, dx / d, dz / d, Math.max(1.2, c.K.len * 1.5));
      if (a !== null) { vx = Math.sin(a) * wantSpeed; vz = Math.cos(a) * wantSpeed; }
    }
    c.vel.x = lerp(c.vel.x, vx, Math.min(1, 6 * dt)); c.vel.z = lerp(c.vel.z, vz, Math.min(1, 6 * dt));
    const sp = Math.hypot(c.vel.x, c.vel.z);
    c.stuck = wantSpeed > 0.5 && d > 1 && sp < 0.2 ? (c.stuck || 0) + dt : 0;
    if (sp > 0.1) c.yaw += angDiff(Math.atan2(c.vel.x, c.vel.z), c.yaw) * Math.min(1, 8 * dt);
    const ax = c.x + c.vel.x * 0.35, az = c.z + c.vel.z * 0.35, here = gy(c.x, c.z), ahead = gy(ax, az);   // v24: a bridge deck counts as ground, or the gully under it stops a mount at the bridge end
    if (!c.air && here - ahead > 5.5) { c.vel.x = c.vel.z = 0; }            // looks down: too deep, stop
    else if (!c.air && here - ahead > 1.2 && sp > 1) { c.air = true; c.vy = 4.5; }   // a small drop: leap
    c.x += c.vel.x * dt; c.z += c.vel.z * dt;
    const g = groundAt(c.x, c.z, c.y + 0.3);
    if (c.air) { c.vy -= 16 * dt; c.y += c.vy * dt; if (c.y <= g) { c.y = g; c.air = false; c.vy = 0; } }
    else c.y = lerp(c.y, g, Math.min(1, 14 * dt));
    return Math.hypot(c.vel.x, c.vel.z);
  }
  const face = (c, x, z, dt, k = 3) => { c.yaw += angDiff(Math.atan2(x - c.x, z - c.z), c.yaw) * Math.min(1, k * dt); };
  const tameMul = () => (1 + (SYS.ml('tame') - 1) * 0.12) * SK.calmMul();   // v24: the beasts' calming spell makes trust come faster
  function drawTrust(c) {
    const v = Math.round(c.trust / 5); if (v === c.tshown) return; c.tshown = v;
    const x = c.tcv.getContext('2d'); x.clearRect(0, 0, 160, 40);
    x.fillStyle = 'rgba(30,26,40,.6)'; x.beginPath(); x.roundRect(2, 4, 156, 32, 16); x.fill();
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.roundRect(10, 14, 140, 12, 6); x.fill();
    x.fillStyle = c.trust >= 50 ? '#ff7fb0' : '#ffc6dc'; x.beginPath(); x.roundRect(10, 14, 140 * c.trust / 100, 12, 6); x.fill();
    x.font = '22px sans-serif'; x.textBaseline = 'middle'; x.fillText('💗', 128, 21);
    c.ttex.needsUpdate = true;
  }
  // a wild animal: notices you by how fast you move, runs from running feet, grows curious when you stand still
  function wild(c, dt) {
    const K = c.K, dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz);
    let ps = Math.hypot(P.vel.x, P.vel.z); if (ride) ps *= 0.55;
    c.scare -= dt; c.stT -= dt; c.petCd -= dt; c.sniff = Math.max(0, c.sniff - dt); if (c.lull > 0) { c.lull -= dt; c.scare = 0; }
    const sleepy = !K.night && W.night > 0.78;
    const fearR = ps > 5.2 ? 12 * K.shy * (1 - c.trust / 140) : ps > 2.6 ? 3.4 * K.shy * Math.max(0, 1 - c.trust / 50) : 0;
    if (c.state !== 'flee' && !(c.lull > 0) && (c.scare > 0 || (d < fearR && c.trust < 90))) {
      c.state = 'flee'; c.stT = 2.2 + rnd() * 1.5; c.sleep = false; c.trust = Math.max(0, c.trust - 6); c.calm = 0;
      burst(new V3(c.x, c.y + K.h + 0.5, c.z), 0xffffff, 3, { up: 1.5, life: 0.5 });
    }
    let sp = 0;
    if (c.lull > 0) {   // lulled by a shadow spell: a short nap, and it trusts her a little more when she is gentle about it
      c.state = 'sleep'; c.sleep = true; sp = moveCreature(c, dt, c.x, c.z, 0);
      if (d < 6 && ps < 3) c.trust = Math.min(Math.max(c.trust, 45), c.trust + dt * 2.5 * tameMul() / K.shy);
      if (rnd() < dt * 0.9) burst(new V3(c.x, c.y + K.h + 0.3, c.z), 0xd9c8ff, 1, { up: 0.4, life: 1.2, g: -0.3, add: true, size: 0.7 });
    } else if (c.state === 'flee') {
      const L = d || 1, tx = c.x - dx / L * 9, tz = c.z - dz / L * 9;
      sp = moveCreature(c, dt, tx, tz, K.speed * 1.05);
      if (c.stT < 0 && (d > 9 || Math.hypot(P.vel.x, P.vel.z) < 0.4 || sp < 0.2) || c.stT < -6) { c.state = d > 9 ? 'roam' : 'alert'; c.calm = 0; }   // cornered or she stands still: it calms down
    } else if (sleepy && d > 2.5 && c.trust < 60) {
      c.state = 'sleep'; c.sleep = true; sp = moveCreature(c, dt, c.x, c.z, 0);
      if (rnd() < dt * 0.6) burst(new V3(c.x, c.y + K.h + 0.3, c.z), 0xffffff, 1, { up: 0.4, life: 1.2, g: -0.3, size: 0.6 });
    } else if (d < 9) {
      c.sleep = false;
      if (ps < 0.4) c.calm += dt; else c.calm = Math.max(0, c.calm - dt * 2);
      if (c.calm > 0.8 && d < 6) c.trust = Math.min(Math.max(c.trust, 55), c.trust + dt * 3.5 * tameMul() / K.shy);
      if (c.trust > 25 && c.calm > 1.5 && d > 1.3) { c.state = 'curious'; sp = moveCreature(c, dt, P.pos.x, P.pos.z, 1.3); }
      else { c.state = 'alert'; sp = moveCreature(c, dt, c.x, c.z, 0); face(c, P.pos.x, P.pos.z, dt); if (d < 1.8) c.sniff = 0.5; }
    } else {   // roam around home: wander, stop, sniff the grass
      c.sleep = false; c.state = 'roam';
      const [hx, hz] = c.home;
      if (!c.goal || c.stT < 0) { const a = rnd() * 6.28, r = rnd() * 7; c.goal = findLand(hx + Math.cos(a) * r, hz + Math.sin(a) * r, 1.3); c.stT = 3 + rnd() * 5; c.graze = rnd() < 0.5; }
      const gd = Math.hypot(c.goal[0] - c.x, c.goal[1] - c.z);
      if (gd > 0.6 && Math.hypot(hx - c.x, hz - c.z) < 30) sp = moveCreature(c, dt, c.goal[0], c.goal[1], K.speed * 0.22);
      else if (Math.hypot(hx - c.x, hz - c.z) >= 30) sp = moveCreature(c, dt, hx, hz, K.speed * 0.5);
      else { sp = moveCreature(c, dt, c.x, c.z, 0); if (c.graze) c.sniff = 0.3; }
    }
    c.sitK = lerp(c.sitK || 0, c.state === 'alert' && c.trust > 40 ? 1 : 0, Math.min(1, 2 * dt));
    // trust hearts
    c.tsp.visible = d < 10 && (c.trust > 0 || d < 6);
    if (c.tsp.visible) { drawTrust(c); c.tsp.position.set(c.x, c.y + (K.h + 0.55) * (K.scale || 1), c.z); }
    if (fixed && Math.round(c.trust) !== Math.round(S.trust[c.id] || 0)) S.trust[c.id] = Math.round(c.trust);
    return sp;
  }
  function follow(c, dt) {
    const K = c.K, d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
    c.sleep = false; c.tsp.visible = false;
    if ((d > 24 && !onScreen(c.x, c.y, c.z)) || (c.stuck > 2.5 && d > 4)) { popBehind(c); c.stuck = 0; }   // teleport in behind you when it is not being looked at
    let threat = null, td = 7;
    for (const e of ADV.foes) { if (e.gone || e.dummy) continue; const de = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); if (de < td) { td = de; threat = e; } }
    let sp = 0;
    let js = -1;
    if (threat && c.kind === 'fox') {   // the fox goes for the shadow
      c.bite = 0.6; c.biteT -= dt; sp = moveCreature(c, dt, threat.x, threat.z, K.speed);
      if (Math.hypot(threat.x - c.x, threat.z - c.z) < 1.1 && c.biteT <= 0) { c.biteT = 0.9; ADV.damage(threat, 0.6 * (1 + (S.pets[c.id].bond || 0) * 0.1), new V3(c.x, c.y, c.z), 'pet'); c.air = true; c.vy = 3; }
    } else if (threat) {   // the others hide behind you, away from it
      c.hide = 0.6; const ax = P.pos.x - threat.x, az = P.pos.z - threat.z, L = Math.hypot(ax, az) || 1;
      sp = moveCreature(c, dt, P.pos.x + ax / L * 1.6, P.pos.z + az / L * 1.6, K.speed);
      if (rnd() < dt * 4) c.yaw += (rnd() - 0.5) * 0.2;
    } else if (c.job && (js = c.kind === 'fox' ? foxJob(c, dt) : c.kind === 'moss' ? mossJob(c, dt) : -1) >= 0) sp = js;   // v24: busy with a job for her
    else {
      const want = d > K.follow + 6 ? K.speed : d > K.follow + 1.5 ? K.speed * 0.6 : d > K.follow ? 1.8 : 0;
      const behind = new V3(P.pos.x, 0, P.pos.z).addScaledVector(fwdOf(P.yaw), -K.follow * 0.35).addScaledVector(fwdOf(P.yaw + Math.PI / 2), (c.id === S.pet ? 1 : -1) * Math.max(1.6, K.follow * 0.6));   // beside her, not between her and the camera
      if (want > 0) { sp = moveCreature(c, dt, behind.x, behind.z, want); c.idle = 0; }
      else {   // while you stand around it potters about: sniffs, looks around, sits
        c.idle = (c.idle || 0) + dt; c.stT -= dt;
        if (c.idle > 4 && (!c.goal || c.stT < 0)) { const a = rnd() * 6.28; c.goal = [P.pos.x + Math.cos(a) * 2.5, P.pos.z + Math.sin(a) * 2.5]; c.stT = 3 + rnd() * 3; }
        if (c.idle > 4 && c.goal && Math.hypot(c.goal[0] - c.x, c.goal[1] - c.z) > 0.5) sp = moveCreature(c, dt, c.goal[0], c.goal[1], 1.2);
        else { sp = moveCreature(c, dt, c.x, c.z, 0); if (c.idle > 4) c.sniff = 0.3; else face(c, P.pos.x, P.pos.z, dt, 2); }
      }
    }
    c.sitK = lerp(c.sitK || 0, sp < 0.3 && Math.hypot(P.vel.x, P.vel.z) < 0.3 && !c.sniff ? 1 : 0, Math.min(1, 2 * dt));
    c.bite = (c.bite || 0) - dt; c.hide = (c.hide || 0) - dt;
    jobs(c, dt, !!threat);   // v24: the fox hunts chests and brings small finds, the moss ball waters and heals
    if (c.kind === 'moss' && sp > 1) { c.flowerT = (c.flowerT || 0) - dt; if (c.flowerT < 0) { c.flowerT = 1.2; burst(new V3(c.x, c.y + 0.1, c.z), [0xffa6c8, 0xfff1a6, 0xb8a6ff][Math.floor(rnd() * 3)], 3, { up: 0.8, life: 0.9 }); if (rnd() < 0.12) give('flowers', 1); } }
    return sp;
  }
  function rest(c, dt) {   // tamed but not out with you: stays home, sleeps at night
    const [hx, hz] = c.home, d = Math.hypot(hx - c.x, hz - c.z);
    c.tsp.visible = false;
    if (c.stuck > 3 && !onScreen(c.x, c.y, c.z)) { c.x = hx; c.z = hz; c.y = terrainH(hx, hz); c.stuck = 0; }
    const sp = moveCreature(c, dt, hx, hz, d > 2 ? c.K.speed * 0.5 : 0); c.sitK = lerp(c.sitK || 0, d < 2 ? 1 : 0, dt);
    c.sleep = d < 2 && W.night > 0.6; return sp;
  }

  // ---------------- v24: jobs. Each friend does something she can see ----------------
  const nearFoe = (x, z, r) => { let b = null, bd = r; for (const e of ADV.foes) { if (e.gone || e.dummy) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; b = e; } } return b; };
  const huntSkip = new Map();   // a chest she walked away from is left alone for a while
  let fetchCd = 40, mossT = -99;
  // glowing paw prints the fox leaves on the way to a chest: one instanced mesh, one draw call
  const PAWN = 36, pawX = new Float32Array(PAWN), pawY = new Float32Array(PAWN), pawZ = new Float32Array(PAWN), pawR = new Float32Array(PAWN), pawL = new Float32Array(PAWN), pd = new THREE.Object3D();
  const pawTex = canvasTex(64, 64, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(32, 42, 14, 12, 0, 0, 7); x.fill(); for (const [a, b] of [[14, 24], [26, 13], [38, 13], [50, 24]]) { x.beginPath(); x.ellipse(a, b, 6, 7.5, 0, 0, 7); x.fill(); } });
  const paws = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.44, 0.44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pawTex, color: 0xffc83a, transparent: true, alphaTest: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), PAWN);
  paws.frustumCulled = false; paws.renderOrder = 2; pd.scale.setScalar(0); pd.updateMatrix(); for (let i = 0; i < PAWN; i++) paws.setMatrixAt(i, pd.matrix); scene.add(paws); paws.visible = false;   // no draw call while there are no prints
  let pawI = 0, pawAny = false;
  function dropPaw(x, z, yaw, side) {
    x += Math.cos(yaw) * side * 0.09; z -= Math.sin(yaw) * side * 0.09;
    if (bridgeAt(x, z) === null && terrainH(x, z) < WATER + 0.05) return;
    pawI = (pawI + 1) % PAWN; pawX[pawI] = x; pawZ[pawI] = z; pawY[pawI] = gy(x, z) + (bridgeAt(x, z) === null ? 0.42 : 0.06); pawR[pawI] = yaw + Math.PI; pawL[pawI] = 12; pawAny = paws.visible = true;   // magic prints float at the tips of the grass, where she can see them
    burst(new V3(x, pawY[pawI] + 0.1, z), 0xffe27a, 1, { up: 0.5, speed: 0.2, life: 1.6, g: 0, add: true });
  }
  function tickPaws(dt) {
    if (!pawAny) { paws.visible = false; return; } pawAny = false;
    for (let i = 0; i < PAWN; i++) {
      if (pawL[i] <= 0) continue; pawL[i] -= dt; pawAny = true;
      pd.position.set(pawX[i], pawY[i], pawZ[i]); pd.rotation.set(0, pawR[i], 0); pd.scale.setScalar(clamp(pawL[i] / 2, 0, 1) * (1 + Math.sin(clock * 5 + i) * 0.06)); pd.updateMatrix(); paws.setMatrixAt(i, pd.matrix);
    }
    paws.instanceMatrix.needsUpdate = true;
  }
  function digFx(c, t, dt) {   // paws in the dirt: clods fly, a scratchy sound
    c.digT = 0.25; c.sniff = 0.3; t.tick = (t.tick || 0) - dt;
    if (t.tick <= 0) { t.tick = 0.12; const f = fwdOf(c.yaw); burst(new V3(c.x + f.x * 0.45, c.y + 0.15, c.z + f.z * 0.45), [0x8a6a4a, 0xb8946a, 0x6b5238], 3, { up: 2.4, speed: 1.6, life: 0.6, g: 12, size: 0.6 }); }
    t.snd = (t.snd || 0) - dt; if (t.snd <= 0) { t.snd = 0.4; SFX.play('dig', c); }
  }
  function digPose(c) { const k = performance.now() / 55; if (c.legs[0]) { c.legs[0].rotation.x = -0.6 + Math.sin(k) * 0.7; c.legs[1].rotation.x = -0.6 + Math.sin(k + Math.PI) * 0.7; } if (c.tail) c.tail.rotation.y = Math.sin(k * 0.5) * 0.6; }
  function startHunt(c, t) {
    c.job = { k: 'hunt', t, barkT: 0, pawD: 0, side: 1, d0: Math.hypot(t.x - P.pos.x, t.z - P.pos.z) }; c.goal = null;
    const a = Math.atan2(t.x - P.pos.x, t.z - P.pos.z);
    toast(`${c.K.icon} ${nameOf(c.id)} надуши нещо! Следвай я 🐾`, `${compass(a)} · ${Math.round(c.job.d0)} м`, 1.6); SFX.play('discover');
    c.sniff = 1.2; c.air = true; c.vy = 3; arrowTo(new V3(c.x, c.y, c.z), Math.atan2(t.x - c.x, t.z - c.z));
  }
  function hunt(id) {   // „🐾 Търси съкровище“: the fox sniffs the air; a chest within reach is followed, else it says so plainly
    const c = C[id]; if (!c || !tamed(id) || c.kind !== 'fox') return;
    if (S.pet !== id) { S.pet = id; if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) > 20 && !popBehind(c)) { c.x = P.pos.x; c.z = P.pos.z; } renderPets(); }
    c.sniff = 1.6; SFX.play('babble', c); if (c.job?.k === 'hunt' || c.job?.k === 'dig') { toast(`${c.K.icon} ${nameOf(id)} вече е по следа`, `${Math.round(Math.hypot(c.job.t.x - P.pos.x, c.job.t.z - P.pos.z))} м · следвай стъпките 🐾`); return; }
    const left = treasures.filter((q) => !q.found);
    if (!left.length) { toast(`${c.K.icon} ${nameOf(id)} души наоколо…`, 'всички съкровища в долината вече са намерени!'); return; }
    let t = null, bd = 1e9; for (const q of left) { const d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d < bd) { bd = d; t = q; } }
    if (bd < 230) { huntSkip.delete(t); startHunt(c, t); return; }
    toast(`${c.K.icon} Наблизо няма съкровище`, `${nameOf(id)} души най-близкото далеч ${compass(Math.atan2(t.x - P.pos.x, t.z - P.pos.z))}, на ~${Math.round(bd / 10) * 10} м. Иди натам и пак я питай.`, 2.2);
    if (fetchCd <= 0 || rnd() < 0.5) startFetch(c, true);
  }
  const FINDS_FOX = [['pebble', 2], ['herb', 1], ['mushroom', 1], ['seeds', 2], ['twig', 2], ['berries', 2], ['flowers', 1]];
  function startFetch(c, said) {   // a small find: it trots off, digs, and brings it to her
    for (let k = 0; k < 8; k++) {
      const a = rnd() * 6.28, r = 5 + rnd() * 3, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      if (blocked(x, z, gy(x, z), c.rad) || Math.abs(gy(x, z) - P.pos.y) > 1.5) continue;
      c.job = { k: 'fetch', ph: 'go', x, z, time: 1.1, item: FINDS_FOX[Math.floor(rnd() * FINDS_FOX.length)] }; fetchCd = 60;
      if (said) toast(`${c.K.icon} …но ${nameOf(c.id)} надушва нещо дребно`, 'ей сега ще ти го донесе'); return true;
    }
    return false;
  }
  function foxJob(c, dt) {   // the speed it moves at, or -1 when the job is over
    const j = c.job, K = c.K, dp = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
    if (j.k === 'hunt' || j.k === 'dig') {
      const t = j.t, dc = Math.hypot(t.x - c.x, t.z - c.z), dpt = Math.hypot(t.x - P.pos.x, t.z - P.pos.z);
      if (t.found) { c.job = null; return -1; }
      if (dpt > Math.max(90, j.d0 + 50)) { huntSkip.set(t, clock + 90); c.job = null; toast(`${K.icon} ${nameOf(c.id)} изгуби дирята`, 'отдалечи се твърде много · „🐾 Търси съкровище“, за да опита пак'); return -1; }
      if (j.k === 'dig') {   // at the spot: it digs; she gets to watch
        digFx(c, j, dt); face(c, t.x, t.z, dt, 6); j.time -= dt;
        if (j.time <= 0) {
          t.g.visible = true; t.found = true; c.job = null; c.happy = 3; c.air = true; c.vy = 3.5; hearts(c, 8);
          glint(new V3(t.x, t.y + 1, t.z), 0xffe9a0, 3, 0.9); burst(new V3(t.x, t.y + 0.6, t.z), [0xffd24a, 0xffffff], 22, { up: 3, speed: 3, life: 1, add: true }); SFX.play('discover');
          const p = S.pets[c.id]; p.bond = Math.min(10, (p.bond || 0) + 1);
          toast(`${K.icon} ${nameOf(c.id)} изрови сандък!`, 'отвори го с ' + KB('десен бутон или F', '„Отвори“'), 1.6); save();
        }
        return moveCreature(c, dt, c.x, c.z, 0);
      }
      if (dc < 1.5) {   // there: it waits for her before it digs
        if (dp < 9) { c.job = { k: 'dig', t, d0: j.d0, time: 1.8 }; SFX.play('babble', c); return 0; }
        face(c, P.pos.x, P.pos.z, dt, 4); bark(c, j, dt); return moveCreature(c, dt, c.x, c.z, 0);
      }
      const ahead = dc < dpt;   // nearer the chest than she is
      if (!ahead && dp > 24 && !onScreen(c.x, c.y, c.z)) { popBehind(c); return 0; }
      if (ahead && dp > 10) {   // she fell behind: it stops, looks back and calls
        c.state = 'alert'; face(c, P.pos.x, P.pos.z, dt, 4); bark(c, j, dt); return moveCreature(c, dt, c.x, c.z, 0);
      }
      c.state = 'tame';
      const want = !ahead ? K.speed : dp < 4 ? K.speed * 0.85 : dp < 7 ? 5 : 3.4, sp = moveCreature(c, dt, t.x, t.z, want);
      j.pawD += sp * dt; if (j.pawD > 0.55) { j.pawD = 0; j.side = -j.side; dropPaw(c.x, c.z, c.yaw, j.side); }
      return sp;
    }
    if (j.k === 'fetch') {
      if (dp > 30) { c.job = null; return -1; }
      if (j.ph === 'go') { if (Math.hypot(j.x - c.x, j.z - c.z) > 0.7 && !(c.stuck > 1)) return moveCreature(c, dt, j.x, j.z, K.speed * 0.7); j.ph = 'dig'; }
      if (j.ph === 'dig') { digFx(c, j, dt); j.time -= dt; if (j.time <= 0) { j.ph = 'back'; c.air = true; c.vy = 2.5; } return moveCreature(c, dt, c.x, c.z, 0); }
      if (dp > 1.6) return moveCreature(c, dt, P.pos.x, P.pos.z, dp > 5 ? K.speed * 0.8 : 3);
      const [k, n0] = j.item, n = 1 + Math.floor(rnd() * n0); c.job = null; give(k, n); hearts(c, 5); c.happy = 2; SFX.play('pick');
      toast(`${c.K.icon} ${nameOf(c.id)} ти донесе +${n} ${ITEMS[k][0]}`, ITEMS[k][1]); return 0;
    }
    c.job = null; return -1;
  }
  function bark(c, j, dt) { j.barkT -= dt; if (j.barkT <= 0) { j.barkT = 2.2; c.air = true; c.vy = 2.6; SFX.play('babble', c); glint(new V3(c.x, c.y + 0.95, c.z), 0xffe27a, 1.2, 0.5); } }
  function mossJob(c, dt) {
    const j = c.job, K = c.K, dp = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
    if (dp > 22) { c.job = null; return -1; }
    if (j.k === 'water') {   // her dry bed: it hops over and rains on it
      const p = j.p; if (!p.crop || p.crop.watered || !pieces.includes(p)) { c.job = null; return -1; }
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (!j.on && d > 1.6 && !(d < 2.6 && c.stuck > 0.4)) return moveCreature(c, dt, p.x, p.z, K.speed * 0.7);
      if (!j.on) { j.on = true; c.air = true; c.vy = 3; magicCircle(new V3(p.x, p.base + 0.25, p.z), 0x6fd8ff, 1.9, 1.5); }   // a blue ring on the bed: she sees which one
      j.time -= dt; c.happy = 1; face(c, p.x, p.z, dt, 5); j.tick = (j.tick || 0) - dt;
      if (j.tick <= 0) { j.tick = 0.07; burst(new V3(p.x + (rnd() - 0.5) * 1.4, p.base + 1.6, p.z + (rnd() - 0.5) * 1.4), [0x4fc3ff, 0xbfefff], 3, { up: -0.5, speed: 0.3, life: 0.55, g: 7, size: 0.9, add: true }); }
      if (j.time <= 0) {
        p.crop.watered = true; setCrop(p); SFX.play('splash', p); burst(new V3(p.x, p.base + 0.4, p.z), 0x6fd8ff, 10, { up: 1.2, life: 0.6 }); glint(new V3(p.x, p.base + 0.9, p.z), 0x9fe8ff, 1.6, 0.6); c.job = null;
        if (clock - mossT > 60) { mossT = clock; toast(`${K.icon} ${nameOf(c.id)} поля лехата ти`, '💧 тиквата ще расте по-бързо'); }
        save();
      }
      return moveCreature(c, dt, c.x, c.z, 0);
    }
    if (j.k === 'heal') {   // it hops to her and gives back a heart: green light from it to her
      if (dp > 1.5 && !(dp < 2.6 && c.stuck > 0.4)) return moveCreature(c, dt, P.pos.x, P.pos.z, K.speed * 0.8);
      const A = ADV.S; c.job = null; c.air = true; c.vy = 3.4; c.happy = 2.5;
      if (A.hp >= A.max) return 0;
      A.hp = Math.min(A.max, A.hp + 1); ADV.renderHearts();
      for (let i = 0; i <= 5; i++) { const u = i / 5; burst(new V3(lerp(c.x, P.pos.x, u), lerp(c.y + 0.6, P.pos.y + 1.2, u) + Math.sin(u * Math.PI) * 0.6, lerp(c.z, P.pos.z, u)), [0x7ee06a, 0xd8ffc8], 2, { up: 0.6, speed: 0.4, life: 0.5 + u * 0.4, g: 0, add: true }); }
      magicCircle(new V3(P.pos.x, P.pos.y, P.pos.z), 0x7ee06a, 1.8, 1.1); burst(P.pos.clone().add(new V3(0, 1.2, 0)), [0x7ee06a, 0xffffff, 0xff8fb0], 12, { up: 1.6, speed: 1.2, life: 0.9, g: -1, add: true }); SFX.play('growth');
      toast(`${K.icon} ${nameOf(c.id)} те излекува`, `+1 ❤️ · ${A.hp}/${A.max}`); return 0;
    }
    c.job = null; return -1;
  }
  function jobs(c, dt, threat) {   // what starts a job: a chest she nears, a dry bed, a hurt heart
    if (c.kind === 'fox') {
      fetchCd -= dt; c.huntT = (c.huntT ?? 3) - dt;
      if (c.job || threat || c.huntT > 0) return; c.huntT = 4;
      let t = null, bd = 50; for (const q of treasures) { if (q.found || (huntSkip.get(q) || 0) > clock) continue; const d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d < bd) { bd = d; t = q; } }
      if (t) { startHunt(c, t); return; }
      if (fetchCd <= 0 && !ride && rnd() < 0.1) startFetch(c, false);   // now and then a small find, unasked
    } else if (c.kind === 'moss') {
      const A = ADV.S; c.healT = (c.healT ?? 30) - dt;
      if (nearFoe(P.pos.x, P.pos.z, 14)) { c.fight = 2; if (A.hp < A.max) c.hurtInFight = true; } else if (c.fight > 0 && (c.fight -= dt) <= 0 && c.hurtInFight) { c.hurtInFight = false; if (A.hp < A.max && !c.job) { c.job = { k: 'heal' }; c.healT = 30; } }   // after a fight
      if (c.job || threat) return;
      if (A.hp < A.max && c.healT <= 0 && !(c.fight > 0)) { c.job = { k: 'heal' }; c.healT = 35; return; }   // slowly, while she is hurt
      c.bedT = (c.bedT ?? 1) - dt; if (c.bedT > 0) return; c.bedT = 2;
      let b = null, bd = 14; for (const p of pieces) { if (p.type !== 'bed' || !p.mine || !p.crop || p.crop.watered || p.crop.stage >= 3) continue; const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d < bd) { bd = d; b = p; } }
      if (b) c.job = { k: 'water', p: b, time: 1.3 };
    }
  }

  // ---------------- v24: the mount stays where she got off, comes at the horn, goes home to the woods past MFAR ----------------
  const MFAR = 70;
  function gy(x, z) { const b = bridgeAt(x, z), t = terrainH(x, z); return b !== null && b > t ? b : t; }   // a bridge deck, or the ground
  function hide(c) { if (c.gone) return; c.gone = true; c.come = false; c.fade = 0; scene.remove(c.root); }
  function unhide(c, x, z) { c.gone = false; c.fade = 0; c.x = x; c.z = z; c.y = gy(x, z); c.vel.set(0, 0, 0); c.root.scale.setScalar(c.K.scale || 1); c.root.position.set(c.x, c.y, c.z); scene.add(c.root); }
  function deckSnap(c) {   // on a bridge it stands in the middle of the deck, along it: never against the rail or over the water
    if (bridgeAt(c.x, c.z) === null) return;
    const span = (a, max) => { const sx = Math.sin(a), sz = Math.cos(a); let lo = 0, hi = 0; while (lo > -max && bridgeAt(c.x + sx * (lo - 0.2), c.z + sz * (lo - 0.2)) !== null) lo -= 0.2; while (hi < max && bridgeAt(c.x + sx * (hi + 0.2), c.z + sz * (hi + 0.2)) !== null) hi += 0.2; return [lo, hi]; };
    let along = 0, bw = -1; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 24, [lo, hi] = span(a, 40); if (hi - lo > bw) { bw = hi - lo; along = a; } }   // the longest line across the deck runs along the bridge
    const [lo, hi] = span(along + Math.PI / 2, 8), m = (lo + hi) / 2, cx = Math.sin(along + Math.PI / 2), cz = Math.cos(along + Math.PI / 2);
    c.x += cx * m; c.z += cz * m; c.y = gy(c.x, c.z);
    c.yaw = Math.abs(angDiff(along, c.yaw)) < Math.PI / 2 ? along : along + Math.PI;
  }
  function besideHer(rad, r = 3) {   // a free spot at her side, in front of the lens where she sees it
    const f = camera.getWorldDirection(new V3()), base = Math.atan2(f.x, f.z);
    for (const a of [0.55, -0.55, 0.9, -0.9, 0.3, -0.3, 1.3, -1.3, 1.9, -1.9, Math.PI]) for (const rr of [r, r * 0.75, r * 1.4]) {
      const x = P.pos.x + Math.sin(base + a) * rr, z = P.pos.z + Math.cos(base + a) * rr, y = gy(x, z);
      if (Math.abs(y - P.pos.y) < 1.2 && !blocked(x, z, y, rad)) return [x, z];
    }
    return null;
  }
  function keepSpot(c) { c.spot = [c.x, c.z]; S.mountAt = [+c.x.toFixed(1), +c.z.toFixed(1)]; }
  function placeMount(c = mountC()) {   // on load: where she left it; an old save (it used to trail her) puts it beside her
    if (!c) return;
    const a = S.mountAt;
    if (Array.isArray(a) && a.length === 2 && a.every(Number.isFinite)) { c.x = a[0]; c.z = a[1]; }
    else { const s = besideHer(c.rad); c.x = s ? s[0] : P.pos.x + 2.5; c.z = s ? s[1] : P.pos.z; }
    if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 1.5) { const s = besideHer(c.rad, 2.6); if (s) { c.x = s[0]; c.z = s[1]; } }   // she was saved in the saddle: it stands beside her
    c.y = gy(c.x, c.z); c.vel.set(0, 0, 0); deckSnap(c); keepSpot(c);
    if (S.mountGone || Math.hypot(c.x - P.pos.x, c.z - P.pos.z) > MFAR) { S.mountGone = true; hide(c); }
  }
  function warn(c, dt, x, z, r) {   // the deer's job: it smells shadows before she sees them
    c.warnT = (c.warnT || 0) - dt; if (c.warnT > 0) return;
    const e = nearFoe(x, z, r); if (!e) { c.warnT = 0.5; return; }
    c.warnT = 25; c.alertT = 2.5; glint(new V3(c.x, c.y + 2.6, c.z), 0xffe27a, 1.6, 0.6); SFX.play('ui');
    toast(`${c.K.icon} ${nameOf(c.id)} усети сянка`, `${compass(Math.atan2(e.x - P.pos.x, e.z - P.pos.z))} · ${Math.round(Math.hypot(e.x - P.pos.x, e.z - P.pos.z))} м`);
  }
  function wetLine(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.5); for (let i = 1; i < n; i++) if (deep(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return true; return false; }   // deep water on the straight way
  function stay(c, dt) {   // the mount, when she is not on it: it waits where she got off
    const K = c.K; c.tsp.visible = false;
    if (c.summonT > 0) {   // called from the woods: sparkles beside her, then it stands there
      c.summonT -= dt; const [x, z] = c.sumAt, y = gy(x, z);
      if (rnd() < dt * 30) burst(new V3(x + (rnd() - 0.5) * 2, y + 0.2 + rnd() * 1.6, z + (rnd() - 0.5) * 2), [0xf1ecff, 0xd9ccff, 0xfff1a6], 1, { up: 1.2, speed: 0.4, life: 0.8, g: 0, add: true });
      if (c.summonT <= 0) {
        unhide(c, x, z); c.grow = 0.02; c.root.scale.setScalar(0.02); c.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); deckSnap(c); keepSpot(c); S.mountGone = false; S.mountOut = true; c.sleep = false;
        burst(new V3(x, y + 1, z), [0xffffff, 0xd9ccff, 0xff8fb8], 18, { up: 2, speed: 3, life: 0.9, add: true }); glint(new V3(x, y + 1.4, z), 0xffffff, 3, 0.6); SFX.play('learn');
        toast(`${K.icon} ${nameOf(c.id)} е тук`, KB('V или F: яхни го', 'натисни „Яхни“ или го докосни')); save();
      }
      return 0;
    }
    if (c.gone) return 0;
    if (c.grow < 1) { c.grow = Math.min(1, c.grow + dt * 3); c.root.scale.setScalar((K.scale || 1) * smooth(c.grow)); }
    const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
    if (c.fade > 0) {   // too far from her: it shrinks into a puff of sparkles and is gone
      c.fade -= dt * 1.6; c.root.scale.setScalar((K.scale || 1) * Math.max(0.02, c.fade));
      if (rnd() < dt * 24) burst(new V3(c.x, c.y + 1, c.z), [0xf1ecff, 0xd9ccff], 2, { up: 1.5, life: 0.7, add: true });
      if (c.fade <= 0) { hide(c); S.mountGone = true; S.mountOut = false; toast(`${K.icon} ${nameOf(c.id)} се прибра в гората`, TOUCH ? 'натисни „📯 Повикай“, когато ти потрябва' : 'H: повикай го, когато ти потрябва'); save(); }
      return 0;
    }
    if (d > MFAR) { c.fade = 1; c.come = false; return 0; }
    c.state = c.alertT > 0 ? 'alert' : 'tame'; c.sleep = false;
    let sp = 0; const px = c.x, pz = c.z, py = c.y, onDeck = bridgeAt(c.x, c.z) !== null;
    if (c.come) {   // the horn: it runs to her along a real path, round houses and the river
      if (d < 2.8) { c.come = false; c.vel.set(0, 0, 0); deckSnap(c); keepSpot(c); SFX.play('babble', c); toast(`${K.icon} ${nameOf(c.id)} е до теб`, KB('V или F: яхни го', 'натисни „Яхни“ или го докосни')); }
      else {
        c.nav = c.nav || {}; c.navT = (c.navT || 0) - dt;
        if (c.navT <= 0) {
          c.navT = 0.5; c.navOn = d < 45 && !(c.navOff > clock) && (boxesNear(c.x, c.z, 20).length > 0 || boxesNear(P.pos.x, P.pos.z, 12).length > 0 || ruinBoxes(c.x, c.z, 20).length > 0);   // round houses where there are any; open country is whiskers
          if (!wetLine(c.x, c.z, P.pos.x, P.pos.z)) c.wetR = null; else if (!c.wetR) c.wetR = ROADNET.route(c.x, c.z, P.pos.x, P.pos.z).filter((q, i, r) => i === r.length - 1 || !deep(q.x, q.z));   // the river between them: it takes the road and its bridge
        }
        let tx = null; if (c.wetR) { while (c.wetR.length > 1 && Math.hypot(c.wetR[0].x - c.x, c.wetR[0].z - c.z) < 2.2) c.wetR.shift(); tx = c.wetR[0]; if (c.wetR.length === 1 && Math.hypot(tx.x - c.x, tx.z - c.z) < 2.2) c.wetR = tx = null; }
        let h = null; if (c.navOn && !tx) { const t0 = performance.now(); h = NAV.walk(c.nav, c, P.pos, 7, dt); if (performance.now() - t0 > 20) c.navOff = clock + 3; }
        const a = tx ? Math.atan2(tx.x - c.x, tx.z - c.z) : h ?? Math.atan2(P.pos.x - c.x, P.pos.z - c.z), L = Math.min(3, tx ? Math.hypot(tx.x - c.x, tx.z - c.z) : d);
        sp = moveCreature(c, dt, c.x + Math.sin(a) * L, c.z + Math.cos(a) * L, d > 8 ? K.speed * 1.25 : K.speed * 0.6);
        if (c.stuck > 2.5) { c.stuck = 0; c.nav = {}; if (!onScreen(c.x, c.y, c.z) && popBehind(c)) c.y = gy(c.x, c.z); }
      }
    } else if (d < 5) { sp = moveCreature(c, dt, c.x, c.z, 0); if (!onDeck) face(c, P.pos.x, P.pos.z, dt, 2); c.goal = null; }   // she is close: it looks at her and waits (on a deck it keeps along the rails)
    else {   // grazing round the spot she left it at; never off a bridge deck
      const [sx, sz] = c.spot || [c.x, c.z]; c.stT -= dt;
      if (!onDeck && (!c.goal || c.stT < 0)) { const a = rnd() * 6.28, r = rnd() * 2.5, x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r; c.goal = !blocked(x, z, gy(x, z), c.rad) && Math.abs(gy(x, z) - c.y) < 0.7 ? [x, z] : null; c.stT = 4 + rnd() * 6; c.graze = rnd() < 0.6; }
      if (c.goal && Math.hypot(c.goal[0] - c.x, c.goal[1] - c.z) > 0.5) sp = moveCreature(c, dt, c.goal[0], c.goal[1], K.speed * 0.15);
      else { sp = moveCreature(c, dt, c.x, c.z, 0); if (c.graze) c.sniff = 0.3; }
      c.sleep = W.night > 0.78 && d > 8;
    }
    if (onDeck && bridgeAt(c.x, c.z) === null && Math.abs(gy(c.x, c.z) - py) > 0.8) { c.x = px; c.z = pz; c.y = py; c.vel.set(0, 0, 0); }   // a step off the side of a deck is a fall into the river: not taken
    warn(c, dt, c.x, c.z, 16);
    return sp;
  }
  function callMount() {   // the horn: near, it comes running along a path; gone to the woods, it is summoned beside her
    const c = mountC();
    if (!c) { toast('🦌 Още нямаш животно за яздене', 'облачните елени пасат на големите поляни'); SFX.play('no'); return; }
    if (ride || c.summonT > 0) return;
    const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
    if (c.gone || c.fade > 0 || d > MFAR) { summon(c); return; }
    if (d < 3.5) { toggleRide(true); return; }
    c.come = true; c.nav = {}; c.sleep = false; c.goal = null; SFX.play('horn');
    toast(`📯 ${nameOf(c.id)} идва`, `${Math.round(d)} м · ще застане до теб`);
  }
  function summon(c) {
    const s = besideHer(c.rad, 3.2); if (!s) { toast(`${c.K.icon} Тук няма място за ${nameOf(c.id)}`, 'излез на открито и опитай пак'); SFX.play('no'); return; }
    hide(c); c.summonT = 1.5; c.sumAt = s; const at = new V3(s[0], gy(s[0], s[1]), s[1]); magicCircle(at, 0xd9ccff, 3.4, 1.9); pillar(at, 0xd9ccff, 4, 0.9, 1.7); SFX.play('summon');
    toast(`📯 Викаш ${nameOf(c.id)}…`, 'идва от гората');
  }
  { const b = document.createElement('button'); b.dataset.k = 'KeyH'; b.className = 'tb cl'; b.innerHTML = '<span>📯</span><span>Повикай</span>'; ($('touchui') || document.body).appendChild(b); }   // the horn on the phone: shown where „Яхни“ is, when the mount is not beside her
  {   // a tap on the mount itself (phone): near, she climbs on; farther, it is called over
    const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(); let t0 = null;
    addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; t0 = e.touches.length === 1 && !t.target.closest?.('.tb, .hs, .panel, #chat, #draw, #tut, button') ? [t.identifier, t.clientX, t.clientY, performance.now()] : null; }, { passive: true });
    addEventListener('touchmove', (e) => { if (t0) for (const t of e.changedTouches) if (t.identifier === t0[0] && Math.hypot(t.clientX - t0[1], t.clientY - t0[2]) > 12) t0 = null; }, { passive: true });
    addEventListener('touchend', (e) => { if (!t0) return; const s = t0, t = [...e.changedTouches].find((q) => q.identifier === s[0]); t0 = null; if (t && performance.now() - s[3] < 400) tapMount(t.clientX, t.clientY); }, { passive: true });
    var tapMount = (x, y) => {
      const c = mountC(); if (!c || ride || c.gone || c.fade > 0 || P.state !== 'play' || BM.on || BP.on || panelOpen()) return false;
      ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); rc.setFromCamera(ndc, camera);
      let hit = c.root.visible && rc.intersectObject(c.root, true).length > 0;
      if (!hit) { const v = new V3(c.x, c.y + 1.1, c.z).project(camera); hit = v.z < 1 && Math.hypot((v.x + 1) / 2 * innerWidth - x, (1 - v.y) / 2 * innerHeight - y) < 40; }
      if (!hit) return false;
      if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 3.6) toggleRide(true); else callMount();
      return true;
    };
  }
  function statusOf(id) {   // one short line: what it is doing right now
    const c = C[id], j = c.job, dp = Math.round(Math.hypot(c.x - P.pos.x, c.z - P.pos.z)); let s;
    if (c.K.mount && S.mount === id) {
      if (ride) s = TRIP.r ? `носи те ${TRIP.pin ? 'към знака' : 'към ' + TRIP.name} · ${Math.round(Math.hypot(TRIP.r[TRIP.r.length - 1].x - P.pos.x, TRIP.r[TRIP.r.length - 1].z - P.pos.z))} м` : 'носи те';
      else if (c.summonT > 0) s = 'идва от гората…';
      else if (c.gone) s = 'в гората · повикай го с 📯';
      else if (c.come) s = `тича към теб · ${dp} м`;
      else if (c.alertT > 0) s = `усети сянка · ${dp} м`;
      else s = `${c.sleep ? 'спи' : dp < 6 ? 'чака те' : 'пасе, където го остави'} · ${dp} м`;
    } else if (!following(id)) s = W.night > 0.6 ? 'спи у дома' : 'почива у дома';
    else if (j?.k === 'hunt') s = `следва дира · ${Math.round(Math.hypot(j.t.x - P.pos.x, j.t.z - P.pos.z))} м`;
    else if (j?.k === 'dig') s = 'рови за съкровище!';
    else if (j?.k === 'fetch') s = j.ph === 'back' ? 'носи ти нещо' : 'търси нещо дребно за теб';
    else if (j?.k === 'water') s = 'полива лехата ти';
    else if (j?.k === 'heal') s = 'идва да те излекува';
    else if (c.bite > 0) s = 'хапе сенките';
    else if (c.hide > 0) s = 'крие се зад теб';
    else s = c.kind === 'fox' ? 'върви с теб · души за съкровища' : c.kind === 'moss' ? 'върви с теб · пази лехите и сърцата ти' : 'върви с теб';
    return `${nameOf(id)}: ${s}`;
  }
  function petMenu(c) {   // petting the fox also offers what it can do
    const el = $('chat'); if (!el) return; el.innerHTML = ''; el.classList.add('on'); document.body.classList.add('chatting'); CHAT.id = 'pet'; CHAT.pos = P.pos.clone(); CHAT.t = 12;
    if (PL.on) document.exitPointerLock();
    const chip = (txt, fn, cls) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; el.appendChild(b); };
    chip('🐾 Търси съкровище', () => { closeChat(); hunt(c.id); }, 'go');
    if (c.job) chip('✋ Стига', () => { closeChat(); c.job = null; toast(`${c.K.icon} ${nameOf(c.id)} се връща при теб`, ''); });
    chip('✕', closeChat);
  }
  let stT = 0, lastMc = null;
  function update(dt) {
    if (P.state === 'load') return;
    if (!fixed) normalize();
    const mc = mountC();
    for (const c of Object.values(C)) {
      c.happy = (c.happy || 0) - dt;
      c.alertT = (c.alertT || 0) - dt;
      if (ride && c === mc) {   // she is on its back: it goes where she goes
        c.x = P.pos.x; c.z = P.pos.z; c.y = P.pos.y; c.vel.copy(P.vel).setY(0); c.yaw = P.yaw; c.sleep = false; c.sitK = 0; c.tsp.visible = false; c.state = c.alertT > 0 ? 'alert' : 'tame';
        warn(c, dt, P.pos.x, P.pos.z, 22); animate(c, dt, Math.hypot(P.vel.x, P.vel.z)); continue;
      }
      let sp;
      if (c === mc) sp = stay(c, dt);   // v24: the mount waits where she left it
      else { if (c.gone) unhide(c, c.home[0], c.home[1]); sp = !tamed(c.id) ? wild(c, dt) : following(c.id) ? follow(c, dt) : rest(c, dt); }   // a mount she swapped for another walks home again
      if (c.gone) continue;
      animate(c, dt, sp);
      if (c.digT > 0) { c.digT -= dt; digPose(c); }
    }
    pathAssist(dt); tickPaws(dt);
    if (mc && !mc.gone && (!S.mountAt || Math.hypot(S.mountAt[0] - mc.x, S.mountAt[1] - mc.z) > 1.5)) S.mountAt = [+mc.x.toFixed(1), +mc.z.toFixed(1)];   // saved: where it waits
    const near = !!mc && !mc.gone && !(mc.fade > 0) && !(mc.summonT > 0) && Math.hypot(mc.x - P.pos.x, mc.z - P.pos.z) < 3.5;
    const see = ride || (near && mc.root.visible && onScreen(mc.x, mc.y, mc.z));   // v24: „Яхни“ only for a mount she can see beside her; otherwise the horn
    document.body.classList.toggle('canride', see); document.body.classList.toggle('cancall', !!mc && !see); document.body.classList.toggle('riding', ride); const rb = document.querySelector('.tb.mt'); if (rb) rb.textContent = ride ? 'Слез' : 'Яхни';
    { const ab = document.querySelector('.tb.au'); if (ab && ab.dataset.r !== String(ride)) { ab.dataset.r = String(ride); ab.textContent = ride ? '🧭 Накъде' : '🤖 Авто'; } }
    if (tapped.has('KeyV') && !PK.on()) { if (ride || near) toggleRide(); else if (mc) callMount(); }
    if (tapped.has('KeyH') && !PK.on()) callMount();
    if (GUIDE.pin !== TRIP.seen) {   // v24: a pin set on the map while she rides: the mount sets off for it as soon as the map is closed
      TRIP.seen = GUIDE.pin;
      if (TRIP.r && TRIP.pin) { const g = TRIP.r[TRIP.r.length - 1]; if (GUIDE.pin) TRIP.go = true; else if (Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 5) endTrip('Пристигнахте при знака', true); else endTrip('Знакът е махнат.'); }   // the guide clears a pin she reaches
      else if (ride && GUIDE.pin) TRIP.go = true;
    }
    if (TRIP.go && (!ride || !GUIDE.pin)) TRIP.go = false;
    if (TRIP.go && !document.querySelector('.dlg.on')) { TRIP.go = false; if (CHAT.id === 'trip') closeChat(); travel(pinDest()); }
    if ($('pets').classList.contains('on') && (stT -= dt) <= 0) { stT = 0.4; $('plist').querySelectorAll('[data-s]').forEach((e) => { const t = statusOf(e.dataset.s); if (e.textContent !== t) e.textContent = t; }); }
    if (ride && !P.swim && !P.air && !blocked(P.pos.x, P.pos.z, P.pos.y, 0.6)) lastDry = [P.pos.x, P.pos.z];
    if (ride && (P.swim || BM.on)) toggleRide(false);
    if (ride) { S.rode = (S.rode || 0) + Math.hypot(P.vel.x, P.vel.z) * dt; }
    if (tapped.has('KeyP')) openPets(!$('pets').classList.contains('on'));
  }
  function toggleRide(on = !ride) {
    const c = mountC(); if (!c) return;
    if (on === ride) return;
    if (on && (c.gone || c.summonT > 0 || c.fade > 0)) return;
    PK.stop();
    if (on && blocked(c.x, c.z, c.y, 0.4) && !blocked(P.pos.x, P.pos.z, P.pos.y, 0.4)) { c.x = P.pos.x; c.z = P.pos.z; c.y = P.pos.y; }   // v24: a mount standing badly (over water, in a wall) is ridden from where she stands, never into the river
    ride = on; P.ride = on;
    if (on) {
      c.come = false; c.grow = 1; c.root.scale.setScalar(c.K.scale || 1);
      P.pos.set(c.x, Math.max(P.pos.y, c.y), c.z); P.yaw = c.yaw; c.saddle.visible = true; SFX.play('jump'); burst(P.pos.clone().add(new V3(0, 1.4, 0)), 0xf1ecff, 12, { up: 1, life: 0.6 });
      const pd = pinDest();
      if (pd && Math.hypot(pd.x - P.pos.x, pd.z - P.pos.z) > 12) { toast(`${c.K.icon} ${nameOf(c.id)}`, 'имаш знак на картата: избери „📍 Към знака“ и те носи сам'); TRIP.seen = GUIDE.pin; tripMenu(); }   // v24: the pin is the obvious first choice
      else toast(`${c.K.icon} ${nameOf(c.id)}`, TOUCH ? 'натисни „🧭 Накъде“ и избери място: носи те сам по пътищата' : 'T: избери място и те носи сам по пътищата');
    }
    else {
      c.saddle.visible = false; autoOn = false; endTrip(); if (CHAT.id === 'trip') closeChat();
      if (lastDry && (P.swim || blocked(P.pos.x, P.pos.z, P.pos.y, 0.4))) { c.x = lastDry[0]; c.z = lastDry[1]; } else { c.x = P.pos.x; c.z = P.pos.z; }
      c.y = gy(c.x, c.z); c.vel.set(0, 0, 0); deckSnap(c); keepSpot(c); c.goal = null; c.come = false; S.mountGone = false;   // v24: a bridge deck, not the river bed under it; and it stays right here
      let off = null;
      for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) { const s = new V3(Math.cos(c.yaw + a), 0, -Math.sin(c.yaw + a)).multiplyScalar(1.4); if (!blocked(c.x + s.x, c.z + s.z, c.y, 0.4)) { off = s; break; } }
      if (!P.swim) { P.pos.set(c.x, Math.max(P.pos.y, c.y), c.z); if (off) P.pos.add(off); P.vel.set(0, 3, 0); P.air = true; } S.mountOut = true;
      S.dism = (S.dism || 0) + 1;
      toast(`${c.K.icon} ${nameOf(c.id)} ще те чака тук`, S.dism <= 4 ? (TOUCH ? '„📯 Повикай“ го отдалеч · отидеш ли твърде далеч, се прибира в гората' : 'H: повикай го отдалеч · отидеш ли твърде далеч, се прибира в гората') : '', S.pets[c.id]?.brushed !== W.day ? 1.4 : 0);
      if (S.pets[c.id] && S.pets[c.id].brushed !== W.day) brush(c);   // after the first ride of the day she brushes it
    }
    save();
  }
  function call(id) {   // whistle: it comes running, popping in behind you if it is far away
    const c = C[id];
    if (c.K.mount) { if (S.mount !== id) { if (ride) toggleRide(false); S.mount = id; keepSpot(c); S.mountGone = false; S.mountOut = true; } callMount(); renderPets(); save(); return; }   // v24: the horn; another deer comes and the old one walks home
    SFX.play('babble'); toast(`${c.K.icon} ${nameOf(id)} идва`, ''); S.pet = id;
    if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) > 20 && !onScreen(c.x, c.y, c.z)) popBehind(c);
    renderPets(); save();
  }
  const kindName = (c) => c.K.what.startsWith(c.K.vars[c.v][3]) ? c.K.what : `${c.K.vars[c.v][3]} ${c.K.what}`;   // „облачен елен“, not „облачен облачен елен“
  function hearts(c, n = 8) { burst(new V3(c.x, c.y + c.K.h * (c.K.scale || 1) + 0.3, c.z), 0xff8fb8, n, { up: 1.4, life: 0.9, add: true }); }
  function feed(c) {
    const K = c.K;
    if (c.state === 'flee') { toast(`${K.icon} Избяга`, 'изчакай да се успокои и не тичай'); return; }
    if (!has(K.food)) {
      if (c.trust >= 50 && c.petCd <= 0) { c.petCd = 4; c.trust = Math.min(100, c.trust + 12 * tameMul()); hearts(c, 5); SFX.play('babble'); c.happy = 1.5; if (c.trust >= 100) tame(c); return; }
      toast(`${K.icon} Иска ${costText(K.food)}`, c.trust >= 50 ? 'или почакай и го погали пак' : 'донеси храна'); SFX.play('no'); return;
    }
    pay(K.food); c.trust = Math.min(100, c.trust + 38 * tameMul()); c.sniff = 2; c.state = 'curious'; c.calm = 2; c.happy = 2;
    hearts(c); SFX.play('pick'); SYS.mast('tame', 3);
    if (c.trust >= 100) tame(c); else toast(`${K.icon} ${K.what[0].toUpperCase() + K.what.slice(1)} яде`, `доверие ${Math.round(c.trust)}% · стой мирно до него`);
  }
  function tame(c) {
    const K = c.K, used = Object.values(S.pets).map((p) => p.name), name = K.names.find((n) => !used.includes(n)) || `${K.names[0]} ${Object.keys(S.pets).length + 1}`;
    S.pets[c.id] = { t: Date.now(), kind: c.kind, name, bond: 0 }; delete S.trust[c.id]; c.tsp.visible = false;
    if (K.mount && !S.mount) { S.mount = c.id; S.mountOut = true; S.mountGone = false; keepSpot(c); } else if (!K.mount && !S.pet) S.pet = c.id;   // v24: a new mount waits where she tamed it
    const p = new V3(c.x, c.y + K.h, c.z);
    burst(p, 0xff8fb8, 22, { up: 2, speed: 3, life: 1, add: true }); magicCircle(new V3(c.x, c.y, c.z), 0xff8fb8, K.mount ? 3 : 1.6, 1.4);
    SFX.play('learn'); SYS.msg(`Опитоми ${kindName(c)}!`, `Казва се ${name} · ${K.perk}`); SYS.gain(15); SYS.mast('tame', 10);
    ADV.checkMissions(); renderPets(); save();
  }
  function brush(c) {
    const p = S.pets[c.id], [item, n] = c.K.gift;
    p.brushed = W.day; p.bond = Math.min(10, (p.bond || 0) + 1);
    give(item, n); hearts(c, 10); c.happy = 3; c.air = true; c.vy = 3; SFX.play('pick');
    toast(`${c.K.icon} ${p.name} е доволен`, `+${n} ${ITEMS[item][0]} · приятелство ${p.bond}/10`); save();
  }
  function consider(add) {
    const mc = mountC();
    for (const c of Object.values(C)) {
      if (ride && c === mc) continue;
      const K = c.K, r = K.mount ? 3.6 : 2.9;
      if (!tamed(c.id)) { add(c, c.x, c.z, r, has(K.food) || c.trust < 50 ? `${K.icon} Нахрани (${costText(K.food)}) · 💗${Math.round(c.trust)}%` : `${K.icon} Погали · 💗${Math.round(c.trust)}%`, () => feed(c)); continue; }
      const p = S.pets[c.id], nm = p.name;
      if (K.mount) { if (!c.gone && !(c.fade > 0) && !(c.summonT > 0) && c.root.visible && onScreen(c.x, c.y, c.z)) add(c, c.x, c.z, r, `Яхни ${nm}`, () => { if (S.mount !== c.id) { if (ride) toggleRide(false); S.mount = c.id; S.mountOut = true; S.mountGone = false; keepSpot(c); } toggleRide(true); }); }   // v24: a tap on it and she is up; brushing comes after the ride
      else if (p.brushed !== W.day) add(c, c.x, c.z, r, `${K.icon} Среши ${nm} (+${ITEMS[K.gift[0]][0]})`, () => brush(c));
      else add(c, c.x, c.z, 1.8, `Погали ${nm}`, () => { hearts(c, 6); SFX.play('babble'); c.air = true; c.vy = 3; c.happy = 2; if (c.kind === 'fox' && following(c.id)) petMenu(c); });
    }
  }
  function scare(p, r) { for (const c of Object.values(C)) if (!tamed(c.id) && Math.hypot(c.x - p.x, c.z - p.z) < r) c.scare = 2.5; }
  function lull(p, r, t = 10) { let n = 0; for (const c of Object.values(C)) if (!tamed(c.id) && Math.hypot(c.x - p.x, c.z - p.z) < r) { c.lull = Math.max(c.lull || 0, t); c.scare = 0; n++; } return n; }   // shadow magic: it naps and does not run
  function renderPets() {
    const mine = Object.keys(S.pets).filter((id) => C[id]);
    let h = mine.map((id) => {
      const c = C[id], K = c.K, p = S.pets[id], on = K.mount ? S.mount === id && !S.mountGone : S.pet === id;
      const bt = K.mount ? `<button class="btn" data-m="${id}">📯 Повикай</button>${on ? `<button class="btn alt" data-c="${id}">Прибери</button>` : ''}`   // v24: what each one can be asked, and what it is doing now
        : `${c.kind === 'fox' ? `<button class="btn" data-h="${id}">🐾 Търси съкровище</button>` : ''}<button class="btn ${on ? 'alt' : ''}" data-c="${id}">${on ? 'Почивка' : 'Повикай'}</button>`;
      return `<li class="${on ? 'eq' : ''}"><span class="ic">${K.icon}</span><div><b>${p.name} <button class="ren" data-r="${id}">✏️</button></b><small class="pst" data-s="${id}">${statusOf(id)}</small><small>${kindName(c)} · ${K.perk}<br>приятелство ${'💗'.repeat(Math.ceil((p.bond || 0) / 2)) || '—'} ${p.brushed === W.day ? '· сресан днес' : '· може да се среши'}</small></div><span class="pbt">${bt}</span></li>`;
    }).join('');
    for (const [k, K] of Object.entries(KINDS)) {
      const all = SPAWN.filter((s) => s[1] === k).length, got = mine.filter((id) => C[id].kind === k).length;
      if (got < all) h += `<li><span class="ic">❔</span><div><b>${K.what[0].toUpperCase() + K.what.slice(1)} · диви ${all - got}</b><small>${K.hint} Храна: ${costText(K.food)}.</small></div></li>`;
    }
    $('plist').innerHTML = `<li class="tip"><small>Как се опитомява: върви бавно, спри до животното, нахрани го и стой мирно. 💗 над главата му е доверието. Тичане, удари и магия наблизо го плашат.</small></li>` + h;
    $('plist').querySelectorAll('[data-c]').forEach((b) => b.onclick = () => {
      const id = b.dataset.c, K = C[id].K, on = K.mount ? S.mount === id && !S.mountGone : S.pet === id;
      if (on) { if (K.mount) { if (ride) toggleRide(false); const c = C[id]; if (!c.gone) c.fade = 1; } else { S.pet = null; C[id].job = null; } SFX.play('ui'); renderPets(); save(); } else call(id);   // v24: sent away, the mount fades to the woods
    });
    $('plist').querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { openPets(false); call(b.dataset.m); });
    $('plist').querySelectorAll('[data-h]').forEach((b) => b.onclick = () => { openPets(false); hunt(b.dataset.h); });
    $('plist').querySelectorAll('[data-r]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const id = b.dataset.r, n = prompt('Ново име:', S.pets[id].name); if (n && n.trim()) { S.pets[id].name = n.trim().slice(0, 16); renderPets(); save(); } });
  }
  function openPets(on) { $('pets').classList.toggle('on', on); if (on) { closeOthers('pets'); renderPets(); SFX.play('ui'); } }
  $('bpet').onclick = () => openPets(!$('pets').classList.contains('on')); $('petclose').onclick = () => openPets(false);
  const adopt = (id) => { const c = C[id]; if (c && !tamed(id)) { c.trust = 100; tame(c); } };
  return { C, KINDS, update, consider, riding, toggleRide, travel, tripMenu, endTrip, TRIP, adopt, call, openPets, scare, lull, mountC, tamed, callMount, hunt, statusOf, tapMount: (x, y) => tapMount(x, y), dbg: { GUIDE, treasures, MFAR, deckSnap, startFetch, paws }, saddle: () => (mountC()?.K.saddle || 1.62) + (mountC()?.rideBob || 0), rideFx: () => mountC() || {} };
})();


const HERO_MESH = [];
const HERO_LOOK = ['0.32,0.62,0.98', '0.2,0.22,0.35', '1.0,0.82,0.70', '1.0,0.84,0.3'];
const CRAFT = (() => {
  const S = ADV.S; S.tools = S.tools || []; S.clothes = S.clothes || []; S.wear = S.wear ?? null; S.gear = S.gear || {};
  const TOOLS = {
    axe: { icon: '🪓', name: 'Желязна брадва', desc: 'дървото пада с 2 удара и дава +1 🪵', cost: { plank: 2, ingot: 2 }, shop: 'smith' },
    pick: { icon: '⛏️', name: 'Кирка', desc: 'камъкът се троши по-бързо и дава +1 🪨', cost: { plank: 2, ingot: 2 }, shop: 'smith' },
    can: { icon: '🚿', name: 'Голяма лейка', desc: 'полива и лехите до теб', cost: { plank: 2, glass: 1 }, shop: 'carp' },
    saddle: { icon: '🐴', name: 'Меко седло', desc: 'еленът ти тича с 25% по-бързо', cost: { plank: 2, cloth: 2 }, shop: 'carp' },
  };
  const CLOTHES = {
    forest: { icon: '🧥', name: 'Горска пелерина', desc: 'ходиш и тичаш с 15% по-бързо', cost: { cloth: 3, flowers: 2 }, suit: '0.36,0.72,0.45', belt: '0.9,0.62,0.3' },
    sea: { icon: '🩱', name: 'Морски костюм', desc: 'плуваш 1,6 пъти по-бързо', cost: { cloth: 2, glass: 1 }, suit: '0.2,0.62,0.86', belt: '1.0,1.0,1.0' },
    warm: { icon: '🧣', name: 'Пухкав шал', desc: 'сърцата се пълнят два пъти по-бързо', cost: { cloth: 2, fluff: 2 }, suit: '0.96,0.56,0.62', belt: '1.0,0.92,0.55' },
    glow: { icon: '✨', name: 'Светулкова рокля', desc: 'около теб свети нощем', cost: { cloth: 3, glass: 1, shard: 2 }, suit: '0.99,0.87,0.5', belt: '0.72,0.5,1.0' },
  };
  const SETS = { yard: 'fl_yard', market: 'fl_market', home: 'fl_home' };   // the old furniture sets of earlier saves
  const SHOPS = {
    smith: { who: 'Мирко', role: 'ковачът', icon: '🔨', title: 'Ковачницата на Мирко', at: [7.0, 3.35], work: [7.0, 2.45], anim: 'Melee_Hook', speed: 0.75,
      look: ['0.52,0.36,0.26', '0.18,0.15,0.14', '0.93,0.72,0.58', '0.12,0.12,0.12'], hair: 0x3a2a22, beard: 0x3a2a22, tool: 'hammer',
      say: ['Огънят е горещ, желязото чака!', 'Хубавото сечиво пести половината работа.', 'Сенките не обичат звъна на наковалнята.'] },
    tailor: { who: 'Деси', role: 'шивачката', icon: '🧵', title: 'Шивачницата на Деси', at: [-6.2, 1.05], work: [-6.2, 1.9], anim: 'Farm_Harvest', speed: 0.6,
      look: ['0.78,0.52,0.86', '0.35,0.22,0.3', '0.98,0.8,0.68', '1.0,0.95,0.7'], hair: 0x8a4a2a, bun: true, scarf: 0xffd36a,
      say: ['Цветята стават бои, боите стават рокли!', 'С хубава дреха и пътят е по-лек.', 'Донеси ми цветя и ще те облека като принцеса.'] },
    carp: { who: 'Тошо', role: 'дърводелецът', icon: '🪚', title: 'Дърводелната на Тошо', at: [1.6, 5.85], work: [1.6, 7.0], anim: 'TreeChopping_Loop', speed: 0.8,
      look: ['0.45,0.66,0.38', '0.3,0.24,0.2', '0.95,0.76,0.62', '0.55,0.35,0.2'], hat: true, beard: 0xc06a2a, tool: 'axe',
      say: ['Дърво до дърво — и става къща!', 'Хубав лък се прави от хубава дъска.', 'Направи си двор — бъчви, пейки, цветя.'] },
    train: { who: 'Яра', role: 'учителката', icon: '🥋', title: 'Тренировъчната зала', at: [0.9, 11.9], work: [-2.2, 14.6], anim: 'Melee_Hook', speed: 0.55,
      look: ['0.2,0.42,0.72', '0.12,0.14,0.22', '0.85,0.62,0.48', '0.95,0.85,0.4'], hair: 0x1c1a24, bun: true, scarf: 0x5fd4ff,
      say: ['Всеки ден малко — и ставаш непобедима!', 'Удряй с цялото тяло, не само с ръката!', 'Магията слуша спокойното сърце.'] },
  };
  // v24: the new village: each master works in the yard by their own house; two new villagers, the banker and the mayor
  for (const [k, at, work] of [['smith', [22.3, 8.5], [22.3, 7.6]], ['tailor', [-14.5, 18.0], [-15.6, 18.0]], ['carp', [14.3, 18.2], [15.6, 18.2]], ['train', [TOWN.HALL.x + 2.9, TOWN.HALL.z - 2.1], [TOWN.HALL.x - 0.2, TOWN.HALL.z + 0.6]]]) Object.assign(SHOPS[k], { at, work });
  SHOPS.bank = { who: 'Бончо', role: 'банкерът', icon: '💰', title: 'Банката', at: [25.3, -10.1], work: [25.4, -8.9], anim: 'Idle_Loop', speed: 0.6,
    look: ['0.3,0.32,0.45', '0.15,0.15,0.2', '0.9,0.72,0.6', '0.85,0.7,0.3'], hair: 0x9a9aa0, beard: 0x9a9aa0,
    say: ['Монета по монета — и става съкровище.', 'Сандъкът е здрав, ключът е у мен.', 'Добре дошла в банката, мила!'] };
  SHOPS.chief = { who: 'Вела', role: 'кметицата', icon: '🔔', title: 'Кметството', at: [11.6, -16.75], work: [11.6, -17.9], anim: 'Idle_Loop', speed: 0.6,
    look: ['0.62,0.2,0.3', '0.3,0.12,0.18', '0.92,0.76,0.64', '0.95,0.85,0.4'], hair: 0xe8e4ec, bun: true, scarf: 0xffd36a,
    say: ['Добре дошла в селото, мила!', 'Всеки в селото си има място. И ти.', 'Парцелът до южната порта е твой.'] };
  const TIER = [0, 1, 1.4, 1.9, 2.5], SPEC = [0, 0, 3, 6, 9];
  const QN = ['Нормално', 'Добро', 'Отлично', 'Шедьовър'], QM = [1, 1.1, 1.25, 1.5], QC = ['#d6dae4', '#86f08a', '#6fc2ff', '#ffbf4a'];
  const WSHOP = { sword: 'smith', spear: 'smith', hammer: 'smith', crystal: 'smith', bow: 'carp', staff: 'carp' };
  WSHOP.dagger = 'smith';   // v24: Мирко forges the daggers too
  const SPECK = { smith: 'smith', carp: 'carp', tailor: 'tailor' };
  const REFINE = { smith: [['ingot', { ore: 2, wood: 2 }]], carp: [['plank', { wood: 3 }]], tailor: [['cloth', { fiber: 3 }], ['cloth', { fluff: 2 }]] };
  const gearOf = (k) => S.gear[k] || { t: 1, q: 0 };
  const gearMul = (k) => { const g = gearOf(k); return TIER[g.t] * QM[g.q]; };
  function upCost(k, t) {
    const m = t - 1, c = k === 'sword' || k === 'crystal' ? { ingot: 2 * m, plank: m } : k === 'bow' ? { plank: 2 * m, cloth: m } : { plank: m, cloth: m, glass: 1 };
    if (t >= 3) c.shard = t === 3 ? 1 : 3; return c;
  }
  function rollQ(shop) { const r = rnd() + (SYS.ml(shop) - 1) * 0.025; return r > 0.97 ? 3 : r > 0.82 ? 2 : r > 0.55 ? 1 : 0; }
  const qTag = (q) => `<span style="color:${QC[q]}">${QN[q]}</span>`;
  const V = [];
  const ownedT = (k) => S.tools.includes(k);
  const toolMesh = (kind) => {
    const g = new THREE.Group(), wd = toon(0x8a5a32), ir = toon(0x55565e);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 6), wd); h.position.y = 0.18; g.add(h);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, kind === 'axe' ? 0.2 : 0.16), ir); head.position.set(0, 0.4, kind === 'axe' ? 0.06 : 0); g.add(head);   // item space: handle up out of the fist, the edge or face along the knuckles
    return g;
  };
  function spawn(model, clips) {
    for (const [k, sh] of Object.entries(SHOPS)) {
      const m = skClone(model);
      m.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; o.material = bodyMat(...sh.look); } });
      { const sk = []; m.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); }); sk.forEach(inkOutline); }
      const g = new THREE.Group(); g.add(m); g.scale.setScalar(k === 'carp' ? 1.02 : 0.96); scene.add(g);
      const [x, z] = sh.at; g.position.set(x, groundAt(x, z, 9), z);
      const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c);
      const head = m.getObjectByName('Head'), neck = m.getObjectByName('neck_01'), hand = m.getObjectByName('hand_r');
      const add = (geo, col, px, py, pz, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, toon(col)); o.position.set(px, py, pz); o.scale.set(sx, sy, sz); o.castShadow = true; head.add(o); return o; };
      if (sh.hair) add(new THREE.SphereGeometry(0.122, 16, 10), sh.hair, 0, 0.1, -0.012, 1, sh.bun ? 0.92 : 0.8, 1.08);
      if (sh.bun) add(new THREE.SphereGeometry(0.075, 12, 8), sh.hair, 0, 0.17, -0.11);
      if (sh.beard) add(new THREE.SphereGeometry(0.08, 10, 8), sh.beard, 0, -0.04, 0.07, 1.1, 0.8, 0.7);
      if (sh.hat) { add(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 18), 0xe8c56a, 0, 0.15, 0); add(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 14), 0xe8c56a, 0, 0.21, 0); add(new THREE.CylinderGeometry(0.122, 0.122, 0.03, 14), 0xc0503a, 0, 0.18, 0); }
      if (sh.scarf && neck) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 6, 16), toon(sh.scarf)); s.rotation.x = Math.PI / 2; neck.add(s); }
      if (sh.tool && hand) { const t = toolMesh(sh.tool); HANDS.mountOn(hand, t, 'r'); }
      const home = Math.atan2(sh.work[0] - x, sh.work[1] - z);
      const sign = makeSign(sh); sign.position.set(x, groundAt(x, z, 9) + 2.55, z); scene.add(sign);
      V.push({ k, sh, g, m, mixer, acts, cur: null, yaw: home, home, x, z, talkT: 0, sign });
      g.rotation.y = home;
    }
  }
  function makeSign(sh) {
    const t = canvasTex(256, 64, (x) => { x.fillStyle = 'rgba(30,26,40,.72)'; x.beginPath(); x.roundRect(4, 6, 248, 52, 20); x.fill(); x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`${sh.icon} ${sh.who}`, 128, 33); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.6, 0.4, 1); return s;
  }
  function update(dt) {
    for (const v of V) {
      v.mixer.update(dt);
      if (DEMO.L && DEMO.a?.who === v.k) LIFE.rise(v);
      if (updateDemo(dt, v.k)) { v.sign.position.set(v.x, v.g.position.y + 2.45, v.z); continue; }
      const dx = P.pos.x - v.x, dz = P.pos.z - v.z, d = Math.hypot(dx, dz);
      v.talkT -= dt;
      v.sign.position.x = v.x; v.sign.position.z = v.z;
      if (LIFE.step(v, dt, d)) { v.sign.visible = !v.mode && d > 3.4 && d < 18; v.sign.position.y = v.g.position.y + (v.mode === 'sit' ? 2.0 : 2.45); continue; }
      const near = d < 3.2 || v.talkT > 0;
      const want = near ? Math.atan2(dx, dz) : v.home;
      v.yaw += angDiff(want, v.yaw) * Math.min(1, 4 * dt); v.g.rotation.y = v.yaw;
      const name = v.talkT > 0 ? 'Idle_TalkingPhone_Loop' : near ? 'Idle_FoldArms_Loop' : v.sh.anim;
      if (v.cur !== name) { const a = v.acts[name], b = v.acts[v.cur]; if (a) { a.reset().play(); a.timeScale = name === v.sh.anim ? v.sh.speed : 1; if (b) a.crossFadeFrom(b, 0.35, false); } v.cur = name; }
      v.sign.visible = d > 3.4 && d < 18; v.sign.position.y = v.g.position.y + 2.45 + Math.sin(performance.now() / 500 + v.x) * 0.04;
      if (v.k === 'smith' && v.cur === v.sh.anim && Math.random() < dt * 1.3 && d < 18 && Math.hypot(v.x - v.sh.at[0], v.z - v.sh.at[1]) < 0.6) burst(new V3(v.sh.work[0], v.g.position.y + 0.95, v.sh.work[1]), [0xffc04a, 0xff7a2a, 0xffffff], 5, { up: 2.2, life: 0.45, add: true, size: 0.35 });
    }
  }
  function consider(add) { for (const v of V) add(v, v.x, v.z, 2.6, v.mode === 'bed' ? `💤 Събуди ${v.sh.who}` : `${v.sh.icon} Говори с ${v.sh.who}`, () => { if (v.mode === 'bed') LIFE.bubble(v, 'Ммм… ти ли си, мила? Кажи…'); openShop(v.k); }); considerStations(add); }
  // ---- recipes: she can make or order only what somebody has taught her ----
  const BASIC = { axe0: { name: 'Каменна брадва', desc: 'сече дървета: 3 удара, 3 дърва' }, pick0: { name: 'Каменна кирка', desc: 'троши камъни и вади руда' } };
  const TEACHER = { self: 'Сама', rosa: 'Баба Роза', smith: 'Мирко', carp: 'Тошо', tailor: 'Деси' };
  const TEACH = { t_axe: { stone: 2 }, t_pick: { stone: 2 }, w_crystal: { shard: 1 }, w_staff: { shard: 1 }, w_hammer: { stone: 2 }, d_pie: { pumpkin: 1 }, d_stew: { mushroom: 2 }, d_stonesoup: { pebble: 2 }, t_can: { wood: 2 }, t_saddle: { wood: 2 }, fl_yard: { wood: 3 }, fl_market: { wood: 3 }, c_forest: { flowers: 2 }, c_sea: { flowers: 2 }, c_warm: { fluff: 1 }, c_glow: { shard: 1 } };   // what the teacher asks for the lesson; not listed = free
  const RECIPES = {
    axe0: { by: 'self', hand: true, kind: 'tool', key: 'axe0', icon: 'axe0', ...BASIC.axe0, cost: { twig: 3, pebble: 2 } },
    pick0: { by: 'self', hand: true, kind: 'tool', key: 'pick0', icon: 'pick0', ...BASIC.pick0, cost: { twig: 3, pebble: 2 } },
  };
  // v23: food is cooked at a pot (Роза's by her house, or her own hearth or pot at home), then eaten from the bag
  const DISHES = { d_juice: { berries: 3 }, d_tea: { herb: 2, berries: 1 }, d_roast: { pumpkin: 1, wood: 1 }, d_soup: { mushroom: 2, herb: 1 }, d_pie: { pumpkin: 2, berries: 2 }, d_stew: { mushroom: 3, herb: 1, pumpkin: 1 }, d_stonesoup: { pebble: 1, herb: 2, mushroom: 1 } };
  for (const [k, cost] of Object.entries(DISHES)) RECIPES[k] = { by: 'rosa', kind: 'food', key: k, icon: k, name: Cap(ITEMS[k][1]), get desc() { return FOOD.DISH[k].d; }, cost };
  const refId = (out, i) => i ? out + (i + 1) : out;
  for (const [shop, list] of Object.entries(REFINE)) list.forEach(([out, cost], i) => { RECIPES[refId(out, i)] = { by: shop, kind: 'item', key: out, icon: out, name: Cap(ITEMS[out][1]) + (list.length > 1 ? (i ? ' от пух' : ' от влакна') : ''), desc: 'суровина за по-хубави неща', cost }; });
  for (const [k, w] of Object.entries(ADV.WEAP)) RECIPES['w_' + k] = { by: WSHOP[k], kind: 'weapon', key: k, icon: 'w_' + k, name: w.name, desc: w.desc, cost: w.cost };
  for (const [k, t] of Object.entries(TOOLS)) RECIPES['t_' + k] = { by: t.shop, kind: 'tool', key: k, icon: 'tool_' + k, name: t.name, desc: t.desc, cost: t.cost };
  for (const [k, c] of Object.entries(CLOTHES)) RECIPES['c_' + k] = { by: 'tailor', kind: 'cloth', key: k, icon: 'c_' + k, name: c.name, desc: c.desc, cost: c.cost };
  // v22: furniture is made at a workbench; Тошо teaches it in three lessons; each master teaches her to build his workshop at home
  for (const t of FURN) RECIPES['f_' + t] = { by: 'carp', kind: 'furn', key: t, icon: 'b_' + t, name: PIECES[t].name, desc: 'мебел: слага се където поискаш, в къщата или на двора', cost: PIECES[t].cost, quiet: true };
  const BUNDLE = { fl_yard: ['Мебели за двора', 'barrel', ['barrel', 'crate', 'bench', 'planter']], fl_home: ['Мебели за дома', 'cot', ['cot', 'table', 'dresser', 'rug', 'hearth', 'candle']], fl_market: ['Сергия и комин', 'stall', ['stall']] };
  for (const [id, [name, ico, list]] of Object.entries(BUNDLE)) RECIPES[id] = { by: 'carp', kind: 'lesson', icon: 'b_' + ico, name, desc: list.map((t) => PIECES[t].name.toLowerCase()).join(', ') + (id === 'fl_market' ? ' и комин' : '') + ': правиш ги на тезгяха', teaches: list.map((t) => 'f_' + t) };
  const STK = {   // the workshops: who keeps one in the village, what craft it trains, how she works at it
    wb: { name: 'Тезгях', icon: '🪚', spec: 'carp', who: 'carp', anim: 'TreeChopping_Loop', speed: 0.7, fx: [0xd59a62, 0xf1d3a1], what: 'мебели, лък, жезъл, лейка, седло' },
    saw: { name: 'Магаре за рязане', icon: '🪵', spec: 'carp', who: 'carp', anim: 'TreeChopping_Loop', speed: 0.8, fx: [0xd59a62, 0xf1d3a1], what: 'реже дърва на дъски, само' },
    furnace: { name: 'Пещ', icon: '🔥', spec: 'smith', who: 'smith', anim: 'Farm_Harvest', speed: 0.8, fx: [0xff9a3a, 0xffd36a], what: 'топи руда на слитъци, сама' },
    anvil: { name: 'Наковалня', icon: '🔨', spec: 'smith', who: 'smith', anim: 'Melee_Hook', speed: 0.55, fx: [0xffd36a, 0xffffff], what: 'брадва, кирка, мечове' },
    loom: { name: 'Стан', icon: '🧵', spec: 'tailor', who: 'tailor', anim: 'Farm_Harvest', speed: 0.7, fx: [0xffb3d1, 0xfff1f6], what: 'тъче плат сам; шиеш дрехи' },
    pot: { name: 'Котле', icon: '🍲', spec: 'cook', who: 'rosa', anim: 'Interact', speed: 0.8, fx: [0xffc68a, 0xffffff], what: 'сок, чай, супи, пай и яхния' },
  };
  const SG = { saw: 'n', furnace: 'f', anvil: 'f', pot: 'n' }, gw = (k, m, f, n) => SG[k] === 'f' ? f : SG[k] === 'n' ? n : m;   // v24: магаре and котле are neuter, пещ and наковалня feminine: свое, своя, твое, заета…
  for (const [k, K] of Object.entries(STK)) RECIPES['s_' + k] = { by: K.who, kind: 'lesson', icon: 'b_' + k, name: `${gw(k, 'Свой', 'Своя', 'Свое')} ${K.name.toLowerCase()}`, desc: `строиш си ${gw(k, 'го', 'я', 'го')} у дома от „Строй“ → Работилници: ${K.what}`, build: k };
  const axe = () => ownedT('axe') ? 'axe' : ownedT('axe0') ? 'axe0' : null, pick = () => ownedT('pick') ? 'pick' : ownedT('pick0') ? 'pick0' : null;   // the best one she owns; she takes it out by herself
  const tinfo = (k) => TOOLS[k] || BASIC[k], tkey = (k) => TOOLS[k] ? 'tool_' + k : k;
  const owns = (r) => r.kind === 'tool' ? ownedT(r.key) : r.kind === 'weapon' ? ADV.S.owned.includes(r.key) : r.kind === 'cloth' ? S.clothes.includes(r.key) : false;
  function migrate() {   // nobody loses what she already has: owning the thing means knowing how it is made
    KNOWN.add('axe0'); KNOWN.add('pick0');
    if (KNOWN.has('brew')) KNOWN.add('d_tea'); if (KNOWN.has('stew')) KNOWN.add('d_stew');   // v23: the old hand recipes became dishes
    for (const [id, r] of Object.entries(RECIPES)) if (owns(r) || (r.kind === 'item' && inv[r.key] > 0)) KNOWN.add(id);
    for (const [old, id] of Object.entries(SETS)) if (ownedT(old) || KNOWN.has('t_' + old)) { KNOWN.add(id); for (const f of RECIPES[id].teaches) KNOWN.add(f); }
    for (const [id, r] of Object.entries(RECIPES)) if (r.kind === 'lesson' && r.teaches && KNOWN.has(id)) for (const f of r.teaches) KNOWN.add(f);
    for (const k of [...KNOWN]) if (!RECIPES[k]) KNOWN.delete(k);
    if (S.wk) { for (const [k, n] of Object.entries(S.wk)) if (k in inv) give(k, +n || 0); delete S.wk; toast('Работата спря', 'материалите са в раницата'); }   // v24: the page closed mid-work
  }
  function testAll() { for (const k of ['axe0', 'pick0', ...Object.keys(TOOLS)]) if (!ownedT(k)) S.tools.push(k); for (const id of Object.keys(RECIPES)) KNOWN.add(id); }
  // what each thing is for and where it comes from; the second speaks only of what she has already found out
  const USE = {
    twig: 'За каменна брадва и кирка', pebble: 'За каменна брадва и кирка', herb: 'За чай и супи на котлето', mushroom: 'За супа и яхния на котлето',
    d_juice: 'Пие се: утолява жаждата, тичаш по-бързо', d_tea: 'Пие се: връща сърце, сърцата се пълнят по-бързо', d_roast: 'Яде се: засища', d_soup: 'Яде се: засища и връща сърце', d_pie: 'Яде се: засища за дълго', d_stew: 'Яде се: пълни сърцата, по-силен удар', d_stonesoup: 'Яде се: засища',
    wood: 'За строене, дъски, слитъци и първите оръжия', stone: 'За огнище, пътека, комин и кристален меч', ore: 'Мирко я топи на слитъци', berries: 'Храна за горските животни и за билков чай', flowers: 'За лък, дрехи и сандъчета с цветя',
    fiber: 'Деси тъче плат от тях', seeds: 'Садиш ги в леха и растат тикви', pumpkin: 'За Баба Роза и за облачния елен', clay: 'За покрив', glass: 'За прозорци, жезъл, лейка и дрехи', coal: 'За фенери',
    shard: 'За жезъл, кристален меч и по-силни оръжия', fluff: 'Деси тъче плат и шие шал от него', plank: 'За сечива, мебели и по-силни оръжия', ingot: 'За желязна брадва, кирка и по-силни мечове', cloth: 'За дрехи, седло и сергия',
  };
  const SRC = {
    twig: 'лежат под дърветата, вземаш ги с ръце', pebble: 'лежат край камъните и по пясъка, вземаш ги с ръце', herb: 'растат по поляните, береш ги с ръце', mushroom: 'растат под дърветата, береш ги с ръце',
    wood: () => axe() ? 'сечеш дървета с брадвата' : 'от дървета, но трябва брадва (3 клонки + 2 камъчета)', stone: () => pick() ? 'трошиш камъни с кирката' : 'от камъни, но трябва кирка (3 клонки + 2 камъчета)',
    ore: () => pick() ? 'пада от камъните, по-често далеч от селото' : 'крие се в камъните, трябва кирка', berries: 'от сините храсти, с ръце', flowers: 'цветята по поляните, с ръце', fiber: 'идват с всяко откъснато цвете', seeds: 'от цветя и от отсечени дървета',
    pumpkin: 'расте в леха от семена, поливай я', clay: () => found.has('clay') ? 'руните вода и земя край водата' : 'ражда се там, където водата среща земята', glass: () => found.has('glass') ? 'огън върху пясък, има и в сандъци' : 'Баба Роза дава, има и в заровени сандъци',
    coal: () => found.has('burn') || found.has('bolt_tree') ? 'остава от дърво, изгоряло от огън или мълния' : 'остава от изгоряло дърво', shard: 'падат от победени сенки, нощем и в Сенчестите хълмове', fluff: 'дават го опитомени животни, когато ги срешеш',
    plank: () => KNOWN.has('plank') ? 'Тошо ги реже: 3 дърва за дъска' : 'Тошо дърводелецът ги реже, научи рецептата при него', ingot: () => KNOWN.has('ingot') ? 'Мирко ги топи: 2 руда и 2 дърва за слитък' : 'Мирко ковачът ги топи, научи рецептата при него',
    cloth: () => KNOWN.has('cloth') || KNOWN.has('cloth2') ? 'Деси го тъче от 3 влакна или 2 пуха' : 'Деси шивачката го тъче, научи рецептата при нея',
  };
  const src = (k) => (typeof SRC[k] === 'function' ? SRC[k]() : SRC[k]) || '';
  Object.assign(USE, { wheat: 'На мелницата при Баба Роза става брашно', wseed: 'Сееш ги в леха и расте жито', flour: 'За хляб и тиквеник на котлето', d_bread: 'Яде се: засища, по-силен удар', d_tikvenik: 'Яде се: връща сърце, сърцата се пълнят по-бързо' });   // v24
  Object.assign(SRC, { wheat: 'жънеш го в нивите край Вятърната могила или в своя леха', wseed: 'падат понякога, докато жънеш, и от твоите лехи с жито', flour: () => KNOWN.has('flour') ? 'мелницата до котлето на Баба Роза: 2 жито за брашно' : 'Баба Роза те учи да мелиш, на мелницата до котлето ѝ', d_bread: 'на котлето: 2 брашно и 1 дърво', d_tikvenik: 'на котлето: 2 брашно и 1 тиква' });
  const srcLines = (cost) => Object.keys(cost).filter((k) => inv[k] < cost[k]).map((k) => `<small class="src">${ITEMS[k][1]}: ${src(k)}</small>`).join('');
  // v24: since v22 she refines and cooks herself; the bag said „Тошо ги реже“ and had no answer for a dish
  Object.assign(SRC, { pumpkin: 'растат в леха от семена, поливай я',
    plank: () => KNOWN.has('plank') ? 'режеш ги на магарето за рязане: 3 дърва за дъска' : 'научи при Тошо дърводелеца как се режат',
    ingot: () => KNOWN.has('ingot') ? 'топиш ги в пещта: 2 руда и 2 дърва за слитък' : 'научи при Мирко ковача как се топят',
    cloth: () => KNOWN.has('cloth') || KNOWN.has('cloth2') ? 'тъчеш го на стана от 3 влакна или 2 пуха' : 'научи при Деси шивачката как се тъче' });
  for (const k of Object.keys(DISHES)) SRC[k] = SRC[k] || 'готвиш на котлето при Баба Роза или у дома';
  Object.assign(USE, { ore: 'Топиш я в пещта на слитъци', fiber: 'Тъчеш плат от тях на стана', fluff: 'Тъчеш плат от него на стана; и за пухкав шал' });
  function learnRecipe(id) {
    const r = RECIPES[id], pr = TEACH[id]; if (!r || KNOWN.has(id)) return;
    if (pr && !has(pr)) { SFX.play('no'); return; }
    if (pr) pay(pr); KNOWN.add(id); for (const f of r.teaches || []) KNOWN.add(f); SFX.play('learn'); magicCircle(P.pos, 0x9ad8ff, 2, 1.2);
    toast(`${ic(r.icon, 26)} Нова рецепта: ${r.name}`, r.hand ? 'правиш я сама от раницата' : r.build ? `построй си ${gw(r.build, 'го', 'я', 'го')}: „Строй“ → Работилници` : `правиш ${r.teaches ? 'ги' : 'я'} сама: ${STK[stOf(r)]?.name.toLowerCase() || 'работилницата'}`);
    if (BM.on) renderBuild();
    const what = `${r.teaches ? 'се правят' : 'се прави'} ${r.build ? STK[r.build].name.toLowerCase() : r.name.toLowerCase()}`;   // v24: „се правят мебели“, „се прави пещ“
    const v = V.find((q) => q.k === r.by); if (v) { v.talkT = 3; say(`Гледай внимателно… ето така ${what}. Запомни ли? Вече е в книжката ти.`, v.sh.who, v.g.position); } else if (r.by === 'rosa') say(`Ето така ${what}, мила. Записах ти го в раницата.`);
    renderShop(); save();
    const bs = [...$('slist').querySelectorAll('button:not([disabled])')]; bs.forEach((b) => b.disabled = true); setTimeout(() => bs.forEach((b) => b.disabled = false), 450);   // the second click of a double click must not buy what just appeared under it
  }
  function make(id) {   // only what is made by hand; the rest is ordered at the craftsman's bench
    const r = RECIPES[id]; if (!r || !r.hand || !KNOWN.has(id) || owns(r) || !has(r.cost)) { SFX.play('no'); return false; }
    if (r.kind === 'heal') {
      const A = ADV.S; if (A.hp >= A.max) { toast('Сърцата ти са пълни', 'запази го за по-късно'); SFX.play('no'); return false; }
      pay(r.cost); A.hp = Math.min(A.max, A.hp + r.n); ADV.renderHearts(); SFX.play('pick'); toast(`${ic('heart', 26)} ${r.name}`, r.desc);
    } else { pay(r.cost); S.tools.push(r.key); SFX.play('learn'); SYS.gain(2); magicCircle(P.pos, 0xffd36a, 2, 1.2); toast(`${ic(r.icon, 26)} ${r.name}`, r.kind === 'tool' && BASIC[r.key] ? 'твоя е: тя сама я вади, когато трябва' : r.desc); renderQuest(); }
    save(); return true;
  }
  const actOf = (id, r) => owns(r) ? '<em class="got">имаш</em>' : r.hand ? `<button class="btn" data-mk="${id}" ${has(r.cost) ? '' : 'disabled'}>Направи</button>` : `<em>${STK[stOf(r)] ? STK[stOf(r)].icon + ' ' + STK[stOf(r)].name.toLowerCase() : 'при ' + TEACHER[r.by]}</em>`;
  const recRow = (id, r) => `<li class="rc${owns(r) ? ' own' : ''}"><div class="rh">${ic(r.icon, 26)}<b>${r.name}</b>${actOf(id, r)}</div>${owns(r) ? '' : `<div class="rq">${reqHTML(r.cost)}</div>${srcLines(r.cost)}`}</li>`;
  const lessonRow = (id, r) => { const pr = TEACH[id];
    return `<li class="les"><span class="ic">${ic(r.icon, 30)}</span><div><b>${r.name} <em class="new">урок</em></b><small>${emoIc(r.desc, 14)}</small><div class="rq">${pr ? `<span>за урока:</span>${reqHTML(pr, 16)}` : '<span class="rqi ok">учи те без нищо в замяна</span>'}</div></div><button class="btn" data-learn="${id}" ${!pr || has(pr) ? '' : 'disabled'}>Научи</button></li>`; };
  const reqBox = (cost) => `<div class="rq">${reqHTML(cost)}</div>${srcLines(cost)}`;

  // ---- the bag (E): materials, tools and what she wears, the recipes she knows ----
  function renderBag() {
    BAG.dirty = false; if (!BAG.on) return;
    const A = ADV.S, known = Object.entries(RECIPES).filter(([id, r]) => KNOWN.has(id) && r.kind !== 'lesson');
    const want = new Set(); for (const [, r] of known) if (!owns(r)) for (const k of Object.keys(r.cost)) if (!SEEN.has(k) && !(inv[k] > 0)) want.add(k);
    const slot = (id, pic, cnt, nm, cls = '') => `<button class="sl${BAG.sel === id ? ' sel' : ''}${cls}" data-s="${id}" title="${nm}">${pic}${cnt !== '' ? `<b>${cnt}</b>` : ''}<small>${nm}</small></button>`;
    $('bagmats').innerHTML = (Object.keys(ITEMS).filter((k) => SEEN.has(k) || inv[k] > 0).map((k) => slot('i:' + k, ic(k, 30), inv[k], ITEMS[k][1], inv[k] ? '' : ' zero')).join('')
      + [...want].map((k) => slot('i:' + k, ic('unknown', 30), '', ITEMS[k][1], ' unk')).join('')) || '<p class="empty">Раницата е празна. Клонки, камъчета, билки и гъби се вземат с ръце.</p>';
    $('bageq').innerHTML = (S.tools.filter(tinfo).map((k) => slot('t:' + k, ic(tkey(k), 30), '', tinfo(k).name)).join('')
      + A.owned.filter((k) => ADV.WEAP[k]).map((k) => slot('w:' + k, ic('w_' + k, 30), A.eq === k ? '✓' : '', ADV.WEAP[k].name, A.eq === k ? ' on' : '')).join('')
      + S.clothes.filter((k) => CLOTHES[k]).map((k) => slot('c:' + k, ic('c_' + k, 30), S.wear === k ? '✓' : '', CLOTHES[k].name, S.wear === k ? ' on' : '')).join('')) || '<p class="empty">Още нямаш сечива. Първото е каменната брадва: виж рецептите.</p>';
    const more = Object.keys(TEACHER).filter((by) => by !== 'self').map((by) => [by, Object.entries(RECIPES).filter(([id, r]) => r.by === by && !KNOWN.has(id) && !r.quiet).length]).filter(([, n]) => n);
    $('bagrec').innerHTML = Object.keys(TEACHER).map((by) => { const list = known.filter(([, r]) => r.by === by); return list.length ? `<li class="hd">${by === 'self' ? 'Сама (знаеш ги отначало)' : 'Научено от ' + TEACHER[by]}</li>` + list.map(([id, r]) => recRow(id, r)).join('') : ''; }).join('')
      + (more.length ? `<li class="hint">Още рецепти се учат при майсторите: ${more.map(([by, n]) => `${TEACHER[by]} (${n})`).join(', ')}. Иди при тях и натисни „Научи“.</li>` : '');
    renderDetail();
  }
  function renderDetail() {
    const [t, k] = (BAG.sel || '').split(':'), A = ADV.S; let pic = '', nm = '', cnt = '', tx = '', btn = '';
    if (t === 'i' && ITEMS[k]) { const sn = SEEN.has(k) || inv[k] > 0; pic = ic(sn ? k : 'unknown', 40); nm = Cap(ITEMS[k][1]); cnt = sn ? `× ${inv[k]}` : 'още не си намирала'; tx = k.startsWith('f_') ? 'Мебел: сложи я от „Строй“ където искаш, в къщата или на двора. „Махни“ я връща тук. Прави се на тезгяха.' : `${USE[k]}. Откъде: ${src(k)}.`; }
    else if (t === 't' && tinfo(k)) { pic = ic(tkey(k), 40); nm = tinfo(k).name; tx = `${Cap(emoIc(tinfo(k).desc, 14))}. ${BASIC[k] ? 'Направи я сама от клонки и камъчета.' : `Направено при ${TEACHER[TOOLS[k].shop]}.`}${/axe|pick/.test(k) ? ' Не заема място в лентата: тя сама я вади, когато трябва.' : ''}`; }
    else if (t === 'w' && ADV.WEAP[k]) { const g = gearOf(k), eq = A.eq === k; pic = ic('w_' + k, 40); nm = ADV.WEAP[k].name; cnt = `T${g.t} · ${QN[g.q]}`; tx = `${Cap(ADV.WEAP[k].desc)}, сила ×${gearMul(k).toFixed(2)}. Прави се и се подсилва при ${TEACHER[WSHOP[k]]}. Има свой слот в лентата.`; btn = `<button class="btn${eq ? ' alt' : ''}" data-eq="${k}">${eq ? 'Прибери' : 'Вземи в ръка'}</button>`; }
    if (t === 'i' && FOOD.edible(k) && inv[k] > 0) btn = `<button class="btn" data-eat="${k}">${FOOD.how(k)}</button>`;   // v23: food is eaten from the bag
    if (t === 'c' && CLOTHES[k]) { const on = S.wear === k; pic = ic('c_' + k, 40); nm = CLOTHES[k].name; tx = `${Cap(CLOTHES[k].desc)}. Ушито при Деси.`; btn = `<button class="btn${on ? ' alt' : ''}" data-wear="${k}">${on ? 'Съблечи' : 'Облечи'}</button>`; }
    $('bagdet').innerHTML = nm ? `${pic}<div><b>${nm}</b> ${cnt}<br>${tx}</div>${btn}` : `<div>Докосни нещо от раницата, за да видиш какво е, за какво служи и откъде идва.</div>`;
  }
  function openInv(on) {
    if (on && P.state !== 'play') return;
    BAG.on = on; $('bag').classList.toggle('on', on);
    if (on) { closeOthers('bag'); if (BM.on) setBuild(false); if (DR.on) openDraw(false); openBook(false); aimOff(); closeChat(); renderBag(); SFX.play('ui'); }
  }
  $('bag').addEventListener('click', (e) => {
    const A = ADV.S, q = (sel) => e.target.closest(sel); let b;
    if ((b = q('[data-eat]'))) { FOOD.eat(b.dataset.eat); renderBag(); }
    else if ((b = q('[data-mk]'))) { if (make(b.dataset.mk)) renderBag(); }
    else if ((b = q('[data-eq]'))) { A.eq = A.eq === b.dataset.eq ? null : b.dataset.eq; SFX.play('pick'); hbTick(); renderBag(); save(); }
    else if ((b = q('[data-wear]'))) { S.wear = S.wear === b.dataset.wear ? null : b.dataset.wear; dress(); SFX.play('pick'); renderBag(); save(); }
    else if ((b = q('[data-s]'))) { BAG.sel = b.dataset.s; const [t, k] = BAG.sel.split(':'); if (t === 'w' && A.eq !== k) { A.eq = k; hbTick(); save(); } SFX.play('ui'); renderBag(); }
  });
  $('bagclose').onclick = () => openInv(false); $('bbag').onclick = () => openInv(!BAG.on);

  let shopK = null;
  function rowT(k, t) {
    const o = ownedT(k), id = 't_' + k; if (!o && !KNOWN.has(id)) return lessonRow(id, RECIPES[id]);
    return `<li class="${o ? 'eq' : ''}"><span class="ic">${ic('tool_' + k, 30)}</span><div><b>${t.name}</b><small>${emoIc(t.desc, 14)}</small>${o ? '' : reqBox(t.cost)}</div>${o ? '<button class="btn alt" disabled>Имаш го</button>' : `<button class="btn" data-t="${k}" ${has(t.cost) ? '' : 'disabled'}>Направи</button>`}</li>`;
  }
  function bindLessons() { $('slist').querySelectorAll('[data-learn]').forEach((b) => b.onclick = () => learnRecipe(b.dataset.learn)); }
  function renderRosa() {   // Баба Роза teaches what is cooked by hand
    $('shopt').textContent = 'Кухнята на Баба Роза';
    $('slist').innerHTML = '<li class="hd">Баба Роза учи как се готви. Готвиш на котлето пред гостилницата или на своя камина у дома, после ядеш от раницата.</li>' + Object.entries(RECIPES).filter(([, r]) => r.by === 'rosa' && r.kind !== 'lesson').map(([id, r]) => KNOWN.has(id)
      ? `<li><span class="ic">${ic(r.icon, 30)}</span><div><b>${r.name}</b><small>${r.desc}</small>${reqBox(r.cost)}</div><em>${r.kind === 'item' ? '🪨 на мелницата' : '🍲 на котлето'}</em></li>` : lessonRow(id, r)).join('')
      + Object.entries(RECIPES).filter(([id, r]) => r.by === 'rosa' && r.kind === 'lesson' && !KNOWN.has(id)).map(([id, r]) => lessonRow(id, r)).join('');
    bindLessons(); $('slist').querySelectorAll('[data-mk]').forEach((b) => b.onclick = () => { make(b.dataset.mk); renderShop(); });
    { const q = STN.find((x) => x.id === 'v:pot'); if (q) { $('slist').firstElementChild.insertAdjacentHTML('afterend', `<li><span class="ic">${ic('b_pot', 30)}</span><div><b>Котлето на Баба Роза</b><small>до къщата ѝ: там готвиш</small></div><button class="btn" data-go="v:pot">📍 Покажи</button></li>`);   // v24: the pot stands off her path; the masters show theirs, so does she
      $('slist').querySelector('[data-go]').onclick = () => { openShop(null); GUIDE.pin = { k: q.id, name: 'Котлето на Баба Роза', x: q.x, z: q.z }; say(`Котлето ми е ей там, мила. Застани до него и натисни ${KB('F', '„Действие“')}.`); }; } }
  }
  function renderShop() {
    if (shopK === 'rosa') return renderRosa();
    const sh = SHOPS[shopK]; if (!sh) return;
    $('shopt').textContent = `${sh.icon} ${sh.title}`;
    if (shopK === 'train') { $('slist').innerHTML = SYS.trainRows(); SYS.bindTrain($('slist')); return; }
    if (shopK === 'bank') { $('slist').innerHTML = TOWN.bankRows(); return; }   // v24: the banker and the mayor
    if (shopK === 'chief') { $('slist').innerHTML = TOWN.chiefRows(); TOWN.bindChief($('slist')); return; }
    const sk = SPECK[shopK], lv = SYS.ml(sk), SPN = { smith: '🔨 Ковачество', carp: '🪚 Дърводелство', tailor: '🧵 Шивачество' }[shopK];
    const own = STN.filter((q) => q.who === shopK), pl = own.length > 1, her = sh.who === 'Деси', k0 = own[0]?.kind;   // v24: „неговите пещ и наковалня“, not „неговия пещ“
    let h = `<li class="hd">${sh.who} учи, а ти работиш сама: на ${pl ? (her ? 'нейните' : 'неговите') : gw(k0, her ? 'нейния' : 'неговия', her ? 'нейната' : 'неговата', her ? 'нейното' : 'неговото')} ${own.map((q) => STK[q.kind].name.toLowerCase()).join(' и ')} или на ${pl ? 'свои' : gw(k0, 'свой', 'своя', 'свое')} у дома. ${SPN} ур. ${lv}: по-бърза работа и по-хубаво качество.</li>`;
    h += STN.filter((q) => q.who === shopK).map((q) => { const K = STK[q.kind], qq = S.q[q.id]; settle(q);
      return `<li><span class="ic">${ic('b_' + q.kind, 30)}</span><div><b>${K.name}</b><small>${K.what}${qq && (qq.n || qq.done) ? ` · ${qq.done ? `готови: ${qq.done}` : `работи: ${qq.n}`}` : ''}</small></div><button class="btn" data-go="${q.id}">📍 Покажи</button></li>`; }).join('');
    const les = Object.entries(RECIPES).filter(([id, r]) => r.by === shopK && !KNOWN.has(id) && !r.quiet);
    h += `<li class="hd">Уроци при ${sh.who}</li>` + (les.length ? les.map(([id, r]) => lessonRow(id, r)).join('') : `<li class="hd">Научила си всичко, което ${sh.who} знае. Сега практика!</li>`);
    const kn = Object.entries(RECIPES).filter(([id, r]) => r.by === shopK && KNOWN.has(id) && r.kind !== 'lesson');
    if (kn.length) h += `<li class="hd">Знаеш: ${kn.map(([, r]) => r.name).join(' · ')}</li>`;
    $('slist').innerHTML = h; bindLessons();
    $('slist').querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { const q = STN.find((x) => x.id === b.dataset.go); if (!q) return; openShop(null); GUIDE.pin = { k: q.id, name: STK[q.kind].name, x: q.x, z: q.z }; say(`Ей там е ${STK[q.kind].name.toLowerCase()}. Застани до ${gw(q.kind, 'него', 'нея', 'него')} и натисни ${KB('F', '„Действие“')}.`, sh.who, V.find((v) => v.k === shopK)?.g.position); });
  }
  // ---- v22 workshops: she works the bench herself; what is refined runs on by itself, even while she is away ----
  const STN = [];   // the village workshops; hers are the workshop pieces she built
  const QT = { plank: 4, ingot: 6, cloth: 5, cloth2: 5 };   // seconds a piece takes on its own
  const QREC = { saw: ['plank'], furnace: ['ingot'], loom: ['cloth', 'cloth2'] };
  QT.flour = 5; QREC.mill = ['flour'];   // v24: Роза's quern grinds wheat by itself
  S.q = S.q || {};
  const tMul = (k) => Math.max(0.5, 1 - 0.05 * (SYS.ml(STK[k].spec) - 1));
  const ownStations = () => pieces.filter((p) => p.mine && STATIONS_T.includes(p.type)).map((p) => ({ kind: p.type, x: p.x, z: p.z, id: `p:${p.type}:${p.x.toFixed(2)},${p.z.toFixed(2)}`, own: true, p }));
  const allStations = () => STN.concat(ownStations());
  function villageStations() {   // Тошо's sawhorse, Мирко's forge and anvil stand in the lane already; Тошо gets a bench, Деси a loom
    STN.push({ kind: 'saw', x: 15.6, z: 18.2, id: 'v:saw', who: 'carp' }, { kind: 'furnace', x: 20.4, z: 8.0, id: 'v:furnace', who: 'smith' }, { kind: 'anvil', x: 22.3, z: 7.6, id: 'v:anvil', who: 'smith' });   // v24: in the masters' yards
    const free = (x, z) => !near(x, z, 1.5, (n) => n.solid).length && !boxesNear(x, z, 1.4).some((b) => x > b.min.x - 1.1 && x < b.max.x + 1.1 && z > b.min.z - 1.1 && z < b.max.z + 1.1)
      && !pieces.some((q) => Math.abs(q.x - x) < 1.6 && Math.abs(q.z - z) < 1.6) && !TOWN.lane(x, z) && terrainH(x, z) > WATER + 0.5;
    const spot = (x, z) => { for (let k = 0; k < 60; k++) { const a = k * 2.39, d = k * 0.25, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (free(px, pz)) return [px, pz]; } return [x, z]; };
    const put = (kind, who, x0, z0, yaw) => { const [x, z] = spot(x0, z0), g = new THREE.Group(); buildMesh(kind, g); g.position.set(x, terrainH(x, z), z); g.rotation.y = yaw; g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g);
      addNode({ type: 'deco', x, z, y: terrainH(x, z), r: 0.75, solid: true }); STN.push({ kind, x, z, id: 'v:' + kind, who }); };
    put('wb', 'carp', 15.9, 21.3, -Math.PI / 2); put('loom', 'tailor', -15.8, 21.0, Math.PI / 2); put('pot', 'rosa', -15.2, -11.4, 0);
    put('mill', 'rosa', -17.2, -11.6, 0.5);   // v24: a quern beside Роза's pot, out in the open
  }
  villageStations();
  const stOf = (r) => !r ? null : r.kind === 'furn' || (r.kind === 'lesson' && r.teaches) ? 'wb' : r.kind === 'cloth' ? 'loom' : r.kind === 'food' ? 'pot' : r.kind === 'weapon' ? (WSHOP[r.key] === 'smith' ? 'anvil' : 'wb')
    : r.kind === 'tool' && !r.hand ? (TOOLS[r.key]?.shop === 'smith' ? 'anvil' : 'wb') : r.kind === 'item' ? ({ plank: 'saw', ingot: 'furnace', cloth: 'loom', flour: 'mill' })[r.key] : r.build || null;
  function settle(st, q = S.q[st.id]) {   // what the workshop finished while she was busy or away
    if (!q || !q.n || !q.t0) return;
    const T = QT[q.id] * tMul(st.kind) * 1000, k = Math.min(q.n, Math.floor((Date.now() - q.t0) / T));
    if (k > 0) { q.n -= k; q.done += k; q.t0 = q.n ? q.t0 + k * T : 0; save(); }
  }
  function enqueue(st, id, n) {
    const r = RECIPES[id]; let q = S.q[st.id]; settle(st, q);
    if (q && q.id !== id && (q.n || q.done)) { toast(`${STK[st.kind].name}: ${gw(st.kind, 'зает', 'заета', 'заето')}`, q.n ? 'първо да довърши започнатото' : 'първо вземи готовото'); SFX.play('no'); return; }
    if (n === 'all') { n = 0; while (n < 99 && has(Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, v * (n + 1)])))) n++; }
    const c = Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, v * n]));
    if (!n || !has(c) || !KNOWN.has(id)) { SFX.play('no'); return; }
    pay(c); if (!q || q.id !== id) q = S.q[st.id] = { id, n: 0, done: 0, t0: 0 };
    if (!q.n) q.t0 = Date.now(); q.n += n; SFX.play('place'); SYS.mast(STK[st.kind].spec, 0.5 * n);
    burst(new V3(st.x, terrainH(st.x, st.z) + 1.1, st.z), STK[st.kind].fx, 8, { up: 1.4, life: 0.6 }); save(); renderStation();
  }
  function collect(st) {
    const q = S.q[st.id]; settle(st, q); if (!q || !q.done) return;
    const r = RECIPES[q.id], n = q.done; give(r.key, n); SYS.mast(STK[st.kind].spec, 2 * n); SYS.gain(1); q.done = 0; if (!q.n) delete S.q[st.id];
    SFX.play('pick'); toast(`${ic(r.key, 26)} +${n} ${ITEMS[r.key][1]}`, `от ${STK[st.kind].name.toLowerCase()}`); burst(P.pos.clone().add(new V3(0, 1.3, 0)), 0xffd36a, 8, { up: 1.2, life: 0.6 });
    ADV.checkMissions(); save(); renderStation();
  }
  function stationGone(p) {   // she took down a workshop of hers: what was in it comes back
    const id = `p:${p.type}:${p.x.toFixed(2)},${p.z.toFixed(2)}`, q = S.q[id]; if (!q) return;
    settle({ kind: p.type, id }, q); const r = RECIPES[q.id]; if (q.done) give(r.key, q.done); for (const [k, v] of Object.entries(r.cost)) give(k, v * q.n); delete S.q[id]; save();
  }
  const WK = { cur: null, fxT: 0 };
  const workT = (k, r, up) => Math.round((r.kind === 'food' ? 4.5 : r.kind === 'furn' ? 4 : r.kind === 'weapon' || up ? 5 : 3.5) * tMul(k) * 10) / 10;
  let STC = null;   // the workshop whose window is open
  const itG = (nm) => /[ая]$/.test(nm.split(' на ')[0].split(' ').pop()) ? 'я' : 'го';   // v24: „имаш я“ for брадва, кирка, лейка, рокля; „го“ for седло, шал
  function openStation(st) { STC = st; shopK = 'st'; $('shop').classList.add('on'); closeOthers('shop'); SFX.play('ui'); renderStation(); }
  function renderStation() {
    const st = STC; if (!st || shopK !== 'st') return; const K = STK[st.kind], lv = SYS.ml(K.spec);
    $('shopt').textContent = st.hearth ? '🔥 Камина (твоя)' : `${K.icon} ${K.name}${st.own ? ` (${gw(st.kind, 'твой', 'твоя', 'твое')})` : ` на ${SHOPS[st.who]?.who || TEACHER[st.who]}`}`;
    let h = `<li class="hd">${({ carp: '🪚 Дърводелство', smith: '🔨 Ковачество', tailor: '🧵 Шивачество', cook: '🍲 Готварство' })[K.spec]} ур. ${lv} · ${K.spec === 'cook' && st.kind !== 'mill' ? 'докато ври, натискай ' + KB('F', '„Действие“') + ' когато точката е в златото: така става повече' : 'колкото повече работиш, толкова по-бързо и по-хубаво'}</li>`;
    if (st.hearth) h += `<li><span class="ic">${ic('b_hearth', 30)}</span><div><b>Камината гори</b><small>готвиш на нея; угаси я, когато не ти трябва</small></div><button class="btn alt" data-off="1">Угаси</button></li>`;   // v24: the action button cooks at a lit hearth, so putting it out lives here
    const qr = QREC[st.kind] || [];
    if (qr.length) {
      const q = S.q[st.id]; settle(st, q);
      if (q && (q.n || q.done)) { const r = RECIPES[q.id], T = QT[q.id] * tMul(st.kind), left = q.n ? Math.max(0, Math.ceil(T - (Date.now() - q.t0) / 1000)) : 0;
        h += `<li class="${q.done ? 'eq' : ''}"><span class="ic">${ic(r.key, 30)}</span><div><b>${q.done ? `Готово: ${ITEMS[r.key][1]} ×${q.done}` : 'Работи…'}</b><small id="stq">${q.n ? `още ${q.n} · следващата след ${left} с` : 'всичко е готово'}</small></div>${q.done ? '<button class="btn" data-take="1">Вземи</button>' : ''}</li>`; }
      STC.sig = q ? `${q.n}|${q.done}` : '';
      h += `<li class="hd">Сложи да работи само (докато вършиш друго)</li>` + qr.map((id) => { const r = RECIPES[id];
        if (!KNOWN.has(id)) return `<li class="lock"><span class="ic">${ic('unknown', 30)}</span><div><b>${r.name}</b><small>научи при ${TEACHER[r.by]}</small></div></li>`;
        return `<li><span class="ic">${ic(r.key, 30)}</span><div><b>${r.name}</b><small>${Math.round(QT[id] * tMul(st.kind))} с всяко</small>${reqBox(r.cost)}</div><button class="btn" data-q="${id}" data-n="1" ${has(r.cost) ? '' : 'disabled'}>+1</button><button class="btn" data-q="${id}" data-n="5" ${has(Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, v * 5]))) ? '' : 'disabled'}>+5</button><button class="btn" data-q="${id}" data-n="all" ${has(r.cost) ? '' : 'disabled'}>Всичко</button></li>`; }).join('');   // v24: +5 and Всичко grey out like +1 when she has too little, instead of a silent „no“
    }
    const cr = Object.entries(RECIPES).filter(([, r]) => stOf(r) === st.kind && r.kind !== 'item' && r.kind !== 'lesson');
    if (cr.length) h += `<li class="hd">${st.kind === 'pot' ? 'Сготви' : 'Изработи сама'}</li>` + cr.map(([id, r]) => {
      if (!KNOWN.has(id)) return `<li class="lock"><span class="ic">${ic('unknown', 30)}</span><div><b>${r.name}</b><small>научи при ${TEACHER[r.by]}</small></div></li>`;
      if (r.kind === 'weapon' && ADV.S.owned.includes(r.key)) { const gg = gearOf(r.key), nt = gg.t + 1, uc = nt <= 4 ? upCost(r.key, nt) : null, can = uc && lv >= SPEC[nt];
        return `<li class="eq"><span class="ic">${ic(r.icon, 30)}</span><div><b>${r.name} · T${gg.t} ${qTag(gg.q)}</b><small>сила ×${gearMul(r.key).toFixed(2)}${uc ? (can ? '' : ` · T${nt} иска ур. ${SPEC[nt]}`) : ' · най-високо ниво'}</small>${uc ? reqBox(uc) : ''}</div>${uc ? `<button class="btn" data-up="${id}" ${can && has(uc) ? '' : 'disabled'}>T${nt} · ${workT(st.kind, r, true)} с</button>` : ''}</li>`; }
      if (owns(r)) return `<li class="eq"><span class="ic">${ic(r.icon, 30)}</span><div><b>${r.name}</b><small>имаш ${itG(r.name)}</small></div></li>`;
      return `<li><span class="ic">${ic(r.icon, 30)}</span><div><b>${r.name}</b><small>${emoIc(r.desc, 14)}${r.kind === 'furn' ? ` · имаш ${inv['f_' + r.key]}` : r.kind === 'food' && inv[r.key] ? ` · имаш ${inv[r.key]}` : ''}</small>${reqBox(r.cost)}</div><button class="btn" data-mk="${id}" ${has(r.cost) ? '' : 'disabled'}>${r.kind === 'food' ? 'Сготви' : 'Изработи'} · ${workT(st.kind, r)} с</button></li>`;
    }).join('');
    $('slist').innerHTML = h;
    $('slist').querySelectorAll('[data-q]').forEach((b) => b.onclick = () => enqueue(st, b.dataset.q, b.dataset.n === 'all' ? 'all' : +b.dataset.n));
    $('slist').querySelectorAll('[data-take]').forEach((b) => b.onclick = () => collect(st));
    $('slist').querySelectorAll('[data-mk]').forEach((b) => b.onclick = () => startWork(st, b.dataset.mk, false));
    $('slist').querySelectorAll('[data-up]').forEach((b) => b.onclick = () => startWork(st, b.dataset.up, true));
    $('slist').querySelectorAll('[data-off]').forEach((b) => b.onclick = () => { if (st.hearth) lightFire(st.hearth, false); SFX.play('ui'); save(); openShop(null); });
  }
  function startWork(st, id, up) {   // she stands at the workshop and makes it with her own hands
    const r = RECIPES[id], K = STK[st.kind]; if (!r || !KNOWN.has(id) || P.act || WK.cur) { SFX.play('no'); return; }
    let cost = r.cost;
    if (up) { const nt = gearOf(r.key).t + 1; if (nt > 4 || SYS.ml(K.spec) < SPEC[nt]) { SFX.play('no'); return; } cost = upCost(r.key, nt); }
    else if (owns(r)) { SFX.play('no'); return; }
    if (!has(cost)) { SFX.play('no'); return; }
    pay(cost); S.wk = cost; openShop(null);   // v24: what she put in goes into the save too, so a reload mid-work gives it back
    const T = workT(st.kind, r, up); P.yaw = faceTo(st.x, st.z);
    startAct(K.anim, T, { loop: true, speed: K.speed, end: () => finishWork() }); P.act.work = true;
    WK.cur = { st, id, up, cost, T, t: 0, cook: r.kind === 'food' ? { hits: 0, tries: 0, u: 0, dir: 1, z: 0.35 + rnd() * 0.4 } : null }; const bar = $('workbar'); if (bar) { bar.classList.add('on'); bar.classList.toggle('cook', !!WK.cur.cook); bar.querySelector('span').textContent = `${K.icon} ${r.name}…`; if (WK.cur.cook) cookDraw(); }
  }
  function finishWork() {
    const w = WK.cur; if (!w) return; WK.cur = null; delete S.wk; $('workbar')?.classList.remove('on');
    const r = RECIPES[w.id], K = STK[w.st.kind], sk = K.spec, k = r.key; let name = r.name, sub = emoIc(r.desc, 18);
    if (w.up) { const w0 = ADV.WEAP[k], nt = gearOf(k).t + 1, q = Math.max(rollQ(sk), gearOf(k).q || 0); S.gear[k] = { t: nt, q }; ADV.S.eq = k; name = `${w0.name} T${nt} · ${QN[q]}`; sub = `сила ×${gearMul(k).toFixed(2)}`; if (q >= 2) SYS.msg(`${w0.icon} ${QN[q]} изработка!`, `${w0.name} T${nt}`); }
    else if (r.kind === 'furn') { give('f_' + k, 1); sub = `в раницата е, слага се от „Строй“ (имаш ${inv['f_' + k]})`; }
    else if (r.kind === 'tool') S.tools.push(k);
    else if (r.kind === 'weapon') { ADV.S.owned.push(k); ADV.S.eq = k; const q = rollQ(sk); S.gear[k] = { t: 1, q }; name = `${r.name} · ${QN[q]}`; hbTick(); }
    else if (r.kind === 'cloth') { S.clothes.push(k); S.wear = k; dress(); }
    else if (r.kind === 'food') { const c = w.cook || { hits: 0 }, n = (k === 'd_juice' || k === 'd_roast' ? 2 : 1) + (c.hits >= 3 ? 1 : 0); give(k, n); name = `${r.name} ×${n}`; sub = `${'⭐'.repeat(c.hits)}${c.hits ? ' ' : ''}${c.hits >= 3 ? 'съвършено! една порция отгоре · ' : ''}в раницата е: ${TOUCH ? 'отвори 🎒' : 'отвори раницата (E)'}, за да ${FOOD.how(k) === 'Изпий' ? 'пийнеш' : 'хапнеш'}`; }
    SYS.mast(sk, w.up ? 8 : 6); SYS.gain(3); SFX.play('learn'); magicCircle(P.pos, 0xffd36a, 2, 1.2);
    burst(new V3(w.st.x, terrainH(w.st.x, w.st.z) + 1.2, w.st.z), [0xffd36a, 0xffffff], 14, { up: 2, life: 0.8 });
    toast(`${ic(r.icon, 26)} ${name}`, sub); ADV.checkMissions(); renderInv(); renderQuest(); if (BM.on) renderBuild(); save();
  }
  function cookDraw() {
    const bar = $('workbar'), c = WK.cur?.cook; if (!bar || !c) return;
    let g = bar.querySelector('.cg'); if (!g) { g = document.createElement('div'); g.className = 'cg'; g.innerHTML = '<em></em><s></s><small></small>'; bar.appendChild(g); }
    g.querySelector('em').style.left = `${(c.z - 0.11) * 100}%`; g.querySelector('s').style.left = `${c.u * 100}%`;
    g.querySelector('small').textContent = `${'⭐'.repeat(c.hits)}${'☆'.repeat(3 - c.hits)} ${TOUCH ? 'натисни Действие в златото' : 'F в златото'}`;
  }
  function tickStations(dt) {
    if (WK.cur) {
      const w = WK.cur;
      if (!P.act || !P.act.work) { for (const [k, n] of Object.entries(w.cost)) give(k, n); WK.cur = null; delete S.wk; $('workbar')?.classList.remove('on'); toast('Работата спря', 'материалите са в раницата'); return; }
      w.t += dt; const bar = $('workbar'); if (bar) bar.querySelector('i').style.width = `${Math.min(100, w.t / w.T * 100)}%`;
      if (w.cook) {   // v23: the stirring game: a dot runs along the pot's bar; F (or the action button) while it is in the gold
        const c = w.cook; c.u += dt * c.dir * 1.25; if (c.u > 1) { c.u = 2 - c.u; c.dir = -1; } if (c.u < 0) { c.u = -c.u; c.dir = 1; }
        if (tapped.has('Use') && c.tries < 6 && c.hits < 3) { c.tries++;
          if (Math.abs(c.u - c.z) < 0.11) { c.hits++; SFX.play('pick'); burst(new V3(w.st.x, terrainH(w.st.x, w.st.z) + 1.1, w.st.z), [0xffe08a, 0xffffff], 10, { up: 2, life: 0.6, add: true }); c.z = 0.15 + rnd() * 0.7; }
          else { SFX.play('no'); burst(new V3(w.st.x, terrainH(w.st.x, w.st.z) + 1.0, w.st.z), [0x9a8a7a], 4, { up: 1, life: 0.5 }); } }
        cookDraw();
      }
      if ((WK.fxT -= dt) <= 0) { WK.fxT = 0.5; burst(new V3(w.st.x, terrainH(w.st.x, w.st.z) + 1.0, w.st.z), STK[w.st.kind].fx, 5, { up: 1.3, life: 0.5, size: 0.3 }); SFX.play(w.st.kind === 'anvil' ? 'hit' : 'chop'); }
    }
    if ((WK.qT = (WK.qT || 0) - dt) <= 0) { WK.qT = 0.9;   // a working workshop puffs: sawdust, sparks, fluff
      for (const st of allStations()) { const q = S.q[st.id]; if (!q || !q.n || Math.hypot(st.x - P.pos.x, st.z - P.pos.z) > 40) continue; settle(st, q); burst(new V3(st.x, terrainH(st.x, st.z) + 1.0, st.z), STK[st.kind].fx, 4, { up: 1.2, life: 0.6, size: 0.3 }); }
      if (shopK === 'st' && STC) { const q = S.q[STC.id]; settle(STC, q); const sig = q ? `${q.n}|${q.done}` : '';
        if (sig !== STC.sig) renderStation(); else if (q && q.n && $('stq')) $('stq').textContent = `още ${q.n} · следващата след ${Math.max(0, Math.ceil(QT[q.id] * tMul(STC.kind) - (Date.now() - q.t0) / 1000))} с`; }
    }
  }
  function considerStations(add) {
    for (const st of allStations()) { const K = STK[st.kind], q = S.q[st.id], extra = q && q.done ? ` · готови ${q.done}` : q && q.n ? ' · работи' : '';
      add(st, st.x, st.z, 2.1, `${K.icon} ${K.name}${extra}`, () => openStation(st)); }
  }
  function openShop(k) {
    const on = !!k; shopK = k; $('shop').classList.toggle('on', on);
    if (on) { closeOthers('shop'); const v = V.find((q) => q.k === k); SFX.play('ui'); renderShop(); if (v) { v.talkT = 3.5; say(v.sh.say[Math.random() * v.sh.say.length | 0], v.sh.who, v.g.position); openChat(k, v.g.position); } }
  }
  $('shopclose').onclick = () => openShop(null);
  // what she wears
  const glowL = new THREE.PointLight(0xffe08a, 0, 9, 1.6); scene.add(glowL);   // made at start with no light: putting the clothes on must not rebuild shaders
  function dress() {
    const c = CLOTHES[S.wear];
    const mat = bodyMat(c ? c.suit : HERO_LOOK[0], HERO_LOOK[1], HERO_LOOK[2], c ? c.belt : HERO_LOOK[3]);
    for (const o of HERO_MESH) o.material = mat;
  }
  function tick() { if (glowL) { glowL.intensity = S.wear === 'glow' ? W.night * 14 : 0; glowL.position.set(P.pos.x, P.pos.y + 1.4, P.pos.z); } }
  return {
    SHOPS, TOOLS, CLOTHES, V, spawn, gearMul, gearOf, QN, update: (dt) => { update(dt); LIFE.tick(dt); tick(); tickStations(dt); if (BAG.on && BAG.dirty) renderBag(); }, STK, STN, allStations, openStation, stationGone, enqueue, collect, startWork, WK, settle, stOf, consider, openShop, dress, has: ownedT,
    RECIPES, TEACH, BASIC, axe, pick, migrate, testAll, openInv, renderBag, make, learnRecipe, src,
    locked: (type) => STATIONS_T.includes(type) ? !KNOWN.has('s_' + type) : isFurn(type) ? !KNOWN.has('f_' + type) && !(inv['f_' + type] > 0) : type === 'chimney' ? !KNOWN.has('fl_market') : false,
    walkMul: () => S.wear === 'forest' ? 1.15 : 1, swimMul: () => S.wear === 'sea' ? 1.6 : 1, rideMul: () => ownedT('saddle') ? 1.25 : 1, regen: () => S.wear === 'warm' ? 3 : 6,
    shopOpen: () => !!shopK, stationOpen: () => shopK === 'st',
  };
})();

// ---------------- the System: level, stats, mastery, daily quest, the training hall ----------------
const SYS = (() => {
  const S = ADV.S;
  const fresh = () => ({ lvl: 1, xp: 0, pts: 0, st: { str: 5, agi: 5, int: 5, vit: 5 }, m: {}, daily: { day: -1 }, drills: {} });
  const sys = () => { if (!S.sys) S.sys = fresh(); return S.sys; };
  const MAST = { fist: ['👊', 'Юмруци'], sword: ['🗡️', 'Меч'], spear: ['🔱', 'Копие'], hammer: ['🔨', 'Чук'], bow: ['🏹', 'Лък'], staff: ['🪄', 'Жезъл'], fire: ['🔥', 'Огън'], water: ['💧', 'Вода'], earth: ['🪨', 'Земя'], air: ['🌪️', 'Въздух'], cook: ['🍲', 'Готварство'], magic: ['✨', 'Магия'], chop: ['🪓', 'Дърварство'], mine: ['⛏️', 'Копаене'], tame: ['🐾', 'Опитомяване'], smith: ['🔨', 'Ковачество'], carp: ['🪚', 'Дърводелство'], tailor: ['🧵', 'Шивачество'] };
  const MDESC = { spear: '+6% удар с копие', hammer: '+6% удар с чук', fire: '+6% огнени умения', water: '+6% водни умения', earth: '+6% земни умения', air: '+6% въздушни умения', cook: 'по-бързо готвене', fist: '+6% удар с ръце', sword: '+6% удар с меч', bow: '+6% стрели', staff: '+6% жезъл', magic: '+6% магии', chop: '+6% шанс за още дърва', mine: '+6% шанс за още камък и руда', tame: '+12% доверие', smith: 'по-високи нива и по-добро качество', carp: 'по-високи нива и по-добро качество', tailor: 'по-високи нива и по-добро качество' };
  Object.assign(MAST, { dagger: ['🔪', 'Кинжали'], life: ['🌿', 'Живот'], lightning: ['⚡', 'Мълния'], ice: ['❄️', 'Лед'], light: ['☀️', 'Светлина'], shadow: ['🌙', 'Сянка'], space: ['🌌', 'Космос'], time: ['⏳', 'Време'], summon: ['👻', 'Призоваване'], beast: ['🐾', 'Зверове'] });   // v24
  Object.assign(MDESC, { dagger: '+6% удар с кинжали', life: '+6% умения на живота', lightning: '+6% мълнии', ice: '+6% ледени умения', light: '+6% светли умения', shadow: '+6% сенчести умения', space: '+6% умения на космоса', time: '+6% умения на времето', summon: '+6% по-силни духове', beast: '+6% умения на зверовете' });
  const STATS = { str: ['💪', 'Сила', 'юмруци и меч'], agi: ['🏃', 'Ловкост', 'лък и бързина'], int: ['🔮', 'Интелект', 'магия и жезъл'], vit: ['❤️', 'Издръжливост', '+1 сърце на 2 точки'] };
  const TITLES = [[1, 'Новачка'], [3, 'Чирак'], [6, 'Пазителка'], [10, 'Ловец на сенки'], [15, 'Майсторка на руните'], [22, 'Светулкова кралица']];
  const need = (l) => 20 + l * 15, mneed = (l) => 8 + l * 6;
  const ml = (k) => sys().m[k]?.l || 1;
  const title = () => TITLES.filter(([l]) => sys().lvl >= l).pop()[1];
  function msg(head, text = '') { const m = $('sysmsg'); m.innerHTML = `<b>[ СИСТЕМА ]</b><span>${head}</span>${text ? `<small>${text}</small>` : ''}`; m.classList.remove('on'); void m.offsetWidth; m.classList.add('on'); SFX.play('learn'); }
  function apply() { const s = sys(); S.max = 5 + Math.floor((s.st.vit - 5) / 2); S.hp = Math.min(S.hp, S.max); ADV.renderHearts(); }
  function gain(n) {
    const s = sys(); s.xp += n; let up = false;
    while (s.xp >= need(s.lvl)) { s.xp -= need(s.lvl); s.lvl++; s.pts += 3; up = true; }
    if (up) { apply(); S.hp = S.max; ADV.renderHearts(); msg(`Ниво нагоре! Ниво ${s.lvl}`, `+3 точки за показатели (📊) · ${title()}`); magicCircle(P.pos, 0x5fd4ff, 3, 1.5); shockRing(P.pos, 0x5fd4ff, 5, 0.7); }
    renderStatus();
  }
  function mast(k, n) {
    const s = sys(), m = s.m[k] = s.m[k] || { l: 1, x: 0 }; m.x += n; let up = false;
    while (m.x >= mneed(m.l)) { m.x -= mneed(m.l); m.l++; up = true; }
    if (up) msg(`${MAST[k][0]} ${MAST[k][1]} — ниво ${m.l}`, SK.onLevel(k, m.l) || MDESC[k]);
    renderStatus();
  }
  const statMul = (v) => 1 + (sys().st[v] - 5) * 0.07;
  const mMul = (k) => 1 + (ml(k) - 1) * 0.06;
  function dmgMul(src) { const st = src === 'fist' || src === 'sword' || src === 'spear' || src === 'hammer' ? 'str' : src === 'bow' || src === 'dagger' ? 'agi' : 'int'; return statMul(st) * mMul(src); }
  const speedMul = () => 1 + Math.min(0.25, (sys().st.agi - 5) * 0.015);
  // ---- floating damage numbers ----
  const nums = [];
  for (let k = 0; k < 12; k++) { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const t = new THREE.CanvasTexture(cv); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false })); sp.renderOrder = 6; sp.visible = false; scene.add(sp); nums.push({ cv, t, sp, life: 0, v: 0 }); }
  let numI = 0;
  function dmgNum(e, n, col = '#fff4b0') {
    const o = nums[numI++ % nums.length], x = o.cv.getContext('2d'); x.clearRect(0, 0, 128, 64);
    x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 7; x.strokeStyle = 'rgba(30,20,50,.85)'; const s = n >= 10 ? Math.round(n) : n.toFixed(1); x.strokeText(s, 64, 34); x.fillStyle = col; x.fillText(s, 64, 34);
    o.t.needsUpdate = true; o.sp.visible = true; o.life = 0.9; o.v = 1.6; o.sp.scale.set(1.1, 0.55, 1); o.sp.position.set(e.x + (rnd() - 0.5) * 0.5, e.y + (e.dummy ? e.hy + 0.9 : 1.2 * (e.sc || 1) + 0.4), e.z + (rnd() - 0.5) * 0.5);
  }
  // ---- daily quest ----
  const DQ = [['hit', 'Удари 40 пъти (чучело или сянка)', 40], ['cast', 'Направи 6 магии', 6], ['run', 'Пробягай 400 м', 400], ['drill', 'Една тренировка при Яра', 1]];
  function daily() {
    const s = sys();
    if (s.daily.day !== W.day) { const first = s.daily.day === -1; s.daily = { day: W.day, hit: 0, cast: 0, run: 0, drill: 0, done: false }; if (P.state === 'play' && !first) msg('Пристигна ежедневното задание', 'Тренировка за сила · виж 📊'); }
    return s.daily;
  }
  function checkDaily() {
    const d = daily(); if (d.done) return;
    if (DQ.every(([k, , n]) => d[k] >= n)) { d.done = true; const s = sys(); s.pts += 3; gain(40); S.hp = S.max; ADV.renderHearts(); msg('Ежедневното задание е изпълнено!', '+3 точки · +40 опит · пълни сърца'); }
  }
  function onHit(src, n, e) {
    const d = daily(); d.hit++;
    if (MAST[src]) mast(src, e.dummy ? 1 : 2);
    gain(e.dummy ? 0.5 : 2); dmgNum(e, n, e.dummy ? '#fff4b0' : '#ffb0d8');
    if (drill) drillHit(src, e);
    checkDaily();
  }
  function onCast() { const d = daily(); d.cast++; mast('magic', 0.5); checkDaily(); renderStatus(); }
  // ---- the training hall, south of the square ----
  const HALL = TOWN.HALL;   // v24: the training yard behind Яра's house, west of the square
  function buildHall() {
    const g = new THREE.Group(); scene.add(g);
    const Y = (x, z) => terrainH(x, z), cy = Y(HALL.x, HALL.z);
    for (const n of near(HALL.x, HALL.z + 0.5, 7.5, (n) => n.solid && !n.dead)) { n.dead = true; n.removed = true; unindex(n); n.type === 'tree' ? setTree(n) || hide(stumps, n.i) : setRock(n); }   // clear the yard
    { const geo = new THREE.PlaneGeometry(11, 9.5, 22, 19).rotateX(-Math.PI / 2), p = geo.attributes.position;   // the sandy yard follows the ground
      for (let i = 0; i < p.count; i++) p.setY(i, Y(HALL.x + p.getX(i), HALL.z + p.getZ(i)) + 0.05);
      geo.computeVertexNormals(); const m = new THREE.Mesh(geo, toon(0xe8d3a2)); m.position.set(HALL.x, 0, HALL.z); m.receiveShadow = true; g.add(m); }
    // the pavilion: thick posts, stone floor, blue slate roof
    const pv = new THREE.Group(); pv.position.set(HALL.x, Y(HALL.x, HALL.z - 3.4), HALL.z - 3.4); g.add(pv);
    tbox(5.2, 0.4, 3.0, 0, 0.0, 0, M.brick, pv); tbox(5.0, 0.08, 2.8, 0, 0.22, 0, M.plank, pv);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(0.3, 3.0, 0.3, a * 2.3, 1.7, b * 1.2, M.timber, pv);
    for (const b of [-1, 1]) tbox(5.0, 0.26, 0.3, 0, 3.2, b * 1.2, M.timber, pv);
    for (const s of [-1, 1]) { const r = tbox(5.8, 0.2, 2.3, 0, 3.75, s * 0.95, M.slate, pv, 1.25); r.rotation.x = s * 0.55; }
    tbox(5.9, 0.24, 0.26, 0, 4.35, 0, M.timber, pv);
    const sg = canvasTex(256, 64, (x) => { x.fillStyle = '#8a5634'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#ffe9b0'; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('⚔ ЗАЛА ⚔', 128, 34); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), new THREE.MeshBasicMaterial({ map: sg })); sign.position.set(0, 3.05, 1.37); pv.add(sign); const sb = sign.clone(); sb.rotation.y = Math.PI; sb.position.z = -1.37; pv.add(sb);
    // weapon rack
    tbox(1.6, 0.12, 0.2, 1.2, 1.0, -1.0, M.timber, pv); tbox(1.6, 0.12, 0.2, 1.2, 1.6, -1.0, M.timber, pv);
    for (let k = 0; k < 4; k++) { const w = tbox(0.06, 1.3, 0.06, 0.6 + k * 0.4, 1.25, -0.9, k % 2 ? M.iron : M.timber, pv); w.rotation.z = 0.1; }
    lantern(pv, -2.3, 2.6, 1.45, 0.9); lantern(pv, 2.3, 2.6, 1.45, 0.9);
    // rope fence around the yard, open towards the village
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * 6.283; if (Math.abs(Math.sin(a)) > 0.93 && Math.cos(a) < 0.5 && Math.sin(a) < 0) continue;
      const x = HALL.x + Math.cos(a) * 5.4, z = HALL.z + 0.3 + Math.sin(a) * 4.6; if (z < HALL.z - 2.4) continue;
      tbox(0.16, 1.0, 0.16, x, Y(x, z) + 0.5, z, M.timber, g);
      const a2 = (k + 1) / 22 * 6.283, x2 = HALL.x + Math.cos(a2) * 5.4, z2 = HALL.z + 0.3 + Math.sin(a2) * 4.6; if (z2 < HALL.z - 2.4) continue;
      const r = cyl(0.025, 0.025, Math.hypot(x2 - x, z2 - z), (x + x2) / 2, (Y(x, z) + Y(x2, z2)) / 2 + 0.85, (z + z2) / 2, M.rope, g, 4); r.rotation.z = Math.PI / 2; r.rotation.y = -Math.atan2(z2 - z, x2 - x);
    }
    // straw dummies
    for (const [x, z] of [[HALL.x - 3.2, HALL.z + 0.2], [HALL.x - 1.4, HALL.z + 1.8], [HALL.x + 1.0, HALL.z + 2.2]]) {
      const d = new THREE.Group(); cyl(0.07, 0.08, 1.7, 0, 0.85, 0, M.timber, d, 8);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.75, 12), new THREE.MeshToonMaterial({ color: 0xe8c86a, gradientMap: grad, emissive: 0x000000 })); body.position.y = 1.05; body.castShadow = true; d.add(body);
      for (const y of [0.8, 1.3]) cyl(0.31, 0.31, 0.05, 0, y, 0, M.rope, d, 12);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), body.material); head.position.y = 1.62; head.castShadow = true; d.add(head);
      tbox(1.0, 0.1, 0.1, 0, 1.3, 0, M.timber, d);
      g.add(d); ADV.addDummy('straw', x, z, d, body, 1.1);
    }
    // archery targets at the far end
    const ringT = canvasTex(128, 128, (x) => { const c = ['#ffffff', '#e94b4b', '#ffffff', '#e94b4b', '#ffd24a']; for (let i = 0; i < 5; i++) { x.fillStyle = c[i]; x.beginPath(); x.arc(64, 64, 62 - i * 12, 0, 7); x.fill(); } });
    for (const [x, z] of [[HALL.x + 3.4, HALL.z + 3.2], [HALL.x + 1.6, HALL.z + 3.9]]) {
      const t = new THREE.Group(); for (const s of [-1, 1]) { const l = tbox(0.08, 1.6, 0.08, s * 0.4, 0.75, 0.1, M.timber, t); l.rotation.z = s * 0.2; }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 24), [new THREE.MeshToonMaterial({ color: 0xcfae78, gradientMap: grad, emissive: 0 }), new THREE.MeshToonMaterial({ map: ringT, gradientMap: grad, emissive: 0 }), new THREE.MeshToonMaterial({ color: 0xcfae78, gradientMap: grad })]);
      disc.rotation.x = Math.PI / 2; disc.position.y = 1.15; disc.castShadow = true; t.add(disc); t.rotation.y = Math.atan2(HALL.x - x, HALL.z - 3 - z);
      g.add(t); ADV.addDummy('target', x, z, t, disc, 1.15);
    }
    // the magic crystal
    { const x = HALL.x - 3.8, z = HALL.z + 2.6, c = new THREE.Group(); tbox(0.9, 0.5, 0.9, 0, 0.25, 0, M.brick, c); cyl(0.3, 0.38, 0.5, 0, 0.7, 0, M.brick, c, 8);
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshToonMaterial({ color: 0x9a7cff, gradientMap: grad, emissive: 0x5a3cff, emissiveIntensity: 0.6 })); cr.scale.y = 1.6; cr.position.y = 1.7; c.add(cr);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb18cff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(2); gl.position.y = 1.7; c.add(gl);
      g.add(c); const e = ADV.addDummy('crystal', x, z, c, cr, 1.7); e.baseE = 0x5a3cff; e.baseEI = 0.6; }
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    for (const [x, z, r] of [[HALL.x - 2.3, HALL.z - 4.6, 0.25], [HALL.x + 2.3, HALL.z - 4.6, 0.25], [HALL.x - 2.3, HALL.z - 2.2, 0.25], [HALL.x + 2.3, HALL.z - 2.2, 0.25]]) addNode({ type: 'deco', x, z, y: terrainH(x, z), r, solid: true });
  }
  buildHall();
  // ---- drills with Yara ----
  const DRILLS = {
    fist: { icon: '👊', name: 'Юмруци', text: '15 удара с ръце по чучелата за 45 сек', need: 15, time: 45, src: ['fist'], dummy: 'straw', st: 'str' },
    sword: { icon: '🗡️', name: 'Меч', text: '15 удара с меч по чучелата за 45 сек', need: 15, time: 45, src: ['sword'], dummy: 'straw', st: 'str', req: () => ['sword', 'crystal'].includes(S.eq), reqT: 'вземи меч (⚔)' },
    bow: { icon: '🏹', name: 'Стрелба', text: '6 попадения в мишените за 50 сек', need: 6, time: 50, src: ['bow', 'staff'], dummy: 'target', st: 'agi', req: () => ['bow', 'staff'].includes(S.eq), reqT: 'вземи лък или жезъл (⚔)' },
    magic: { icon: '✨', name: 'Магия', text: '4 магии в кристала за 75 сек', need: 4, time: 75, src: ['magic'], dummy: 'crystal', st: 'int' },
  };
  DRILLS.beast = { icon: '🐾', name: 'Зовът на звяра', get text() { return '12 бързи удара с ръце по чучелата за 35 сек' + ((S.arts || []).includes('beast') ? '' : ' · Яра ще те научи на магията на зверовете'); }, need: 12, time: 35, src: ['fist', 'beast'], dummy: 'straw', st: 'agi' };   // v24: the beasts' magic is taught, not found
  let drill = null;
  function startDrill(k) {
    if (drill) { toast(`${DRILLS[drill.k].icon} Вече тренираш`, 'довърши тази тренировка'); return; }
    const D = DRILLS[k]; if (D.req && !D.req()) { toast(`${D.icon} Първо ${D.reqT}`, ''); SFX.play('no'); return; }
    if (k === 'fist' && ADV.S.eq) { ADV.S.eq = null; toast('👊 Оръжието е прибрано', 'тренираш с ръце'); }
    if (k === 'beast') { if (ADV.S.eq) toast('👊 Оръжието е прибрано', 'тренираш с ръце'); ADV.S.eq = null; const h = HB.slots.findIndex((s) => s && s.k === 'hand'); if (h >= 0 && h !== HB.i) hbSelect(h, true); }   // v24
    const go = () => { drill = { k, n: 0, t: D.time }; msg(`Тренировка: ${D.name}`, D.text); renderDrill(); };
    CRAFT.openShop(null);
    if (!DEMO.seen.has('d' + k) && startLesson(drillLesson(k, go), 'd' + k)) return;
    go();
  }
  function drillHit(src, e) { const D = DRILLS[drill.k]; if (!D.src.includes(src) || e.dummy !== D.dummy) return; drill.n++; renderDrill(); if (drill.n >= D.need) finishDrill(true); }
  function finishDrill(ok) {
    const D = DRILLS[drill.k], k = drill.k, s = sys(); drill = null; $('drillhud').classList.remove('on');
    if (!ok) { msg('Времето изтече', 'Яра казва: „Още веднъж! По-бързо!“'); return; }
    const first = s.drills[k] !== W.day; s.drills[k] = W.day;
    if (first) { s.st[D.st]++; apply(); }
    daily().drill++; gain(first ? 25 : 8); mast(D.src[0], first ? 10 : 4); checkDaily();
    msg('Тренировката е успешна!', first ? `+1 ${STATS[D.st][1]} · +25 опит` : '+8 опит (точката за днес вече е взета)'); save();
    if (k === 'beast') SK.learnArt('beast');   // v24: Яра keeps her word
  }
  function renderDrill() { if (!drill) return; const D = DRILLS[drill.k]; const h = $('drillhud'); h.classList.add('on'); h.innerHTML = `${D.icon} <b>${drill.n}/${D.need}</b> · ${Math.ceil(drill.t)} с`; }
  function trainRows() {
    const s = sys();
    return `<li class="hd">Всяка тренировка веднъж на ден дава +1 точка в показател. Чучелата и мишените не отвръщат.</li>` + Object.entries(DRILLS).map(([k, D]) => {
      const done = s.drills[k] === W.day;
      return `<li class="${done ? 'eq' : ''}"><span class="ic">${D.icon}</span><div><b>${D.name}</b><small>${D.text}<br>награда: +1 ${STATS[D.st][1]}${done ? ' (взета днес)' : ''}</small></div><button class="btn" data-dr="${k}">${drill?.k === k ? 'Тече…' : 'Започни'}</button></li>`;
    }).join('') + `<li><span class="ic">📊</span><div><b>Статус</b><small>ниво, показатели и ежедневно задание</small></div><button class="btn alt" data-stat="1">Отвори</button></li>`;
  }
  function bindTrain(root) { root.querySelectorAll('[data-dr]').forEach((b) => b.onclick = () => startDrill(b.dataset.dr)); root.querySelectorAll('[data-stat]').forEach((b) => b.onclick = () => { CRAFT.openShop(null); openStatus(true); }); }
  // ---- the status window ----
  function renderStatus() {
    if (!$('status').classList.contains('on')) return;
    const s = sys(), d = daily(), pr = (a, b) => `<i><u style="width:${Math.min(100, a / b * 100)}%"></u></i>`;
    $('stbody').innerHTML = `<div style="display:flex;gap:6px;margin:2px 0 8px"><button class="btn" id="svout">💾 Копирай записа</button><button class="btn alt" id="svin">📥 Зареди запис</button></div>${TEST ? '' : `<div style="display:flex;gap:6px;margin:0 0 8px"><button class="btn alt" id="svnew">🌱 Нов свят</button>${localStorage.getItem(PREVW) ? '<button class="btn alt" id="svprev">↩ Предишният свят</button>' : ''}</div>`}<div style="font-size:11px;opacity:.75;margin:-4px 0 8px">версия ${VER === 'dev' ? 'dev' : new Date(VER * 1000).toLocaleString('bg-BG')}${(() => { try { const d = JSON.parse(lsGet('ff-diag') || '[]'); return d.length ? ` · ⚠️ грешки: ${d.length} <button class="btn alt" id="svdiag" style="padding:2px 8px;min-height:0;font-size:11px">📋 Копирай доклада</button>` : ''; } catch (e) { return ''; } })()}</div><textarea id="svcode" style="display:none;width:100%;height:54px;font-size:10px;border-radius:8px"></textarea>
      <div class="sthead"><div><small>НИВО</small><b class="big">${s.lvl}</b></div><div><small>ЗВАНИЕ</small><b>${title()}</b></div><div><small>СЪРЦА</small><b>${S.hp}/${S.max}</b></div></div>
      <div class="xp">${pr(s.xp, need(s.lvl))}<span>${Math.floor(s.xp)} / ${need(s.lvl)} опит</span></div>
      <h3>Показатели ${s.pts ? `<em>свободни точки: ${s.pts}</em>` : ''}</h3>
      <ul class="stl">${Object.entries(STATS).map(([k, [ic, nm, ds]]) => `<li><span>${ic} ${nm}</span><b>${s.st[k]}</b><small>${ds}</small>${s.pts ? `<button data-st="${k}">+</button>` : ''}</li>`).join('')}</ul>
      <h3>Ежедневно задание ${d.done ? '<em>изпълнено ✅</em>' : '<em>награда: +3 точки</em>'}</h3>
      <ul class="dq">${DQ.map(([k, t, n]) => `<li class="${d[k] >= n ? 'ok' : ''}">${d[k] >= n ? '☑' : '☐'} ${t}<b>${Math.min(n, Math.floor(d[k]))}/${n}</b></li>`).join('')}</ul>
      <h3>Майсторство</h3>
      <ul class="msl">${Object.entries(MAST).map(([k, [ic, nm]]) => { const m = s.m[k] || { l: 1, x: 0 }; return `<li><span>${ic} ${nm}</span><b>ур. ${m.l}</b>${pr(m.x, mneed(m.l))}</li>`; }).join('')}</ul>`;
    $('stbody').querySelectorAll('[data-st]').forEach((b) => b.onclick = () => { const s2 = sys(); if (s2.pts < 1) return; s2.st[b.dataset.st]++; s2.pts--; apply(); SFX.play('pick'); renderStatus(); save(); });
  }
  function openStatus(on) { $('status').classList.toggle('on', on); if (on) { closeOthers('status'); renderStatus(); SFX.play('ui'); } }
  // carry your village to another device or browser: a code with the whole save
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest?.('#svout,#svin,#svnew,#svprev,#svdiag'); if (!b) return;
    if (b.id === 'svdiag') {   // a short report she can paste to Claude: version, phone, each error with what she did just before
      let d = []; try { d = JSON.parse(lsGet('ff-diag') || '[]'); } catch (e) {}
      const txt = `Светулките · версия ${VER} · ${navigator.userAgent}\n` + d.map((r) => `${r.n}× [${r.where}] ${r.m}\n  ${r.at}\n  преди това: ${(r.crumbs || []).join(', ')}`).join('\n');
      const ta = $('svcode'); ta.value = txt; ta.style.display = 'block'; ta.select();
      try { await navigator.clipboard.writeText(txt); toast('📋 Докладът е копиран', 'изпрати го на Claude'); } catch { toast('Задръж върху текста и избери „Copy“', ''); }
      return;
    }
    if (b.id === 'svnew' || b.id === 'svprev') {   // two taps; the world she leaves is kept whole and can be brought back
      if (TEST) return;
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = b.id === 'svnew' ? '🌱 Сигурна ли си? Натисни пак' : '↩ Натисни пак, за да се върнеш'; SFX.play('ui'); return; }
      save(); const KEYS = [SAVE, 'cozy_tut', 'cozy_tutw', 'cozy_demo', 'cozy_moves', 'cozy_auto', 'cozy_cam'], cur = {};
      for (const k of KEYS) { const v = localStorage.getItem(k); if (v !== null) cur[k] = v; }
      const empty = qi === 0 && !pieces.some((p) => p.mine) && !SITES.length && learned.size === 0 && (inv.wood || 0) < 6;   // a world just begun is not worth keeping over the one she left
      let back = null; if (b.id === 'svprev') { try { back = JSON.parse(localStorage.getItem(PREVW)); } catch (e) { back = null; } if (!back) return; }
      SAVE_OFF = true;
      try { for (const k of KEYS) localStorage.removeItem(k); if (back) for (const [k, v] of Object.entries(back)) localStorage.setItem(k, v); if (!(b.id === 'svnew' && empty && localStorage.getItem(PREVW))) localStorage.setItem(PREVW, JSON.stringify(cur)); }
      catch (e) { for (const [k, v] of Object.entries(cur)) try { localStorage.setItem(k, v); } catch (e2) {} SAVE_OFF = false; toast('Не стана', 'няма място за запис'); return; }
      toast(b.id === 'svnew' ? '🌱 Нов свят' : '↩ Предишният свят', 'другият свят е запазен в Статус'); setTimeout(() => location.reload(), 900); return;
    }
    if (b.id === 'svout') {
      save(); const all = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all[k] = localStorage.getItem(k); }
      const code = 'FV1:' + btoa(unescape(encodeURIComponent(JSON.stringify(all))));
      const ta = $('svcode'); ta.value = code; ta.style.display = 'block'; ta.select();
      try { await navigator.clipboard.writeText(code); toast('💾 Записът е копиран', 'постави го в другата игра с „Зареди запис“'); }
      catch { try { document.execCommand('copy'); toast('💾 Записът е копиран', 'ако не стане – задръж върху кода и „Copy“'); } catch { toast('Задръж върху кода и избери „Copy“', ''); } }
    } else {
      const ta = $('svcode'); let code = ta.value.trim();
      if (!code.startsWith('FV1:')) { try { code = (await navigator.clipboard.readText()).trim(); } catch {} }
      if (!code.startsWith('FV1:')) { ta.value = ''; ta.style.display = 'block'; ta.placeholder = 'Постави кода тук и натисни пак „Зареди запис“'; ta.focus(); return; }
      if (!code.startsWith('FV1:')) { toast('Няма код на запис', 'първо натисни „Копирай записа“ в другата игра'); return; }
      try { const all = JSON.parse(decodeURIComponent(escape(atob(code.slice(4).trim())))); SAVE_OFF = true; localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); toast('📥 Записът е зареден', 'играта се отваря отново…'); setTimeout(() => location.reload(), 900); }
      catch { toast('Кодът не става', 'копирай го пак'); }
    }
  });
  $('bst').onclick = () => openStatus(!$('status').classList.contains('on')); $('stclose').onclick = () => openStatus(false);
  let lastDay = -1;
  function update(dt) {
    if (P.state !== 'play') return;
    if (lastDay !== W.day) { lastDay = W.day; daily(); apply(); }
    const hs = Math.hypot(P.vel.x, P.vel.z); if (hs > 3 && !P.ride && !P.swim) { const d = daily(); const before = d.run; d.run += hs * dt; if (Math.floor(before / 50) !== Math.floor(d.run / 50)) { checkDaily(); renderStatus(); } }
    if (drill) { drill.t -= dt; renderDrill(); if (drill.t <= 0) finishDrill(false); }
    for (const o of nums) if (o.life > 0) { o.life -= dt; o.sp.position.y += o.v * dt; o.v *= Math.pow(0.2, dt); o.sp.material.opacity = Math.min(1, o.life * 2.5); if (o.life <= 0) o.sp.visible = false; }
    if (tapped.has('KeyU')) openStatus(!$('status').classList.contains('on'));
  }
  return { ml, mast, gain, msg, dmgMul, speedMul, onHit, onCast, update, trainRows, bindTrain, openStatus, renderStatus, apply, HALL, drilling: () => !!drill, drillN: () => drill?.n || 0, drillKind: () => drill ? DRILLS[drill.k].dummy : null, startDrill };
})();

// roofs and walls between the camera and her get out of the way
const cutV = new V3();
function segHitsBox(a, b, box) {   // does the segment a-b pass through the box?
  let t0 = 0, t1 = 1;
  for (const ax of ['x', 'y', 'z']) {
    const d = b[ax] - a[ax];
    if (Math.abs(d) < 1e-6) { if (a[ax] < box.min[ax] || a[ax] > box.max[ax]) return false; continue; }
    let ta = (box.min[ax] - a[ax]) / d, tb = (box.max[ax] - a[ax]) / d; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return false;
  }
  return true;
}
const roomLight = new THREE.PointLight(0xffc98a, 0, 8, 1.4); scene.add(roomLight);   // one warm light that follows her into whichever house she enters
let eyeY = null, povT = 0;
function segT(a, b, box) {   // fraction along a-b where it enters the box, or null
  let t0 = 0, t1 = 1;
  for (const ax of ['x', 'y', 'z']) {
    const d = b[ax] - a[ax];
    if (Math.abs(d) < 1e-6) { if (a[ax] < box.min[ax] || a[ax] > box.max[ax]) return null; continue; }
    let ta = (box.min[ax] - a[ax]) / d, tb = (box.max[ax] - a[ax]) / d; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return null;
  }
  return t0 > 0 ? t0 : null;
}
function cutaway(dt = 0.016) {
  if (roofDirty) fitRoofs();
  const cam = camera.position, head = P.pos.clone().add(new V3(0, 1.3, 0));
  const ci = Math.round(P.pos.x / CELL), cj = Math.round(P.pos.z / CELL);
  for (const h of houses) {
    const inside = h.cells.has(`${ci},${cj}`) && P.pos.y < h.base + 2.4;
    const hides = !inside && CAM.mode !== 'first' && segHitsBox(cam, head, h.box);
    const want = hides && !inside;   // v22: inside, the house stays whole (roof and walls); the camera comes in with her instead
    h.cut = want ? 0.3 : Math.max(0, h.cut - dt);   // a little hysteresis so it does not flicker
    const dress = inside || want || Math.hypot(cam.x - h.c.x, cam.z - h.c.z) < (h.dressed ? 11 : 9);   // boards and curtains cost a draw call each and the glass is opaque: only when she can see in
    if (dress !== h.dressed) { h.dressed = dress; for (const w of h.walls) for (const ch of w.g.children) if (ch.userData.dress) ch.visible = dress; }
    const open = h.cut > 0;
    if (open === h.open) continue;
    h.open = open;
    for (const r of h.roofs) r.g.visible = !open;
    for (const c of h.chim) c.visible = !open;
    if (!open) for (const w of h.walls) for (const ch of w.g.children) ch.visible = !ch.userData.dress || h.dressed;
  }
  { let inH = null; for (const h of houses) if (h.cells.has(`${ci},${cj}`) && P.pos.y < h.base + 2.4) inH = h;
    const kr = inH ? null : SITE.room, g = inH ? inH.glow : null, fire = !!g && (g.p ? g.p.lit : !!g.fire);
    if (g) roomLight.position.set(g.x, g.y, g.z); else if (inH) roomLight.position.set(inH.c.x, inH.base + 2.0, inH.c.z); else if (kr) roomLight.position.set(kr.x, kr.y + 2.0, kr.z);
    roomLight.color.setHex(fire ? 0xffa458 : 0xffc98a);
    roomLight.userData.k = lerp(roomLight.userData.k || 0, inH ? 6 : kr ? 4 : 0, Math.min(1, 4 * dt));
    roomLight.intensity = roomLight.userData.k * (fire ? 0.85 + 0.15 * Math.sin(clock * 11) * Math.sin(clock * 6.7 + 1) : 1);   // firelight breathes
    ROOM.in = inH || kr; }
  for (const h of houses) {
    if (!h.open) continue;
    const vx = cam.x - h.c.x, vz = cam.z - h.c.z, vl = Math.hypot(vx, vz) || 1;
    for (const w of h.walls) {   // a wall drops to knee height when the camera is on its outer side (the house-builder's exact test); a partition by the old rule
      let front;
      if (w.outN) front = (cam.x - w.x) * w.outN.x + (cam.z - w.z) * w.outN.z > 0.3;
      else { const wx = w.x - h.c.x, wz = w.z - h.c.z, wl = Math.hypot(wx, wz) || 1; front = (wx * vx + wz * vz) / (wl * vl) > 0.2; }
      for (const ch of w.g.children) if (ch.userData.upper) ch.visible = !front && (!ch.userData.dress || h.dressed);
    }
  }
  // free-standing walls that are not part of a house: hide the ones that block the view
  const ax = cam.x, az = cam.z, bx = P.pos.x, bz = P.pos.z, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  for (const p of pieces) {
    if (p.house || !['wall', 'window', 'door', 'lamp', 'chimney', 'stall'].includes(p.type)) continue;
    const t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / L2, 0, 1), d = Math.hypot(ax + dx * t - p.x, az + dz * t - p.z);
    p.g.visible = CAM.mode === 'first' || !(d < 1.25 && t > 0.02 && t < 0.97 && Math.hypot(p.x - bx, p.z - bz) > 0.5 && cam.y < p.base + 4.5);
  }
}

// ---------------- v23 food and drink: she gets hungry and thirsty, drinks from the lake, the river or the well, cooks at a pot ----------------
// Soft rules for a cozy game: an empty belly never kills. Hungry or thirsty: no hearts come back and she is a little slower.
const FOOD = (() => {
  const V = (x = 0, y = 0, z = 0) => new V3(x, y, z);
  const S = () => ADV.S;
  const DISH = {   // [food, drink] it gives; heal: hearts; buff: [kind, seconds]
    d_juice: { eat: [6, 40], buff: ['haste', 180], how: 'Изпий', d: 'жаждата минава; тичаш по-бързо 3 минути' },
    d_tea: { eat: [0, 35], heal: 1, buff: ['regen', 240], how: 'Изпий', d: 'връща едно сърце; сърцата се пълнят двойно по-бързо 4 минути' },
    d_roast: { eat: [35, 5], how: 'Изяж', d: 'засища добре' },
    d_soup: { eat: [45, 20], heal: 1, buff: ['regen', 300], how: 'Изяж', d: 'засища, утолява жажда, връща сърце' },
    d_pie: { eat: [60, 5], buff: ['regen', 300], how: 'Изяж', d: 'засища за дълго; сърцата се пълнят по-бързо 5 минути' },
    d_stew: { eat: [70, 15], heal: 99, buff: ['str', 300], how: 'Изяж', d: 'пълни всички сърца; удряш с 20% по-силно 5 минути' },
    d_stonesoup: { eat: [30, 25], how: 'Изяж', d: 'от камък, билки и гъба: старата приказка, но засища' },
  };
  const RAW = { berries: [5, 3, 'Изяж шепа'], pumpkin: [10, 4, 'Изяж сурова'], mushroom: [5, 0, 'Изяж'], herb: [2, 1, 'Сдъвчи'] };   // raw: little
  const BUFF = { haste: '🏃', regen: '💚', str: '💪' };
  const buffs = () => (S().fbuf = S().fbuf || {});
  const on = (k) => (buffs()[k] || 0) > Date.now();
  const need = () => { const s = S(); if (s.food == null) s.food = 100; if (s.drink == null) s.drink = 100; return s; };
  const hungry = () => need().food < 12, thirsty = () => need().drink < 12;
  const regenMul = () => (hungry() || thirsty() ? 1e6 : 1) * (on('regen') ? 0.5 : 1);
  const speedMul = () => (hungry() || thirsty() ? 0.88 : 1) * (on('haste') ? 1.12 : 1);
  const dmgMul = () => (hungry() ? 0.85 : 1) * (on('str') ? 1.2 : 1);
  const edible = (k) => !!(DISH[k] || RAW[k]);

  function eat(k) {
    const s = need(), d = DISH[k], r = RAW[k]; if (!d && !r) return false;
    if (!(inv[k] > 0)) { SFX.play('no'); return false; }
    const [f, w] = d ? d.eat : r, healN = d?.heal || 0;
    if (s.food > 96 && (w === 0 || s.drink > 96) && !(healN && s.hp < s.max) && !(d?.buff)) { toast('Сита си', 'запази го за по-късно'); SFX.play('no'); return false; }
    inv[k]--; s.food = Math.min(100, s.food + f); s.drink = Math.min(100, s.drink + w);
    if (healN) { s.hp = Math.min(s.max, s.hp + healN); ADV.renderHearts(); }
    if (d?.buff) buffs()[d.buff[0]] = Date.now() + d.buff[1] * 1000;
    if (!P.act && !P.swim && !P.ride && P.state === 'play') startAct('Consume', 1.0, { speed: 1.3 });
    burst(P.pos.clone().add(V(0, 1.4, 0)).addScaledVector(fwdOf(P.yaw), 0.3), [0xffd27a, 0xffffff], 6, { up: 1, speed: 1, life: 0.5 });
    SFX.play('pick'); toast(`${ic(k, 26)} ${Cap(ITEMS[k][1])}`, d ? d.d : 'малко, но помага; сготвено засища много повече');
    renderNeeds(true); renderInv(); save(); return true;
  }
  // ---- water: the lake, the river, the sea's fresh coves, the village well ----
  let WELL = null;
  function waterNear() {
    if (P.swim) return P.pos.clone();
    const f = fwdOf(P.yaw);
    for (const r of [0.8, 1.3, 1.9, 2.6, 3.2]) for (const a of [0, 0.45, -0.45, 0.9, -0.9]) { const d = f.clone().applyAxisAngle(V(0, 1, 0), a), x = P.pos.x + d.x * r, z = P.pos.z + d.z * r; if (terrainH(x, z) < WATER - 0.05 && !bridgeAt(x, z)) return V(x, WATER, z); }
    return null;
  }
  function drink(at) {
    const s = need(); if (s.drink > 97) { toast('Не си жадна', 'водата ще те чака'); SFX.play('no'); return; }
    P.yaw = faceTo(at.x, at.z); startAct('Consume', 1.3, { speed: 1.1, hit: () => { s.drink = Math.min(100, s.drink + 40); renderNeeds(true); SFX.play('splash', at); wake(at, 0.9, 0.6, 0.7); burst(at.clone().add(V(0, 0.2, 0)), [0xdff6ff, 0x9fe6ff], 6, { up: 1.5, life: 0.4 }); toast(`${ic('water', 26)} Пи вода`, 'жаждата мина'); save(); } });
  }
  function consider(add) {
    const w = waterNear(); if (w) add({ water: true }, w.x, w.z, 3.6, '💧 Пий вода', () => drink(w), 0.6);
    if (WELL && Math.hypot(WELL.x - P.pos.x, WELL.z - P.pos.z) < 2.6) add(WELL, WELL.x, WELL.z, 2.4, '💧 Пий от кладенеца', () => drink(V(WELL.x, WELL.y + 0.6, WELL.z)));
    { const f = TOWN.fountain; if (Math.hypot(f.x - P.pos.x, f.z - P.pos.z) < 3.8) add(f, f.x, f.z, 3.6, '💧 Пий от чешмата', () => drink(V(f.x, f.y + 0.9, f.z))); }   // v24: the fountain on the square
    for (const p of pieces) if (p.type === 'hearth' && p.lit && Math.abs(p.x - P.pos.x) < 2.6 && Math.abs(p.z - P.pos.z) < 2.6) add({ hearth: p }, p.x, p.z, 2.1, '🍲 Готви на камината', () => CRAFT.openStation({ kind: 'pot', x: p.x, z: p.z, id: `p:hearth:${p.x.toFixed(2)},${p.z.toFixed(2)}`, own: true, hearth: p }), 0.3);
  }
  function buildWell() {   // a stone well with a little roof in the village, where there is room
    const free = (x, z) => !near(x, z, 1.6, (n) => n.solid).length && !boxesNear(x, z, 1.6).some((b) => x > b.min.x - 1.2 && x < b.max.x + 1.2 && z > b.min.z - 1.2 && z < b.max.z + 1.2)
      && !pieces.some((q) => Math.abs(q.x - x) < 1.8 && Math.abs(q.z - z) < 1.8) && !TOWN.lane(x, z) && terrainH(x, z) > WATER + 0.5 && Math.hypot(x - TOWN.C.x, z - TOWN.C.z) > 4.5;   // v24: not on a street, not by the fountain
    let at = null; for (const [x0, z0] of [[9.0, 8.8], [9.0, -5.5], [-5.0, 9.5]]) { for (let k = 0; k < 50 && !at; k++) { const a = k * 2.39, d = k * 0.22, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (free(x, z)) at = [x, z]; } if (at) break; }
    if (!at) return;
    const [x, z] = at, y = terrainH(x, z), g = new THREE.Group(); g.position.set(x, y, z);
    const st = toon(0x9aa1ad), dk = toon(0x767d8a), wd = toon(0x8a5a30), rf = toon(0x3f6db0);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.28), i % 2 ? st : dk); m.position.set(Math.cos(a) * 0.62, 0.35, Math.sin(a) * 0.62); m.rotation.y = -a; g.add(m); }
    const wt = new THREE.Mesh(new THREE.CircleGeometry(0.52, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a7fa8 })); wt.position.y = 0.45; g.add(wt);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), wd); p.position.set(s * 0.7, 1.1, 0); g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8).rotateZ(Math.PI / 2), wd); bar.position.y = 1.45; g.add(bar);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), toon(0xe2c48a)); rope.position.y = 1.15; g.add(rope);
    const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 10), wd); bk.position.y = 0.8; g.add(bk);
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.62), rf); r.position.set(0, 2.05, s * 0.26); r.rotation.x = s * 0.62; g.add(r); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g);
    addNode({ type: 'deco', x, z, y, r: 0.85, solid: true }); WELL = { x, z, y };
  }
  // ---- the meters by her hearts ----
  let last = '', warned = { food: 100, drink: 100 };
  function renderNeeds(force) {
    const el = $('needs'); if (!el) return; const s = need();
    const sig = `${s.food | 0}|${s.drink | 0}|${Object.keys(BUFF).filter(on).join()}`; if (!force && sig === last) return; last = sig;
    el.innerHTML = `<span class="nd fd${s.food < 25 ? ' low' : ''}" title="Ситост"><em>🍞</em><b><i style="width:${Math.max(3, s.food) | 0}%"></i></b></span><span class="nd dr${s.drink < 25 ? ' low' : ''}" title="Жажда"><em>💧</em><b><i style="width:${Math.max(3, s.drink) | 0}%"></i></b></span>${Object.keys(BUFF).filter(on).map((k) => `<span class="bf">${BUFF[k]}</span>`).join('')}`;
  }
  function warn(k, v) {
    const was = warned[k]; warned[k] = v;
    const f = k === 'food';
    if (was >= 30 && v < 30) toast(f ? 'Огладня' : 'Ожадня', f ? (TOUCH ? 'изяж нещо от 🎒 или сготви на котлето при Баба Роза' : 'изяж нещо от раницата (E) или сготви на котлето при Баба Роза') : 'пийни вода от езерото, реката или кладенеца');
    if (was >= 12 && v < 12) toast(f ? 'Много си гладна' : 'Много си жадна', 'сърцата не се пълнят и си по-бавна, докато не ' + (f ? 'хапнеш' : 'пийнеш'));
  }
  let mig = false, wellDone = false, t0 = 0;
  function update(dt) {
    if (!wellDone && P.state === 'play') { wellDone = true; try { buildWell(); } catch (e) { console.warn(e); } }
    if (!mig && P.state === 'play') { mig = true; if (KNOWN.has('brew')) KNOWN.add('d_tea'); if (KNOWN.has('stew')) KNOWN.add('d_stew'); KNOWN.add('d_roast'); KNOWN.add('d_juice'); }
    if (P.state !== 'play') return;
    const s = need(), day = DAY_LEN;
    s.food = Math.max(0, s.food - dt * 100 / (3 * day) * (P.sprint || P.swim ? 1.4 : 1));
    s.drink = Math.max(0, s.drink - dt * 100 / (2 * day) * (P.sprint || P.swim ? 1.4 : 1) * (W.t > 0.45 && W.t < 0.65 ? 1.2 : 1));
    warn('food', s.food); warn('drink', s.drink);
    if ((t0 -= dt) <= 0) { t0 = 0.5; renderNeeds(); }
  }
  function morning() { const s = need(); s.food = Math.max(0, s.food - 12); s.drink = Math.max(0, s.drink - 12); renderNeeds(true); }   // a night's sleep makes her hungry for breakfast
  return { DISH, RAW, eat, edible, consider, update, renderNeeds, regenMul, speedMul, dmgMul, wake: morning, how: (k) => DISH[k]?.how || RAW[k]?.[2] || 'Изяж', well: () => WELL };
})();

// ---------------- v24 wheat: reaping the field at Вятърната могила, Роза's quern, bread, wheat in her own beds ----------------
const WHEAT = (() => {
  const A = () => ADV.S;
  // ---- the field: the big button reaps the patch in front of her; stubble stays and grows back in about a day ----
  function spot() {   // the first standing wheat right in front of her
    const fw = fwdOf(P.yaw);
    for (const d of [0.9, 1.5]) { const x = P.pos.x + fw.x * d, z = P.pos.z + fw.z * d; if (WF.at(x, z) > 0.5) return [x, z]; }
    return null;
  }
  const SPOT = { type: 'wheat' };
  function consider(add) {
    if (P.ride || P.swim || REG.fields(P.pos.x, P.pos.z) < 0.15) return;
    const s = spot(); if (s) add(SPOT, s[0], s[1], 1.7, 'Ожъни 🌾', () => reapField(s), 0.4);   // a flower or a twig right there still comes first
  }
  function reapField([x, z]) {
    startAct('Farm_Harvest', 1.2, { at: 0.5, face: faceTo(x, z), hit: () => {
      if (WF.at(x, z) < 0.3) return;
      WF.cut(x, z); SFX.play('pick');
      const n = 2 + (rnd() < 0.5 ? 1 : 0), s = rnd() < 0.35 ? 1 : 0, first = !A().reaped;
      A().reaped = (A().reaped || 0) + 1; give('wheat', n); if (s) give('wseed', s);
      burst(new V3(x, terrainH(x, z) + 0.8, z), [0xf2c44e, 0xe2c47a, 0xfff1c0], 12, { up: 1.6, life: 0.8 });
      toast(`${ic('wheat', 26)} +${n} жито${s ? ` · ${ic('wseed', 22)} +1 житно семе` : ''}`, first ? 'Баба Роза ще те научи да мелиш брашно' : s ? 'семето можеш да посееш в леха' : '');
      renderQuest(); save();
    } });
  }
  // ---- her beds: which seed goes in (the one she used last; a switch when she has both) ----
  const both = () => inv.seeds > 0 && inv.wseed > 0;
  const seedKind = () => both() ? (A().seed === 'wheat' ? 'wheat' : 'pumpkin') : inv.wseed > 0 && !inv.seeds ? 'wheat' : 'pumpkin';
  const plantLabel = () => !inv.seeds && !inv.wseed ? 'Засади (нямаш семена)' : !inv.wseed ? 'Засади семена' : seedKind() === 'wheat' ? 'Засади жито' : 'Засади тиква';
  function toggle() { if (!both()) return; A().seed = seedKind() === 'wheat' ? 'pumpkin' : 'wheat'; SFX.play('ui'); sig = ''; save(); }
  function plantBed(p) {   // wheat seeds into a bed: the same growing as the pumpkins
    startAct('Farm_PlantSeed', 1.6, { at: 0.55, face: faceTo(p.x, p.z), hit: () => { SFX.play('pick'); give('wseed', -1); A().seed = 'wheat'; p.crop = { stage: 0, t: 0, watered: false, kind: 'wheat' }; setCrop(p); renderQuest(); save(); } });
  }
  function bedGive(q, gold) { const n = (2 + (rnd() < 0.5 ? 1 : 0)) * gold, s = 1 + (rnd() < 0.5 ? 1 : 0); give('wheat', n); give('wseed', s); return [n, s]; }
  function harvestBed(p) {
    startAct('Farm_Harvest', 1.2, { at: 0.5, face: faceTo(p.x, p.z), hit: () => { SFX.play('pick'); SFX.play('discover'); const gold = p.crop.gold ? 2 : 1; p.crop = null; setCrop(p);
      const [n, s] = bedGive(p, gold); stats.harvest++; toast(`${ic('wheat', 26)} +${n} жито · ${ic('wseed', 22)} +${s}`, gold > 1 ? 'златна реколта' : ''); renderQuest(); save(); } });
  }
  function reapBed(q, replant) {   // the magic harvest: wheat stays wheat, sown again with wheat seeds
    const gold = q.crop.gold ? 2 : 1; q.crop = null; bedGive(q, gold); stats.harvest++;
    if (replant && inv.wseed > 0) { give('wseed', -1); q.crop = { stage: 0, t: 0, watered: true, kind: 'wheat' }; }
    setCrop(q);
  }
  // ---- what grows in a bed, as in her picture: grain on the soil, broad sprouts, green ears, golden ears ----
  const BED = [];
  function bedMesh(stage) {
    if (!BED[stage]) {
      const src = WF.build(0), pos = [], nor = [], col = [], idx = [], c = new THREE.Color(), PAL = WF.PAL;
      const tint = (part, ripe) => c.setHex(part < 0.5 ? PAL.stalk[ripe ? 0 : 1] : part < 2.5 ? PAL.blade[ripe ? 0 : 1] : part < 3.5 ? PAL.k1[ripe ? 0 : 1] : part < 4.5 ? PAL.k2[ripe ? 0 : 1] : PAL.tip[ripe ? 0 : 1]);
      const r = mulberry(4242 + stage), m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new V3(), nm = new THREE.Matrix3();
      const add = (P, N, B, I, keep, mat, ripe) => { const o = pos.length / 3, map = new Map();
        nm.getNormalMatrix(mat);
        for (let i = 0; i < P.length / 3; i++) { if (!keep(B[i * 3 + 1])) continue; map.set(i, pos.length / 3);
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(mat); pos.push(v.x, v.y, v.z); v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
          tint(B[i * 3 + 1], ripe); const k = 0.55 + 0.45 * Math.min(1, P[i * 3 + 1] / 0.5); col.push(c.r * k, c.g * k, c.b * k); }
        for (let i = 0; i < I.length; i += 3) if (map.has(I[i]) && map.has(I[i + 1]) && map.has(I[i + 2])) idx.push(map.get(I[i]), map.get(I[i + 1]), map.get(I[i + 2]));
        return o; };
      const grain = (x, z, a) => { const o = pos.length / 3, ca = Math.cos(a), sa = Math.sin(a), L = 0.05, Wd = 0.03; c.setHex(PAL.k2[0]);   // a plump kernel on its side
        for (const [px, py, pz] of [[L, 0, 0], [-L * 0.8, 0, 0], [0, Wd, 0], [0, -Wd * 0.4, 0], [0, 0, Wd], [0, 0, -Wd]]) { pos.push(x + px * ca - pz * sa, 0.185 + py, z + px * sa + pz * ca); v.set(px * ca - pz * sa, py + 0.01, px * sa + pz * ca).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
        for (const [a1, b1, c1] of [[0, 2, 4], [0, 5, 2], [0, 3, 5], [0, 4, 3], [1, 4, 2], [1, 2, 5], [1, 5, 3], [1, 3, 4]]) idx.push(o + a1, o + b1, o + c1); };
      const sprout = (x, z, a0, h) => { c.setHex(PAL.blade[1]);
        for (let k = 0; k < 3; k++) { const a = a0 + k * 2.1, o = new V3(Math.cos(a), 0, Math.sin(a)), sd = new V3(-o.z, 0, o.x), len = (0.2 + r() * 0.08) * h, b0 = pos.length / 3, n = new V3(0, 0.6, 0).addScaledVector(o, -1).normalize();
          for (let s = 0; s <= 3; s++) { const t = s / 3, p = new V3(x, 0.16, z).addScaledVector(o, len * 0.55 * t).add(new V3(0, len * (1.15 * t - 0.45 * t * t), 0)), hw = s === 3 ? 0 : 0.034 * (s ? 1 - 0.3 * t : 0.5), kk = 0.7 + 0.3 * t;
            for (const sg of [-1, 1]) { const q2 = p.clone().addScaledVector(sd, sg * hw); pos.push(q2.x, q2.y, q2.z); nor.push(n.x, n.y, n.z); col.push(c.r * kk, c.g * kk, c.b * kk); } }
          for (let s = 0; s < 3; s++) { const i0 = b0 + s * 2; idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); } } };
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {   // four rows of four, a little uneven
        const x = -0.6 + i * 0.4 + (r() - 0.5) * 0.12 + (j % 2) * 0.08, z = -0.6 + j * 0.4 + (r() - 0.5) * 0.1, yaw = r() * 6.28, h = 0.85 + r() * 0.25;
        q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.16, yaw, (r() - 0.5) * 0.16));
        if (stage === 0) { for (let k = 0; k < 3; k++) grain(x + (r() - 0.5) * 0.16, z + (r() - 0.5) * 0.16, r() * 6.28); continue; }   // sown grain lying on the soil
        if (stage === 1) { sprout(x, z, r() * 6.28, h); continue; }   // three broad leaves straight from the soil
        else { m.compose(new V3(x, 0.16, z), q, new V3(1.45, 1, 1.45).multiplyScalar(stage === 2 ? 0.72 * h : 0.92 * h)); add(src.P, src.N, src.B, src.I, () => true, m, stage === 3); }   // a little stouter than in the field: seen up close in a bed
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      BED[stage] = g;
    }
    const g = new THREE.Group(), me = new THREE.Mesh(BED[stage], BEDM || (BEDM = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }))); me.castShadow = stage >= 2; g.add(me); return g;
  }
  let BEDM = null;
  // ---- the seed switch beside an empty bed, when she has both kinds (tap, click or H) ----
  const tg = document.createElement('button'); tg.id = 'seedtg'; document.body.appendChild(tg);
  tg.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); toggle(); }, { passive: false });   // the game's own touch handler must not take it for a look drag
  tg.addEventListener('mousedown', (e) => e.preventDefault()); tg.addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat && tg.classList.contains('on') && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') toggle(); });
  let sig = '', bedT = 0, bedNear = false;
  function tick(dt) {
    if ((bedT -= dt) <= 0) { bedT = 0.2; bedNear = P.state === 'play' && !P.ride && pieces.some((p) => p.type === 'bed' && !p.crop && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 2.4);
      if (TOUCH && sig) { const r = $('hint').getBoundingClientRect(); tg.style.top = r.height ? `${Math.round(r.bottom + 6)}px` : ''; } }   // on the phone the hint moves (tutorial, building): sit just under it
    const show = bedNear && both() && !P.act, k = seedKind(), s = show ? k : '';
    if (s === sig) return; sig = s; tg.classList.toggle('on', show);
    if (show) tg.innerHTML = `<span class="${k === 'wheat' ? 'sel' : ''}">${ic('wseed', 20)} жито</span><i>⇄</i><span class="${k === 'pumpkin' ? 'sel' : ''}">${ic('seeds', 20)} тиква</span>${TOUCH ? '' : '<small>N</small>'}`;
  }
  // ---- Роза's quern beside her pot: wheat into flour, by itself; bread and тиквеник on the pot ----
  CRAFT.STK.mill = { name: 'Мелница', icon: '🪨', spec: 'cook', who: 'rosa', anim: 'Interact', speed: 0.8, fx: [0xf4ead2, 0xffffff], what: 'мели жито на брашно, сама' };
  Object.assign(FOOD.DISH, {
    d_bread: { eat: [50, 0], buff: ['str', 180], how: 'Изяж', d: 'засища добре; удряш с 20% по-силно 3 минути' },
    d_tikvenik: { eat: [55, 5], heal: 1, buff: ['regen', 240], how: 'Изяж', d: 'сладък, с тиква: връща сърце; сърцата се пълнят по-бързо 4 минути' },
  });
  const R = CRAFT.RECIPES;
  R.flour = { by: 'rosa', kind: 'item', key: 'flour', icon: 'flour', name: 'Брашно', desc: 'жито, смляно на мелницата до котлето на Баба Роза', cost: { wheat: 2 } };
  for (const [k, cost] of Object.entries({ d_bread: { flour: 2, wood: 1 }, d_tikvenik: { flour: 2, pumpkin: 1 } })) R[k] = { by: 'rosa', kind: 'food', key: k, icon: k, name: Cap(ITEMS[k][1]), get desc() { return FOOD.DISH[k].d; }, cost };
  CRAFT.TEACH.d_tikvenik = { pumpkin: 1 };
  return { consider, reapField, plantLabel, seedKind, toggle, plantBed, harvestBed, reapBed, bedMesh, tick, both };
})();
// ---------------- v23 skills: every weapon and every element has its blow and three skills, each slot with choices ----------------
// The idea of three skill slots per weapon with options that open by practice is from the big online RPGs she plays; every skill here is our own.
// slot q (first), w (second), e (the big one): on a phone the three round buttons by "Удар"; on a computer the keys Q, R and X.
let SK_V24 = null;   // v24: what the new schools add to SK (filled inside it)
const SK = (() => {
  const V = (x = 0, y = 0, z = 0) => new V3(x, y, z);
  const A = () => ADV.S;
  const SCHOOL = { fire: { rune: 'fire', name: 'Огън', icon: '🔥', col: 0xff7a3c }, water: { rune: 'water', name: 'Вода', icon: '💧', col: 0x4cc9ff }, earth: { rune: 'earth', name: 'Земя', icon: '🪨', col: 0xc99a62 }, air: { rune: 'wind', name: 'Въздух', icon: '🌪️', col: 0xd8f4ff } };
  const LOOK = { fire: [0xff7a3c, 0xffd27a], water: [0x4cc9ff, 0xdff6ff], earth: [0xb08a5a, 0x7a6248], air: [0xe8f8ff, 0x9fe0ff], light: [0xfff2b0, 0x9ff0ff], ice: [0x8ff5ea, 0xffffff], poison: [0x8be04a, 0xd8ff9a], steel: [0xfff3c4, 0xffffff], blood: [0xff5d7a, 0xffb0c0], rage: [0xff9a3a, 0xffe08a] };
  const KDMG = { fist: 0.8, sword: 1, spear: 1.3, hammer: 1.7, bow: 1.2, staff: 0.9, fire: 1.1, water: 0.95, earth: 1.2, air: 0.95 };
  let K = 'fist';   // the kit in her hands this frame
  const cd = {};    // 'kit:slot' -> clock when ready again
  const timers = [], MS = [], ZONES = [], WALLS = [];
  const later = (t, fn) => timers.push({ t: clock + t, fn });
  const sel = () => (A().sk = A().sk || {});
  const isSchool = (k) => !!SCHOOL[k];

  // ---- which kit she holds ----
  function kitOf(s = HB.slots[HB.i]) {
    if (!s || s.k === 'hand') return 'fist';
    if (s.k === 'school') return SCHOOL[s.id] ? s.id : null;
    if (s.k === 'weapon') return s.id === 'crystal' ? 'sword' : KITS[s.id] ? s.id : null;
    return null;   // a drawn spell slot throws its runes; it has no skills
  }
  function base(k = K) {   // how hard a skill of this kit hits, before her mastery and strength
    const eq = A().eq; let d = KDMG[k] || 1;
    if (k === 'sword' && eq === 'crystal') d = 2.6;
    if (ADV.WEAP[eq] && (eq === k || (k === 'sword' && eq === 'crystal'))) d *= CRAFT.gearMul(eq);
    if (isSchool(k) && eq === 'staff') d *= 1.35;
    return d * FOOD.dmgMul() * (buffOn('rage') ? 1.3 : 1);
  }

  // ---- aiming: the shadow she means, else the point ahead ----
  function target(range = 14) {
    const pov = CAM.mode === 'first' && ptr.ok;
    const e = ADV.aimFoe(range, pov ? ptr.p : null) || (pov ? null : ADV.nearestFoe(range, 1.4));
    let p;
    if (e) p = V(e.x, e.y, e.z); else if (pov && ptrValid(range)) p = ptr.p.clone(); else p = P.pos.clone().addScaledVector(fwdOf(P.yaw), Math.min(8, range));
    const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d > range) { p.x = P.pos.x + (p.x - P.pos.x) * range / d; p.z = P.pos.z + (p.z - P.pos.z) * range / d; }
    p.y = groundY(p.x, p.z);
    return { e, p, yaw: d > 0.4 ? faceTo(p.x, p.z) : P.yaw, d: Math.min(d, range) };
  }
  const chest = (yaw = P.yaw, f = 0.5) => P.pos.clone().add(V(0, 1.25, 0)).addScaledVector(fwdOf(yaw), f);
  const dirTo = (from, to) => to.clone().sub(from).normalize();
  const aimAt = (t) => t.e ? ADV.foeAim(t.e) : t.p.clone().setY(t.p.y + 0.8);

  // ---- who gets hit ----
  const inR = (c, r) => (e) => Math.hypot(e.x - c.x, e.z - c.z) < r + 0.4 * e.sc;
  const inCone = (c, yaw, r, half) => (e) => { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); return d < r + 0.4 * e.sc && (d < 0.9 || Math.abs(angDiff(Math.atan2(dx, dz), yaw)) < half); };
  const inLine = (a, yaw, len, w) => (e) => { const f = fwdOf(yaw), dx = e.x - a.x, dz = e.z - a.z, t = dx * f.x + dz * f.z; return t > -0.6 && t < len + 0.6 && Math.abs(dx * f.z - dz * f.x) < w + 0.4 * e.sc; };
  function status(e, o, from) {
    if (e.dummy || e.gone) return; const half = e.big ? 0.5 : 1;
    if (o.stun) e.stun = Math.max(e.stun, o.stun * half);
    if (o.root) e.root = Math.max(e.root, o.root * half);
    if (o.slow) { e.slow = Math.max(e.slow, o.slow); e.slowK = o.slowK || 0.45; }
    if (o.freeze) { e.stun = Math.max(e.stun, o.freeze * half); e.frozen = e.stun; }
    if (o.burn) { e.burn = Math.max(e.burn || 0, o.burn); e.burnC = o.burnC || LOOK.fire; }
    if (o.blind) e.blind = Math.max(e.blind || 0, o.blind * half);
    if (o.pull) { const p = o.pull; e.kb.set(p.x - e.x, 0, p.z - e.z).multiplyScalar(e.big ? 1.3 : 2.6); e.vy = 2.5; }
    if (o.push) { const d = V(e.x - from.x, 0, e.z - from.z); if (d.lengthSq() < 1e-4) d.copy(fwdOf(P.yaw)); d.normalize(); e.kb.copy(d).multiplyScalar(o.push * (e.big ? 0.45 : 1)); }
    if (o.up) e.vy = o.up * (e.big ? 0.4 : 1);
    if (o.fear) e.fearT = clock + o.fear * half; if (o.calm) e.calmT = clock + o.calm * half; if (o.weak) e.weakT = clock + o.weak; if (o.sleep) e.sleep = Math.max(e.sleep || 0, o.sleep * half);   // v24
  }
  function hit(test, dmg, o = {}) {
    let n = 0; const from = o.from || P.pos;
    for (const e of [...ADV.foes]) {
      if (e.gone || ADV.wrongDummy(e) || (o.seen && o.seen.has(e)) || !test(e)) continue;
      n++; o.seen?.add(e);
      ADV.damage(e, dmg, from, o.dot ? 'dot' : 'skill', o.src || K);
      status(e, o, from);
    }
    if (n && !o.quiet) { hitstop(o.stop ?? 0.05); shake(o.shake ?? 0.12); }
    return n;
  }

  // ---- looks ----
  const trail = (look, p, s = 1) => burst(p, LOOK[look] || LOOK.light, 1, { up: 0.2, speed: 0.6, life: 0.35, g: 0, add: true, size: 0.55 * s });
  function boom(p, look, r = 2.5, o = {}) {
    const c = LOOK[look] || LOOK.light; p = p.clone(); p.y = Math.max(p.y, groundY(p.x, p.z));
    shockRing(p, c[0], r, 0.55); burst(p.clone().add(V(0, 0.5, 0)), c, 10 + (r * 5 | 0), { up: look === 'earth' ? 3.5 : 2.5, speed: 2 + r, life: 0.7, add: look !== 'earth', size: look === 'earth' ? 1.1 : 0.9, g: look === 'earth' ? 14 : 4 });
    flash(p, c[0], 10 + r * 6);
    if (look === 'fire') { pillar(p, c[0], 2 + r * 0.6, r * 0.35, 0.5); SFX.play('fire', p); }
    else if (look === 'earth') { spikes(p, 5, r * 0.45, 1.2); SFX.play('mine', p); }
    else if (look === 'water' || look === 'ice') { magicCircle(p, c[0], r * 1.1, 0.6); SFX.play('splash', p); }
    else if (look === 'air') { tornado(p, c[0], 2.2, 0.6); SFX.play('wind', p); }
    else if (look === 'leaf') { magicCircle(p, c[0], r, 0.7); SFX.play('growth', p); }   // v24 looks
    else if (look === 'volt') { bolt(p.clone().add(V((rnd() - 0.5) * 2, 9, (rnd() - 0.5) * 2)), p, c[0], 0.25, 0.18, { fork: 1 }); SFX.play('thunder', p); }
    else if (look === 'holy') { rays(p.clone().add(V(0, 0.8, 0)), 0xffffff, r * 2, 0.2); SFX.play('light', p); }
    else if (look === 'dusk') { shadePool(p, r * 0.8, 0.9); SFX.play('shadow', p); }
    else if (look === 'star') { voidDisc(p, r * 0.6, 0.6, c[0]); glint(p.clone().add(V(0, 1, 0)), 0xffffff, r, 0.4); SFX.play('space', p); }
    else if (look === 'clock') { clockDisc(p, c[0], r, 0.8, 1); SFX.play('time', p); }
    else if (look === 'spirit') { magicCircle(p, c[0], r, 0.6); glint(p.clone().add(V(0, 1, 0)), c[1], r * 0.8, 0.4); SFX.play('warp', p); }
    else SFX.play('hit', p);
    if (!o.quiet) shake(Math.min(0.5, 0.1 + r * 0.06), p);
  }
  // shared shapes for flying things
  const GEO = {
    rock: new THREE.IcosahedronGeometry(0.3, 0), boulder: new THREE.IcosahedronGeometry(0.62, 0), orb: new THREE.IcosahedronGeometry(0.2, 1),
    shard: new THREE.ConeGeometry(0.08, 0.55, 5).rotateX(Math.PI / 2), crescent: new THREE.RingGeometry(0.32, 0.56, 18, 1, 0, Math.PI).rotateX(Math.PI / 2),
    shaft: new THREE.CylinderGeometry(0.012, 0.012, 0.72, 5).rotateX(Math.PI / 2), tip: new THREE.ConeGeometry(0.025, 0.08, 5).rotateX(Math.PI / 2).translate(0, 0, 0.39), fletch: new THREE.BoxGeometry(0.004, 0.04, 0.1).translate(0, 0, -0.3),
    spear: new THREE.CylinderGeometry(0.022, 0.022, 1.7, 6).rotateX(Math.PI / 2), spearTip: new THREE.ConeGeometry(0.06, 0.26, 4).rotateX(Math.PI / 2).translate(0, 0, 0.97),
    wave: new THREE.CylinderGeometry(2.2, 2.2, 1.5, 20, 1, true, -0.75, 1.5).translate(0, 0.75, -2.2), crest: new THREE.CylinderGeometry(2.25, 2.25, 0.18, 20, 1, true, -0.75, 1.5).translate(0, 1.5, -2.2),
    pillarRock: new THREE.BoxGeometry(1.1, 1.7, 0.75).translate(0, 0.85, 0),
  };
  const glowS = (col, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(s); return m; };
  // v24: nine more schools and the daggers: their colours, strength and shapes
  Object.assign(SCHOOL, { life: { rune: 'growth', name: 'Живот', icon: '🌿', col: 0x7ee06a }, lightning: { rune: 'lightning', name: 'Мълния', icon: '⚡', col: 0xffe53b }, ice: { rune: 'ice', name: 'Лед', icon: '❄️', col: 0x8ff5ea }, light: { rune: 'light', name: 'Светлина', icon: '☀️', col: 0xfff2b8 }, shadow: { rune: 'shadow', name: 'Сянка', icon: '🌙', col: 0xa070ff }, space: { rune: 'space', name: 'Космос', icon: '🌌', col: 0x8f7bff }, time: { rune: 'time', name: 'Време', icon: '⏳', col: 0xff7fbf }, summon: { rune: 'summon', name: 'Призоваване', icon: '👻', col: 0x7ff0ff }, beast: { rune: 'beast', name: 'Зверове', icon: '🐾', col: 0xffb347 } });
  Object.assign(LOOK, { leaf: [0x7ee06a, 0xeaffb0], volt: [0xffe53b, 0xbfe4ff], holy: [0xfff2b0, 0xffffff], dusk: [0x9a5cff, 0x3a1a70], star: [0x8f7bff, 0xdfe0ff], clock: [0xff7fbf, 0xffd6ec], spirit: [0x7ff0ff, 0xd8fffb], claw: [0xffb347, 0xfff0c0], charm: [0xff8fc8, 0xffe0f0], knife: [0xe8eef6, 0xffffff] });
  Object.assign(KDMG, { dagger: 0.75, life: 0.85, lightning: 1.05, ice: 1, light: 1, shadow: 1, space: 1, time: 0.9, summon: 0.8, beast: 1 });
  Object.assign(GEO, { leaf: new THREE.SphereGeometry(0.16, 8, 6).scale(1, 0.25, 2), knife: new THREE.BoxGeometry(0.02, 0.05, 0.32).translate(0, 0, 0.08), knifeH: new THREE.CylinderGeometry(0.018, 0.018, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0, -0.14),
    iceBlock: new THREE.BoxGeometry(1.1, 1.6, 0.6).translate(0, 0.8, 0), ring: new THREE.TorusGeometry(0.95, 0.07, 8, 32), disc: new THREE.CircleGeometry(0.9, 28), rod: new THREE.CylinderGeometry(0.05, 0.07, 2.4, 6).translate(0, 1.2, 0) });
  function lookMesh(look, size = 1) {
    const g = new THREE.Group(), c = LOOK[look] || LOOK.light;
    if (look === 'earth') { const m = new THREE.Mesh(size > 1.4 ? GEO.boulder : GEO.rock, toon(0x9d8a72)); m.castShadow = true; g.add(m); g.userData.spin = 7; }
    else if (look === 'water') { const m = new THREE.Mesh(GEO.orb, new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.85 })); m.scale.setScalar(size * 1.3); g.add(m, glowS(c[0], 0.9 * size)); }
    else if (look === 'ice') { const m = new THREE.Mesh(GEO.shard, new THREE.MeshBasicMaterial({ color: 0xbffaf2 })); m.scale.setScalar(size * 1.4); g.add(m, glowS(c[0], 0.5 * size)); g.userData.face = true; }
    else if (look === 'air') { const m = new THREE.Mesh(GEO.crescent, new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(size * 1.3); g.add(m); g.userData.face = true; }
    else if (look === 'arrow' || look === 'poison') { const mm = (c) => new THREE.MeshBasicMaterial({ color: c }); g.add(new THREE.Mesh(GEO.shaft, mm(0xd9b98a)), new THREE.Mesh(GEO.tip, mm(look === 'poison' ? 0x6cd04a : 0x8a8f9a)), new THREE.Mesh(GEO.fletch, mm(0xe8e2f4))); if (look === 'poison') g.add(glowS(0x8be04a, 0.4)); g.userData.face = true; }
    else if (look === 'javelin') { const mm = (c) => new THREE.MeshBasicMaterial({ color: c }); g.add(new THREE.Mesh(GEO.spear, mm(0xb9834a)), new THREE.Mesh(GEO.spearTip, mm(0xc9d2de))); g.userData.face = true; }
    else if (look === 'knife') { const mm = (c) => new THREE.MeshBasicMaterial({ color: c }); g.add(new THREE.Mesh(GEO.knife, mm(0xdfe6ef)), new THREE.Mesh(GEO.knifeH, mm(0x5a3a22))); g.userData.face = true; }   // v24 looks
    else if (look === 'leaf') { const m = new THREE.Mesh(GEO.leaf, new THREE.MeshBasicMaterial({ color: 0x8ee06a })); m.scale.setScalar(size * 1.3); g.add(m, glowS(c[0], 0.7 * size)); g.userData.spin = 9; }
    else if (look === 'dusk') { const m = new THREE.Mesh(GEO.orb, new THREE.MeshBasicMaterial({ color: 0x1a0b33 })); m.scale.setScalar(size * 1.2); g.add(m, glowS(c[0], 1.3 * size)); }
    else if (look === 'claw') { const m = new THREE.Mesh(GEO.crescent, new THREE.MeshBasicMaterial({ color: c[0], transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(size * 1.1); g.add(m); g.userData.face = true; }
    else { g.add(glowS(c[0], 1.1 * size), glowS(c[1], 0.5 * size)); }
    if (look === 'fire') g.add(glowS(0xff4a1a, 1.6 * size));
    return g;
  }
  // ---- flying things: bolts, rocks, arrows, waves ----
  function missile(o) {
    const m = o.mesh || lookMesh(o.look, o.size || 1); m.userData.temp = true; m.position.copy(o.from); scene.add(m);
    MS.push({ m, v: o.dir.clone().normalize().multiplyScalar(o.speed || 18), t: 0, o, seen: new Set() }); return m;
  }
  function endMissile(k, s) {
    MS.splice(k, 1); scene.remove(s.m);
    s.m.traverse((q) => { if (q.material && !Object.values(matCache).includes(q.material)) { q.material.dispose(); } });
  }
  function tickMissiles(dt) {
    for (let k = MS.length - 1; k >= 0; k--) {
      const s = MS[k], o = s.o; s.t += dt;
      if (o.home && !o.home.gone) { const want = ADV.foeAim(o.home).sub(s.m.position).normalize().multiplyScalar(s.v.length()); s.v.lerp(want, Math.min(1, (o.turn || 4) * dt)); }
      if (o.grav) s.v.y -= o.grav * dt;
      const prev = s.m.position.clone(); s.m.position.addScaledVector(s.v, dt);
      if (s.m.userData.spin) { s.m.rotation.x += dt * s.m.userData.spin; s.m.rotation.z += dt * s.m.userData.spin * 0.6; }
      if (s.m.userData.face || o.face) s.m.lookAt(s.m.position.clone().add(s.v));
      if (o.trail !== false && rnd() < 0.85) trail(o.look === 'arrow' ? 'steel' : o.look === 'javelin' ? 'steel' : o.look, s.m.position, o.size || 1);
      o.tick?.(s, dt);
      let end = s.t > (o.life || 2.4);
      const seg = s.m.position.clone().sub(prev), L2 = seg.lengthSq() || 1e-6;
      if (!end) for (const e of ADV.foes) {
        if (e.gone || ADV.wrongDummy(e) || s.seen.has(e)) continue;
        const c = V(e.x, e.y + 0.45 * e.sc, e.z), tt = clamp(c.clone().sub(prev).dot(seg) / L2, 0, 1);
        if (prev.clone().addScaledVector(seg, tt).distanceTo(c) < (o.r || 0.45) + 0.45 * e.sc) {
          s.seen.add(e);
          if (o.dmg) { ADV.damage(e, o.dmg, s.m.position, 'skill', o.src || K); status(e, o.hitO || {}, P.pos); }
          o.onHit?.(e, s.m.position.clone()); if (!o.pierce) { end = true; break; }
        }
      }
      if (!end && !o.noGround && s.m.position.y < terrainH(s.m.position.x, s.m.position.z) + 0.05) end = true;
      if (end) { o.onEnd?.(s.m.position.clone()); endMissile(k, s); }
    }
  }

  // ---- her own body: dashes, leaps, shields, buffs ----
  let DASH = null, LEAP = null; P.dashV = new V3(); P.dashT = 0; P.invT = 0; P.floatT = 0;
  function dash(yaw, dist, time, o = {}) {
    P.dashV = fwdOf(yaw).multiplyScalar(dist / time); P.dashT = clock + time; P.yaw = o.back ? P.yaw : yaw;
    if (o.inv) P.invT = clock + time + 0.1;
    DASH = { end: clock + time, look: o.look || 'steel', dmg: o.dmg || 0, hitO: o.hitO || {}, seen: new Set(), carry: o.carry, r: o.r || 1.3 };
    SFX.play('wind');
  }
  function leap(to, h, land) {   // up and over to a point, a slam on landing
    const d = Math.hypot(to.x - P.pos.x, to.z - P.pos.z), T = 2 * h / G, yaw = d > 0.3 ? faceTo(to.x, to.z) : P.yaw;
    P.vel.y = h; P.air = true; P.flyT = clock + T + 0.3; const f = fwdOf(yaw); P.vel.x = f.x * d / T; P.vel.z = f.z * d / T; P.yaw = yaw;
    LEAP = { t0: clock, land }; P.invT = clock + T + 0.4; SFX.play('jump');   // nothing knocks her out of the air on the way to the slam
  }
  const buffs = {};   // rage, armor, haste: until when
  const buffOn = (k) => (buffs[k] || 0) > clock;
  function buff(k, t, look) { buffs[k] = clock + t; if (look) { magicCircle(P.pos, LOOK[look][0], 2.2, 1); burst(P.pos.clone().add(V(0, 1, 0)), LOOK[look], 16, { up: 1.5, speed: 2, life: 0.8, add: true }); } }
  let SH = null; const shM = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); shM.visible = false; scene.add(shM);
  function shield(hp, t, look) { SH = { hp, until: clock + t, look }; shM.material.color.setHex(LOOK[look][0]); shM.visible = true; magicCircle(P.pos, LOOK[look][0], 2.4, 0.9); SFX.play(look === 'water' ? 'bubble' : 'learn'); }
  function heal(n) { const S = A(); S.hp = Math.min(S.max, S.hp + n); ADV.renderHearts(); burst(P.pos.clone().add(V(0, 1.2, 0)), [0x7ee06a, 0xffffff, 0xff8fb0], 14, { up: 1.6, speed: 1.6, life: 0.9, add: true }); SFX.play('learn'); }
  let BLOCK = 0;
  function absorb(n, from) {   // hurt() asks first: a block, armour or a shield take some or all of the blow
    if ((P.invT || 0) > clock) return 0;
    if (BLOCK > clock) { BLOCK = 0; SFX.play('hit'); flash(P.pos, 0xfff3c4, 16); shockRing(P.pos, 0xfff3c4, 2.2, 0.35);
      const e = ADV.foes.find((q) => !q.gone && Math.hypot(q.x - from.x, q.z - from.z) < 1.5); if (e) { K = 'sword'; ADV.damage(e, base('sword') * 1.5, P.pos, 'skill', 'sword'); status(e, { stun: 1.2 }, P.pos); }
      toast('Блок!', 'и контраудар'); return n * 0.15; }
    if (buffOn('armor')) n *= 0.4;
    if (SH && SH.frost && SH.until > clock && from?.kb) status(from, { freeze: 1.5 }, P.pos);   // v24: ice armour bites back
    if (SH && SH.until > clock) { const k = Math.min(SH.hp, n); SH.hp -= k; n -= k; burst(P.pos.clone().add(V(0, 1, 0)), LOOK[SH.look], 8, { up: 1, speed: 2.5, life: 0.4, add: true }); if (SH.hp <= 0.01) { SH = null; shM.visible = false; SFX.play('pop'); } }
    if (n > 0 && buffOn('ward') && Math.ceil(n) >= A().hp) {   // v24: "Второ дихание": the blow that would floor her lets her stand again instead
      buffs.ward = 0; A().hp = Math.min(A().max, Math.max(A().hp, 3)); ADV.renderHearts(); P.invT = clock + 1.2;
      pillar(P.pos, 0x9ef07a, 6, 0.9, 1.2); burst(P.pos.clone().add(V(0, 1.2, 0)), [0x7ee06a, 0xffffff], 24, { up: 2, speed: 3, life: 1, add: true }); toast('🕊️ Второ дихание!', 'ставаш отново'); SFX.play('learn'); return 0;
    }
    return n;
  }
  const speedMul = () => (buffOn('haste') ? 1.35 : 1) * FOOD.speedMul();

  // ---- an act on the move: the blow is in her arms, her legs keep going ----
  function act(t, name, dur, o = {}) {
    const sp = o.speed ?? 1; let k = 1;
    const tick = (dt, a) => { if (a.hits > 1 && a.t >= a.dur * k && k < a.hits) { k++; if (a.layer) playUp(name, { speed: sp }); else play(name, { once: true, fade: 0.05, restart: true, speed: sp }); } o.tick?.(dt, a); };
    startAct(name, dur, { mob: o.mob ?? true, atk: true, face: o.face ?? t.yaw, lock: o.lock === undefined ? t.e : o.lock, at: o.at ?? 0.5, speed: sp, hit: o.hit, hits: o.hits, tick, end: o.end, loop: o.loop });
  }
  // ---- rings of flame, healing rain and the like: zones that work for a few seconds ----
  function zone(p, r, t, o) { ZONES.push({ p: p.clone(), r, until: clock + t, every: o.every || 0.5, next: 0, o, follow: o.follow }); }
  function wall(yaw, at) {   // earth: three standing stones across her front
    const f = fwdOf(yaw), side = V(f.z, 0, -f.x), c = P.pos.clone().addScaledVector(f, at);
    for (let i = -1; i <= 1; i++) {
      const x = c.x + side.x * i * 1.15, z = c.z + side.z * i * 1.15, y = groundY(x, z) - 0.05;
      const m = new THREE.Mesh(GEO.pillarRock, toon(0x9d8a72)); m.castShadow = true; m.position.set(x, y, z); m.rotation.set((rnd() - 0.5) * 0.15, yaw + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.15); m.scale.y = 0.01; scene.add(m);
      WALLS.push({ m, x, z, until: clock + 6, t: 0 }); burst(V(x, y + 0.3, z), LOOK.earth, 6, { up: 3, speed: 2, life: 0.6, size: 1.1, g: 14 });
    }
    shake(0.25); SFX.play('mine');
  }
  // a whip of water: a bent tube from her hand to the end of the reach
  function whip(yaw, len, col) {
    const a = chest(yaw, 0.3), f = fwdOf(yaw), side = V(f.z, 0, -f.x), pts = [];
    for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(a.clone().addScaledVector(f, len * u).addScaledVector(side, Math.sin(u * Math.PI * 2) * 0.35 * (1 - u)).add(V(0, -0.6 * u * u, 0))); }
    const m = new THREE.Mesh(tmpGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 6, false)), addMat(col)); m.material.opacity = 0.9;
    addFx(m, 0.4, (o, u) => { o.material.opacity = 0.9 * (1 - u); o.scale.setScalar(1 + u * 0.08); });
  }
  function beamLine(from, yaw, len, col, w = 0.25) {   // a straight shaft of light from her hand
    const g = new THREE.Mesh(tmpGeo(new THREE.CylinderGeometry(w, w, len, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, len / 2)), addMat(col, fadeTex)); g.position.copy(from); g.rotation.y = yaw;
    addFx(g, 0.45, (o, u) => { o.material.opacity = 1 - u; o.scale.set(1 - u * 0.7, 1 - u * 0.7, 1); });
  }
  function streak(from, yaw, len, col) {   // the line a thrust or a dash leaves in the air
    const g = new THREE.Mesh(tmpGeo(new THREE.PlaneGeometry(0.16, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2)), addMat(col)); g.position.copy(from); g.rotation.y = yaw;
    addFx(g, 0.25, (o, u) => { o.material.opacity = 0.9 * (1 - u); o.scale.x = 1 + u * 2; });
  }
  function ringSlash(col, r = 3) {   // a full circle of the blade around her
    const m = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(r * 0.35, r, 40).rotateX(-Math.PI / 2)), addMat(col)); m.position.copy(P.pos).add(V(0, 0.9, 0));
    addFx(m, 0.32, (o, u) => { o.material.opacity = 0.75 * (1 - u); o.rotation.y -= 0.4; o.scale.setScalar(0.7 + u * 0.4); });
  }
  const thrust = (col, len = 3.2) => streak(chest(P.yaw, 0.2).setY(P.pos.y + 1.15), P.yaw, len, col);

  // ---- the kits ----
  // each skill: n (name), i (icon), c (cooldown s), d (what it does), r (run with the target)
  const S = (n, i, c, d, r, tr = 14) => ({ n, i, c, d, r, tr });
  const fist = {
    q: [S('Серия удари', '🥊', 5, 'четири бързи удара', (t) => act(t, 'Punch_Jab', 0.26, { speed: 2.2, at: 0.5, hits: 4, hit: () => { thrust(LOOK.steel[0], 1.8); hit(inCone(P.pos, P.yaw, 2.4, 0.8), base() * 0.75, { stop: 0.03 }); } })),
        S('Претъркаляне', '💨', 4, 'бързо претъркаляне, нищо не те докосва', (t) => { const y = moveInput().lengthSq() > 0.01 || P.joy ? P.yaw : t.yaw; act(t, 'Roll', 0.5, { speed: 1.6, lock: null, face: y }); dash(y, 5, 0.38, { inv: true, look: 'air' }); })],
    w: [S('Ъперкът', '⤴️', 7, 'вдига сянката във въздуха', (t) => act(t, 'Melee_Hook', 0.5, { speed: 1.7, at: 0.42, hit: () => { hit(inCone(P.pos, P.yaw, 2.4, 0.7), base() * 1.6, { up: 9, stun: 1.1, stop: 0.09 }); burst(chest(), LOOK.rage, 10, { up: 3, speed: 2, life: 0.5, add: true }); } })),
        S('Кураж', '💪', 14, '+30% удар за 6 секунди', () => { buff('rage', 6, 'rage'); SFX.play('learn'); })],
    e: [S('Земен юмрук', '💥', 16, 'скок и удар в земята: всичко наоколо се зашеметява', (t) => { act(t, 'NinjaJump_Start', 0.9, { speed: 1.3, lock: null }); leap(P.pos.clone().addScaledVector(fwdOf(t.yaw), Math.min(3, t.d)), 7, () => { boom(P.pos, 'earth', 3.5); hit(inR(P.pos, 3.5), base() * 2.6, { stun: 1.5, push: 6, stop: 0.12, shake: 0.4 }); }); }),
        S('Вихрушка', '🌀', 15, 'въртиш се и удряш всички около теб', (t) => act(t, 'Punch_Cross', 0.27, { speed: 2.3, at: 0.5, hits: 6, lock: null, tick: (dt) => { P.yaw += dt * 16; }, hit: () => { ringSlash(LOOK.rage[0], 2.6); hit(inR(P.pos, 2.6), base() * 0.6, { stop: 0.02, push: 3 }); } }))],
  };
  const sword = {
    q: [S('Пронизващ скок', '⚔️', 6, 'хвърляш се напред и сечеш всички по пътя', (t) => { act(t, 'Sword_Dash', 0.55, { speed: 1.9, lock: null }); dash(t.yaw, Math.min(7, Math.max(4, t.d + 1)), 0.3, { dmg: base() * 1.6, hitO: { stun: 0.4 }, look: 'steel' }); streak(chest(t.yaw, 0).setY(P.pos.y + 1), t.yaw, 6, LOOK.steel[0]); }),
        S('Кръгов удар', '🌀', 6, 'завърташ меча около себе си', (t) => act(t, 'Sword_Regular_C', 0.6, { speed: 2.4, at: 0.35, lock: null, hit: () => { ringSlash(LOOK.steel[0], 3); hit(inR(P.pos, 3), base() * 1.4, { push: 7, stop: 0.07 }); SFX.play('throw'); } }))],
    w: [S('Блок', '🛡️', 8, 'спираш удара и отвръщаш', (t) => { act(t, 'Sword_Block', 1.2, { speed: 1, lock: t.e }); BLOCK = clock + 1.2; shockRing(P.pos, LOOK.steel[0], 1.6, 0.4); }),
        S('Разсичане', '🩸', 8, 'тежък удар, който кърви', (t) => act(t, 'Sword_Regular_B', 0.55, { speed: 1.1, at: 0.5, hit: () => { slashArc(LOOK.blood[0]); hit(inCone(P.pos, P.yaw, 2.9, 0.8), base() * 1.2, { burn: 4, burnC: LOOK.blood, stop: 0.08 }); } }))],
    e: [S('Вихър от остриета', '🌪️', 18, 'три големи завъртания напред', (t) => act(t, 'Sword_Regular_Combo', 0.55, { speed: 1.8, at: 0.45, hits: 3, hit: () => { const last = P.act && P.act.n >= 3; dash(P.yaw, 0.9, 0.12); ringSlash(LOOK.steel[0], 3.2); hit(inR(P.pos, 3.2), base() * 1.3, { push: last ? 8 : 1.5, stop: 0.06 }); } })),
        S('Небесен удар', '☄️', 18, 'скачаш високо и удряш отгоре', (t) => { act(t, 'NinjaJump_Start', 1.0, { speed: 1.2, lock: null }); leap(t.p, 9, () => { boom(P.pos, 'steel', 4); beamLine(P.pos.clone().add(V(0, 0.1, 0)), P.yaw, 0.1, LOOK.steel[0]); hit(inR(P.pos, 4), base() * 3.2, { stun: 1.2, push: 8, stop: 0.14, shake: 0.5 }); }); }, 9)],
  };
  const spear = {
    q: [S('Пронизване', '➶', 5, 'дълъг скок напред с копието', (t) => { act(t, 'Punch_Jab', 0.45, { speed: 1.5, at: 0.35, hit: () => { thrust(LOOK.steel[0], 4.6); hit(inLine(P.pos, P.yaw, 4.6, 0.7), base() * 1.6, { push: 4, stop: 0.07 }); } }); dash(t.yaw, Math.min(4, Math.max(0, t.d - 1.5)), 0.2); }),
        S('Метене', '〰️', 6, 'широк замах: отблъсква и забавя', (t) => act(t, 'Sword_Regular_C', 0.6, { speed: 2.2, at: 0.35, hit: () => { slashArc(LOOK.steel[0], 3.4); hit(inCone(P.pos, P.yaw, 3.4, 1.9), base() * 1.1, { push: 6, slow: 2, stop: 0.06 }); } }))],
    w: [S('Хвърли копие', '🎯', 9, 'копието лети и приковава сянката', (t) => act(t, 'OverhandThrow', 0.7, { speed: 1.5, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 30, look: 'javelin', home: t.e, turn: 5, dmg: base() * 2, hitO: { root: 2.2 }, life: 1.5, trail: false, onHit: (e, p) => boom(p, 'steel', 1.2, { quiet: true }) }); SFX.play('throw'); } })),
        S('Скок с копие', '🤸', 9, 'подпираш се и прелиташ напред', (t) => { act(t, 'NinjaJump_Start', 0.9, { speed: 1.4, lock: null }); leap(P.pos.clone().addScaledVector(fwdOf(t.yaw), Math.max(5, Math.min(8, t.d))), 8, () => { boom(P.pos, 'steel', 2.4); hit(inR(P.pos, 2.4), base() * 1.2, { stun: 0.6, stop: 0.06 }); }); })],
    e: [S('Буря от удари', '⚡', 16, 'седем бързи пробождания', (t) => act(t, 'Punch_Jab', 0.2, { speed: 2.6, at: 0.5, hits: 7, hit: () => { const last = P.act && P.act.n >= 7; thrust(LOOK.steel[0], 3.8); hit(inLine(P.pos, P.yaw, 3.8, 0.8), base() * 0.6, { push: last ? 8 : 1.5, stop: 0.02 }); } })),
        S('Драконов устрем', '🐉', 18, 'носиш се напред и влачиш сенките със себе си', (t) => { act(t, 'Shield_Dash', 0.6, { speed: 1.8, lock: null, end: () => { boom(P.pos, 'steel', 2.6); hit(inR(P.pos, 2.6), base() * 2, { up: 9, stun: 1, stop: 0.1 }); } }); dash(t.yaw, 10, 0.5, { carry: true, look: 'steel', r: 1.6 }); })],
  };
  const hammer = {
    q: [S('Трус', '🪨', 6, 'ударна вълна в линия напред', (t) => act(t, 'Sword_Attack', 0.75, { speed: 1.4, at: 0.55, hit: () => { const f = fwdOf(P.yaw); for (let i = 1; i <= 5; i++) later(i * 0.06, () => { const p = P.pos.clone().addScaledVector(f, i * 1.2); shockRing(p, LOOK.earth[0], 1.1, 0.4); burst(p.clone().add(V(0, 0.2, 0)), LOOK.earth, 4, { up: 3, speed: 1.5, life: 0.5, size: 1, g: 14 }); }); hit(inLine(P.pos, P.yaw, 6, 1), base() * 1.2, { stun: 0.8, stop: 0.08, shake: 0.3 }); } })),
        S('Удар с рамо', '🛡️', 6, 'зашеметява и отблъсква', (t) => { act(t, 'Shield_OneShot', 0.6, { speed: 1.3, at: 0.45, hit: () => { hit(inCone(P.pos, P.yaw, 2.4, 0.8), base() * 1, { stun: 1.6, push: 6, stop: 0.1 }); flash(chest(), 0xffe08a, 12); } }); dash(t.yaw, Math.min(2.5, Math.max(0, t.d - 1.2)), 0.2); })],
    w: [S('Каменна кожа', '🧱', 14, 'ударите те болят с 60% по-малко за 5 с', () => { buff('armor', 5, 'earth'); SFX.play('mine'); }),
        S('Придърпване', '🧲', 10, 'дърпа сенките до теб', (t) => act(t, 'Interact', 0.5, { speed: 1.6, at: 0.4, lock: null, hit: () => { shockRing(P.pos, LOOK.earth[0], 6, 0.5); hit(inR(P.pos, 7), base() * 0.4, { pull: P.pos, slow: 1.5, stop: 0.04 }); } }))],
    e: [S('Земетресение', '🌋', 20, 'три кръга, които разтърсват всичко', (t) => act(t, 'Sword_Attack', 0.9, { speed: 1.2, at: 0.55, lock: null, hit: () => { for (let i = 0; i < 3; i++) later(i * 0.22, () => { const r = 2 + i * 2; boom(P.pos, 'earth', r, { quiet: i > 0 }); hit((e) => { const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); return d < r + 0.5 && d > r - 2.4; }, base() * 1.2, { stun: 2, stop: 0.05, shake: 0.35 }); }); } })),
        S('Падаща планина', '⛰️', 20, 'скачаш до сянката и удряш с цялата си тежест', (t) => { act(t, 'NinjaJump_Start', 1.0, { speed: 1.2, lock: null }); leap(t.p, 9, () => { boom(P.pos, 'earth', 4); spikes(P.pos, 9, 2.6, 2); hit(inR(P.pos, 4), base() * 3, { stun: 1.5, push: 7, stop: 0.15, shake: 0.55 }); }); }, 8)],
  };
  const bow = {
    q: [S('Многострел', '🏹', 5, 'пет стрели наведнъж', (t) => act(t, 'Idle_Loop', 0.5, { at: 0.6, hit: () => { const a = chest(P.yaw, 0.6), d0 = dirTo(a, aimAt(t)); for (let i = -2; i <= 2; i++) { const d = d0.clone().applyAxisAngle(V(0, 1, 0), i * 0.17); missile({ from: a, dir: d, speed: 30, look: 'arrow', dmg: base() * 0.8, grav: 2, life: 1.2 }); } SFX.play('throw'); } })),
        S('Отровна стрела', '☠️', 6, 'отровата яде сянката 4 секунди', (t) => act(t, 'Idle_Loop', 0.55, { at: 0.6, hit: () => { const a = chest(P.yaw, 0.6); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 30, look: 'poison', home: t.e, dmg: base() * 0.8, hitO: { burn: 4, burnC: LOOK.poison, slow: 2 } }); SFX.play('throw'); } }))],
    w: [S('Отскок назад', '↩️', 7, 'скачаш назад и стреляш', (t) => { act(t, 'Roll', 0.5, { speed: 1.7, face: t.yaw }); dash(t.yaw + Math.PI, 5, 0.3, { inv: true, look: 'air', back: true }); later(0.36, () => { const a = chest(P.yaw, 0.6); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 32, look: 'arrow', home: t.e, dmg: base() * 1.4 }); SFX.play('throw'); }); }),
        S('Мрежа', '🕸️', 10, 'стрела с мрежа: всичко около нея спира', (t) => act(t, 'Idle_Loop', 0.55, { at: 0.6, hit: () => { const a = chest(P.yaw, 0.6); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 26, look: 'arrow', home: t.e, dmg: base() * 0.5, onEnd: (p) => { magicCircle(p, 0xd8ffb0, 3, 2.5); shockRing(p, 0xd8ffb0, 2.5, 0.4); hit(inR(p, 2.5), 0.01, { root: 2.5, quiet: true }); } }); SFX.play('throw'); } }))],
    e: [S('Дъжд от стрели', '🌧️', 16, 'стрелите падат от небето върху сянката', (t) => act(t, 'Idle_Loop', 0.6, { at: 0.5, hit: () => { const c = t.p.clone(); magicCircle(c, 0xffe08a, 7, 1.6); for (let i = 0; i < 14; i++) later(0.25 + i * 0.08, () => { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 3.4, p = V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); p.y = groundY(p.x, p.z); missile({ from: p.clone().add(V(-1, 12, -1)), dir: V(1, -12, 1), speed: 34, look: 'arrow', trail: false, onEnd: (q) => { burst(q.clone().add(V(0, 0.2, 0)), [0xffe9b0, 0xffffff], 3, { up: 1, life: 0.3 }); hit(inR(q, 1), base() * 0.7, { stop: 0.01, quiet: true }); } }); }); SFX.play('throw'); } }), 18),
        S('Пробиваща стрела', '➹', 16, 'опъваш докрай: стрелата минава през всички', (t) => act(t, 'Idle_Loop', 1.0, { at: 0.75, tick: (dt) => { if (rnd() < 0.6) burst(chest(P.yaw, 0.7), LOOK.light, 1, { up: 0.3, speed: 1, life: 0.3, add: true }); }, hit: () => { const a = chest(P.yaw, 0.6); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 55, look: 'arrow', pierce: true, r: 0.7, dmg: base() * 4, hitO: { push: 6 }, life: 1, tick: (s) => trail('light', s.m.position, 1.2) }); flash(a, 0xfff2b0, 18); shake(0.2); SFX.play('throw'); } }), 26)],
  };
  const staff = {
    q: [S('Светулков рояк', '✨', 6, 'пет светулки намират сенките сами', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.45, hit: () => { const foes = ADV.foes.filter((e) => !e.gone && !ADV.wrongDummy(e) && Math.hypot(e.x - P.pos.x, e.z - P.pos.z) < 16); for (let i = 0; i < 5; i++) { const a = chest(); missile({ from: a, dir: V(Math.sin(P.yaw + (i - 2) * 0.5), 0.6, Math.cos(P.yaw + (i - 2) * 0.5)), speed: 10, look: 'light', size: 0.6, home: foes[i % Math.max(1, foes.length)] || t.e, turn: 3, dmg: base() * 0.6, life: 2.6 }); } SFX.play('charge'); } })),
        S('Светъл лъч', '☀️', 6, 'лъч, който ослепява', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.45, hit: () => { beamLine(chest(P.yaw, 0.4), P.yaw, 12, LOOK.light[0], 0.3); hit(inLine(P.pos, P.yaw, 12, 0.8), base() * 1.3, { blind: 2.5, stop: 0.05 }); SFX.play('charge'); } }))],
    w: [S('Купол от светлина', '🔆', 14, 'щит, който поема 3 удара', () => shield(3, 6, 'light')),
        S('Изцеление', '💚', 16, 'връща две сърца', () => { heal(2); magicCircle(P.pos, 0x7ee06a, 2.6, 1.2); })],
    e: [S('Звездопад', '🌠', 18, 'шест лъча от небето около сянката', (t) => act(t, 'Spell_Simple_Shoot', 0.7, { speed: 0.8, at: 0.45, hit: () => { const c = t.p.clone(); for (let i = 0; i < 6; i++) later(0.15 * i, () => { const a = rnd() * 6.28, r = i ? 1 + rnd() * 2.4 : 0, p = V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); p.y = groundY(p.x, p.z); beam(p, 0xfff2b0, 12, 0.7, 0.7); later(0.12, () => { boom(p, 'light', 1.6, { quiet: true }); hit(inR(p, 1.8), base() * 1.5, { blind: 1.5, stop: 0.02 }); }); }); } }), 16),
        S('Портал', '🌀', 12, 'мигваш до мястото, което гледаш', (t) => { const a = P.pos.clone(), d = Math.max(3, Math.min(8, t.d)), f = fwdOf(t.yaw), b = a.clone().addScaledVector(f, d); b.y = groundAt(b.x, b.z, a.y + 3); magicCircle(a, 0x7b7dff, 2, 0.6); burst(a.clone().add(V(0, 1, 0)), [0x7b7dff, 0xffffff], 14, { up: 1, speed: 3, life: 0.5, add: true }); P.pos.copy(b); P.yaw = t.yaw; P.invT = clock + 0.3; magicCircle(b, 0x7b7dff, 2, 0.6); burst(b.clone().add(V(0, 1, 0)), [0x7b7dff, 0xffffff], 14, { up: 1, speed: 3, life: 0.5, add: true }); SFX.play('discover'); })],
  };
  const fire = {
    q: [S('Огнена топка', '☄️', 5, 'избухва и подпалва', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.95, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 16, look: 'fire', size: 1.5, home: t.e, turn: 3, onEnd: (p) => { boom(p, 'fire', 2.6); hit(inR(p, 2.6), base() * 2, { burn: 3, push: 5, stop: 0.08 }); } }); SFX.play('charge'); } })),
        S('Огнен дъх', '🐲', 6, 'пламък от ръцете ти', (t) => act(t, 'Spell_Simple_Shoot', 1.0, { speed: 0.5, at: 0.95, tick: (dt, a) => { const f = fwdOf(P.yaw); for (let i = 0; i < 3; i++) burst(chest(P.yaw, 0.6), LOOK.fire, 1, { vel: f.clone().multiplyScalar(9).add(V((rnd() - 0.5) * 3, (rnd() - 0.3) * 2, (rnd() - 0.5) * 3)), life: 0.55, add: true, size: 1.2, g: -1 }); a.k = (a.k || 0) - dt; if (a.k <= 0) { a.k = 0.25; hit(inCone(P.pos, P.yaw, 6, 0.45), base() * 0.45, { burn: 2, stop: 0.01, quiet: true }); SFX.play('fire'); } } }))],
    w: [S('Огнен скок', '🔥', 7, 'изстрелваш се напред и оставяш огън', (t) => { const y = t.yaw; dash(y, 6, 0.3, { look: 'fire', dmg: base() * 0.8, hitO: { burn: 2 } }); for (let i = 0; i < 5; i++) later(i * 0.06, () => zone(P.pos, 0.9, 3, { every: 0.4, look: 'fire', fn: (p) => hit(inR(p, 0.9), base() * 0.25, { burn: 1.5, dot: true, quiet: true }) })); SFX.play('fire'); }),
        S('Огнен пръстен', '⭕', 10, 'кръг от огън около теб за 4 с', () => { zone(P.pos, 3.2, 4, { every: 0.3, look: 'ring', follow: true, fn: (p) => hit(inR(p, 3.2), base() * 0.3, { burn: 2, quiet: true }) }); magicCircle(P.pos, LOOK.fire[0], 3.4, 1); SFX.play('fire'); })],
    e: [S('Метеор', '🌋', 18, 'камък от небето избухва в огън', (t) => act(t, 'Spell_Simple_Shoot', 0.7, { speed: 0.8, at: 0.4, hit: () => { const c = t.p.clone(); magicCircle(c, LOOK.fire[0], 9, 1.4); missile({ from: c.clone().add(V(-5, 18, -5)), dir: V(5, -18, 5), speed: 22, look: 'fire', size: 2.4, noGround: false, mesh: (() => { const g = lookMesh('fire', 2.4), r = new THREE.Mesh(GEO.boulder, toon(0x6a4a3a)); g.add(r); g.userData.spin = 4; return g; })(), onEnd: (p) => { boom(p, 'fire', 4.5); spikes(p, 6, 2, 1.6); hit(inR(p, 4.5), base() * 4, { stun: 1, burn: 3, push: 9, stop: 0.18, shake: 0.6 }); zone(p, 2.5, 3, { every: 0.4, look: 'fire', fn: (q) => hit(inR(q, 2.5), base() * 0.3, { burn: 1.5, quiet: true }) }); } }); } }), 16),
        S('Феникс', '🐦‍🔥', 20, 'огнени крила: лекува те и изгаря всички наоколо', () => { heal(1); buff('haste', 3); boom(P.pos, 'fire', 4.2); pillar(P.pos, 0xff7a3c, 7, 1.4, 1); for (const s of [-1, 1]) { const w = glowS(0xff9a3a, 2.6); w.scale.set(3.2, 1.4, 1); w.material.userData.temp = true; addFx(w, 0.9, (o, u) => { o.position.copy(P.pos).add(V(s * (0.9 + u), 1.6 + u * 0.6, 0)); o.material.opacity = 1 - u; }); } hit(inR(P.pos, 4.2), base() * 2.2, { burn: 3, push: 9, stop: 0.1 }); })],
  };
  const water = {
    q: [S('Воден камшик', '〽️', 6, 'дърпа сенките към теб', (t) => act(t, 'Spell_Simple_Shoot', 0.55, { speed: 1, at: 0.45, hit: () => { whip(P.yaw, 7, LOOK.water[0]); hit(inLine(P.pos, P.yaw, 7, 0.9), base() * 1.2, { pull: P.pos.clone().addScaledVector(fwdOf(P.yaw), 1.6), slow: 2.5, stop: 0.06 }); SFX.play('splash'); } })),
        S('Ледени остриета', '❄️', 6, 'три ледени висулки замразяват', (t) => act(t, 'Spell_Simple_Shoot', 0.55, { speed: 1, at: 0.45, hit: () => { const a = chest(), d0 = dirTo(a, aimAt(t)); for (let i = -1; i <= 1; i++) missile({ from: a, dir: d0.clone().applyAxisAngle(V(0, 1, 0), i * 0.2), speed: 24, look: 'ice', dmg: base() * 0.9, hitO: { freeze: 1.3 } }); SFX.play('charge'); } }))],
    w: [S('Мехур', '🫧', 14, 'воден мехур поема 3 удара', () => shield(3, 6, 'water')),
        S('Вълна под краката', '🌊', 7, 'плъзгаш се по вълна и разблъскваш', (t) => { dash(t.yaw, 8, 0.45, { look: 'water', dmg: base() * 0.7, hitO: { push: 7, slow: 2 }, r: 1.5 }); wake(P.pos, 2, 0.6, 0.8); SFX.play('splash'); })],
    e: [S('Приливна вълна', '🌊', 18, 'огромна вълна помита всичко напред', (t) => act(t, 'Spell_Simple_Shoot', 0.7, { speed: 0.8, at: 0.45, hit: () => { const y = P.yaw, from = P.pos.clone().add(V(0, 0, 0)).addScaledVector(fwdOf(y), 0.5); from.y = groundY(from.x, from.z) - 0.2; const g = new THREE.Group(), body = new THREE.Mesh(GEO.wave, new THREE.MeshBasicMaterial({ color: 0x4cc9ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })), crest = new THREE.Mesh(GEO.crest, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); body.rotation.y = crest.rotation.y = Math.PI; g.add(body, crest); missile({ from, dir: fwdOf(y), speed: 10, mesh: g, face: true, look: 'water', pierce: true, r: 2.2, noGround: true, life: 1.4, dmg: base() * 1.6, hitO: { push: 10, slow: 3 }, tick: (s) => { s.m.position.y = groundY(s.m.position.x, s.m.position.z) - 0.2; if (rnd() < 0.7) burst(s.m.position.clone().add(V((rnd() - 0.5) * 3, 1.4, 0)), LOOK.water, 1, { up: 2, life: 0.5, add: true }); } }); SFX.play('plunge'); shake(0.3); } })),
        S('Лечебен дъжд', '🌧️', 22, 'дъжд, който те лекува и спъва сенките', () => { zone(P.pos, 4, 6, { every: 0.5, look: 'rain', fn: (p) => { if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 4 && (ZONES.healT = (ZONES.healT || 0) + 1) % 4 === 0) heal(1); hit(inR(p, 4), 0.01, { slow: 1, slowK: 0.35, quiet: true }); } }); magicCircle(P.pos, 0x7fdcff, 8, 6); SFX.play('splash'); })],
  };
  const earth = {
    q: [S('Каменни шипове', '🗻', 6, 'шипове изскачат в линия', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const y = P.yaw, f = fwdOf(y), seen = new Set(); for (let i = 1; i <= 6; i++) later(i * 0.07, () => { const p = P.pos.clone().addScaledVector(f, i * 1.3); p.y = groundY(p.x, p.z); spikes(p, 4, 0.6, 1.4); burst(p.clone().add(V(0, 0.3, 0)), LOOK.earth, 4, { up: 3, life: 0.5, size: 1, g: 14 }); hit(inR(p, 1.1), base() * 1.3, { stun: 1, up: 6, seen, stop: 0.02 }); }); shake(0.2); SFX.play('mine'); } })),
        S('Скален удар', '🪨', 6, 'хвърляш голям камък', (t) => act(t, 'OverhandThrow', 0.7, { speed: 1.4, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)).add(V(0, 0.12, 0)), speed: 18, look: 'earth', size: 1.8, grav: 5, dmg: base() * 1.8, hitO: { push: 10, stun: 0.8 }, onEnd: (p) => boom(p, 'earth', 1.8) }); SFX.play('throw'); } }))],
    w: [S('Каменна броня', '🧱', 15, 'ударите те болят с 60% по-малко за 6 с', () => { buff('armor', 6, 'earth'); spikes(P.pos, 6, 1.2, 0.8); SFX.play('mine'); }),
        S('Каменна стена', '🧱', 12, 'стена пред теб за 6 секунди', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.4, hit: () => wall(P.yaw, 2.6) }))],
    e: [S('Земетресение', '🌋', 18, 'три вълни от трус', () => { for (let i = 0; i < 3; i++) later(i * 0.3, () => { const r = 2 + i * 2; boom(P.pos, 'earth', r, { quiet: i > 0 }); hit((e) => { const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); return d < r + 0.5 && d > r - 2.4; }, base() * 1.4, { stun: 2, up: 5, stop: 0.05, shake: 0.4 }); }); }),
        S('Лавина', '⛰️', 18, 'камъни падат от небето', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const c = t.p.clone(); magicCircle(c, LOOK.earth[0], 8, 2); for (let i = 0; i < 8; i++) later(0.2 + i * 0.18, () => { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 3.5, p = V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); p.y = groundY(p.x, p.z); missile({ from: p.clone().add(V(-2, 14, -2)), dir: V(2, -14, 2), speed: 24, look: 'earth', size: 2, onEnd: (q) => { boom(q, 'earth', 1.8, { quiet: true }); hit(inR(q, 1.8), base() * 1.2, { stun: 0.8, stop: 0.02, shake: 0.2 }); } }); }); } }), 16)],
  };
  const air = {
    q: [S('Вихрушка', '🌪️', 7, 'вихър тръгва напред и вдига сенките', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.45, hit: () => { const y = P.yaw, p0 = P.pos.clone().addScaledVector(fwdOf(y), 1.5), cur = p0.clone(); tornado(p0, 0xe8f6ff, 3.6, 2.4, () => cur.clone().setY(groundY(cur.x, cur.z))); zone(p0, 2.2, 2.4, { every: 0.25, look: 'none', move: (z, dt) => { cur.addScaledVector(fwdOf(y), 4.5 * dt); z.p.copy(cur); }, fn: (p) => hit(inR(p, 2.2), base() * 0.35, { pull: p, up: 4, quiet: true }) }); SFX.play('wind'); } })),
        S('Въздушни остриета', '🍃', 5, 'три остриета от вятър', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.45, hit: () => { const a = chest(), d0 = dirTo(a, aimAt(t)); for (let i = -1; i <= 1; i++) missile({ from: a, dir: d0.clone().applyAxisAngle(V(0, 1, 0), i * 0.18), speed: 26, look: 'air', pierce: true, r: 0.6, dmg: base() * 0.9, hitO: { push: 4 } }); SFX.play('wind'); } }))],
    w: [S('Порив', '💨', 5, 'вятърът те носи далеч напред', (t) => { dash(moveInput().lengthSq() > 0.01 || P.joy ? P.yaw : t.yaw, 9, 0.3, { inv: true, look: 'air' }); tornado(P.pos, 0xe8f6ff, 1.6, 0.5); }),
        S('Издигане', '🪶', 8, 'вятърът те вдига високо и те спуска бавно', () => { P.vel.y = 13; P.air = true; P.flyT = clock + 0.4; P.floatT = clock + 3.5; tornado(P.pos, 0xe8f6ff, 2.6, 0.8); burst(P.pos.clone().add(V(0, 0.5, 0)), LOOK.air, 16, { up: 4, speed: 3, life: 0.7, add: true }); SFX.play('wind'); })],
    e: [S('Буря', '⛈️', 18, 'мълнии удрят сенките наоколо', () => { const foes = ADV.foes.filter((e) => !e.gone && !ADV.wrongDummy(e) && Math.hypot(e.x - P.pos.x, e.z - P.pos.z) < 11); magicCircle(P.pos, 0xffe53b, 3, 2.2); for (let i = 0; i < 7; i++) later(0.1 + i * 0.28, () => { const e = foes.filter((q) => !q.gone)[i % Math.max(1, foes.length)]; const p = e && !e.gone ? V(e.x, e.y, e.z) : P.pos.clone().add(V((rnd() - 0.5) * 12, 0, (rnd() - 0.5) * 12)); p.y = groundY(p.x, p.z); bolt(p.clone().add(V((rnd() - 0.5) * 3, 13, (rnd() - 0.5) * 3)), p, 0xbfdcff, 0.3, 0.25); flash(p, 0xbfdcff, 18); SFX.play('thunder', p); hit(inR(p, 1.6), base() * 1.6, { stun: 0.8, stop: 0.04 }); }); }),
        S('Ураган', '🌀', 16, 'вятърът разхвърля всичко около теб', () => { tornado(P.pos, 0xe8f6ff, 5, 1.2); boom(P.pos, 'air', 7); hit(inR(P.pos, 7), base() * 1.6, { push: 14, up: 7, stop: 0.1, shake: 0.45 }); })],
  };
  const KITS = { fist, sword, spear, hammer, bow, staff, fire, water, earth, air };
  const KNAME = { fist: 'Юмруци', sword: 'Меч', spear: 'Копие', hammer: 'Чук', bow: 'Лък', staff: 'Жезъл', fire: 'Огън', water: 'Вода', earth: 'Земя', air: 'Въздух' };
  function slashArc(col, r = 2.6) { const m = new THREE.Mesh(tmpGeo(new THREE.RingGeometry(0.9, r, 26, 1, -1.2, 2.4)), addMat(col)); m.rotation.x = -Math.PI / 2; const h = new THREE.Group(); h.add(m); h.position.copy(P.pos).add(V(0, 1.0, 0)).addScaledVector(fwdOf(P.yaw), 0.25); h.rotation.y = P.yaw - Math.PI / 2; addFx(h, 0.3, (o, u) => { m.material.opacity = 0.85 * (1 - u); m.rotation.z = -0.8 + u * 1.6; o.scale.setScalar(0.8 + u * 0.4); }); }

  // ==== v24: daggers and nine more schools: life, lightning, ice, light, shadow, space, time, summoning, beasts ====
  const hk = (k) => (test, m, o = {}) => hit(test, base(k) * m, { src: k, ...o });   // a hit that keeps its kit even if she switches before it lands
  const hD = hk('dagger'), hLf = hk('life'), hL = hk('lightning'), hI = hk('ice'), hLt = hk('light'), hSh = hk('shadow'), hSp = hk('space'), hT = hk('time'), hSu = hk('summon'), hB = hk('beast');
  const foesNear = (p, r, skip) => ADV.foes.filter((e) => !e.gone && !ADV.wrongDummy(e) && !(skip && skip.has(e)) && Math.hypot(e.x - p.x, e.z - p.z) < r);
  const closest = (p, r, skip) => { let b = null, bd = r; for (const e of foesNear(p, r, skip)) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd) { bd = d; b = e; } } return b; };
  function affect(test, o) { let n = 0; for (const e of ADV.foes) if (!e.gone && !e.dummy && test(e)) { status(e, o, P.pos); n++; } return n; }   // a spell that only changes how they move: no blow, no push
  const ground = (p) => { p.y = groundY(p.x, p.z); return p; };
  const ahead = (d, yaw = P.yaw) => ground(P.pos.clone().addScaledVector(fwdOf(yaw), d));
  const calmS = (s) => { s.calm = true; return s; };
  const closeIn = (t, look = 'knife') => { if (t.e && !t.e.gone && t.d > 2.3 && t.d < 9) dash(t.yaw, Math.min(6, t.d - 1.5), 0.15, { look }); };   // a short blade first needs to be close   // a gentle spell: the animals around do not run from it
  function blinkTo(b, col = 0x8f7bff) {   // she is somewhere else at once; never onto deep water, never out of the saddle
    if (P.ride) { toast('Не и на седлото', 'слез първо'); SFX.play('no'); return false; }
    const y = groundAt(b.x, b.z, P.pos.y + 3); if (y < WATER - 0.05) { SFX.play('no'); return false; }
    for (const q of [P.pos.clone(), V(b.x, y, b.z)]) { magicCircle(q, col, 1.8, 0.6); burst(q.clone().add(V(0, 1, 0)), [col, 0xffffff], 12, { up: 1, speed: 3, life: 0.5, add: true }); }
    P.pos.set(b.x, y, b.z); P.vel.set(0, 0, 0); P.invT = Math.max(P.invT, clock + 0.35); SFX.play('warp'); return true;
  }

  const kDagger = {
    q: [S('Удар в гръб', '🗡️', 7, 'появяваш се зад сянката и удряш тройно', (t) => {
          const e = t.e; if (e && t.d < 9) { const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z) || 1, k = (0.8 + 0.45 * e.sc) / d; blinkTo(V(e.x + (e.x - P.pos.x) * k, 0, e.z + (e.z - P.pos.z) * k), 0x9a5cff); } else dash(t.yaw, 4, 0.18, { look: 'dusk' });
          const f = e ? faceTo(e.x, e.z) : t.yaw; P.yaw = f;
          act({ ...t, yaw: f }, 'Punch_Cross', 0.34, { speed: 2.4, at: 0.42, hit: () => { slashArc(LOOK.blood[0], 2.2); hD(inCone(P.pos, P.yaw, 2.4, 0.7), 3, { stun: 0.6, burn: 2, burnC: LOOK.blood, stop: 0.12, shake: 0.25 }); SFX.play('throw'); } }); }, 9),
        S('Отровни остриета', '☠️', 6, 'два бързи разреза: отровата яде сянката 5 с', (t) => closeIn(t) || act(t, 'Punch_Jab', 0.24, { speed: 2.6, at: 0.5, hits: 2, hit: () => { slashArc(LOOK.poison[0], 2.2); hD(inCone(P.pos, P.yaw, 2.4, 0.8), 0.8, { burn: 5, burnC: LOOK.poison, slow: 2, stop: 0.04 }); } }))],
    w: [S('Отскок', '💨', 4, 'претъркаляш се настрани, нищо не те докосва', (t) => { const y = moveInput().lengthSq() > 0.01 || P.joy ? P.yaw : t.yaw + Math.PI / 2; act(t, 'Roll', 0.45, { speed: 1.8, lock: null, face: y }); dash(y, 5, 0.32, { inv: true, look: 'knife' }); buff('haste', 1.5); }),
        S('Стъпка в сянката', '🌑', 7, 'минаваш през сенките като дим и ги режеш', (t) => { dash(t.yaw, 7, 0.22, { inv: true, look: 'dusk', dmg: base('dagger') * 1.1, hitO: { slow: 1.5, src: 'dagger' }, r: 1.4 }); shadePool(P.pos, 1.2, 0.8); streak(chest(t.yaw, 0).setY(P.pos.y + 1), t.yaw, 7, 0x9a5cff); SFX.play('shadow'); })],
    e: [S('Вихрушка от остриета', '🌪️', 14, 'осем светкавични удара, последният помита всички', (t) => closeIn(t) || act(t, 'Punch_Jab', 0.17, { speed: 3.2, at: 0.5, hits: 8, hit: () => { const last = P.act && P.act.n >= 8; slashArc(LOOK.steel[0], 2.3); if (last) ringSlash(LOOK.steel[0], 2.8); hD(last ? inR(P.pos, 2.8) : inCone(P.pos, P.yaw, 2.4, 0.9), last ? 1.4 : 0.5, { push: last ? 7 : 0.8, stop: 0.02 }); } })),
        S('Ветрило от ножове', '🔪', 12, 'седем ножа във ветрило; всеки кара сянката да кърви', (t) => act(t, 'OverhandThrow', 0.5, { speed: 2.2, at: 0.4, hit: () => { const a = chest(), d0 = dirTo(a, aimAt(t)); d0.y = clamp(d0.y, -0.2, 0.2); for (let i = -3; i <= 3; i++) missile({ from: a, dir: d0.clone().applyAxisAngle(V(0, 1, 0), i * 0.17), speed: 30, look: 'knife', dmg: base('dagger'), hitO: { burn: 2, burnC: LOOK.blood }, life: 0.8, src: 'dagger', trail: false }); SFX.play('throw'); } }), 12)],
  };

  const kLife = {
    q: [S('Бодли', '🌵', 5, 'трънлива лоза пълзи напред, боде и спъва', (t) => act(t, 'Spell_Simple_Shoot', 0.55, { speed: 1, at: 0.4, hit: () => { const f = fwdOf(P.yaw), o = P.pos.clone(), seen = new Set(); for (let i = 1; i <= 6; i++) later(i * 0.06, () => { const p = ground(o.clone().addScaledVector(f, i * 1.2)); pillar(p, 0x6cc04a, 1.3, 0.22, 0.45); burst(p.clone().add(V(0, 0.3, 0)), LOOK.leaf, 4, { up: 2.4, speed: 1.4, life: 0.5, size: 0.8 }); hLf(inR(p, 1.1), 1.1, { root: 1.6, seen, stop: 0.02 }); }); SFX.play('vine'); } })),
        S('Целебен допир', '💚', 10, 'връща две сърца', (t) => act(t, 'Spell_Simple_Enter', 0.55, { speed: 1, at: 0.6, lock: null, hit: () => { heal(2); magicCircle(P.pos, 0x7ee06a, 2.6, 1.2); pillar(P.pos, 0x9ef07a, 3, 0.5, 0.8); } }))],
    w: [S('Кръг на живота', '🌿', 14, 'кръг, в който се лекуваш, а сенките затъват (6 с)', () => { const p = P.pos.clone(); let n = 0; magicCircle(p, 0x7ee06a, 7, 6); zone(p, 3.5, 6, { every: 0.5, look: 'bloom', fn: (q) => { if (++n % 6 === 0 && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 3.5) heal(1); affect(inR(q, 3.5), { slow: 0.7, slowK: 0.35 }); } }); SFX.play('growth'); }),
        S('Пречистване', '✨', 10, 'вълна от чиста светлина: лекува те и изгаря сенките', () => { P.invT = Math.max(P.invT, clock + 1.5); heal(1); dome(P.pos, 0xd8ffb0, 3.6, 0.8); hLf(inR(P.pos, 3.8), 1.4, { push: 6, stop: 0.06 }); SFX.play('light'); })],
    e: [S('Второ дихание', '🕊️', 20, 'ако паднеш в следващите 12 с, ставаш с 3 сърца', () => { buff('ward', 12, 'leaf'); pillar(P.pos, 0x9ef07a, 5, 0.7, 1); SFX.play('learn'); }),
        S('Трънлив плет', '🌹', 16, 'пръстен от тръни: удря и приковава всичко около теб', () => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = ground(P.pos.clone().add(V(Math.cos(a) * 3, 0, Math.sin(a) * 3))); later(i * 0.02, () => { pillar(p, 0x6cc04a, 1.8, 0.25, 0.7); burst(p.clone().add(V(0, 0.4, 0)), [0x6cc04a, 0xff7aa8], 4, { up: 2.5, life: 0.6, size: 0.9 }); }); } shockRing(P.pos, 0x7ee06a, 4.5, 0.6); hLf(inR(P.pos, 4.2), 2.4, { root: 2.8, stop: 0.1, shake: 0.3 }); zone(P.pos, 3.6, 3, { every: 0.5, look: 'bloom', fn: (q) => hLf(inR(q, 3.6), 0.25, { dot: true, quiet: true }) }); SFX.play('vine'); })],
  };

  function chain(from, e0, m, n) {   // a bolt jumps from shadow to shadow, a little weaker each time
    const seen = new Set(); let cur = e0, a = from;
    for (let i = 0; i < n && cur; i++) { const b = ADV.foeAim(cur), c = cur; bolt(a, b, 0xffe53b, 0.32, 0.12, { fork: 1 }); hL((q) => q === c, m, { stun: 0.35, seen, quiet: i > 0, stop: 0.04 }); a = b; m *= 0.8; cur = closest(b, 6, seen); }
  }
  const kVolt = {
    q: [S('Верижна мълния', '⚡', 5, 'скача от сянка на сянка', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.45, hit: () => { const a = chest(P.yaw, 0.6); if (t.e && !t.e.gone) chain(a, t.e, 1.4, 4); else { bolt(a, t.p.clone().setY(t.p.y + 0.2), 0xffe53b, 0.3, 0.12); hL(inR(t.p, 1.3), 1.2, { stun: 0.4 }); } flash(a, 0xffe53b, 14); SFX.play('thunder'); } })),
        S('Гръм', '🌩️', 7, 'мълния от небето точно в целта', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.45, hit: () => { const p = t.e && !t.e.gone ? V(t.e.x, 0, t.e.z) : t.p.clone(); skyBolt(p, 0xffe53b, 1.1); later(0.1, () => hL(inR(p, 2.2), 2.2, { stun: 1, stop: 0.1, shake: 0.3 })); } }), 16)],
    w: [S('Статично поле', '🔋', 12, 'около теб пукат искри 6 с и жилят най-близката сянка', () => { zone(P.pos, 4.5, 6, { every: 0.55, look: 'volt', follow: true, fn: (p) => { const e = closest(p, 4.8); if (!e) return; bolt(chest(P.yaw, 0), ADV.foeAim(e), 0xffe53b, 0.22, 0.09, { fork: 0 }); hL((q) => q === e, 0.6, { stun: 0.3, quiet: true }); SFX.play('zip'); } }); magicCircle(P.pos, 0xffe53b, 4, 1); SFX.play('thunder'); }),
        S('Светкавичен скок', '💫', 7, 'ставаш мълния и прелиташ напред през сенките', (t) => { const a = chest(); dash(t.yaw, 8, 0.18, { inv: true, look: 'volt', dmg: base('lightning') * 1.2, hitO: { stun: 0.5, src: 'lightning' }, r: 1.4 }); later(0.19, () => bolt(a, chest(), 0xffe53b, 0.3, 0.14, { fork: 0 })); SFX.play('zip'); })],
    e: [S('Кълбо мълния', '🟡', 16, 'бавно кълбо, което жили всичко по пътя и избухва', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.45, hit: () => { const a = chest(); let z = 0; missile({ from: a, dir: dirTo(a, aimAt(t)).setY(0).normalize(), speed: 6, look: 'volt', size: 2.4, pierce: true, r: 0.8, life: 2.6, noGround: true, src: 'lightning', tick: (s, dt) => { s.m.position.y = groundY(s.m.position.x, s.m.position.z) + 1.1; if ((z -= dt) <= 0) { z = 0.3; const e = closest(s.m.position, 4); if (e) { bolt(s.m.position.clone(), ADV.foeAim(e), 0xffe53b, 0.2, 0.1, { fork: 0 }); hL((q) => q === e, 0.55, { stun: 0.25, quiet: true }); } } }, onEnd: (p) => { boom(p, 'volt', 3); hL(inR(p, 3), 1.8, { stun: 1, push: 6, stop: 0.1, shake: 0.35 }); } }); SFX.play('charge'); } })),
        S('Гръмоотвод', '🗼', 18, 'забиваш прът в целта: пет мълнии удрят около него', (t) => act(t, 'OverhandThrow', 0.6, { speed: 1.6, at: 0.4, hit: () => { const c = ground(t.p.clone()), rod = new THREE.Mesh(GEO.rod, new THREE.MeshBasicMaterial({ color: 0xd8c27a })); rod.material.userData.temp = true; rod.position.copy(c); addFx(rod, 2.4, (o, u) => { o.scale.y = Math.max(0.01, u < 0.1 ? u / 0.1 : u > 0.9 ? (1 - u) / 0.1 : 1); }); for (let i = 0; i < 5; i++) { const p = i ? ground(c.clone().add(V((rnd() - 0.5) * 4, 0, (rnd() - 0.5) * 4))) : c; skyBolt(p, 0xffe53b, 1, 0.3 + i * 0.35); later(0.4 + i * 0.35, () => hL(inR(p, 2.2), 1.4, { stun: 0.6, stop: 0.04 })); } SFX.play('throw'); } }), 16)],
  };

  const ICEM = new THREE.MeshToonMaterial({ color: 0xbff2ff, emissive: 0x4aa8d8, emissiveIntensity: 0.35, gradientMap: grad, transparent: true, opacity: 0.85 });
  function iceWall(yaw, at) {   // three blocks of ice across her front; they stand with the stone walls and melt the same way
    const f = fwdOf(yaw), side = V(f.z, 0, -f.x), c = P.pos.clone().addScaledVector(f, at);
    for (let i = -1; i <= 1; i++) {
      const x = c.x + side.x * i * 1.15, z = c.z + side.z * i * 1.15, y = groundY(x, z) - 0.05;
      const m = new THREE.Mesh(GEO.iceBlock, ICEM); m.castShadow = true; m.position.set(x, y, z); m.rotation.set(0, yaw + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.12); m.scale.y = 0.01; scene.add(m);
      WALLS.push({ m, x, z, until: clock + 6, t: 0 }); burst(V(x, y + 0.4, z), LOOK.ice, 6, { up: 3, speed: 2, life: 0.6, size: 0.9 });
    }
    affect(inLine(P.pos, yaw, at + 1.2, 1.8), { freeze: 1.2 }); SFX.play('ice');
  }
  const kIce = {
    q: [S('Ледено копие', '🧊', 5, 'остра висулка, която замразява', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 30, look: 'ice', size: 2, home: t.e, turn: 5, dmg: base('ice') * 1.6, hitO: { freeze: 1.6 }, src: 'ice', onEnd: (p) => burst(p, LOOK.ice, 8, { up: 2, life: 0.5 }) }); SFX.play('ice'); } })),
        S('Ледени късове', '❄️', 6, 'ветрило от лед, което забавя', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.45, hit: () => { const a = chest(), d0 = dirTo(a, aimAt(t)); for (let i = -3; i <= 3; i++) missile({ from: a, dir: d0.clone().applyAxisAngle(V(0, 1, 0), i * 0.14), speed: 24, look: 'ice', size: 0.9, dmg: base('ice') * 0.6, hitO: { slow: 2.5, slowK: 0.4 }, life: 0.9, src: 'ice' }); SFX.play('ice'); } }))],
    w: [S('Ледена стена', '🧱', 12, 'ледени блокове пред теб за 6 с', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.4, hit: () => iceWall(P.yaw, 2.6) })),
        S('Ледена броня', '🛡️', 14, 'лед поема 3 удара и замразява онзи, който те удари', () => { shield(3, 8, 'ice'); SH.frost = true; crystals(P.pos, 5, 1.1, 0.9); SFX.play('ice'); })],
    e: [S('Дълбок студ', '🥶', 18, 'всичко около теб замръзва', () => { crystals(P.pos, 9, 3, 2.4); for (const e of foesNear(P.pos, 6)) crystals(V(e.x, 0, e.z), 4, 0.6, 2); shockRing(P.pos, 0x8ff5ea, 6, 0.7); hI(inR(P.pos, 6), 1.8, { freeze: 2.8, stop: 0.12, shake: 0.35 }); SFX.play('ice'); }),
        S('Виелица', '🌨️', 18, 'снежна буря над сенките за 6 с', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const c = t.p.clone(); let n = 0; magicCircle(c, 0x8ff5ea, 9, 6); zone(c, 4.5, 6, { every: 0.5, look: 'snow', fn: (p) => hI(inR(p, 4.5), 0.3, { slow: 1, slowK: 0.3, freeze: ++n % 4 === 0 ? 0.8 : 0, dot: true, quiet: true }) }); SFX.play('wind'); } }), 16)],
  };

  const kLight = {
    q: [S('Ослепяващ блясък', '🌟', 6, 'ослепява всички пред теб', () => { const a = chest(P.yaw, 0.6); rays(a, 0xfff2b0, 7, 0.25); flash(a, 0xfff2b0, 30); hLt(inCone(P.pos, P.yaw, 7, 0.8), 0.9, { blind: 3.5, stop: 0.05 }); SFX.play('light'); }),
        S('Слънчев лъч', '☀️', 7, 'задържаш лъч, който гори всичко по линията', (t) => act(t, 'Spell_Simple_Shoot', 1.2, { speed: 0.42, at: 0.95, tick: (dt, a) => { a.k = (a.k || 0) - dt; if (a.k <= 0) { a.k = 0.2; beamLine(chest(P.yaw, 0.4), P.yaw, 11, 0xfff2b0, 0.28); hLt(inLine(P.pos, P.yaw, 11, 0.7), 0.42, { blind: 1, quiet: true }); } } }))],
    w: [S('Свещен щит', '🛡️', 14, 'светъл щит поема 4 удара', () => { shield(4, 7, 'holy'); glint(P.pos.clone().add(V(0, 1.2, 0)), 0xffffff, 2.4, 0.5); }),
        S('Ореол', '😇', 12, 'светлината отблъсква сенките и те лекува', () => { heal(1); glint(P.pos.clone().add(V(0, 2.1, 0)), 0xfff2b0, 2, 0.7); shockRing(P.pos, 0xfff2b0, 4.5, 0.5); hLt(inR(P.pos, 4), 0.8, { push: 10, blind: 2, stop: 0.06 }); SFX.play('light'); })],
    e: [S('Слънчево изригване', '🔆', 18, 'стълб от светлина изгаря сянката', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const p = ground(t.e && !t.e.gone ? V(t.e.x, 0, t.e.z) : t.p.clone()); beam(p, 0xfff2b0, 14, 2, 1.2); later(0.25, () => { rays(p.clone().setY(p.y + 1), 0xffffff, 8, 0.25); flash(p, 0xfff2b0, 36); hLt(inR(p, 3.2), 3.4, { blind: 3, stop: 0.14, shake: 0.4 }); SFX.play('light', p); }); } }), 16),
        S('Въртящи се лъчи', '🌞', 16, 'четири лъча се въртят около теб 3 с', () => { let a0 = P.yaw; zone(P.pos, 7, 3, { every: 0.2, look: 'none', follow: true, fn: () => { a0 += 0.5; for (let i = 0; i < 4; i++) { const y = a0 + i * Math.PI / 2; beamLine(chest(y, 0.3), y, 7, 0xfff2b0, 0.22); hLt(inLine(P.pos, y, 7, 0.6), 0.6, { blind: 1, quiet: true }); } } }); SFX.play('light'); })],
  };

  const kShadow = {
    q: [S('Сенчест болт', '🌑', 5, 'тъмна стрела, която забавя', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 20, look: 'dusk', size: 1.3, home: t.e, turn: 4, dmg: base('shadow') * 1.7, hitO: { slow: 2.5, slowK: 0.35 }, src: 'shadow', onEnd: (p) => boom(p, 'dusk', 1.4, { quiet: true }) }); SFX.play('shadow'); } })),
        S('Страх', '😱', 9, 'сенките наоколо бягат от теб 4 с', () => { shadePool(P.pos, 4, 1); shockRing(P.pos, 0xa070ff, 6.5, 0.6); affect(inR(P.pos, 6.5), { fear: 4 }); hSh(inR(P.pos, 6.5), 0.3, { quiet: true }); SFX.play('shadow'); })],
    w: [S('Невидимост', '👻', 14, 'изчезваш за 6 с: сенките те губят, а първият ти удар е двоен и половина', () => { buff('veil', 6); shadePool(P.pos, 1.6, 0.9); burst(P.pos.clone().add(V(0, 1, 0)), LOOK.dusk, 16, { up: 1, speed: 2, life: 0.8, add: true }); SFX.play('shadow'); toast('👻 Невидима си', 'сенките те губят от поглед'); }),
        S('Пипала от мрак', '🦑', 11, 'тъмни пипала държат сенките в целта', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.45, hit: () => { const p = t.p.clone(); shadePool(p, 3, 2.8); for (let i = 0; i < 6; i++) later(i * 0.05, () => { const a = rnd() * 6.28, r = 1.8 * rnd(); pillar(ground(p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r))), 0x6a3cff, 1.6, 0.18, 0.9); }); hSh(inR(p, 3), 0.8, { root: 3, stop: 0.05 }); zone(p, 3, 2.5, { every: 0.5, look: 'dusk', fn: (q) => hSh(inR(q, 3), 0.2, { dot: true, quiet: true }) }); SFX.play('shadow'); } }), 16)],
    e: [S('Кошмар', '💤', 18, 'приспива сенките около целта; малките отлитат с мир', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const p = t.p.clone(); shadePool(p, 4, 2); for (let i = 0; i < 10; i++) burst(p.clone().add(V((rnd() - 0.5) * 6, 0.8 + rnd(), (rnd() - 0.5) * 6)), [0xd9c8ff, 0xa070ff], 1, { up: 0.6, speed: 0.4, life: 1.2, g: -0.3, add: true, size: 1 }); affect(inR(p, 4.2), { sleep: 7 }); SFX.play('shadow'); } }), 16),
        S('Жътва на души', '💜', 18, 'изсмуква сили от сенките наоколо и те лекува', () => { const fs = foesNear(P.pos, 6); for (const e of fs) bolt(ADV.foeAim(e), chest(P.yaw, 0), 0xa070ff, 0.4, 0.1, { fork: 0 }); hSh(inR(P.pos, 6), 1.6, { stop: 0.08 }); const n = fs.filter((e) => !e.dummy).length; if (n) heal(Math.min(2, n)); shadePool(P.pos, 3, 1); SFX.play('shadow'); })],
  };

  let PORT = null;   // two doors in space: walk into one, step out of the other
  function portalAt(p, yaw) {
    const g = new THREE.Group(), rm = new THREE.MeshBasicMaterial({ color: 0xb6a8ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }), dm = new THREE.MeshBasicMaterial({ color: 0x2a1a60, map: starsTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const r = new THREE.Mesh(GEO.ring, rm), d = new THREE.Mesh(GEO.disc, dm); r.position.y = d.position.y = 1.1; g.add(r, d);
    g.position.copy(p); g.rotation.y = yaw; g.scale.setScalar(0.01); g.userData.mats = [rm, dm]; scene.add(g); magicCircle(p, 0x8f7bff, 2.4, 0.8); return g;
  }
  function endPortals() { if (!PORT) return; for (const g of [PORT.a, PORT.b]) { scene.remove(g); g.userData.mats.forEach((m) => m.dispose()); burst(g.position.clone().add(V(0, 1.1, 0)), LOOK.star, 10, { up: 1, speed: 2.5, life: 0.5, add: true }); } PORT = null; }
  const kSpace = {
    q: [S('Скок в пространството', '🌀', 5, 'мигваш до 9 м напред', (t) => { const y = moveInput().lengthSq() > 0.01 || P.joy ? P.yaw : t.yaw; if (blinkTo(ahead(t.e && Math.abs(angDiff(t.yaw, y)) < 0.3 ? clamp(t.d - 1.5, 2, 9) : 9, y))) { P.yaw = y; voidDisc(P.pos, 1.2, 0.5); } }),
        S('Гравитация', '🧲', 8, 'дърпа сенките в една точка и ги смачква', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.45, hit: () => { const p = t.p.clone(); voidDisc(p, 3, 1.2); hSp(inR(p, 6), 0.6, { pull: p, slow: 1.5, stop: 0.03 }); later(0.6, () => { shockRing(p, 0x8f7bff, 2.4, 0.4); hSp(inR(p, 2.2), 1.2, { stun: 0.8, stop: 0.08 }); }); SFX.play('space'); } }), 16)],
    w: [S('Портали', '🚪', 14, 'две врати за 10 с: влез в едната, излез от другата', (t) => { endPortals(); const a = ahead(2.4, t.yaw), b = t.d > 6 ? ground(t.p.clone()) : ahead(11, t.yaw); PORT = { a: portalAt(a, t.yaw), b: portalAt(b, t.yaw + Math.PI), until: clock + 10, t0: clock, lock: null }; SFX.play('space'); toast('🚪 Портали', 'влез в едната врата и ще излезеш от другата'); }, 16),
        S('Отблъскване', '💥', 9, 'вълна, която разхвърля всичко около теб', () => { voidDisc(P.pos, 2.2, 0.5, 0xb6a8ff); shockRing(P.pos, 0x8f7bff, 5.5, 0.5); hSp(inR(P.pos, 5), 1, { push: 13, up: 4, stop: 0.08 }); SFX.play('space'); })],
    e: [S('Разлом', '🕳️', 18, 'дупка в света всмуква сенките и избухва', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const p = t.p.clone(); voidDisc(p, 4, 2.2); zone(p, 5, 2, { every: 0.25, look: 'none', fn: (q) => hSp(inR(q, 5.5), 0.12, { pull: q, quiet: true, dot: true }) }); later(2, () => { boom(p, 'star', 3.6); hSp(inR(p, 3.6), 3, { stun: 1, push: 8, stop: 0.15, shake: 0.45 }); }); SFX.play('space'); } }), 16),
        S('Падаща звезда', '🌠', 16, 'звезда пада от небето върху целта', (t) => act(t, 'Spell_Simple_Shoot', 0.6, { speed: 0.9, at: 0.4, hit: () => { const p = t.e && !t.e.gone ? V(t.e.x, 0, t.e.z) : t.p.clone(); magicCircle(p, 0x8f7bff, 7, 1.2); starfall(p, 0x9f8cff, 1, (to) => { boom(to, 'star', 4); hSp(inR(to, 4), 3.6, { stun: 1.2, push: 9, stop: 0.16, shake: 0.5 }); }); } }), 16)],
  };

  const PAST = []; let pastT = 0;   // where she was and how she was, ten times a second, three seconds back
  function rewind() {
    const p = PAST[0]; if (!p) { SFX.play('no'); return false; }
    if (P.ride) { toast('Не и на седлото', 'слез първо'); SFX.play('no'); return false; }
    clockDisc(P.pos, 0xff7fbf, 2.2, 0.9, -3); burst(P.pos.clone().add(V(0, 1, 0)), LOOK.clock, 14, { up: 1, speed: 2.5, life: 0.6, add: true });
    const from = chest(); P.pos.set(p[0], p[1], p[2]); P.vel.set(0, 0, 0); P.invT = Math.max(P.invT, clock + 0.6);
    const S0 = A(); if (p[3] > S0.hp) { S0.hp = Math.min(S0.max, p[3]); ADV.renderHearts(); burst(P.pos.clone().add(V(0, 1.2, 0)), [0xff8fb0, 0xffffff], 10, { up: 1.4, life: 0.8, add: true }); }
    clockDisc(P.pos, 0xff7fbf, 2.6, 1.1, -3); bolt(from, chest(), 0xffd6ec, 0.3, 0.08, { fork: 0, jag: 0.3 }); SFX.play('time'); PAST.length = 0; return true;
  }
  const kTime = {
    q: [S('Забавяне', '🐌', 7, 'часовник на земята забавя сенките 5 с', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.45, hit: () => { const p = t.p.clone(); clockDisc(p, 0xff7fbf, 4, 5, 0.4); zone(p, 4, 5, { every: 0.3, look: 'clock', fn: (q) => affect(inR(q, 4), { slow: 0.5, slowK: 0.2 }) }); hT(inR(p, 4), 0.6, { stop: 0.03 }); SFX.play('time'); } }), 16),
        S('Ускорение', '⏩', 12, 'по-бърза си 6 с', () => { buff('haste', 6, 'clock'); clockDisc(P.pos, 0xff7fbf, 2, 0.8, 3); SFX.play('time'); })],
    w: [S('Връщане назад', '⏪', 14, 'връщаш се там, където беше преди 3 с, със сърцата от тогава', () => { rewind(); }),
        S('Застинало време', '⏸️', 16, 'всичко около теб спира за 2.5 с', () => { clockDisc(P.pos, 0xff7fbf, 7, 2.5, 0); shockRing(P.pos, 0xffd6ec, 7, 0.6); affect(inR(P.pos, 7), { stun: 2.5 }); hT(inR(P.pos, 7), 0.4, { quiet: true, dot: true }); if (typeof PETS !== 'undefined') PETS.lull?.(P.pos, 8, 3); SFX.play('time'); })],
    e: [S('Пясъчен часовник', '⌛', 18, 'в кръга сенките почти спират и вехнат, а ти си по-бърза (6 с)', () => { const p = P.pos.clone(); clockDisc(p, 0xff7fbf, 5, 6, 0.3); zone(p, 5, 6, { every: 0.5, look: 'clock', fn: (q) => { affect(inR(q, 5), { slow: 0.7, slowK: 0.12 }); hT(inR(q, 5), 0.25, { dot: true, quiet: true }); if (Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 5) buffs.haste = Math.max(buffs.haste || 0, clock + 0.6); } }); SFX.play('time'); }),
        S('Състаряване', '🍂', 16, 'сенките в целта остаряват: 8 с са по-бавни и поемат с 30% повече', (t) => act(t, 'Spell_Simple_Shoot', 0.55, { speed: 1, at: 0.45, hit: () => { const p = t.p.clone(); clockDisc(p, 0xd8b08a, 3.4, 1.4, -2); burst(p.clone().add(V(0, 1, 0)), [0xd8b08a, 0x8a7a6a], 16, { up: 1.2, speed: 2, life: 1.2, g: -0.5, grow: 1.5, size: 1.1 }); hT(inR(p, 3.4), 1.2, { weak: 8, slow: 8, slowK: 0.6, stop: 0.06 }); zone(p, 30, 8, { every: 1, look: 'none', fn: () => { for (const e of ADV.foes) if (!e.gone && e.weakT > clock) hT((q) => q === e, 0.25, { dot: true, quiet: true }); } }); SFX.play('time'); } }), 16)],
  };

  // ---- helpers she calls up: spirit wolves, a stone golem, wisps, a charmed shadow; none of them is a foe ----
  const ALLIES = []; let ALLY_HIT = false;
  const AG = { body: new THREE.SphereGeometry(0.3, 10, 8).scale(1, 0.85, 1.75), head: new THREE.SphereGeometry(0.19, 10, 8).scale(1, 0.95, 1.2), snout: new THREE.ConeGeometry(0.09, 0.26, 6).rotateX(Math.PI / 2), ear: new THREE.ConeGeometry(0.06, 0.17, 4), antler: new THREE.ConeGeometry(0.03, 0.42, 4),
    leg: new THREE.CylinderGeometry(0.05, 0.035, 0.42, 5).translate(0, -0.21, 0), tail: new THREE.ConeGeometry(0.08, 0.5, 6).translate(0, 0.25, 0),
    gBody: new THREE.DodecahedronGeometry(0.62, 0), gHead: new THREE.DodecahedronGeometry(0.3, 0), gArm: new THREE.BoxGeometry(0.3, 0.85, 0.3).translate(0, -0.42, 0), gLeg: new THREE.BoxGeometry(0.34, 0.6, 0.34).translate(0, -0.3, 0), eye: new THREE.SphereGeometry(0.055, 6, 5) };
  const EYEM = new THREE.MeshBasicMaterial({ color: 0x7ff0ff });
  const BAKED = {};   // the still parts of a beast or the golem in one mesh each: fewer draw calls on her phone
  const put = (geo, x, y, z, rx = 0, rz = 0) => geo.clone().rotateX(rx).rotateZ(rz).translate(x, y, z);
  function baked(k) {
    if (BAKED[k]) return BAKED[k];
    if (k === 'golem') return BAKED[k] = { rock: mergeGeometries([AG.gBody.clone().scale(1.15, 1, 0.85).translate(0, 1.35, 0), put(AG.gHead, 0, 2.15, 0.12)]), eyes: mergeGeometries([-1, 1].map((s) => put(AG.eye, s * 0.11, 2.2, 0.38))) };
    const deer = k === 'deer', H = deer ? 0.25 : 0, parts = [put(AG.body, 0, 0.62 + H, 0), put(AG.head, 0, 0.88 + H * 1.6, 0.5), put(AG.snout, 0, 0.84 + H * 1.6, 0.72), put(AG.tail, 0, 0.72 + H, -0.5, deer ? -0.6 : -2.1)];
    for (const s of [-1, 1]) parts.push(put(deer ? AG.antler : AG.ear, s * (deer ? 0.12 : 0.09), (deer ? 1.2 : 1.05) + H * 1.6, 0.44, 0, -s * (deer ? 0.6 : 0.25)));
    return BAKED[k] = mergeGeometries(parts);
  }
  function beastMesh(col = 0x9ff6ff, deer = false) {   // a spirit wolf (or deer) of light: see-through, glowing from inside
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }), H = deer ? 0.25 : 0;
    g.add(new THREE.Mesh(baked(deer ? 'deer' : 'wolf'), m));
    const legs = [[-0.14, 0.32], [0.14, 0.32], [-0.14, -0.32], [0.14, -0.32]].map(([x, z]) => { const l = new THREE.Mesh(AG.leg, m); l.position.set(x, 0.46 + H, z); l.scale.y = 1 + H * 2.4; g.add(l); return l; });
    const gl = glowS(col, 1.3); gl.position.y = 0.7 + H; gl.material.opacity = 0.3; g.add(gl);
    g.userData.legs = legs; g.userData.mats = [m, gl.material]; return g;
  }
  function golemMesh() {   // stones that hold together around a light
    const g = new THREE.Group(), st = toon(0x9d8a72), B = baked('golem'), add = (geo, x, y, z, mat = st) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(B.rock, 0, 0, 0); add(B.eyes, 0, 0, 0, EYEM);
    const arms = [-1, 1].map((s) => { const a = add(AG.gArm, s * 0.78, 1.75, 0); a.rotation.z = s * 0.15; return a; });
    const legs = [-1, 1].map((s) => add(AG.gLeg, s * 0.3, 0.72, 0));
    const gl = glowS(0x7ff0ff, 1.4); gl.position.set(0, 1.45, 0.45); gl.material.opacity = 0.7; g.add(gl);
    g.userData.legs = legs; g.userData.arms = arms; g.userData.mats = [gl.material]; return g;
  }
  function wispMesh() { const g = new THREE.Group(), a = glowS(0x7ff0ff, 0.9), b = glowS(0xffffff, 0.35); g.add(a, b); g.userData.mats = [a.material, b.material]; return g; }
  function addAlly(kind, g, o) {
    const live = ALLIES.filter((q) => !q.end); if (live.length >= 6) live[0].end = clock;   // six at most: the oldest goes back first
    const a = { kind, g, x: g.position.x, z: g.position.z, y: g.position.y, yaw: g.rotation.y, t: 0, cd: 0.4, tgt: null, end: 0, slot: ALLIES.length, sc0: 1, ...o };
    ALLIES.push(a); return a;
  }
  function callAlly(kind, life, i = 0) {   // it steps out of a ring of light beside her
    const G = kind === 'golem', side = fwdOf(P.yaw + Math.PI / 2), p = ground(P.pos.clone().addScaledVector(side, (i % 2 ? -1 : 1) * (G ? 1.9 : 1.4 + (i >> 1) * 0.8)).addScaledVector(fwdOf(P.yaw), G ? 2.4 : 1.2));   // beside her and a little ahead, never in front of her eyes
    const g = kind === 'golem' ? golemMesh() : kind === 'wisp' ? wispMesh() : beastMesh(0x6fdcff); g.position.copy(p); g.rotation.y = P.yaw; g.scale.setScalar(0.01); scene.add(g);
    magicCircle(p, 0x7ff0ff, kind === 'golem' ? 3 : 2, 0.9); burst(p.clone().add(V(0, 0.8, 0)), LOOK.spirit, 12, { up: 2, speed: 2, life: 0.7, add: true }); SFX.play('warp', p);
    const K0 = { wolf: { hp: 4, speed: 7.5, reach: 1.4, every: 0.75, dmg: 0.7 }, golem: { hp: 12, speed: 3.2, reach: 2, every: 1.5, dmg: 1.5, taunt: 9, hitO: { stun: 0.7, push: 6 } }, wisp: { hp: 1e9, speed: 9, reach: 10, every: 1.1, dmg: 0.45, fly: true, i } }[kind];
    return addAlly(kind, g, { ...K0, until: clock + life, src: 'summon', mats: g.userData.mats, sc0: kind === 'wolf' ? 1.35 : 1 });   // a wolf a little bigger than life, so it reads above the grass
  }
  function charm(e) {   // a small shadow comes over to her side for a while, then leaves in peace
    const i = ADV.foes.indexOf(e); if (i < 0 || e.gone || e.dummy) return false;
    if (e.big) { affect((q) => q === e, { calm: 3 }); toast('🐾 Голямата сянка е твърде силна', 'но за миг се успокои'); return false; }
    ADV.foes.splice(i, 1); e.gone = true;   // out of the foes: homing bolts and her lock-on let go of it
    const bm = e.body.material; bm.color.setHex(0xc48ae8); bm.emissive.setHex(0xff7ac0); bm.emissiveIntensity = 0.35; e.aura.material.color.setHex(0xffb347); e.g.scale.setScalar(e.sc); e.burn = 0;
    burst(V(e.x, e.y + 1, e.z), LOOK.charm, 14, { up: 1.6, speed: 1.6, life: 0.9, add: true }); magicCircle(V(e.x, e.y, e.z), 0xff8fc8, 2, 0.9); SFX.play('babble');
    addAlly('shadow', e.g, { foe: e, hp: 5, speed: 3.6, reach: 1.1, every: 1.1, dmg: 0.8, until: clock + 15, src: 'beast', mats: [bm, e.aura.material], sc0: e.sc });
    toast('💞 Сянката е на твоя страна', '15 секунди се бие за теб'); return true;
  }
  const allyDmg = (a) => base(a.src) * a.dmg * SYS.dmgMul(a.src) / SYS.dmgMul('ally');   // her strength and mastery, without the mastery a blow of her own would earn
  function strike(a, e) {   // an ally's blow trains her summoning (or the beasts) a little, and never counts as her hiding blow
    const p = V(a.x, a.y, a.z); ALLY_HIT = true;
    try { ADV.damage(e, allyDmg(a), p, 'skill', 'ally'); if (a.hitO) status(e, a.hitO, p); SYS.mast(a.src, 0.4); } finally { ALLY_HIT = false; }
    const q = ADV.foeAim(e);
    if (a.kind === 'wolf') { burst(q, LOOK.spirit, 6, { up: 1, speed: 3, life: 0.4, add: true }); SFX.play('hit', q); }
    else if (a.kind === 'golem') { a.swing = 0.35; shockRing(V(e.x, e.y, e.z), 0xc99a62, 1.8, 0.35); burst(q, LOOK.earth, 6, { up: 2, life: 0.5, g: 14 }); SFX.play('mine', q); }
    else { burst(q, LOOK.charm, 5, { up: 1, speed: 2, life: 0.4, add: true }); SFX.play('hit', q); }
  }
  function tickAllies(dt) {
    for (let i = ALLIES.length - 1; i >= 0; i--) {
      const a = ALLIES[i]; a.t += dt;
      if (!a.end && (a.until < clock || a.hp <= 0)) { a.end = clock; burst(V(a.x, a.y + 0.8, a.z), a.kind === 'shadow' ? LOOK.charm : LOOK.spirit, 10, { up: 1.5, speed: 1.5, life: 0.7, add: true }); }
      if (a.end) {   // it fades back into light; the charmed shadow simply goes home
        const u = (clock - a.end) / 0.45; a.g.scale.setScalar(Math.max(0.01, a.sc0 * (1 - u))); a.g.position.y += dt * 1.2;
        if (u >= 1) { scene.remove(a.g); for (const m of a.mats) m.dispose(); ALLIES.splice(i, 1); }
        continue;
      }
      if (a.kind !== 'shadow' && a.t < 0.4) a.g.scale.setScalar(Math.max(0.01, a.sc0 * Math.min(1, a.t / 0.3)));
      if (!a.tgt || a.tgt.gone || a.tgt.hp <= 0 || Math.hypot(a.tgt.x - P.pos.x, a.tgt.z - P.pos.z) > 18) {
        let b = null, bd = 12; for (const e of ADV.foes) { if (e.gone || e.dummy || Math.hypot(e.x - P.pos.x, e.z - P.pos.z) > 18) continue; const d = Math.hypot(e.x - a.x, e.z - a.z); if (d < bd) { bd = d; b = e; } } a.tgt = b;
      }
      const tg = a.tgt; a.cd -= dt;
      if (a.fly) {   // a wisp circles her head and shoots
        const an = a.t * 1.6 + a.i * 2.094; a.x = P.pos.x + Math.cos(an) * 1.5; a.z = P.pos.z + Math.sin(an) * 1.5; a.y = P.pos.y + 1.9 + Math.sin(a.t * 3 + a.i) * 0.15; a.g.position.set(a.x, a.y, a.z);
        if (tg && a.cd <= 0 && Math.hypot(tg.x - P.pos.x, tg.z - P.pos.z) < a.reach) { a.cd = a.every; const from = a.g.position.clone(); missile({ from, dir: dirTo(from, ADV.foeAim(tg)), speed: 16, look: 'spirit', size: 0.5, home: tg, turn: 6, dmg: allyDmg(a), src: 'ally', life: 1.4, onHit: () => SYS.mast('summon', 0.4) }); }
        continue;
      }
      let gx, gz, stop;
      if (tg) { gx = tg.x; gz = tg.z; stop = a.reach * 0.75 + 0.4 * tg.sc; }
      else { const s = fwdOf(P.yaw + (a.slot % 2 ? 2.3 : -2.3)); gx = P.pos.x + s.x * 2; gz = P.pos.z + s.z * 2; stop = 0.6; }
      if (Math.hypot(P.pos.x - a.x, P.pos.z - a.z) > 30) { a.x = P.pos.x - fwdOf(P.yaw).x * 2; a.z = P.pos.z - fwdOf(P.yaw).z * 2; }   // left far behind: it catches up at once
      const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz); let mv = 0;
      if (d > stop) { const k = Math.min(d - stop, a.speed * (tg ? 1 : clamp(d / 3, 0.4, 1.3)) * dt); a.x += dx / d * k; a.z += dz / d * k; mv = k / dt; a.yaw = Math.atan2(dx, dz); } else if (tg) a.yaw = Math.atan2(dx, dz);
      a.y = groundY(a.x, a.z); a.g.position.set(a.x, a.y, a.z); a.g.rotation.y += angDiff(a.yaw, a.g.rotation.y) * Math.min(1, 10 * dt);
      const ud = a.g.userData, w = Math.min(1, mv / 3);
      if (a.kind === 'wolf') ud.legs.forEach((l, j) => { l.rotation.x = Math.sin(a.t * 15 + (j % 2 ? 0 : Math.PI) + (j > 1 ? 1.2 : 0)) * 0.7 * w; });
      else if (a.kind === 'golem') { ud.legs.forEach((l, j) => { l.rotation.x = Math.sin(a.t * 6 + j * Math.PI) * 0.45 * w; }); a.swing = Math.max(0, (a.swing || 0) - dt); ud.arms.forEach((l, j) => { l.rotation.x = a.swing > 0 ? -1.6 * Math.sin(a.swing / 0.35 * Math.PI) : Math.sin(a.t * 6 + j * Math.PI) * 0.3 * w; }); }
      else if (a.foe) a.g.position.y += Math.abs(Math.sin(a.t * 6.5)) * 0.35 * a.sc0;
      if (tg && a.cd <= 0 && d <= stop + 0.4) { a.cd = a.every; strike(a, tg); }
      for (const e of ADV.foes) if (!e.gone && !e.dummy && e.cd <= 0 && !(e.stun > 0) && !(e.sleep > 0) && !(e.calmT > clock) && !(e.fearT > clock) && Math.hypot(e.x - a.x, e.z - a.z) < 0.55 * e.sc + 0.6) { e.cd = 1.3; a.hp -= e.big ? 2 : 1; burst(V(a.x, a.y + 0.8, a.z), 0xb38cff, 6, { up: 1, speed: 2.5, life: 0.4, add: true }); }   // shadows hit back at what blocks their way
    }
  }
  function foeAI(e, dt, dP, sp) {   // ADV asks every shadow each frame; null: it goes on as it always does
    if (e.stun > 0 || e.root > 0 || e.sleep > 0) return null;
    if (e.fearT > clock) { e.cd = Math.max(e.cd, 0.3); if (rnd() < dt * 4) burst(V(e.x, e.y + 1.1 * e.sc, e.z), 0xb08aff, 1, { up: 0.6, life: 0.5, add: true, size: 0.6 }); const d = dP || 1; return [(e.x - P.pos.x) / d * sp * 1.25, (e.z - P.pos.z) / d * sp * 1.25]; }
    if (e.calmT > clock) { e.cd = Math.max(e.cd, 0.3); if (rnd() < dt * 1.5) burst(V(e.x, e.y + 1.1 * e.sc, e.z), LOOK.charm, 1, { up: 0.8, speed: 0.3, life: 0.9, g: -0.3, add: true, size: 0.7 }); e.wander += (rnd() - 0.5) * dt; return [Math.cos(e.wander) * sp * 0.15, Math.sin(e.wander) * sp * 0.15]; }
    if (buffOn('veil')) { e.cd = Math.max(e.cd, 0.3); e.wander += (rnd() - 0.5) * dt * 2; return [Math.cos(e.wander) * sp * 0.35, Math.sin(e.wander) * sp * 0.35]; }   // she is gone from their eyes
    for (const a of ALLIES) if (!a.end && a.taunt && Math.hypot(a.x - e.x, a.z - e.z) < a.taunt) { const dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz) || 1; return d < 0.9 + 0.4 * e.sc ? [0, 0] : [dx / d * sp, dz / d * sp]; }
    return null;
  }
  function onDeal(e, n, src) {   // ADV.damage asks: aged shadows break easier; the first blow out of hiding lands hard
    if (e.weakT > clock) n *= 1.3;
    if (ALLY_HIT || src === 'ally' || !buffOn('veil')) return n;
    buffs.veil = 0; glint(V(e.x, e.y + 0.8 * (e.sc || 1), e.z), 0xd9c8ff, 2.2, 0.4); burst(V(e.x, e.y + 0.6, e.z), LOOK.dusk, 12, { up: 1.5, speed: 3, life: 0.6, add: true }); SFX.play('shadow'); return n * 2.5;
  }
  const calmMul = () => buffOn('calm') ? 2.5 : 1;

  const kSummon = {
    q: [S('Духовен вълк', '🐺', 12, 'вълк от светлина се бие до теб 20 с', (t) => act(t, 'Spell_Simple_Enter', 0.5, { speed: 1, at: 0.6, lock: null, hit: () => callAlly('wolf', 20) })),
        S('Светулки-пазачи', '✨', 12, 'три духчета летят около теб 15 с и стрелят по сенките', (t) => act(t, 'Spell_Simple_Enter', 0.5, { speed: 1, at: 0.6, lock: null, hit: () => { for (let i = 0; i < 3; i++) callAlly('wisp', 15, i); } }))],
    w: [S('Каменен голем', '🗿', 18, 'голем те пази 20 с и привлича сенките към себе си', (t) => act(t, 'Spell_Simple_Enter', 0.5, { speed: 1, at: 0.6, lock: null, hit: () => { callAlly('golem', 20); spikes(ahead(1.5), 6, 1.2, 1); shake(0.25); } })),
        S('Духовен щит', '💠', 14, 'духовете поемат 3 удара', () => { shield(3, 8, 'spirit'); for (let i = 0; i < 6; i++) glint(P.pos.clone().add(V(Math.cos(i) * 1.1, 0.6 + i * 0.25, Math.sin(i) * 1.1)), 0x7ff0ff, 1, 0.5, i * 0.05); })],
    e: [S('Глутница', '🌕', 20, 'три духовни вълка за 15 с', (t) => act(t, 'Spell_Simple_Enter', 0.6, { speed: 0.9, at: 0.6, lock: null, hit: () => { for (let i = 0; i < 3; i++) callAlly('wolf', 15, i); SFX.play('babble'); } })),
        S('Взрив на духовете', '💥', 16, 'твоите духове избухват в светлина, а ти се лекуваш', () => { const own = ALLIES.filter((a) => !a.end && a.kind !== 'shadow'); for (const a of own) { const p = V(a.x, a.y, a.z); boom(p, 'spirit', 3); hSu(inR(p, 3), 2.2, { push: 7, stop: 0.08 }); a.end = clock; } if (!own.length) { boom(P.pos, 'spirit', 4); hSu(inR(P.pos, 4), 1.6, { push: 8, stop: 0.08 }); } heal(1); })],
  };

  const kBeast = {
    q: [S('Опитомяване', '💞', 12, 'малка сянка минава на твоя страна за 15 с', (t) => act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1, at: 0.45, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: 16, look: 'charm', size: 1.1, home: t.e, turn: 6, life: 1.6, src: 'beast', onHit: (e) => later(0, () => charm(e)) }); SFX.play('babble'); } })),
        S('Нокти', '🐾', 5, 'скок и три разкъсващи удара', (t) => { closeIn(t, 'claw'); act(t, 'Melee_Hook', 0.26, { speed: 2.2, at: 0.5, hits: 3, hit: () => { slashArc(LOOK.claw[0], 2.3); hB(inCone(P.pos, P.yaw, 2.4, 0.8), 0.75, { burn: 3, burnC: LOOK.blood, stop: 0.04 }); } }); })],
    w: [calmS(S('Укротяване', '🕊️', 10, 'сенките наоколо се успокояват, а животните ти се доверяват по-бързо (12 с)', () => { magicCircle(P.pos, 0xff8fc8, 8, 1.4); burst(P.pos.clone().add(V(0, 1.2, 0)), LOOK.charm, 16, { up: 1.2, speed: 2.5, life: 1, add: true }); affect(inR(P.pos, 8), { calm: 6 }); buff('calm', 12); if (typeof PETS !== 'undefined') PETS.lull?.(P.pos, 10, 6); SFX.play('babble'); })),
        S('Сила на звяра', '🦁', 14, 'по-бърза и по-силна си 6 с', () => { buff('haste', 6); buff('rage', 6, 'claw'); SFX.play('learn'); })],
    e: [S('Рев на мечката', '🐻', 16, 'страшен рев: сенките се вцепеняват, после бягат', () => { shockRing(P.pos, 0xffb347, 7, 0.6); shockRing(P.pos, 0xfff0c0, 5, 0.5, 0.08); shake(0.4); hB(inR(P.pos, 7), 1.2, { stun: 1.2, stop: 0.1 }); affect(inR(P.pos, 7), { fear: 4 }); SFX.play('charge'); }),
        S('Стадо', '🦌', 18, 'призрачни елени препускат напред и тъпчат сенките', (t) => { for (let i = 0; i < 5; i++) later(i * 0.08, () => { const y = t.yaw + (i - 2) * 0.12, from = ground(P.pos.clone().addScaledVector(fwdOf(y + Math.PI / 2), (i - 2) * 0.9).addScaledVector(fwdOf(y), -1.5)); missile({ from, dir: fwdOf(y), speed: 13, mesh: beastMesh(0xffc66a, true), face: true, look: 'claw', pierce: true, r: 0.9, noGround: true, life: 1.3, dmg: base('beast') * 1.1, hitO: { push: 8, up: 3 }, src: 'beast', trail: false, tick: (s) => { s.m.position.y = groundY(s.m.position.x, s.m.position.z); s.m.userData.legs.forEach((l, j) => { l.rotation.x = Math.sin(s.t * 16 + j * 1.6) * 0.8; }); } }); }); SFX.play('charge'); shake(0.3); })],
  };
  Object.assign(KITS, { dagger: kDagger, life: kLife, lightning: kVolt, ice: kIce, light: kLight, shadow: kShadow, space: kSpace, time: kTime, summon: kSummon, beast: kBeast });
  Object.assign(KNAME, { dagger: 'Кинжали', life: 'Живот', lightning: 'Мълния', ice: 'Лед', light: 'Светлина', shadow: 'Сянка', space: 'Космос', time: 'Време', summon: 'Призоваване', beast: 'Зверове' });
  const V24K = ['life', 'lightning', 'ice', 'light', 'shadow', 'space', 'time', 'summon', 'beast'];

  // ---- the hidden look: she fades to a ghost while veiled ----
  const NOINK = new THREE.MeshBasicMaterial({ visible: false }), VHAIR = toon(0xe8562a, { transparent: true, opacity: 0.3 });
  let VEIL = null;   // what she wore before she faded: [object or null, material, transparent, opacity]
  function veilLook(on) {
    if (on) {
      VEIL = VEIL || [];
      for (const o of HERO_MESH) {
        const m = o.material; if (!VEIL.some((r) => r[1] === m)) { VEIL.push([null, m, m.transparent, m.opacity]); m.transparent = true; m.opacity = 0.3; m.needsUpdate = true; }   // a new dress mid-veil fades too
        const k = o.userData.ink; if (k && k.material !== NOINK) { VEIL.push([k, k.material]); k.material = NOINK; }
      }
      for (const h of hair || []) { const o = h.mesh || h; if (o.material !== VHAIR) { VEIL.push([o, o.material]); o.material = VHAIR; } }
    } else if (VEIL) {
      for (const r of VEIL) { if (r[0]) r[0].material = r[1]; else { r[1].transparent = r[2]; r[1].opacity = r[3]; r[1].needsUpdate = true; } }
      VEIL = null;
    }
  }

  // ---- the spirit stone in Боровата гора: touch it and the spirits answer her ----
  const SPIRIT = (() => {
    const [x, z] = findLand(-322, -252);
    for (const n of near(x, z, 3.2, (n) => n.solid)) { n.dead = true; n.removed = true; unindex(n); n.type === 'tree' ? setTree(n) || hide(stumps, n.i) : setRock(n); }
    const y = terrainH(x, z), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    const st = toon(0x8d93a6), base0 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.45, 7), st); base0.position.y = 0.2; base0.castShadow = true; g.add(base0);
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5 + (k % 2) * 0.5, 0.26), st); s.position.set(Math.cos(k * 1.571 + 0.4) * 1.5, 0.7, Math.sin(k * 1.571 + 0.4) * 1.5); s.rotation.y = -k * 1.571; s.castShadow = true; g.add(s); }
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0).scale(1, 1.9, 1), new THREE.MeshToonMaterial({ color: 0x7ff0ff, emissive: 0x3fd0ff, emissiveIntensity: 0.9, gradientMap: grad })); crystal.position.y = 1.55; crystal.castShadow = true; g.add(crystal);
    const gl = glowS(0x7ff0ff, 2.6); gl.position.y = 1.55; gl.material.opacity = 0.6; g.add(gl);
    return addNode({ type: 'spiritstone', x, z, y, g, crystal, r: 0.7, solid: true });
  })();
  const knowsArt = (id) => (A().arts || []).includes(id);
  function learnArt(id) {
    const S0 = A(); S0.arts = S0.arts || []; if (S0.arts.includes(id)) return false;
    S0.arts.push(id); const sc = SCHOOL[id];
    SYS.msg(`Нова магия: ${sc.icon} ${sc.name}`, id === 'beast' ? 'Яра: „Зверовете усещат кой ги обича. Сега и сенките ще го усетят.“ Магията е в слота със стихиите.' : 'Духовете ще идват, щом ги повикаш. Магията е в слота със стихиите.');
    magicCircle(P.pos, sc.col, 3.2, 1.8); burst(P.pos.clone().add(V(0, 1.2, 0)), [sc.col, 0xffffff], 24, { up: 2, speed: 3, life: 1, add: true }); SFX.play('learn');
    if (id === 'beast' && !knowsArt('summon')) later(5, () => toast('🌲 Яра прошепва', 'в края на пътеката през Боровата гора свети камък на духовете'));
    hbSync(); renderHotbar(); renderBtns(true); save(); return true;
  }
  function touchSpirit(n) {
    if (knowsArt('summon')) { toast('👻 Камъкът на духовете', 'духовете вече те познават'); return; }
    startAct('Chest_Open', 1.4, { at: 0.5, face: faceTo(n.x, n.z), hit: () => { const p = V(n.x, n.y, n.z); magicCircle(p, 0x7ff0ff, 3.5, 2.2); pillar(p, 0x7ff0ff, 7, 0.8, 1.6); burst(p.clone().add(V(0, 1.5, 0)), LOOK.spirit, 30, { up: 2, speed: 5, life: 1.2, g: 0, add: true }); learnArt('summon'); } });
  }
  const spiritLabel = () => knowsArt('summon') ? 'Камъкът на духовете (знаеш го)' : 'Докосни камъка на духовете';

  // ---- the basic blow of an element: a bolt of its own kind ----
  const BOLT = {
    fire: { look: 'fire', speed: 22, size: 0.8, o: { burn: 2 }, end: (p) => boom(p, 'fire', 1, { quiet: true }) },
    water: { look: 'water', speed: 18, size: 0.8, o: { slow: 2 }, end: (p) => burst(p, LOOK.water, 6, { up: 1.5, life: 0.4 }) },
    earth: { look: 'earth', speed: 20, size: 1, o: { stun: 0.3, push: 4 }, grav: 4, end: (p) => burst(p, LOOK.earth, 5, { up: 2, life: 0.5, g: 14 }) },
    air: { look: 'air', speed: 28, size: 1, o: { push: 3 }, pierce: true, end: null },
  };
  Object.assign(BOLT, {   // v24: each new school throws its own kind of bolt
    life: { look: 'leaf', speed: 20, size: 1.1, o: { root: 0.4 }, end: (p) => burst(p, LOOK.leaf, 6, { up: 1.5, life: 0.5 }), sfx: 'vine' },
    lightning: { look: 'volt', speed: 36, size: 0.8, o: { stun: 0.25 }, end: (p) => burst(p, LOOK.volt, 6, { up: 2, speed: 4, life: 0.3, add: true }), hit: (e, p) => bolt(chest(P.yaw, 0.5), p, 0xffe53b, 0.18, 0.07, { fork: 0 }), sfx: 'zip' },
    ice: { look: 'ice', speed: 26, size: 1.1, o: { slow: 2, slowK: 0.5 }, end: (p) => burst(p, LOOK.ice, 6, { up: 1.5, life: 0.4 }), sfx: 'ice' },
    light: { look: 'holy', speed: 28, size: 0.8, o: { blind: 1 }, end: (p) => glint(p, 0xfff2b0, 1.2, 0.3), sfx: 'light' },
    shadow: { look: 'dusk', speed: 18, size: 1.1, o: { slow: 1.5 }, end: (p) => burst(p, LOOK.dusk, 6, { up: 1, life: 0.6, add: true }), sfx: 'shadow' },
    space: { look: 'star', speed: 22, size: 0.9, o: { stun: 0.2 }, pierce: true, end: (p) => glint(p, 0xb6a8ff, 1.2, 0.3), sfx: 'space' },
    time: { look: 'clock', speed: 16, size: 0.9, o: { slow: 2, slowK: 0.3 }, end: (p) => burst(p, LOOK.clock, 5, { up: 1, life: 0.5, add: true }), sfx: 'time' },
    summon: { look: 'spirit', speed: 20, size: 0.9, o: {}, end: (p) => burst(p, LOOK.spirit, 6, { up: 1.5, life: 0.5, add: true }), sfx: 'warp' },
    beast: { look: 'claw', speed: 26, size: 1, o: { burn: 1.5, burnC: LOOK.blood }, end: null },
  });
  function basic() {   // the "Удар" of an element slot; false: a weapon's own blow does it
    const k = kitOf(); if (!isSchool(k)) return false;
    if (P.act || P.cd > 0 || P.swim || BM.on) return true;
    K = k; const t = target(18), b = BOLT[k];
    act(t, 'Spell_Simple_Shoot', 0.5, { speed: 1.1, at: 0.42, hit: () => { const a = chest(); missile({ from: a, dir: dirTo(a, aimAt(t)), speed: b.speed, look: b.look, size: b.size, home: t.e, turn: 4, dmg: base(k), hitO: b.o, pierce: b.pierce, grav: b.grav, onEnd: b.end, onHit: b.hit, src: k }); SFX.play(b.sfx || (k === 'air' ? 'wind' : 'throw')); } });
    P.cd = 0.12; SYS.onCast(); return true;
  }

  // ---- unlocking: the first choice of each slot opens with practice, the second later (mastery level) ----
  const NEED = { q: [1, 4], w: [2, 5], e: [3, 6] };
  const lvl = (k) => SYS.ml(k);
  const open = (k, slot, i) => TEST || lvl(k) >= NEED[slot][i];
  function choice(k, slot) { const c = sel()[k]?.[slot] | 0; return open(k, slot, c) ? c : 0; }
  function skillOf(k, slot) { const kit = KITS[k]; if (!kit) return null; const i = choice(k, slot); return open(k, slot, i) ? kit[slot][i] : null; }
  function use(slot) {
    const k = kitOf(); if (!k || P.state !== 'play' || BM.on || BP.on || DR.on || panelOpen() || P.swim) return;
    const s = skillOf(k, slot); if (!s) { const need = NEED[slot][0]; toast(`${KNAME[k]}: ${slot === 'e' ? 'голямото умение' : 'това умение'} още не е открито`, `упражнявай се: ${KNAME[k].toLowerCase()} ниво ${need}`); SFX.play('no'); return; }
    const key = k + ':' + slot; if ((cd[key] || 0) > clock) { SFX.play('no'); return; }
    if (P.act && !P.act.mob) return; if (P.act && P.act.mob && P.act.t < P.act.dur * 0.45) return;   // a blow already swinging finishes its strike first
    K = k; const t = target(s.tr || 14);
    if (P.act) { P.act = null; stopUp(0.1); }
    cd[key] = clock + s.c; s.r(t); if (isSchool(k)) SYS.onCast();
    if (V24K.includes(k)) SYS.mast(k, 1);   // v24: the new schools also grow with every cast, so the healing and calling spells train too
    if (typeof PETS !== 'undefined' && !s.calm) PETS.scare(P.pos, 6);
    AUTO.manual = clock; renderBtns(true);
  }

  // ---- buttons: three round ones by "Удар" on a phone, a little bar over the hotbar on a computer ----
  let lastSig = '', fightT = 0, fightOn = false;
  function renderBtns(force) {
    const k = kitOf(), bar = $('skbar');
    // bare hands on a calm walk: no skill buttons in the way of the thumb that turns the view; a weapon, an element or a shadow nearby brings them
    if ((fightT -= 1 / 60) <= 0 || force) { fightT = 0.5; fightOn = ADV.foes.some((e) => !e.gone && Math.hypot(e.x - P.pos.x, e.z - P.pos.z) < (e.dummy ? 7 : 24)) || Object.values(cd).some((t) => t > clock); }
    document.body.classList.toggle('haskit', !!k && (k !== 'fist' || fightOn) && !BM.on && !DR.on);
    if (!bar) return;
    const sig = k + '|' + ['q', 'w', 'e'].map((s) => { const sk = k && skillOf(k, s); return sk ? sk.n : '-'; }).join('|');
    if (force || sig !== lastSig) {
      lastSig = sig;
      ['q', 'w', 'e'].forEach((s, i) => { const b = bar.querySelector(`[data-k=Sk${i + 1}]`); if (!b) return; const sk = k && skillOf(k, s);
        b.innerHTML = sk ? `<span>${sk.i}</span><small>${TOUCH ? '' : ['Q', 'R', 'X'][i]}</small>` : `<span>🔒</span><small>${TOUCH ? '' : ['Q', 'R', 'X'][i]}</small>`; b.title = sk ? `${sk.n}: ${sk.d}` : 'още не е открито'; b.classList.toggle('lock', !sk); });
    }
    if (k) ['q', 'w', 'e'].forEach((s, i) => { const b = bar.querySelector(`[data-k=Sk${i + 1}]`); if (!b) return; const sk = skillOf(k, s), left = Math.max(0, (cd[k + ':' + s] || 0) - clock), f = sk && left > 0 ? left / sk.c : 0; const v = f > 0 ? Math.ceil(left) : ''; if (b.dataset.cd !== String(v)) { b.dataset.cd = String(v); b.style.setProperty('--cd', (f * 360).toFixed(0) + 'deg'); b.classList.toggle('cool', f > 0); } else if (f > 0) b.style.setProperty('--cd', (f * 360).toFixed(0) + 'deg'); });
  }
  {
    const bar = document.createElement('div'); bar.id = 'skbar';
    bar.innerHTML = [1, 2, 3].map((i) => `<button class="tb sk s${i}" data-k="Sk${i}"></button>`).join('');
    document.body.appendChild(bar);
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b && !TOUCH) use(['q', 'w', 'e'][+b.dataset.k.slice(2) - 1]); });
  }
  // touch: the window-wide touch handler presses any .tb with a data-k, so Sk1-3 arrive in tapped like the other buttons

  // ---- the weapons panel: the skills of every kit she can use, and the choice per slot ----
  function kitsOwned() {
    const own = A().owned || [], list = ['fist'];
    for (const k of ['sword', 'spear', 'hammer', 'bow', 'staff', 'dagger']) if (own.includes(k) || (k === 'sword' && own.includes('crystal'))) list.push(k);
    for (const k of Object.keys(SCHOOL)) if (knowsSchool(k)) list.push(k);   // v24: the taught schools too
    return list;
  }
  function armsHTML() {
    const cur = kitOf();
    return `<li class="hd">Умения: на всяко оръжие и всяка стихия по три, с избор. Отключват се, като се упражняваш.</li>` + kitsOwned().map((k) => {
      const kit = KITS[k], lv = lvl(k);
      const slots = ['q', 'w', 'e'].map((s, si) => `<div class="sks"><span class="skk">${TOUCH ? ['1', '2', '3'][si] : ['Q', 'R', 'X'][si]}</span>${kit[s].map((sk, i) => { const ok = open(k, s, i), on = ok && choice(k, s) === i;
        return `<button class="skc${on ? ' on' : ''}${ok ? '' : ' lock'}" data-skk="${k}" data-sks="${s}" data-ski="${i}" ${ok ? '' : 'disabled'} title="${sk.d}"><span>${ok ? sk.i : '🔒'}</span><b>${sk.n}</b><small>${ok ? sk.d + ` · ${sk.c} с` : `${KNAME[k].toLowerCase()} ниво ${NEED[s][i]}`}</small></button>`; }).join('')}</div>`).join('');
      return `<li class="kit${cur === k ? ' eq' : ''}"><div class="kh"><b>${isSchool(k) ? SCHOOL[k].icon : ''} ${KNAME[k]}</b><small>ниво ${lv}</small></div>${slots}</li>`;
    }).join('');
  }
  function bindArms(root) {
    root.querySelectorAll('[data-skk]').forEach((b) => b.onclick = () => { const k = b.dataset.skk, s = b.dataset.sks, i = +b.dataset.ski; if (!open(k, s, i)) return; (sel()[k] = sel()[k] || {})[s] = i; SFX.play('pick'); ADV.renderArms(); renderBtns(true); save(); });
  }

  // ---- every frame ----
  function update(dt) {
    K = kitOf() || K;
    if (P.state === 'play' && !panelOpen() && !BM.on && !BP.on && !DR.on) {
      if (tapped.has('KeyQ') || tapped.has('Sk1')) use('q');
      if (tapped.has('KeyR') || tapped.has('Sk2')) use('w');
      if (tapped.has('KeyX') || tapped.has('Sk3')) use('e');
    }
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= clock) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (e) { console.warn(e); } }
    tickMissiles(dt);
    if (DASH) {
      if (clock > DASH.end) DASH = null;
      else { trail(DASH.look, P.pos.clone().add(V(0, 1, 0)), 1.2); trail(DASH.look, P.pos.clone().add(V(0, 0.4, 0)), 1);
        if (DASH.dmg) hit(inR(P.pos, DASH.r), DASH.dmg, { ...DASH.hitO, seen: DASH.seen, stop: 0.03 });
        if (DASH.carry) for (const e of ADV.foes) if (!e.gone && !e.dummy && Math.hypot(e.x - P.pos.x, e.z - P.pos.z) < 1.8) { const f = fwdOf(P.yaw); e.kb.set(f.x * 9, 0, f.z * 9); DASH.seen.add(e); } }
    }
    if (LEAP && !P.air && clock > LEAP.t0 + 0.2) { const l = LEAP; LEAP = null; play('NinjaJump_Land', { once: true, fade: 0.05, restart: true, speed: 1.4 }); l.land(); }
    if ((P.floatT || 0) > clock && P.air && P.vel.y < -2.2) { P.vel.y = -2.2; if (rnd() < 0.3) trail('air', P.pos.clone().add(V(0, 0.3, 0))); }
    for (let i = ZONES.length - 1; i >= 0; i--) {
      const z = ZONES[i]; if (z.until < clock) { ZONES.splice(i, 1); continue; }
      if (z.follow) z.p.copy(P.pos); z.o.move?.(z, dt);
      const L = z.o.look;
      if (L === 'fire' && rnd() < 0.6) burst(z.p.clone().add(V((rnd() - 0.5) * z.r, 0.1, (rnd() - 0.5) * z.r)), LOOK.fire, 1, { up: 1.6, life: 0.5, add: true, size: 0.8, g: -1 });
      if (L === 'ring') for (let j = 0; j < 3; j++) { const a = rnd() * 6.28; burst(z.p.clone().add(V(Math.cos(a) * z.r, 0.2, Math.sin(a) * z.r)), LOOK.fire, 1, { up: 1.8, life: 0.5, add: true, size: 1, g: -1 }); }
      if (L === 'rain') for (let j = 0; j < 4; j++) burst(z.p.clone().add(V((rnd() - 0.5) * z.r * 2, 5, (rnd() - 0.5) * z.r * 2)), [0x9fe6ff, 0xffffff], 1, { up: -8, speed: 0.2, life: 0.6, g: 6, add: true, size: 0.5 });
      if (L === 'bloom' && rnd() < 0.7) burst(z.p.clone().add(V((rnd() - 0.5) * z.r * 1.6, 0.1, (rnd() - 0.5) * z.r * 1.6)), LOOK.leaf, 1, { up: 1.2, speed: 0.3, life: 0.8, g: -0.6, add: true, size: 0.6 });   // v24 zone looks
      if (L === 'snow') for (let j = 0; j < 3; j++) burst(z.p.clone().add(V((rnd() - 0.5) * z.r * 2, 4.5, (rnd() - 0.5) * z.r * 2)), [0xffffff, 0xd8f8ff], 1, { up: -3, speed: 0.6, life: 1.2, g: 1, size: 0.6 });
      if (L === 'volt' && rnd() < 0.1) { const a = rnd() * 6.28, q = z.p.clone().add(V(Math.cos(a) * z.r * 0.8, 0.3 + rnd(), Math.sin(a) * z.r * 0.8)); bolt(q, q.clone().add(V((rnd() - 0.5) * 1.4, rnd() * 1.2, (rnd() - 0.5) * 1.4)), 0xffe53b, 0.15, 0.05, { fork: 0, n: 4 }); }
      if ((L === 'clock' || L === 'dusk') && rnd() < 0.5) burst(z.p.clone().add(V((rnd() - 0.5) * z.r * 1.6, 0.1, (rnd() - 0.5) * z.r * 1.6)), LOOK[L], 1, { up: 0.8, speed: 0.3, life: 0.8, g: -0.4, add: true, size: 0.7 });
      if ((z.next -= dt) <= 0) { z.next = z.every; z.o.fn?.(z.p); }
    }
    for (let i = WALLS.length - 1; i >= 0; i--) {   // the stone wall rises, holds shadows back, sinks
      const w = WALLS[i]; w.t += dt; const left = w.until - clock;
      w.m.scale.y = left < 0.5 ? Math.max(0.01, left / 0.5) : Math.min(1, w.t / 0.25);
      for (const e of ADV.foes) { if (e.gone || e.dummy) continue; const dx = e.x - w.x, dz = e.z - w.z, d = Math.hypot(dx, dz); if (d < 0.95 && d > 1e-3) { e.x = w.x + dx / d * 0.95; e.z = w.z + dz / d * 0.95; } }
      if (left <= 0) { scene.remove(w.m); WALLS.splice(i, 1); }
    }
    for (const e of ADV.foes) {   // fire, poison and bleeding keep eating
      if (!(e.burn > 0) || e.gone || e.dummy) continue;
      e.burn -= dt; if (rnd() < dt * 9) burst(V(e.x + (rnd() - 0.5) * 0.5, e.y + 0.5 * e.sc, e.z + (rnd() - 0.5) * 0.5), e.burnC || LOOK.fire, 1, { up: 1.4, life: 0.5, add: true, size: 0.6, g: -1 });
      if ((e.burnT = (e.burnT || 0) - dt) <= 0) { e.burnT = 0.5; ADV.damage(e, 0.12, e, 'dot', null); }
    }
    if (SH) { if (SH.until < clock) { SH = null; shM.visible = false; } else { shM.position.copy(P.pos).add(V(0, 1, 0)); shM.material.opacity = 0.18 + Math.sin(clock * 6) * 0.04; } }
    if (buffOn('rage') && rnd() < 0.4) burst(P.pos.clone().add(V((rnd() - 0.5) * 0.6, 0.4 + rnd(), (rnd() - 0.5) * 0.6)), LOOK.rage, 1, { up: 1.2, life: 0.5, add: true, size: 0.6, g: -1 });
    if (buffOn('armor') && rnd() < 0.3) burst(P.pos.clone().add(V((rnd() - 0.5) * 0.7, 0.3 + rnd(), (rnd() - 0.5) * 0.7)), LOOK.earth, 1, { up: 0.4, life: 0.6, size: 0.6 });
    // v24: helpers, portals, the past for the rewind, the veil and the ward
    tickAllies(dt);
    if (PORT) {
      if (PORT.until < clock || P.state !== 'play') endPortals();
      else for (const [g, o] of [[PORT.a, PORT.b], [PORT.b, PORT.a]]) {
        const s = Math.min(1, (clock - PORT.t0) / 0.3) * Math.min(1, (PORT.until - clock) / 0.4); g.scale.setScalar(Math.max(0.01, s)); g.children[0].rotation.z += dt * 2; g.children[1].rotation.z -= dt;
        const d = Math.hypot(P.pos.x - g.position.x, P.pos.z - g.position.z);
        if (PORT.lock === g) { if (d > 1.7) PORT.lock = null; }
        else if (d < 0.9 && !P.ride && Math.abs(P.pos.y - g.position.y) < 2.2) { P.pos.set(o.position.x, groundAt(o.position.x, o.position.z, o.position.y + 2), o.position.z); PORT.lock = o; burst(o.position.clone().add(V(0, 1.1, 0)), LOOK.star, 14, { up: 1, speed: 3, life: 0.5, add: true }); SFX.play('warp'); break; }
      }
    }
    if ((pastT -= dt) <= 0 && P.state === 'play') { pastT = 0.1; PAST.push([P.pos.x, P.pos.y, P.pos.z, A().hp]); if (PAST.length > 31) PAST.shift(); }
    { const v = buffOn('veil'); if (v || VEIL) veilLook(v); if (v && rnd() < 0.25) burst(P.pos.clone().add(V((rnd() - 0.5) * 0.7, 0.3 + rnd() * 1.3, (rnd() - 0.5) * 0.7)), LOOK.dusk, 1, { up: 0.5, life: 0.7, add: true, size: 0.6, g: -0.4 }); }
    if (buffOn('ward') && rnd() < 0.25) burst(P.pos.clone().add(V((rnd() - 0.5) * 0.8, 0.2 + rnd() * 1.4, (rnd() - 0.5) * 0.8)), LOOK.leaf, 1, { up: 0.8, life: 0.7, add: true, size: 0.5, g: -0.5 });
    if (Math.abs(P.pos.x - SPIRIT.x) < 90 && Math.abs(P.pos.z - SPIRIT.z) < 90) { SPIRIT.crystal.rotation.y += dt * 0.9; SPIRIT.crystal.position.y = 1.55 + Math.sin(clock * 1.5) * 0.12; }
    renderBtns();
  }
  function onLevel(k, l) {   // a level of practice that opens a skill says so
    const kit = KITS[k]; if (!kit) return '';
    for (const s of ['q', 'w', 'e']) for (const i of [0, 1]) if (NEED[s][i] === l) { const sk = kit[s][i], si = ['q', 'w', 'e'].indexOf(s); renderBtns(true); return `Ново умение: ${sk.i} ${sk.n} (${TOUCH ? 'кръгъл бутон ' + (si + 1) : ['Q', 'R', 'X'][si]}).${i ? ' Избери го в ⚔️ Оръжия.' : ''}`; }
    return '';
  }
  SK_V24 = { foeAI, onDeal, calmMul, learnArt, touchSpirit, spiritLabel, charm, allies: ALLIES, spirit: SPIRIT, buffs, past: PAST, get portals() { return PORT; }, walls: WALLS, zones: ZONES };   // v24: merged into SK right after it is made
  return { onLevel, update, use, basic, absorb, speedMul, kitOf, armsHTML, bindArms, renderBtns, KITS, SCHOOL, KNAME, thrust: (c, l) => thrust(c, l), buffOn, cd, missiles: MS };
})();
Object.defineProperties(SK, Object.getOwnPropertyDescriptors(SK_V24));   // v24

// ---------------- camera, loop ----------------
const camTarget = new V3();
let camNear = 9, camArm = 6;   // camArm: the arm after walls (snaps in, eases out); camNear: last frame's, to hide her when the lens is at her head
let last = performance.now(), clock = 0;
const perf = { sum: 0, n: 0 };
function watchPerf(raw) {
  perf.sum += raw; perf.n++; if (perf.sum < 2) return;
  const avg = perf.sum / perf.n; perf.sum = 0; perf.n = 0;
  $('fps').textContent = `${Math.round(1 / avg)} FPS`;
  // phones in the Claude app often run at a steady 30 fps: that is fine, keep the picture sharp
  const floor = Math.min(devicePixelRatio, 1.25), now = performance.now();
  if (now - (perf.lastChange || 0) < 8000) return;   // change quality rarely, so the picture does not pump
  perf.lastChange = now;
  if (avg > 1 / 24 && pixScale > floor) { pixScale = Math.max(floor, pixScale - 0.25); renderer.setPixelRatio(pixScale); }
  else if (avg < 1 / 45 && pixScale < pixMax) { pixScale = Math.min(pixMax, pixScale + 0.25); renderer.setPixelRatio(pixScale); }
  else if (avg > 1 / 12 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sunL.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
}
function loop(now) {
  requestAnimationFrame(loop);   // first: whatever happens below, the next frame comes
  const raw = Math.min(0.1, (now - last) / 1000); last = now;
  guard('perf', watchPerf, raw);
  guard('draw', updateDraw, raw);
  rawDt = raw; let slow = DR.on ? 0.3 : 1; if (hitStop > 0) { hitStop -= raw; slow *= 0.05; }
  if (!window.__cz?.hold) guard('frame', frame, raw * slow);
}
function frame(dt, draw = true) {
  const n = Math.max(1, Math.ceil(dt * 60 - 1e-6)), sdt = dt / n;
  for (let i = 0; i < n; i++) { clock += sdt; guard('update', update, sdt); }
  guard('world', updateWorld, dt, clock); guard('proj', updateProj, dt); guard('magic', updateMagic, dt); guard('fx', updateFX, dt); guard('bub', BUB.update, dt); guard('adv', ADV.update, dt); guard('pets', PETS.update, dt); guard('craft', CRAFT.update, dt); guard('sys', SYS.update, dt); guard('food', FOOD.update, dt); guard('sk', SK.update, dt); tapped.clear(); guard('npc', updateNPC, dt); guard('ff', updateFireflies, clock);
  guard('town', TOWN.update, dt);   // v24: far village houses drawn as one mesh each
  try {
  HANDS.restore(); mixer.update(dt); PK.afterMixer();   // hands: put back what the last frame bent, then let the clip move her
  anchor.position.copy(rootBone.position).negate(); anchor.position.y = PK.rm() ? -rootBone.position.y : 0;   // a climb's rise is in her position, not twice in the body
  player.position.copy(P.pos); player.rotation.y = P.yaw + HANDS.yawOff; if (P.ride) player.position.y += PETS.saddle();
  {   // the rider leans with her animal; swimming she rolls with each stroke, noses down to dive and bobs; running she leans in and banks
    const m = P.ride ? PETS.rideFx() : null, turn = angDiff(P.yaw, P.lastYaw ?? P.yaw) / Math.max(dt, 1e-3); P.lastYaw = P.yaw;
    const wantX = m ? 0.18 + (m.gal || 0) * 0.22 + (m.ridePitch || 0) * 0.8 : 0, wantZ = m ? clamp(-turn * 0.08, -0.3, 0.3) : 0;
    player.rotation.x = lerp(player.rotation.x, wantX, Math.min(1, 8 * dt)); player.rotation.z = lerp(player.rotation.z, wantZ, Math.min(1, 6 * dt));
    const v = Math.hypot(P.vel.x, P.vel.z), acc = (v - (P.lastV ?? v)) / Math.max(dt, 1e-3); P.lastV = v;
    let px = 0, rz = 0, bob = 0;
    if (P.swim && cur) {
      const ph = cur.time / cur.getClip().duration * Math.PI * 2;
      if (curName === 'Swim_Fwd_Loop') { rz = Math.sin(ph) * 0.22 + clamp(-turn * 0.12, -0.35, 0.35); bob = P.subm ? 0 : Math.sin(ph * 2) * 0.05; px = P.subm ? clamp(-(P.swimV || 0) * 0.28, -0.55, 0.55) : -0.12; }   // the clip is prone: +x tips her head down
      else { bob = Math.sin(clock * 2.4) * 0.06; rz = Math.sin(clock * 1.2) * 0.05; }   // treading water
    } else if (!P.air && !P.act && !P.ride && v > 2.5) { px = clamp(v / 7, 0, 1) * 0.1 + clamp(acc * 0.015, -0.1, 0.12); rz = clamp(-turn * v * 0.012, -0.22, 0.22); }
    tilt.rotation.x = lerp(tilt.rotation.x, px, Math.min(1, 7 * dt));                       // tilt pivots at the hips; PK only uses tilt.rotation.z
    if (!P.air && !PK.on()) spin.rotation.z = lerp(spin.rotation.z, rz, Math.min(1, 8 * dt));   // spin belongs to PK only during air flips
    player.position.y += bob;
    P.squash = (P.squash || 0) * Math.pow(0.002, dt); player.scale.set(1 + P.squash * 0.5, 1 - P.squash, 1 + P.squash * 0.5);
  }
  if (P.swim) {   // bubbles from her under the water; strokes splash and a wake spreads at the surface
    const f = fwdOf(P.yaw), hsw = Math.hypot(P.vel.x, P.vel.z);
    if (P.subm) { P.bubT = (P.bubT || 0) - dt; if (P.bubT < 0) { P.bubT = hsw > 0.5 ? 0.045 : 0.25; BUB.emit(P.pos.x - f.x * 0.6 + (Math.random() - 0.5) * 0.3, P.pos.y + 0.9 + Math.random() * 0.3, P.pos.z - f.z * 0.6 + (Math.random() - 0.5) * 0.3); }
      if (Math.random() < dt * 0.3) SFX.play('bubble'); }   // muffled by the lowpass: a soft blub
    else if (curName === 'Swim_Fwd_Loop' && cur) {
      const half = Math.floor(cur.time / cur.getClip().duration * 2);   // two strokes per loop
      if (half !== P.strokeH) { P.strokeH = half; const sd = half ? 0.35 : -0.35, q = new V3(P.pos.x + f.x * 0.8 + f.z * sd, WATER + 0.05, P.pos.z + f.z * 0.8 - f.x * sd);
        burst(q, [0xffffff, 0xdff6ff], 4, { up: 1.8, speed: 1.2, life: 0.45, g: 12, size: 0.45 }); wake(q, 0.9, 0.6, 0.5); }
      P.wakeT = (P.wakeT || 0) - dt; if (P.wakeT < 0 && hsw > 0.8) { P.wakeT = 0.32; wake(P.pos, 2.2, 1.1, 0.45); }
    }
  }
  bubbleMesh.visible = P.bubble > 0; if (bubbleMesh.visible) bubbleMesh.position.copy(P.pos).add(new V3(0, 0.95, 0));
  const pov = CAM.mode === 'first' || camNear < 0.6;   // through her eyes, or a wall has pushed the lens up to her head
  if (headBone) headBone.scale.setScalar(pov ? 0.001 : 1);
  for (const h of hair) (h.mesh || h).visible = !pov;
  for (const o of HERO_MESH) { o.visible = !pov; if (o.userData.ink) o.userData.ink.visible = o.visible; }   // through her eyes: no body or ink shell in front of the lens
  PK.pose(dt);
  { const f = TOUCH && !P.air && !PK.on() && Math.hypot(P.vel.x, P.vel.z) > 5; if (document.body.classList.contains('fast') !== f) document.body.classList.toggle('fast', f); }   // the slide button shows on the run
  { const sw = TOUCH && P.swim; if (document.body.classList.contains('swim') !== sw) { document.body.classList.toggle('swim', sw); const b = document.querySelector('.tb.sld'); if (b) b.textContent = sw ? 'Гмурни' : 'Плъзни'; } }   // in the water the slide button dives
  scene.updateMatrixWorld();
  if (P.act?.bow && P.act.aim) HANDS.B.aim.copy(P.act.aim()).sub(P.pos).setY(P.act.aim().y - P.pos.y - 1.4);   // where the arrow should go, from her chest
  guard('hands', () => HANDS.apply(dt, ADV.handsWant(), ADV.held()));
  updateHair(dt);
  updateGhost(); updateSites(dt); updateAim(dt);
  if (P.charge > 0 && (P.act?.name === 'OverhandThrow' || P.act?.name === 'Spell_Simple_Shoot') && handBone) { handBone.getWorldPosition(proj.hand.position); proj.hand.visible = true; proj.hand.material.color.copy(runeColor(proj.runes.length && proj.on ? proj.runes : P.castR || ['wind'])); proj.hand.scale.setScalar(0.3 + P.act.t * 2.2); if (rnd() < 0.5) burst(proj.hand.position, proj.hand.material.color.getHex(), 1, { up: 0.5, speed: 1.2, life: 0.35, g: 0, add: true, size: 0.7 }); } else proj.hand.visible = false;
  { let fd = 0; for (const q of pieces) if ((q.type === 'fire' || q.type === 'hearth') && q.lit) fd = Math.max(fd, 1 - Math.hypot(q.x - P.pos.x, q.z - P.pos.z) / 9); SFX.tick(dt, { night: W.night, fire: fd, high: clamp((P.pos.y - 8) / 20, 0, 1), spd: P.vel.length() }); }
  // camera: follow behind her when she moves and nobody is turning the camera
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if ((BM.on || P.ride) && CAM.mode !== 'third') setCamMode('third');
  if (PL.on && panelOpen()) document.exitPointerLock();   // every panel needs the cursor back
  if (CAM.mode === 'third' && !PL.on && performance.now() - lastMouse > (TOUCH ? 900 : 1600) && hs > 1 && !P.act) camYaw += angDiff(P.yaw + Math.PI, camYaw) * Math.min(1, 0.9 * dt);
  if (DEMO.L && DEMO.phase === 'show' && DEMO.a && DEMO.t < 2 && performance.now() - lastMouse > 400) camYaw += angDiff(Math.atan2(P.pos.x - DEMO.a.x, P.pos.z - DEMO.a.z), camYaw) * Math.min(1, 3 * dt);   // a lesson starts: the view turns to the teacher, so the showing is not behind her back
  P.sneakK = lerp(P.sneakK || 0, P.sneak ? 1 : 0, Math.min(1, 10 * dt));   // sneaking: eyes and camera a quarter of a metre lower
  camTarget.lerp(new V3(P.pos.x, P.pos.y + (P.ride ? 2.4 : 1.5) - 0.25 * P.sneakK, P.pos.z), Math.min(1, 8 * dt));
  const want = BM.on ? Math.max(camDist, 9) : P.ride ? Math.max(camDist, 6.5) : camDist;
  if (BM.on && !dragging && performance.now() - lastMouse > 1500) camPitch = lerp(camPitch, Math.max(camPitch, 0.62), Math.min(1, 2 * dt));
  camDistNow = lerp(camDistNow, want, Math.min(1, 4 * dt));
  const pitch = P.subm && CAM.mode !== 'first' ? Math.min(camPitch, 0.12) : camPitch;   // level with her under the water, so the surface shows overhead
  const dir = new V3(Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(camYaw) * Math.cos(pitch));
  if (CAM.mode === 'first') {   // through her eyes: the body turns with the view, the head is hidden
    if (!P.act && !PK.on()) P.yaw = camYaw + Math.PI;
    camNear = 9; camArm = camDistNow;
    eyeY = lerp(eyeY ?? P.pos.y, P.pos.y, Math.min(1, 6 * dt));
    camera.position.set(P.pos.x, eyeY + 1.52 - 0.25 * P.sneakK, P.pos.z).addScaledVector(fwdOf(P.yaw), 0.12);
    if (P.swim && Math.abs(camera.position.y - WATER) < 0.3) camera.position.y = WATER + (camera.position.y < WATER ? -0.3 : 0.3);   // never on the waterline
    camera.lookAt(camera.position.clone().sub(dir));
  } else {
    if (CAM.mode === 'front' && !P.act && !PK.on()) P.yaw = camYaw;   // she faces the lens
    let dist = camDistNow;
    const floor = BM.on || BP.on ? 0.8 : 0.25, hit = (b) => { const t = segT(camTarget, camTarget.clone().addScaledVector(dir, dist), b); if (t !== null) dist = Math.max(floor, dist * t - 0.25); };
    const hk = Math.round(P.pos.x / CELL) + ',' + Math.round(P.pos.z / CELL); let inH = null;
    for (const h of houses) if (h.cells.has(hk) && P.pos.y < h.base + 2.4) inH = h;   // decided before the sweep: only the house she stands in lets the lens through
    for (const p of pieces) {   // indoors the camera slides in front of walls instead of going through them
      if (!p.boxes.length || Math.abs(p.x - camTarget.x) > dist + 2 || Math.abs(p.z - camTarget.z) > dist + 2) continue;
      for (const b of p.boxes) hit(b);
    }
    for (const b of ruinBoxes(camTarget.x, camTarget.z, dist + 1)) hit(b);
    for (const st of SITES) {   // her blueprint houses: walls and roof, open while she is inside
      if (!st.boxes || Math.abs(st.x - camTarget.x) > dist + 6 || Math.abs(st.z - camTarget.z) > dist + 6) continue;
      for (const b of st.boxes) hit(b); if (st.roofBox) hit(st.roofBox);
    }
    const roomIn = inH || SITE.room;   // indoors: a short arm under the ceiling, the room around her, never above the roof
    if (roomIn) dist = Math.min(dist, 2.9);
    camArm = dist < camArm ? dist : camArm + (dist - camArm) * (1 - Math.exp(-5 * dt));   // snap in at once, ease back out
    camera.position.copy(camTarget).addScaledVector(dir, camArm); camNear = camArm;
    if (roomIn) { const ceil = (inH ? inH.base : SITE.room.y) + 2.45; if (camera.position.y > ceil) camera.position.y = ceil; }
    const th = terrainH(camera.position.x, camera.position.z);
    if (P.subm && th + 0.5 < WATER - 0.35) camera.position.y = clamp(camera.position.y, th + 0.5, WATER - 0.35);   // stay under, never on the waterline
    else { const gy = Math.max(th, WATER) + 0.5; if (camera.position.y < gy) camera.position.y = gy; }
    camera.lookAt(camTarget);
  }
  if (Math.abs(tilt.rotation.z) > 0.01) camera.rotateZ(-tilt.rotation.z * 0.32);   // the view leans with her on a wall
  for (const c of Object.values(PETS.C)) {   // a pet between the lens and her steps out of the picture
    if (!c.root) continue; if (PETS.riding() && c === PETS.mountC()) { c.root.visible = true; continue; } const r = c.root.position, a = camera.position, b = camTarget;
    const ab = b.clone().sub(a), L2 = ab.lengthSq(), t = L2 ? clamp(r.clone().setY(r.y + 0.5).sub(a).dot(ab) / L2, 0, 1) : 0, d = a.clone().addScaledVector(ab, t).distanceTo(r.clone().setY(r.y + 0.5));
    c.root.visible = !(CAM.mode !== 'first' && ((t < 0.97 && d < 1.4 + 0.9 * (c.K.scale || 1)) || r.distanceTo(a) < 3.4));
  }
  for (const g of [npc.g, ...CRAFT.V.map((v) => v.g)]) {   // villagers step out of the shot too, so she is never hidden behind them
    if (!g) continue; const r = g.position.clone().setY(g.position.y + 1), a = camera.position, ab = camTarget.clone().sub(a), L2 = ab.lengthSq();
    const t = L2 ? clamp(r.clone().sub(a).dot(ab) / L2, 0, 1) : 0, d = a.clone().addScaledVector(ab, t).distanceTo(r);
    const hide = CAM.mode !== 'first' && ((t < 0.85 && d < 1.35) || g.position.distanceTo(a) < 1.8);
    g.visible = !hide; if (g.userData.ink) g.userData.ink.visible = !hide;
  }
  if (CAM.mode === 'first' || PL.on) {   // the dot in the middle aims: whatever is under it is her target
    if ((povT = (povT || 0) + 1) % 3 === 0) {
      const r = pickWorld(innerWidth / 2, innerHeight / 2); if (r) { ptr.p.copy(r.p); ptr.ok = true; ptr.src = 'mouse'; ptr.t = performance.now(); }
      ptr.obj = r?.obj || null; ptr.foe = null;
      const cd = camera.getWorldDirection(new V3()); let bt = 30;
      if (CAM.mode === 'first') for (const e of ADV.foes) { if (e.gone || ADV.wrongDummy(e)) continue; const a = ADV.foeAim(e).sub(camera.position), t = a.dot(cd); if (t < 0.3 || t > bt) continue; if (a.addScaledVector(cd, -t).length() < 0.55 * e.sc + 0.35) { bt = t; ptr.foe = e; ptr.p.copy(ADV.foeAim(e)); } }
      $('xhair').classList.toggle('hot', !!(ptr.foe || ptr.obj));
    }
  } else if (ptr.obj || ptr.foe) { ptr.obj = ptr.foe = null; $('xhair').classList.remove('hot'); }
  cutaway(dt);
  if (shakeA > 0) {   // smooth shake that fades on real time (it keeps fading through a hit freeze); in first person the view gets a small kick
    shakeA = Math.max(0, shakeA - 1.4 * rawDt); shT += rawDt * 30;
    const s = shakeA * shakeA, nz = (a, b) => 0.6 * Math.sin(shT * a + b) + 0.4 * Math.sin(shT * a * 2.1 + b * 2);
    if (CAM.mode === 'first') { camera.rotateX(nz(1.1, 1) * 0.014 * s); camera.rotateY(nz(1.3, 4) * 0.014 * s); }
    else { camera.position.x += nz(1.7, 0) * 0.18 * s; camera.position.y += nz(2.3, 3) * 0.12 * s; camera.rotateZ(nz(1.1, 5) * 0.02 * s); } }
  sky.position.copy(camera.position); BACK.update(dt);
  seaM.position.x = Math.round(camera.position.x / 10) * 10; seaM.position.z = Math.round(camera.position.z / 10) * 10;
  streamGround(); streamNature(); tuftRing(); ART.GR.uPl.value.copy(P.pos); GF.update(clock);
  guard('wheat', () => { WF.update(clock); WHEAT.tick(dt); });   // v24: the wheat field, the seed switch at a bed
  const L = W.lightDir || new V3(0, 1, 0);
  { const sn = 2 * SBOX / sunL.shadow.mapSize.x, tx = Math.round(P.pos.x / sn) * sn, tz = Math.round(P.pos.z / sn) * sn;   // snap to shadow texels: no crawling edges
    sunL.target.position.set(tx, P.pos.y, tz); sunL.position.copy(sunL.target.position).addScaledVector(L, 80); }
  VIEW.run();   // after the camera and the sun are placed: only what can be seen goes to the GPU
  guard('cull', TOWN.cull);   // v24: villagers she cannot see are not drawn
  blob.position.set(P.pos.x, groundAt(P.pos.x, P.pos.z, P.pos.y + 0.2) + 0.03, P.pos.z); blob.visible = !renderer.shadowMap.enabled && !P.swim;
  // ui timers
  toastT -= dt; if (toastT < 0 && $('toast').innerHTML) $('toast').innerHTML = '';
  toastHold -= dt; if (toastHold <= 0 && TQ.length) { const [a, b] = TQ.shift(); toast(a, b); }
  sayT -= dt; if (sayT < 0) $('say').classList.remove('on');
  const hr = Math.floor(W.t * 24), mn = Math.floor((W.t * 24 - hr) * 6) * 10;
  const ct = `Ден ${W.day} · ${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')} ${W.night > 0.5 ? '🌙' : '☀️'}`;
  if ($('clock').textContent !== ct) $('clock').textContent = ct;
  saveT += dt; if (saveT > 20) { saveT = 0; save(); }
  if (qi < QUESTS.length && QUESTS[qi].started && (clock * 2 | 0) !== ((clock - dt) * 2 | 0)) renderQuest();
  UW.set(camera.position.y < WATER - 0.02, WATER - camera.position.y);
  } catch (e) { czErr(e, 'view'); }
  if (draw) renderer.render(scene, camera);
}

// debug handle for automated checks
window.__cz = { SK, FOOD, SYS, get clock() { return clock; }, scene, anchor, THREE, HANDS, LIFE, npc, VHOME, VSEATS, boxesNear, bridgeAt, BRIDGES, ROADNET, NAV, ESC, footOf, whyNotFree, startAct, get curName() { return curName; }, get handBone() { return handBone; }, BEAMS: BEAM, guideTarget, destinations, GUIDED, GF, VIEW, ART, renderer, sunL, hemi, POOLS, CHUNKS, FAR, streamGround, streamNature, tuftRing, heightFn, PK, RUINS, probe, near, cells, SITES, KIT, BP, SITE, siteCheck, startBlueprint, endBlueprint, rotBlueprint, confirmSite, loadKit, openSite, removeSite: (id) => removeSite(siteById(id)), deliverAll: (id) => deliver(siteById(id)), buildStage: (id, now) => buildStage(siteById(id), now), relevel, whyNot, buildTarget, placeAtTarget, removeAtTarget, aimRet, ZONES, MG, FLOES, RUNES, worldSpell, bolt, skyBolt, dome, beam, voidDisc, crystals, boom, clockDisc, DEMO, startLesson, questLesson, drillLesson,  makePiece, CRAFT, SYS, tapped, fitRoofs, P, inv, nodes, pieces, keys, pressed, W, learned, found, QUESTS, get qi() { return qi; }, set qi(v) { qi = v; }, BM, npc, ADV, PETS, sel: (r) => { sel = r; }, get selv() { return sel; }, recognize, openDraw, DR, startCast, pickWorld, worldTap, ptr, camera, HB, AIM, CAM, PL, setCamMode, hbSelect, hbRemove, saveSpell, get touch() { return TOUCH; }, setTouch, KNOWN, SEEN, BAG, GK, ic, openInv: (on = true) => CRAFT.openInv(on), give: (k, n = 1) => { if (!(k in inv)) return false; give(k, n); save(); return inv[k]; },
  primary(down) { if (down) { keys.add('KeyG'); primary(true); } else { keys.delete('KeyG'); primary(false); } },   // press (true) and release (false) of the primary action
  terrainH, pieceBase, SFX, fxo, UW, splash, seaM, get shakeA() { return shakeA; }, resolveSpell, interactTarget, talk, ESC, TUT, hintFor, fallbackLine, bedRecap, skipTo, surfAt, get camArm() { return camArm; }, get camNear() { return camNear; }, touchReset: () => touchReset(), get toastQ() { return TQ; }, toast,
  step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) { rawDt = dt; frame(dt, i === n - 1); } },
  setCam(y, p, d) { if (d) camDist = d; camYaw = y; if (p !== undefined) camPitch = p; },
  hold: false,
  sim(hold, secs, taps = {}) { keys.clear(); hold.forEach((k) => keys.add(k)); const log = []; let ls = '';
    for (let i = 0; i < Math.round(secs * 60); i++) { const t = i / 60; for (const [k, at] of Object.entries(taps)) for (const a of [].concat(at)) if (Math.abs(t - a) < 1 / 120) pressed.add(k);
      this.step(1); const s = `${P.act?.name || ''}|${P.air ? 'air' : P.swim ? 'swim' : 'ground'}`; if (s !== ls) { log.push(`${t.toFixed(2)} ${s} (${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)})`); ls = s; } }
    keys.clear(); return log.join('\n'); },
};
window.__cz.TOWN = TOWN; window.__cz.PLOT = PLOT;   // v24
Object.assign(window.__cz, { WF, WHEAT });   // v24: the wheat field, reaping, wheat beds, flour and bread
Object.assign(window.__cz, { ROADS, roadD, roadGrade, GRADE, PIERS, SIGNS, GATES, crPath });   // v24: the roads
