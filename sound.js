// The sounds of magic. Real recordings cut and layered into cues (gather, go, hit, big and the special ones of each skill), one small file per element,
// fetched when the element is first taken in hand. Every cue comes from where the thing is: left, right, behind, near or far.
export function makeMagicSound({ SFX, url, camera, pos, THREE }) {
  let J = null, bus = null, comp = null; const B = {}, LIVE = [], LAST = {}, WHEN = {}, v = new THREE.Vector3();
  const AC = () => SFX.dbg.ctx, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), USE = [];
  const NAMES = { air: 'wind', life: 'growth' }, nm = (el) => NAMES[el] || el;
  const list = () => J ||= fetch(url('assets/magic/snd/list.json')).then((r) => r.json()).catch((e) => { J = null; throw e; });
  // one element's file, turned into sound once. A click sits at its start: where it is heard is the true zero, whatever the phone adds in front
  function load(el) {
    el = nm(el); const i = USE.indexOf(el); if (i >= 0) USE.splice(i, 1); USE.push(el); while (USE.length > 7) delete B[USE.shift()];   // seven elements at most stay in memory
    if (B[el]) return B[el]; const b = B[el] = { ok: false }; if (!AC()) { delete B[el]; return b; }
    Promise.all([list(), fetch(url(`assets/magic/snd/${el}.mp3`)).then((r) => { if (!r.ok) throw new Error('magic snd ' + r.status); return r.arrayBuffer(); })])
      .then(([l, a]) => new Promise((ok, no) => { const p = AC().decodeAudioData(a, (u) => ok([l, u]), no); p?.catch?.(() => {}); }))
      .then(([l, u]) => { const d = u.getChannelData(0), n = Math.min(d.length, u.sampleRate * .3 | 0); let k = 0; while (k < n && Math.abs(d[k]) < .4) k++; b.zero = k < n ? k / u.sampleRate : .05; b.u = u; b.l = l[el]; b.ok = true; })
      .catch((e) => { console.warn('magic sound', el, e); setTimeout(() => { if (B[el] === b) delete B[el]; }, 15000); });
    return b;
  }
  // the elements in her hand, made ready before the first spell; if the phone has not been touched yet, it waits for the touch
  let want = [], timer = 0; function prime(els) { want = els.map(nm); clearInterval(timer); const go = () => { if (!AC()) return; want = want.filter((e) => !load(e).ok); if (!want.length) clearInterval(timer); }; timer = setInterval(go, 900); go(); }
  function line() {   // everything of magic goes through one limiter, so ten hits at once are strong and not broken
    const c = AC(); if (bus) return bus; bus = c.createGain(); bus.gain.value = .85; comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = .003; comp.release.value = .16; bus.connect(comp); comp.connect(SFX.dbg.master); return bus;
  }
  // o: v loudness, r pitch, at later by, peak: the loudest moment must come after this many seconds, whole: with its breath before the blow
  function cue(el, name, p, o = {}) {
    const c = AC(); if (!c || SFX.muted || c.state !== 'running') return false; const b = load(el); if (!b.ok) return null; el = nm(el);
    const L = b.l[name]; if (!L) return null; const key = el + ':' + name, now = c.currentTime, w = WHEN[key] ||= []; while (w.length && now - w[0] > .6) w.shift();
    if (w.length && now - w[w.length - 1] < .05 && !o.at) return true; if (w.length > 3) return true; w.push(now);   // the same blow twice at once is only mud
    let i = L.length > 1 ? Math.random() * L.length | 0 : 0; if (L.length > 1 && i === LAST[key]) i = (i + 1) % L.length; LAST[key] = i; const [st, len, on, pk] = L[i];
    let d = 0, pan = null, lo = 0; if (p) { d = p.distanceTo(pos()); if (d > 46) return true; }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b.u; const r = (o.r || 1) * (1 + (Math.random() - .5) * .12); s.playbackRate.value = r;
    let skip = 0, at = o.at || 0; if (o.peak !== undefined) { const k = o.peak - pk / r; if (k >= 0) at += k; else skip = -k * r; } else if (!o.whole && (name === 'hit' || name === 'big') && on > .05) skip = on - .045;
    const vol = (o.v ?? 1) * Math.pow(.8, w.length - 1) * (1 / (1 + Math.pow(d / 11, 1.7))) * (.92 + Math.random() * .16), t0 = now + at; g.gain.setValueAtTime(skip > .01 ? .0001 : vol, t0); if (skip > .01) g.gain.linearRampToValueAtTime(vol, t0 + .006);
    let q = s; if (d > 9) { lo = clamp(17000 * Math.exp(-(d - 9) / 14), 900, 17000); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lo; f.Q.value = .3; s.connect(f); q = f; } q.connect(g);
    if (p && d > .9) { v.copy(p).applyMatrix4(camera.matrixWorldInverse); const k = 1 / Math.max(.001, v.length()), near = clamp((d - .9) / 3, 0, 1); pan = c.createPanner(); pan.panningModel = LIVE.length < 4 ? 'HRTF' : 'equalpower'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; const x = v.x * k * near, y = v.y * k * near, z = v.z * k * near - (1 - near); if (pan.positionX) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; } else pan.setPosition(x, y, z); g.connect(pan); pan.connect(line()); } else g.connect(line());
    s.start(t0, b.zero + st + skip, Math.max(.05, len - skip)); const me = { s, g, t: now, vol }; LIVE.push(me); s.onended = () => { const j = LIVE.indexOf(me); if (j >= 0) LIVE.splice(j, 1); try { s.disconnect(); g.disconnect(); pan?.disconnect(); } catch { /* gone */ } };
    if (LIVE.length > 16) { const old = LIVE.reduce((a, x) => x !== me && x.vol * Math.exp(-(now - x.t)) < a.vol * Math.exp(-(now - a.t)) ? x : a, LIVE[0]); old.g.gain.setTargetAtTime(0, now, .03); try { old.s.stop(now + .15); } catch { /* ended */ } }
    return true;
  }
  const PLAIN = { go: 'throw', gather: 'charge' }, OWN = { fire: 'fire', water: 'splash', growth: 'growth', earth: 'earth', wind: 'wind', lightning: 'thunder', light: 'light', space: 'space', ice: 'ice', shadow: 'shadow', time: 'time', summon: 'warp', beast: 'hit' }, GAME = new Set(['learn', 'no', 'discover', 'babble', 'ui']);
  let n = 0, onCue = null, lastHit = { t: -9, el: '' };
  // the voice of one element: its own cue if it has one, otherwise the game's old sound
  function play(el, name, p, o) {
    if (!name) return; if (name.includes(':')) [el, name] = name.split(':'); el = nm(el); n++; if (name !== 'gather' && name !== 'go') lastHit = { t: AC()?.currentTime ?? 0, el }; onCue?.({ el, name, p: p ? p.clone() : null, o });
    if (GAME.has(name)) return SFX.play(name, p); const k = cue(el, name, p, o); if (k === null) SFX.play(name === 'go' || name === 'gather' ? PLAIN[name] : OWN[el] || 'hit', p);
  }
  // a burst that no skill gave a sound of its own still sounds: it waits for the end of this step to see whether one came
  let soon = [];
  const burst = (el, p, r = 2) => { if (p.distanceTo(pos()) > 46) return; soon.push([nm(el), p.clone(), r]); if (soon.length === 1) queueMicrotask(() => { const L = soon; soon = []; const t = AC()?.currentTime ?? 0; L.sort((a, b) => b[2] - a[2]); const seen = new Set(); for (const [e, q, s] of L) { if (seen.has(e) || (lastHit.el === e && t - lastHit.t < .07)) continue; seen.add(e); if (seen.size > 2) break; play(e, s > 2.1 ? 'big' : 'hit', q, { v: clamp(.45 + s * .25, .5, 1) }); } }); };
  const of = (el) => ({ play: (name, p, o) => play(el, name, p, o), get muted() { return SFX.muted; } });
  return { cue, play, burst, load, prime, of, get n() { return n; }, get dbg() { return { B, LIVE, J, bus }; }, set listen(f) { onCue = f; } };
}
