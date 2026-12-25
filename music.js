// The music of the valley (v53). One hero tune, dressed anew by every land; every piece is a finished recording in assets/mus.
//  - the great theme greets her once, when the sound first wakes
//  - out walking: a quiet piece of the land, then a long silence with only birds and wind, so it never wears out
//  - a village dances, a great city walks in procession, her own yard has a hearth song, the night belongs to the fireflies
//  - drums when the shadows really are after her, and a short fanfare when they are beaten
// Only the piece being played is kept in memory; the next one is fetched when it is needed.
export const DRUM = 41.3793;   // the battle piece is this long and then runs into itself; what is left of the file is its last echo
const LANDS = { vetria: 'snow', zharania: 'desert', morenia: 'coast', gorania: 'forest' };
export function pick(s, last) {   // which piece belongs here and now: [kind of place, piece]
  const L = s.land in LANDS ? s.land : 'valley', city = s.kind === 'capital' || s.kind === 'fort';
  if (s.home) return ['home', s.night > 0.6 && last === 'home' ? 'night' : 'home'];
  if (s.zone === 'gods') return ['gods', last === 'gods' ? 'sky' : 'gods'];
  if (s.land === 'sky') return ['sky', 'sky'];
  if (s.town) return ['town', s.night > 0.6 && last !== 'night' ? 'night' : city && L !== 'valley' ? 'c_' + L : 't_' + L];   // at night the square is quiet too
  if (s.night > 0.6) return ['wild', last === 'night' && L !== 'valley' ? LANDS[L] : 'night'];
  return ['wild', L === 'valley' ? (last === 'valley' ? 'valley2' : 'valley') : LANDS[L]];
}
export function makeMusic({ url, ctx, out }) {
  let on = true; try { on = localStorage.getItem('ff-mus') !== '0'; } catch {}
  let bus = null, now = null, last = '', wait = 1.5, greeted = false, away = 0, busy = 0, hunt = 0, calm = 0, fight = null, kills = 0, raw = null, fails = 0;
  const VOL = 0.7, AC = () => ctx();
  const get = (k) => fetch(url(`assets/mus/${k}.mp3`)).then((r) => { if (!r.ok) throw new Error('mus ' + r.status); return r.arrayBuffer(); });
  const decode = (b) => new Promise((ok, no) => { const p = AC().decodeAudioData(b, ok, no); p?.catch?.(() => {}); });
  function voice(b, at = 0, v = 1) {
    const c = AC(), s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + at; s.buffer = b; g.gain.value = v; s.connect(g); g.connect(bus); s.start(t);
    s.onended = () => { s.disconnect(); g.disconnect(); }; return { s, g, end: t + b.duration };
  }
  function drop(o, sec) { if (!o) return; const t = AC().currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, sec / 4); try { o.s.stop(t + sec * 1.5); } catch {} }
  function play(place, k) {
    const me = now = { place, k, v: null, t: 0 };
    get(k).then(decode).then((b) => { if (now !== me || !on) return; me.v = voice(b); last = k; fails = 0; }).catch((e) => { console.warn('music', k, e); if (now === me) { now = null; wait = Math.min(300, 20 * 2 ** fails++); } });
  }
  function stop(sec, pause) { if (now) drop(now.v, sec); now = null; wait = pause; }
  function drums(want, s) {
    if (want && !fight) {
      const me = fight = { L: [], next: 0, b: null }; kills = s.kills; stop(1.6, 30);
      (raw ? Promise.resolve(raw) : get('battle')).then((b) => { raw = b; return decode(b.slice(0)); }).then((b) => { if (fight === me) me.b = b; }).catch((e) => { console.warn('music battle', e); });
    }
    if (!fight) return;
    if (!want) {
      const won = s.kills > kills && !s.down && fight.L.length; for (const q of fight.L) drop(q, won ? 1.2 : 3.5); fight = null; wait = 25 + Math.random() * 20;
      if (won) get('victory').then(decode).then((b) => { if (!fight && on) voice(b, 0, 0.9); }).catch(() => {});
      return;
    }
    const t = AC().currentTime; if (fight.b && t > fight.next - 0.5) { const at = Math.max(t + 0.03, fight.next); fight.L.push(voice(fight.b, at - t)); fight.next = at + DRUM; fight.L = fight.L.filter((q) => q.end > t); }
  }
  function tick(dt, s) {   // s: zone, land, kind, town, home, night, chase (how many are after her), big, kills, down
    const c = AC(); if (!c || c.state !== 'running' || s.muted) return;
    if (!bus) { bus = c.createGain(); bus.gain.value = on ? VOL : 0; bus.connect(out()); }
    if (!on) return;
    if (!raw && s.night > 0.4 && !busy) { busy = 1; get('battle').then((b) => { raw = b; }).catch(() => { busy = 0; }); }   // shadows come at night: have the drums ready
    if (s.chase) { hunt += dt * (s.big || s.chase > 1 ? 3 : 1); calm = 0; } else { calm += dt; if (calm > 1.5) hunt = 0; }   // one small shadow brushing past is not a battle
    drums(!s.down && (fight ? calm < 6 : hunt > 2.4), s); if (fight) return;
    if (!greeted) { if ((wait -= dt) > 0) return; greeted = true; play('theme', 'theme'); return; }
    const [place, k] = pick(s, last);
    if (now) {
      if (now.v && c.currentTime > now.v.end) { const w = now.place; now = null; wait = w === 'theme' ? 45 : w === 'town' || w === 'home' ? 30 + Math.random() * 40 : 70 + Math.random() * 90; return; }
      away = now.place !== 'theme' && now.place !== place ? away + dt : 0; if (away > 5) { away = 0; stop(5, 4); }   // she has really left, not just stepped over the edge
      return;
    }
    if (place === 'town' || place === 'home') wait = Math.min(wait, 70);
    if ((wait -= dt) <= 0) play(place, k);
  }
  return {
    tick, pick, get on() { return on; }, get dbg() { return { now, last, wait, fight, hunt, calm, bus }; }, set wait(v) { wait = v; },
    toggle() { on = !on; try { localStorage.setItem('ff-mus', on ? '1' : '0'); } catch {} if (bus) bus.gain.setTargetAtTime(on ? VOL : 0, AC().currentTime, 0.15); if (!on) { if (AC()) { stop(0.6, 2); if (fight) { fight.L.forEach((q) => drop(q, 0.6)); fight = null; } } } else { wait = 0.5; hunt = 0; } return on; },
  };
}
