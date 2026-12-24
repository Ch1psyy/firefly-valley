// The cat girl: her own body (211 joints, up to eight on one point of skin) and her own recorded movements, one set for every weapon and tool.
// The rest of the game keeps calling the old movement names; pick() turns them into hers.
const LOCO = /^(Idle|Curious|Walk|Run|Sprint_Loop|Crouch_|Jump_Loop|Hold_|Stance_|Sword_Idle|.*_(sword|long|hammer|dagger|bow)_Loop)/;
// when the blow lands, in seconds of the clip, and when the next one may start
const HIT = { Sword_1: [0.27, 0.5], Sword_2: [0.29, 0.54], Sword_3: [0.79, 1.08], Slash: [0.5, 0.8], Hammer_1: [0.27, 0.55], Hammer_2: [0.29, 0.6], Hammer_3: [0.84, 1.05], Spear_1: [0.33, 0.58], Spear_2: [0.38, 0.72], Spear_3: [0.79, 1.08],
  Dagger_1: [0.21, 0.42], Dagger_2: [0.29, 0.5], Dagger_3: [0.27, 0.52], Bow_Shoot: [0.71, 1.0], Axe_Chop: [0.74, 1.0], Pick_Swing: [1.06, 1.25], Shovel_Dig: [0.42, 1.5], Hoe_Till: [0.62, 1.2], Punch_Jab: [0.21, 0.5], Punch_Cross: [0.29, 0.55], Melee_Hook: [0.25, 0.5], Staff_Cast: [0.21, 0.5] };
const KIND = { sword: 'sword', crystal: 'sword', spear: 'long', staff: 'long', hammer: 'hammer', dagger: 'dagger', bow: 'bow' };
const STANCE = { sword: 'Sword_Idle', crystal: 'Sword_Idle', spear: 'Stance_Spear', hammer: 'Stance_Hammer', dagger: 'Stance_Dagger', bow: 'Stance_Bow' };
const BLOW = { sword: ['Sword_1', 'Sword_2', 'Sword_3'], crystal: ['Sword_1', 'Sword_2', 'Sword_3'], hammer: ['Hammer_1', 'Hammer_2', 'Hammer_3'], spear: ['Spear_1', 'Spear_2', 'Spear_3'], dagger: ['Dagger_1', 'Dagger_2', 'Dagger_3'] };
const PACE = { sword: 1.12, crystal: 1.12, hammer: 0.86, spear: 1.05, dagger: 1.45 };

