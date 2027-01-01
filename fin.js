// v76: the last step of the picture. The world is drawn into a picture of its own (four looks per dot, so edges are smooth) at whatever sharpness the phone can hold, and is then laid on the screen at the screen's full size:
// every edge is followed along its own direction (the way of AMD's FSR 1, MIT licence: a 12-point look round each dot), lightly sharpened, and never brighter or darker than what stands there. Names and bubbles come after it, at the screen's own sharpness.
// It also carries the land's own tint (it used to be a CSS filter: one more full pass over the page) and a hair of noise, so the sky has no stripes
export function makeFin(THREE, renderer, { on = true, out = 2, msaa = 4 } = {}) {
  const gl = renderer.getContext(), self = { on, out, scale: 1, W: 0, H: 0, rt: null, sharp: 0.55, sat: 1, hue: 0, night: 0, mode: 0, warp: null, overlay: [], frames: 0, glow: 0 };   // glow: how much bright things shine into the air round them (lamps, windows, fireflies, by night); 0: that work is not done at all
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), flat = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; flat.add(quad); self.depth = false;
  const U = { uT: { value: null }, uZ: { value: null }, uIn: { value: new THREE.Vector4() }, uOut: { value: new THREE.Vector2() }, uSharp: { value: 0.5 }, uTint: { value: new THREE.Matrix3() }, uOld: { value: new THREE.Matrix4() }, uNew: { value: new THREE.Matrix4() }, uG: { value: null }, uGlow: { value: 0 }, uLift: { value: new THREE.Vector3() } };
  const FS = (warp, shine) => `precision highp float; precision highp sampler2D; uniform sampler2D uT; uniform vec4 uIn; uniform vec2 uOut; uniform float uSharp; uniform mat3 uTint; uniform vec3 uLift; out vec4 oC;
    ${warp ? 'uniform sampler2D uZ; uniform mat4 uOld, uNew;' : ''} ${shine ? 'uniform sampler2D uG; uniform float uGlow;' : ''}
    float lum(vec3 c) { return c.g + 0.5 * (c.r + c.b); }
    void edge(inout vec2 d, inout float n, float w, float A, float B, float C, float D, float E) {
      float x = D - B, y = E - A, lx = clamp(abs(x) / max(max(abs(D - C), abs(C - B)), 1e-5), 0.0, 1.0), ly = clamp(abs(y) / max(max(abs(E - C), abs(C - A)), 1e-5), 0.0, 1.0);
      d += vec2(x, y) * w; n += (lx * lx + ly * ly) * w; }
    vec3 aC; float aW;
    void tap(vec2 o, vec2 d, vec2 k, float lob, float clp, vec3 c) { vec2 v = vec2(dot(o, d), dot(o, vec2(-d.y, d.x))) * k; float q = min(dot(v, v), clp), b = 0.4 * q - 1.0, a = lob * q - 1.0; b = 1.5625 * b * b - 0.5625; float w = b * a * a; aC += c * w; aW += w; }
    void main() {
      vec2 uv = gl_FragCoord.xy / uOut;
      ${warp ? `{ vec2 p = uv * 2.0 - 1.0, s = p, q; float zn = 1.0;   // where this dot stood when the picture was taken: looked for in three steps
        #define WP(at, z) { vec4 X = uOld * vec4(at, (z) * 2.0 - 1.0, 1.0); X = uNew * vec4(X.xyz / X.w, 1.0); q = X.xy / X.w; }
        for (int i = 0; i < 3; i++) { float z = textureLod(uZ, clamp(s * 0.5 + 0.5, 0.0, 1.0), 0.0).r; zn = min(zn, z); WP(s, z) s += p - q; }
        { float z = textureLod(uZ, clamp(s * 0.5 + 0.5, 0.0, 1.0), 0.0).r; WP(s, z) vec2 e = (q - p) * uIn.xy * 0.5; if (dot(e, e) > 4.0) { WP(p, min(z, zn)) s = p * 2.0 - q; } }   // nothing was seen there, a nearer thing stood before it: what lies right beside that thing fills the gap
        uv = abs(s * 0.5 + 0.5); uv = clamp(1.0 - abs(1.0 - uv), 0.5 / uIn.xy, 1.0 - 0.5 / uIn.xy); }   // past the picture's edge: its mirror, for one frame` : ''}
      vec2 P = uv * uIn.xy - 0.5, f = floor(P), p = P - f; ivec2 b0 = ivec2(f), M = ivec2(uIn.xy) - 1;
      #define T(x, y) texelFetch(uT, clamp(b0 + ivec2(x, y), ivec2(0), M), 0).rgb
      vec3 F = T(0, 0), G = T(1, 0), J = T(0, 1), K = T(1, 1), c; float lF = lum(F), lG = lum(G), lJ = lum(J), lK = lum(K);
      vec3 lo = min(min(F, G), min(J, K)), hi = max(max(F, G), max(J, K)), df = hi - lo;
      if (max(df.r, max(df.g, df.b)) < 0.014) c = mix(mix(F, G, p.x), mix(J, K, p.x), p.y);   // sky and smooth walls: nothing to follow
      else {
      vec3 B = T(0, -1), C = T(1, -1), E = T(-1, 0), H = T(2, 0), I = T(-1, 1), L = T(2, 1), N = T(0, 2), O = T(1, 2);
      float lB = lum(B), lC = lum(C), lE = lum(E), lH = lum(H), lI = lum(I), lL = lum(L), lN = lum(N), lO = lum(O);
      vec2 d = vec2(0.0); float n = 0.0;
      edge(d, n, (1.0 - p.x) * (1.0 - p.y), lB, lE, lF, lG, lJ); edge(d, n, p.x * (1.0 - p.y), lC, lF, lG, lH, lK);
      edge(d, n, (1.0 - p.x) * p.y, lF, lI, lJ, lK, lN); edge(d, n, p.x * p.y, lG, lJ, lK, lL, lO);
      float r = dot(d, d); d = r < 3.05e-5 ? vec2(1.0, 0.0) : d * inversesqrt(r); n *= 0.5; n *= n;
      float st = 1.0 / max(abs(d.x), abs(d.y)), lob = 0.5 - 0.29 * n, clp = 1.0 / lob; vec2 k = vec2(1.0 + (st - 1.0) * n, 1.0 - 0.5 * n);
      aC = vec3(0.0); aW = 0.0;
      tap(vec2(0.0, -1.0) - p, d, k, lob, clp, B); tap(vec2(1.0, -1.0) - p, d, k, lob, clp, C); tap(vec2(-1.0, 1.0) - p, d, k, lob, clp, I); tap(vec2(0.0, 1.0) - p, d, k, lob, clp, J);
      tap(-p, d, k, lob, clp, F); tap(vec2(-1.0, 0.0) - p, d, k, lob, clp, E); tap(vec2(1.0, 1.0) - p, d, k, lob, clp, K); tap(vec2(2.0, 1.0) - p, d, k, lob, clp, L);
      tap(vec2(2.0, 0.0) - p, d, k, lob, clp, H); tap(vec2(1.0, 0.0) - p, d, k, lob, clp, G); tap(vec2(1.0, 2.0) - p, d, k, lob, clp, O); tap(vec2(0.0, 2.0) - p, d, k, lob, clp, N);
      c = aC / aW;
      vec3 m = (B + C + E + H + I + L + N + O) * 0.0625 + (F + G + J + K) * 0.125; vec3 rim = (hi - lo) * 0.18 * uSharp;   // what is round it: the dot steps a little away from that
      c = clamp(c + (c - m) * uSharp, lo - rim, hi + rim);
      }
      ${shine ? 'float lit = smoothstep(0.34, 0.72, max(c.r, c.g)); c = mix(uTint * c + uLift * (1.0 - c), c, lit); vec3 gl = textureLod(uG, uv, 0.0).rgb; gl *= uGlow * (1.0 - smoothstep(0.25, 0.7, max(gl.r, gl.g))); c += gl * vec3(1.1, 0.96, 0.8) * (1.0 - c * 0.6); /* lamps and what they light keep their warm colour, the rest is moonlit */' : 'c = uTint * c + uLift * (1.0 - c);'}
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      oC = vec4(clamp(c, 0.0, 1.0), 1.0); }`;
  self.Z = U.uZ; self.OUT = U.uOut;
  const mk = (warp, shine) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position, 1.0); }', fragmentShader: FS(warp, shine) });
  const plain = mk(false, false), MATS = [plain, null, null, null]; const matOf = (w, g) => MATS[(w ? 1 : 0) + (g ? 2 : 0)] ||= mk(w, g);
  // the glow: what is bright is taken out at a quarter of the size, spread sideways and then up and down at an eighth, and laid over the picture softly
  const GV = 'in vec3 position; out vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position, 1.0); }', GU = { uS: { value: null }, uD: { value: new THREE.Vector2() } }, gm = (f) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: GU, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: GV, fragmentShader: `precision highp float; uniform sampler2D uS; uniform vec2 uD; in vec2 v; out vec4 o; ${f}` });
  let gB = null; const pick = gm('vec3 g(vec2 q) { vec3 c = textureLod(uS, v + q * uD, 0.0).rgb; float m = max(c.r, max(c.g, c.b)); return c * smoothstep(0.6, 0.95, m); } void main() { o = vec4((g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0))) * 0.25, 1.0); }'),
    wide = gm('void main() { vec3 c = textureLod(uS, v, 0.0).rgb * 0.1964826; c += (textureLod(uS, v + uD * 1.4117647, 0.0).rgb + textureLod(uS, v - uD * 1.4117647, 0.0).rgb) * 0.2969069; c += (textureLod(uS, v + uD * 3.2941176, 0.0).rgb + textureLod(uS, v - uD * 3.2941176, 0.0).rgb) * 0.0944704; c += (textureLod(uS, v + uD * 5.1764706, 0.0).rgb + textureLod(uS, v - uD * 5.1764706, 0.0).rgb) * 0.0103814; o = vec4(c, 1.0); }');
  function pass(mat, src, dst, x, y) { quad.material = mat; GU.uS.value = src; GU.uD.value.set(x, y); renderer.setRenderTarget(dst); renderer.render(flat, cam); }
  function shineUp() {
    const w = Math.max(4, Math.round(self.W / 2.4)), h = Math.max(4, Math.round(self.H / 2.4)), R = (a, b) => new THREE.WebGLRenderTarget(a, b, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (!gB || gB[0].width !== w || gB[0].height !== h) { gB?.forEach((r) => r.dispose()); gB = [R(w, h), R(w >> 1, h >> 1), R(w >> 1, h >> 1)]; }
    pass(pick, self.rt.texture, gB[0], 1 / self.rt.width, 1 / self.rt.height); pass(wide, gB[0].texture, gB[1], 1.3 / gB[1].width, 0); pass(wide, gB[1].texture, gB[2], 0, 1.3 / gB[1].height); U.uG.value = gB[2].texture; U.uGlow.value = self.glow; }
  function make(w, h) {
    self.rt?.dispose(); const z = new THREE.DepthTexture(w, h, THREE.UnsignedIntType), rt = self.rt = new THREE.WebGLRenderTarget(w, h, { samples: msaa, internalFormat: 'RGBA8', depthTexture: self.depth ? z : null, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rt.resolveDepthBuffer = !!self.depth; rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace;   // the same colours, tone and shaders as straight on the screen
    renderer.initRenderTarget(rt); U.uT.value = rt.texture; U.uZ.value = self.depth ? z : null; U.uIn.value.set(w, h, 1 / w, 1 / h); }
  function tint() {   // saturation and hue, as CSS works them out
    const s = self.sat, a = self.hue * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), A = new THREE.Matrix3().set(0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s);
    const B = new THREE.Matrix3().set(0.213 + c * 0.787 - n * 0.213, 0.715 - c * 0.715 - n * 0.715, 0.072 - c * 0.072 + n * 0.928, 0.213 - c * 0.213 + n * 0.143, 0.715 + c * 0.285 + n * 0.14, 0.072 - c * 0.072 - n * 0.283, 0.213 - c * 0.213 - n * 0.787, 0.715 - c * 0.715 + n * 0.715, 0.072 + c * 0.928 + n * 0.072);
    const n2 = self.night, k = 0.2 * n2, D = new THREE.Matrix3().set(1 - 0.79 * k, 0.72 * k, 0.07 * k, 0.21 * k, 1 - 0.28 * k, 0.07 * k, 0.21 * k, 0.72 * k, 1 - 0.93 * k), M = new THREE.Matrix3().set(1 - 0.04 * n2, 0, 0, 0, 1 + 0.02 * n2, 0, 0, 0, 1 + 0.2 * n2);   // by night the eye sees less colour and more blue
    U.uTint.value.multiplyMatrices(B, A).premultiply(D).premultiply(M); U.uLift.value.set(0.008, 0.018, 0.05).multiplyScalar(n2); }
  tint();
  Object.assign(self, {
    size(W, H) { self.W = W; self.H = H; const o = self.on ? self.out : self.scale; renderer.setPixelRatio(o); renderer.setSize(W, H, false); if (self.on) self.fit(); },
    fit() { const w = Math.max(2, Math.round(self.W * self.scale)), h = Math.max(2, Math.round(self.H * self.scale)); if (!self.rt || self.rt.width !== w || self.rt.height !== h) make(w, h); },
    set(scale) { self.scale = scale; if (self.on) self.fit(); else renderer.setPixelRatio(scale); },   // how sharp the world is drawn
    look(sat, hue) { if (sat !== self.sat || hue !== self.hue) { self.sat = sat; self.hue = hue; tint(); } },
    dark(n) { if (Math.abs(n - self.night) > 0.004 || (n !== self.night && (n === 0 || n === 1))) { self.night = n; tint(); } },   // how much night there is (0..1)
    get height() { return self.on && self.rt ? self.rt.height : renderer.domElement.height; },   // for things whose size is given in dots
    world(scene, camera) {   // the world, into its own picture
      if (!self.on) { renderer.render(scene, camera); return; }
      const was = renderer.getRenderTarget(); renderer.setRenderTarget(self.rt); renderer.render(scene, camera);
      const mb = renderer.properties.get(self.rt).__webglMultisampledFramebuffer; if (mb) { renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, mb); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }   // the four looks per dot are not needed any more: nothing to write back
      renderer.setRenderTarget(was); U.uOld.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); self.frames++; },
    screen(camera) {   // onto the screen
      if (!self.on) return; const moved = self.depth && camera, ac = renderer.autoClear, su = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      if (self.glow > 0.02) shineUp();
      quad.material = matOf(moved, self.glow > 0.02); if (moved) U.uNew.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      U.uSharp.value = self.sharp; renderer.getDrawingBufferSize(U.uOut.value); renderer.setRenderTarget(null); renderer.render(flat, cam); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = su; },
    draw(scene, camera) { self.world(scene, camera); self.screen(); },
    check() {   // can this phone draw into such a picture at all? If not, straight onto the screen as before
      if (!self.on) return; try { const w = self.rt, p = renderer.properties.get(w); for (const f of [p.__webglMultisampledFramebuffer, p.__webglFramebuffer]) if (f) { renderer.state.bindFramebuffer(gl.FRAMEBUFFER, f); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo'); } } catch (e) { console.warn('fin', e); self.on = false; } renderer.setRenderTarget(null); if (!self.on) self.size(self.W, self.H); } });
  return self;
}
