// The phone screen, kept clear (v45): a thing is on the glass only while it can do something or has something to say.
//  - always: the little map, one menu button, the way to walk, jump, what she carries
//  - the attack button: a weapon, tool or spell in hand, or a foe near. The action button: something to act on, with its verb
//  - hearts: hurt or in a fight. Food and water: only when low. What she picked up: for a moment
//  - everything else waits in the menu, with its name under it
// It only sets classes on body (h-...) and fills #menu; the looks are in index.html under "the clear screen".
export function makeHud(o) {
  const $ = (id) => document.getElementById(id), B = document.body.classList;
  let t = 0, hp = null, hpT = 0, invT = 0, qText = '', qT = 0, on = false;
  const btn = document.createElement('button'); btn.id = 'menub'; btn.setAttribute('aria-label', 'Меню'); btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';
  const box = document.createElement('div'); box.id = 'menu'; box.className = 'panel dlg'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Меню');
  document.body.append(btn, box);
  const click = (id) => () => $(id).click(), press = (k) => () => o.press(k);
  const ITEMS = [['🎒', 'Раница', click('bbag')], ['🗺️', 'Карта', click('bmap')], ['📜', 'Мисии', click('bmis')], ['⚔️', 'Оръжия', click('barm')], ['🐾', 'Приятели', click('bpet')], ['📊', 'Статус', click('bst')],
    ['🔨', 'Строй', press('KeyB'), null, null, false, (s) => s.fight], ['✨', 'Магии', press('KeyK'), (s) => s.rune], ['👁', 'Камера', press('KeyC')], ['🤖', 'Авто', press('KeyT'), null, (s) => s.auto], ['🎮', () => o.moveName(), () => o.moveNext(), null, null, true], [() => $('mute').textContent, 'Звук', click('mute'), null, null, true], ['🎵', 'Музика', () => o.mus.toggle(), null, null, true, () => !o.mus.on]];
  const val = (v) => typeof v === 'function' ? v() : v;
  function render() {
    const s = o.state();
    box.innerHTML = `<div class="mhd"><b>${$('clock').textContent}</b><span>❤️ ${s.hp}/${s.max}</span><span class="${s.food < 25 ? 'low' : ''}">🍞 ${Math.round(s.food)}%</span><span class="${s.drink < 25 ? 'low' : ''}">💧 ${Math.round(s.drink)}%</span><span>🪙 ${s.coin}</span><button class="btn alt" data-x aria-label="Затвори">✕</button></div>
      <div class="mgr">${ITEMS.map((q, i) => q[3] && !q[3](s) ? '' : `<button data-m="${i}" class="${q[4]?.(s) ? 'on' : q[6]?.(s) ? 'off' : ''}"><i>${val(q[0])}</i>${val(q[1])}</button>`).join('')}</div>`;
  }
  function open(v) { if (v === on) return; on = v; if (v) { o.closeOthers(); render(); } box.classList.toggle('on', v); o.sound(); }
  btn.addEventListener('click', () => open(!on));
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) return open(false);
    const b = e.target.closest('[data-m]'); if (!b) return; const q = ITEMS[+b.dataset.m];
    if (q[5]) { q[2](); render(); return; }
    open(false); q[2]();
  });
  addEventListener('touchstart', (e) => { if (on && !e.target.closest?.('#menu,#menub')) open(false); }, { passive: true });
  function update(dt) {
    if ((t -= dt) > 0) return; const d = 0.12; t = d; const s = o.state(), c = (k, v) => { if (B.contains(k) !== !!v) B.toggle(k, !!v); };
    if (hp !== s.hp) { if (hp !== null) hpT = 5; hp = s.hp; } hpT -= d; invT -= d; qT -= d;
    c('h-hp', s.hp < s.max || s.foe || hpT > 0); c('h-food', s.food < 30); c('h-drink', s.drink < 30); c('h-buff', s.buff);
    c('h-weap', s.held || s.foe); c('h-foe', s.foe); c('h-act', s.act); c('h-rune', s.rune && (s.foe || s.spell)); c('h-inv', invT > 0); c('h-bar', s.slots > 1);
    const q = $('quest').textContent; if (q !== qText) { qText = q; qT = 9; } c('h-quest', qT > 0);
    c('h-menu', s.wantMenu && !on);
  }
  return { update, open, picked: () => { invT = 3; }, get on() { return on; } };
}