export function makeCat(THREE, { AV, loadModel, grad }) {
  const C = { on: false, fist: null, grip: null, low: null, eq: null, fight: false, sneak: false, idleT: 0, idleK: 'Idle_Loop' };
  // ---- eight joints for one point of skin: three.js knows four, the other four come as a second pair of attributes
  const skin8 = (m) => {
    const old = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      old?.call(m, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n#ifdef USE_SKINNING\nattribute vec4 _joints1; attribute vec4 _weights1;\n#endif')
        .replace('#include <skinbase_vertex>', `#ifdef USE_SKINNING
          mat4 boneAll = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y) + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w);
          if (_weights1.x > 0.0) boneAll = boneAll * ((1.0 - dot(_weights1, vec4(1.0))) / dot(skinWeight, vec4(1.0))) + _weights1.x * getBoneMatrix(_joints1.x) + _weights1.y * getBoneMatrix(_joints1.y) + _weights1.z * getBoneMatrix(_joints1.z) + _weights1.w * getBoneMatrix(_joints1.w);
          #endif`)
        .replace('#include <skinnormal_vertex>', '#ifdef USE_SKINNING\nobjectNormal = (bindMatrixInverse * boneAll * bindMatrix * vec4(objectNormal, 0.0)).xyz;\n#endif')
        .replace('#include <skinning_vertex>', '#ifdef USE_SKINNING\ntransformed = (bindMatrixInverse * (boneAll * (bindMatrix * vec4(transformed, 1.0)))).xyz;\n#endif');
    };
    const k = m.customProgramCacheKey(); m.customProgramCacheKey = () => 'cat8' + k; return m;
  };
  // ---- the movements: rotations packed as 16-bit numbers, one file for all
  async function load() {
    const [gl, J, B] = await Promise.all([loadModel('assets/cat.gltf.json', 'h'), fetch(AV('assets/cat_anims.json')).then((r) => { if (!r.ok) throw new Error('cat_anims.json ' + r.status); return r.json(); }),
      fetch(AV('assets/cat_anims.bin')).then((r) => { if (!r.ok) throw new Error('cat_anims.bin ' + r.status); return r.arrayBuffer(); })]);
    const ex = gl.userData && gl.userData.fist ? gl.userData : gl.parser.json.extras, clips = {}, RN = { Idle: 'Idle_Loop', Curious: 'Curious_Loop', Walk: 'Walk_Loop', Run: 'Jog_Fwd_Loop' };
    for (const c of J.clips) {
      const T = Float32Array.from({ length: c.n }, (_, i) => i / J.fps), T0 = new Float32Array(1), tr = [];
      for (const [b, nq, oq, nt, ot] of c.tracks) {
        const q = new Int16Array(B, oq, nq * 4), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767;
        tr.push(new THREE.QuaternionKeyframeTrack(J.bones[b] + '.quaternion', nq > 1 ? T : T0, f));
        if (nt) tr.push(new THREE.VectorKeyframeTrack(J.bones[b] + '.position', nt > 1 ? T : T0, new Float32Array(B.slice(ot, ot + nt * 12))));
      }
      const nm = RN[c.name] || c.name; clips[nm] = new THREE.AnimationClip(nm, (c.n - 1) / J.fps, tr);
    }
    C.grip = ex.grip; C.low = new Set(ex.low); C.fist = Object.fromEntries(Object.entries(ex.fist).map(([k, v]) => [k, new THREE.Quaternion(...v).normalize()]));
    C.on = true; C.clips = clips; return { scene: gl.scene, clips };
  }
  function dress(o) {   // her porcelain skin in the game's soft light
    const d = new Uint8Array([92, 116, 146, 178, 210, 236, 255]), g = new THREE.DataTexture(d, 7, 1, THREE.RedFormat); g.magFilter = g.minFilter = THREE.LinearFilter; g.needsUpdate = true;
    o.material = skin8(new THREE.MeshToonMaterial({ color: new THREE.Color(0.8, 0.78, 0.76), gradientMap: g }));
    o.customDepthMaterial = skin8(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); C.mat = o.material;
  }
  // ---- actions are made the first time they are needed: whole, legs only (@L), arms and chest only (@U)
  function actionsOf(mixer, actions, clipInfo) {
    const add = (nm, mk) => { let a = null, c = null; const clip = () => c || (c = mk()); Object.defineProperty(actions, nm, { configurable: true, enumerable: true, get: () => a || (a = mixer.clipAction(clip())) }); Object.defineProperty(clipInfo, nm, { configurable: true, enumerable: true, get: clip }); };
    for (const [nm, c] of Object.entries(C.clips)) {
      const part = (tag, low) => new THREE.AnimationClip(nm + tag, c.duration, c.tracks.filter((t) => C.low.has(t.name.slice(0, t.name.lastIndexOf('.'))) === low));
      add(nm, () => c); add(nm + '@U', () => part('@U', false)); if (LOCO.test(nm)) add(nm + '@L', () => part('@L', true));
    }
    for (const [o, n] of Object.entries({ TreeChopping_Loop: 'Axe_Chop', Sword_Attack: 'Slash', Sword_Regular_A: 'Sword_1', Sword_Regular_B: 'Sword_2', Sword_Regular_C: 'Sword_3' })) for (const t of ['', '@U']) if (!(o + t in actions)) add(o + t, () => clipInfo[n + t]);
  }
  // ---- the old name -> her movement for what she holds and does now
  function pick(name, act, clock) {
    let tag = ''; if (name.endsWith('@L') || name.endsWith('@U')) { tag = name.slice(-2); name = name.slice(0, -2); }
    const eq = act && act.tool ? null : C.eq, k = KIND[eq], has = (n) => (C.clips[n] ? n + tag : null);
    if (act && act.tool) { const t = act.tool; if (name === 'TreeChopping_Loop') return has('Axe_Chop'); if (name === 'Melee_Hook' && /^pick/.test(t)) return has('Pick_Swing'); if (name === 'Idle_Loop') return has('Hold_sword'); }
    if (act && act.bow) return has('Bow_Shoot');
    const bl = BLOW[eq];
    if (bl) { const i = { Sword_Regular_A: 0, Punch_Jab: 0, Sword_Regular_B: 1, Punch_Cross: 1, Sword_Regular_C: 2, Melee_Hook: 2 }[name]; if (i !== undefined && !(eq === 'sword' && /Punch|Hook/.test(name))) return has(bl[i]); if (name === 'Sword_Attack') return has(k === 'sword' ? 'Slash' : bl[eq === 'spear' ? 1 : 2]); }
    if (name === 'Walk_Loop' && C.sneak) { const q = k || (C.tool ? 'long' : ''); return has(q ? `Crouch_Fwd_${q}_Loop` : '') || has('Crouch_Fwd_Loop'); }
    if (eq === 'staff' && name === 'Spell_Simple_Shoot') return has('Staff_Cast');
    const kk = k || (C.tool ? 'long' : ''); if (kk && (!act || act.layer) && /^(Jump_|Crouch_)/.test(name)) return has(/_Loop$/.test(name) ? name.replace('_Loop', `_${kk}_Loop`) : `${name}_${kk}`) || name + tag;
    if (/^(Walk|Jog_Fwd|Sprint)_Loop$/.test(name)) { const n = name.replace('_Loop', `_${k || (C.tool ? 'long' : '')}_Loop`); return has(k || C.tool ? n : name) || name + tag; }
    if (name === 'Idle_Loop' && !act) {
      if (C.fight && STANCE[eq]) return has(STANCE[eq]);
      if (k || C.tool) return has('Hold_' + (k || 'long'));
      if (clock > C.idleT) { C.idleT = clock + 15; C.idleK = C.idleK === 'Idle_Loop' ? 'Curious_Loop' : 'Idle_Loop'; } return has(C.idleK);   // at ease she looks about: the calm idle and the curious one by turns
    }
    return has(name) || name + tag;
  }
  // moves that need both hands or the whole body free: what she holds is put away for that moment
  const away = (act) => !C.demo && !(act && act.tool) && (C.eq === 'bow' && C.now === 'Crouch_Fwd_Loop' || /^(Slide|Roll|PK_|Climb|NinjaJump|Consume|Farm_|Chest|Interact|Fixing|Spell|Shield|Overhand|Punch|Melee|Yes|Walk_Carry|Swim|Wave)/.test(C.now || ''));
  return Object.assign(C, { away, load, dress, actionsOf, pick, HIT, BLOW, PACE, KIND, skin8 });
}
