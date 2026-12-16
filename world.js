// world.js (v24): the four lands around the valley, cut into zones of 1280 m like the valley itself.
// One zone is loaded at a time; travel happens at road exits on the zone edge (see INTEGRATION.md).
// No game.js imports: the noise is copied from game.js so the ground has the same hand, and nothing here needs three.js.

// ---------------- tools (copied from game.js) ----------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const sstep = (a, b, x) => smooth((x - a) / (b - a));
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
const fbm = (x, z) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s / 0.9375; };
const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function polyD(x, z, pts) {   // as game.js, with one square root (Math.hypot is slow in Safari)
  let b = 1e18;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
    if (d < b) b = d;
  }
  return Math.sqrt(b);
}
const len = (x, z) => Math.sqrt(x * x + z * z);
function prep(pts, m) {   // a polyline made ready for many distance queries within m metres
  const n = pts.length - 1, S = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) { const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1], dx = bx - ax, dz = bz - az, o = i * 9; S[o] = ax; S[o + 1] = az; S[o + 2] = dx; S[o + 3] = dz; S[o + 4] = 1 / (dx * dx + dz * dz || 1); S[o + 5] = Math.min(ax, bx) - m; S[o + 6] = Math.max(ax, bx) + m; S[o + 7] = Math.min(az, bz) - m; S[o + 8] = Math.max(az, bz) + m; }
  return S;
}
function prepD(S, x, z) {   // distance to a prepared polyline, or 1e9 when farther than its margin
  let b = 1e18;
  for (let o = 0; o < S.length; o += 9) {
    if (x < S[o + 5] || x > S[o + 6] || z < S[o + 7] || z > S[o + 8]) continue;
    let t = ((x - S[o]) * S[o + 2] + (z - S[o + 1]) * S[o + 3]) * S[o + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - S[o] - S[o + 2] * t, ez = z - S[o + 1] - S[o + 3] * t, d = ex * ex + ez * ez; if (d < b) b = d;
  }
  return b < 1e17 ? Math.sqrt(b) : 1e9;
}
const box = (pts, m) => ({ x0: Math.min(...pts.map((q) => q[0])) - m, x1: Math.max(...pts.map((q) => q[0])) + m, z0: Math.min(...pts.map((q) => q[1])) - m, z1: Math.max(...pts.map((q) => q[1])) + m });
const inBox = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
const sRGB = (v) => v < 0.04045 ? v * 0.0773993808 : Math.pow(v * 0.9478672986 + 0.0521327014, 2.4);
const col = (hex) => ({ r: sRGB((hex >> 16 & 255) / 255), g: sRGB((hex >> 8 & 255) / 255), b: sRGB((hex & 255) / 255) });   // a linear colour, as new THREE.Color(hex) gives it

// ---------------- the world ----------------
export const ZW = 1280, ZH = 640, STEP = 4, WATER = 0;
const EDGE = 440;   // exits stay this far from a corner, so two never crowd one corner
export const SCHOOLS = { air: 'Въздух', lightning: 'Мълния', ice: 'Лед', fire: 'Огън', light: 'Светлина', water: 'Вода', heal: 'Лечение', earth: 'Земя', summon: 'Призоваване', tame: 'Укротяване', space: 'Пространство', time: 'Време', shadow: 'Сянка' };
export const LANDS = {
  valley: { name: 'Долината на светулките', sub: 'спокойни земи · началото', schools: [] },
  vetria: { name: 'Ветрия', sub: 'земя на Въздуха', schools: ['air', 'lightning', 'ice'] },
  zharania: { name: 'Жарания', sub: 'земя на Огъня', schools: ['fire', 'light'] },
  morenia: { name: 'Морения', sub: 'земя на Водата', schools: ['water', 'heal'] },
  gorania: { name: 'Горания', sub: 'земя на Земята', schools: ['earth', 'summon', 'tame'] },
};
export const GODS = { name: 'Градът на боговете', sub: 'запечатан · отвъд облаците', schools: ['space', 'time', 'shadow'], gate: 'valley', note: 'Всяка столица пази един печат…', paths: 'Звездни пътеки: портали Т4 · Т6 · Т8' };
export const KINDS = { hub: 'средище', start: 'начално село', farm: 'фермерско село', town: 'град', capital: 'столица', fort: 'крепост', wild: 'диви земи' };
export const BIOMES = { meadow: 'ливади в долина', snow: 'снежни върхове', desert: 'червена пустиня и вулкани', forest: 'гори и каньони', coast: 'бряг и острови' };
const BAND = { 1: [1, 2], 3: [3, 4], 4: [3, 4], 6: [5, 6], 7: [7, 8] };

// every zone on the map. map: where its settlement sits on world_map_v3.svg (1600 x 1000); town: the settlement in zone metres (x east, z south).
// g: the ground recipe. rug: how wild the land gets away from the town, calm: [r0, r1] the gentle ring around the town, wall: the height of the edge
// ruin/portal: [x, z] in zone metres, placed as the map shows them around the settlement (about 3.3 m per map unit)
const SPEC = {
  valley: { name: 'Долината на светулките', hub: 'Светулково', land: 'valley', tier: 1, kind: 'hub', biome: 'meadow', map: [780, 520], note: 'пазар · банка · учители',
    schools: [], craft: [{ k: 'market', name: 'пазар' }, { k: 'bank', name: 'банка' }, { k: 'teachers', name: 'учители' }], town: [0, 0],
    ruin: { name: 'Руините на вятъра', kind: 'ruins', at: [380, -180] }, portal: { sealed: true, to: 'gods', name: 'Градът на боговете', at: [432, -222] },
    places: [{ k: 'zhitnitsa', name: 'Житница', kind: 'farm', tier: 1, at: [240, 170], note: 'фермерско село · жито' }] },

  // ---- Ветрия: земя на Въздуха ----
  vetrilo: { name: 'Ветрило', land: 'vetria', tier: 1, kind: 'start', biome: 'snow', map: [790, 352], note: 'магия Въздух · тъкане', schools: ['air'], craft: [{ k: 'weave', name: 'тъкане' }],
    town: [0, 40], townR: 64, g: { rug: 0.9, calm: [150, 430], wall: 170, snow: 92, trees: 0.4, mass: 0.52 },
    ruin: { name: 'Свирещата арка', kind: 'arch', at: [-300, 30] }, lakes: [[-250, 270, 80, 52]], feat: [{ k: 'peak', at: [-300, 30], r: 70, h: 22 }],
    npcs: [['vedrana', 'Ведрана', 'teacher', 'Вятърът не се хваща, мила. Пускаш го да те носи.'], ['nada', 'Леля Нада', 'craft', 'Нишка по нишка, и облакът става плат.'],
      ['vihren', 'Дядо Вихрен', 'elder', 'Добре дошла във Ветрило. На юг е долината, на север – само вятър и камък.'], ['slavka', 'Славка', 'trade', 'Вълна, въже, топли ръкавици. В планината трябват.']] },
  perushina: { name: 'Перушина', land: 'vetria', tier: 3, kind: 'town', biome: 'snow', map: [640, 300], note: 'лъкове и стрели', schools: [], craft: [{ k: 'bows', name: 'лъкове и стрели' }],
    town: [0, 0], townR: 64, g: { rug: 1.0, calm: [120, 380], wall: 180, snow: 90, trees: 0.6, mass: 0.5 },
    ruin: { name: 'Гнездото на бурята', kind: 'nest', at: [-270, 40] }, feat: [{ k: 'peak', at: [-270, 40], r: 75, h: 48 }], lakes: [[250, -250, 72, 46]],
    npcs: [['boryan', 'Борян', 'craft', 'Лъкът се прави от дърво, което е стояло на вятъра.'], ['perunika', 'Перуника', 'craft2', 'Перата от Орлово гнездо летят право. Ще ти сложа три на стрелата.'],
      ['tsveta', 'Баба Цвета', 'elder', 'Добре дошла, мила. Перушина е малка, но стрелите ѝ стигат далеч.'], ['dobri', 'Добри', 'trade', 'Нося билки от Мъхово и плат от Облаковград.'], ['yasen', 'Ясен', 'guard', 'На север пътят става стръмен. Облечи се топло.']] },
  oblakovgrad: { name: 'Облаковград', land: 'vetria', tier: 4, kind: 'capital', biome: 'snow', map: [900, 270], note: 'столица · плат +20%', schools: [], craft: [{ k: 'cloth', name: 'плат', bonus: 0.2, item: 'cloth' }],
    town: [0, 0], townR: 88, townH: 40, g: { rug: 1.05, calm: [190, 460], wall: 190, snow: 96, trees: 0.35, mass: 0.52 },
    ruin: { name: 'Небесната кула', kind: 'tower', at: [290, 50] }, portal: { tier: 4, at: [-112, 130] }, lakes: [[-310, -230, 90, 60]],
    feat: [{ k: 'plateau', at: [0, 0], r: 175, h: 40 }, { k: 'peak', at: [300, 40], r: 90, h: 80 }],
    npcs: [['velina', 'Кметицата Велина', 'keeper', 'Облаковград пази един от печатите. Ще дойде ден да го видиш.'], ['zvezdan', 'Майстор Звездан', 'guild', 'Тук от същата вълна излиза с една пета повече плат. Въздухът е сух, нишката не се къса.'],
      ['groz', 'Гроздан', 'bank', 'Остави каквото не ти трябва. При мен нищо не се губи.'], ['mariya', 'Мария', 'trade', 'Пазарът е отворен от изгрев до залез.'],
      ['lazara', 'Баба Лъчезара', 'portal', 'Порталът спи. Събуди го, когато си готова за Звездните пътеки.'], ['boyan', 'Боян', 'guard', 'Небесната кула е на изток. Не ходи там сама нощем.']] },
  orlovo: { name: 'Орлово гнездо', land: 'vetria', tier: 6, kind: 'fort', biome: 'snow', map: [620, 205], note: 'крепост · лед', schools: ['ice'], craft: [],
    town: [0, -150], townR: 48, townH: 34, g: { rug: 1.1, calm: [70, 300], wall: 190, snow: 84, trees: 0.35, mass: 0.52 },
    sea: { planes: [[0, -1, 400]], wob: 70, cliff: true },
    ruin: { name: 'Падналата звезда', kind: 'crater', at: [-300, 190] }, portal: { tier: 6, at: [125, -80] },
    feat: [{ k: 'plateau', at: [0, -150], r: 90, h: 34 }, { k: 'crater', at: [-300, 190], r: 62, h: 12 }],
    npcs: [['stoyan', 'Капитан Стоян', 'chief', 'От стената се вижда цялото северно море. Всяка зима замръзва.'], ['ineya', 'Инея', 'teacher', 'Ледът не е студен, когато го разбираш.'],
      ['rumen', 'Румен', 'quarter', 'Ще ти трябват кожи и огън. Тук всичко замръзва.'], ['mraz', 'Мраз', 'portal', 'Порталът води към шесто ниво. Само ако носиш истинска сила.']] },
  burnite: { name: 'Бурните върхове', land: 'vetria', tier: 7, kind: 'wild', biome: 'snow', map: [850, 150], note: 'диви земи · Т7–8', schools: [], craft: [],
    town: [170, 330], townR: 34, g: { rug: 1.35, calm: [50, 230], wall: 210, snow: 70, trees: 0.25, mass: 0.46 },
    sea: { planes: [[0, -1, 470]], wob: 80, cliff: true }, portal: { tier: 8, at: [250, -110] }, feat: [{ k: 'plateau', at: [250, -110], r: 40, h: 62 }],
    npcs: [['vela', 'Следотърсачката Вела', 'scout', 'Над облаците бурята никога не спи. Пази се от гръмотевиците.'], ['kiril', 'Самотникът Кирил', 'trade', 'Купувам кристали и пера. Плащам добре.']] },

  // ---- Жарания: земя на Огъня ----
  zharava: { name: 'Жарава', land: 'zharania', tier: 1, kind: 'start', biome: 'desert', map: [1020, 515], note: 'магия Огън · топене на руда', schools: ['fire'], craft: [{ k: 'smelt', name: 'топене на руда' }],
    town: [90, 30], townR: 64, g: { rug: 0.75, calm: [150, 420], wall: 95, mesa: 0.62, dune: 0.5 },
    ruin: { name: 'Огнената пещ', kind: 'forge', at: [-30, -215] }, feat: [{ k: 'peak', at: [-30, -260], r: 85, h: 30 }],
    rivers: [{ p: [[-660, 20], [-500, 30], [-380, 70], [-310, 160], [-285, 320], [-225, 480], [-170, 660]], w: 9 }],
    npcs: [['plamena', 'Пламена', 'teacher', 'Огънят е приятел, ако не забравяш, че е огън.'], ['zhelyazko', 'Ковачът Желязко', 'craft', 'Донеси руда и ще ти я върна на слитъци.'],
      ['zharo', 'Дядо Жаро', 'elder', 'Добре дошла в Жарава. Реката идва от долината и носи прохлада.'], ['zlata', 'Злата', 'trade', 'Подправки, медни съдове, червена глина.']] },
  iskrovets: { name: 'Искровец', land: 'zharania', tier: 3, kind: 'town', biome: 'desert', map: [1090, 420], note: 'оръжия', schools: [], craft: [{ k: 'weapons', name: 'оръжия' }],
    town: [0, 0], townR: 64, g: { rug: 1.1, calm: [110, 360], wall: 105, mesa: 0.58, dune: 0.3 },
    ruin: { name: 'Слънчевият трон', kind: 'throne', at: [255, -185] }, feat: [{ k: 'plateau', at: [255, -185], r: 72, h: 44 }],
    canyons: [{ p: [[-150, -660], [-120, -380], [-250, -150], [-420, 120], [-660, 260]], w: 46, floor: 4 }],
    npcs: [['ognyan', 'Майстор Огнян', 'craft', 'Меч от Искровец се познава по звука.'], ['kalina', 'Калина', 'craft2', 'Щит, кожа, верижна ризница. Каквото пожелаеш.'],
      ['kremen', 'Дядо Кремен', 'elder', 'На северозапад е Облаковград, на изток – Червената кула.'], ['zornitsa', 'Зорница', 'trade', 'Остриета, дръжки, точила. Всичко за оръжие.'], ['branimir', 'Бранимир', 'guard', 'В червените каньони живеят пепелни гущери. Не ги дразни.']] },
  plamengrad: { name: 'Пламенград', land: 'zharania', tier: 4, kind: 'capital', biome: 'desert', map: [1120, 590], note: 'столица · метал +20%', schools: [], craft: [{ k: 'metal', name: 'метал', bonus: 0.2, item: 'ingot' }],
    town: [60, 0], townR: 88, g: { rug: 1.0, calm: [170, 440], wall: 105, mesa: 0.6, dune: 0.45 },
    ruin: { name: 'Пепелният свод', kind: 'vault', at: [265, 195] }, portal: { tier: 4, at: [150, 75] }, feat: [{ k: 'plateau', at: [210, -260], r: 120, h: 42 }],
    rivers: [{ p: [[-300, -660], [-340, -380], [-300, -150], [-360, 100], [-470, 330], [-545, 660]], w: 9 }],
    npcs: [['plamen', 'Кметът Пламен', 'keeper', 'Всяка столица пази по един печат. Нашият е под Пепелния свод.'], ['dobromir', 'Майстор Добромир', 'guild', 'В нашите пещи от същата руда излиза с една пета повече метал.'],
      ['stamen', 'Стамен', 'bank', 'Банката на Пламенград. Монетите тук не ръждясват.'], ['radost', 'Радост', 'trade', 'Руда, въглища, медни тави. Пазарът е мой.'],
      ['zhiva', 'Жива', 'portal', 'Порталът свети по-ярко, когато наближава буря.'], ['zhelyu', 'Желю', 'guard', 'Мините на север са дълбоки. Вземи си фенер.']] },
  chervena: { name: 'Червената кула', land: 'zharania', tier: 6, kind: 'fort', biome: 'desert', map: [1250, 470], note: 'крепост · мълния', schools: ['lightning'], craft: [],
    town: [-160, 90], townR: 48, g: { rug: 1.2, calm: [70, 280], wall: 110, mesa: 0.6, dune: 0.25, ash: 1 },
    sea: { planes: [[1, 0, 480]], wob: 60 }, ruin: { name: 'Сърцето на вулкана', kind: 'cave', at: [215, 70] }, portal: { tier: 6, at: [-265, -45] },
    feat: [{ k: 'volcano', at: [230, -200], r: 330, h: 170, c: 52, name: 'вулканът Гръмник' }],
    npcs: [['burya', 'Командирката Буря', 'chief', 'Кулата е червена от желязото в камъка. И от мълниите.'], ['risto', 'Учителят Ристо', 'teacher', 'Мълнията търси най-високото място. Не бъди ти.'],
      ['todorka', 'Тодорка', 'quarter', 'Вулканът Гръмник диша. Чуваш ли го?'], ['asen', 'Пазачът Асен', 'portal', 'Порталът води към шесто ниво. Отвъд е горещо.']] },
  pepelnite: { name: 'Пепелните пустоши', land: 'zharania', tier: 7, kind: 'wild', biome: 'desert', map: [1290, 615], note: 'диви земи · Т7–8', schools: [], craft: [],
    town: [-300, -30], townR: 34, g: { rug: 1.4, calm: [50, 220], wall: 110, mesa: 0.6, dune: 1, ash: 1 },
    sea: { planes: [[1, 0, 440], [0, 1, 430]], wob: 70 }, portal: { tier: 8, at: [250, -120] },
    feat: [{ k: 'volcano', at: [20, -250], r: 140, h: 55, c: 24 }, { k: 'peak', at: [120, -800], r: 380, h: 110 }],
    npcs: [['dragan', 'Следотърсачът Драган', 'scout', 'Пепелта пази стари стъпки. Следвай моите.'], ['stanka', 'Станка', 'trade', 'Вода и сянка. Само това се продава тук.']] },

  // ---- Морения: земя на Водата ----
  rositsa: { name: 'Росица', land: 'morenia', tier: 1, kind: 'start', biome: 'coast', map: [790, 668], note: 'магия Вода · риболов, готвене', schools: ['water'], craft: [{ k: 'fish', name: 'риболов' }, { k: 'cook', name: 'готвене' }],
    town: [0, 0], townR: 64, g: { rug: 0.75, calm: [160, 440], wall: 75, trees: 0.25 },
    sea: { circles: [[20, 650, 370]], wob: 70 }, islands: [[60, 480, 42, 8]],
    ruin: { name: 'Потъналият храм', kind: 'temple', at: [430, -70] }, lakes: [[430, -70, 105, 72]],
    rivers: [{ p: [[200, -660], [230, -380], [170, -150], [185, 80], [125, 250], [95, 330]], w: 7 }],
    npcs: [['bistra', 'Бистра', 'teacher', 'Водата винаги намира път. Научи се да я следваш.'], ['petko', 'Чичо Петко', 'craft', 'Сутрин рибата кълве в залива.'],
      ['zorka', 'Готвачката Зорка', 'craft2', 'Прясна риба, малко сол и мащерка. Ела да опиташ.'], ['mara', 'Баба Мара', 'elder', 'Добре дошла в Росица. Тук всяка сутрин е мокра от роса.']] },
  biserno: { name: 'Бисерно', land: 'morenia', tier: 3, kind: 'town', biome: 'coast', map: [640, 730], note: 'пристанище · отвари', schools: [], craft: [{ k: 'potions', name: 'отвари' }, { k: 'harbour', name: 'пристанище' }],
    town: [0, -70], townR: 64, g: { rug: 0.9, calm: [120, 380], wall: 80, trees: 0.25 },
    sea: { circles: [[-330, 600, 600]], land: [[320, 430, 230]], wob: 60 }, islands: [[-260, 330, 58, 14], [-440, 190, 40, 9], [-60, 420, 30, 6]],
    ruin: { name: 'Раковата пещера', kind: 'cave', at: [-215, 25] }, feat: [{ k: 'peak', at: [-225, -5], r: 60, h: 22, rock: 1 }], via: { fara: [[170, 140], [300, 420]] },
    npcs: [['nevena', 'Билкарката Невена', 'craft', 'Перлен прах и морска трева. Тази отвара лекува и сърцето.'], ['marin', 'Капитан Марин', 'craft2', 'Корабите тръгват с прилива.'],
      ['perla', 'Перла', 'elder', 'Раковата пещера е на югозапад. Влизам само при отлив.'], ['evgeni', 'Евгени', 'trade', 'Миди, перли, кораби в бутилка.'], ['ilko', 'Илко', 'guard', 'Пристанището спи, но аз не.']] },
  morgrad: { name: 'Морград', land: 'morenia', tier: 4, kind: 'capital', biome: 'coast', map: [900, 750], note: 'столица · лечение', schools: ['heal'], craft: [],
    town: [-60, -10], townR: 88, g: { rug: 1.0, calm: [170, 440], wall: 80, trees: 0.25 },
    sea: { planes: [[0, 1, 250]], land: [[470, 440, 235], [-560, 300, 140]], wob: 60 }, islands: [[-200, 430, 70, 16], [70, 480, 42, 10], [-420, 400, 34, 8]],
    ruin: { name: 'Подводният свод', kind: 'vault', at: [300, -120] }, portal: { tier: 4, at: [70, 95] }, lakes: [[300, -120, 68, 50]],
    rivers: [{ p: [[330, -660], [320, -420], [300, -120], [215, 30], [235, 170], [215, 290]], w: 9 }], via: { dalbokite: [[300, 190], [420, 420]] },
    npcs: [['morena', 'Управителката Морена', 'keeper', 'Печатът на Морград е под водата, в Подводния свод.'], ['zdravka', 'Лечителката Здравка', 'teacher', 'Лечението е вода, която помни как е било преди раната.'],
      ['dimitar', 'Димитър', 'bank', 'Банката е на брега. Пазим и злато, и спомени.'], ['velislava', 'Велислава', 'trade', 'Сол, сушена риба и бисери от Бисерно.'],
      ['ganka', 'Старата Ганка', 'portal', 'Порталът е като прилива. Идва и си отива.'], ['ivaylo', 'Ивайло', 'guard', 'Дълбоките води са на югоизток. Там има само острови и буря.']] },
  fara: { name: 'Фарът на бурите', obl: 'Фара на бурите', land: 'morenia', tier: 6, kind: 'fort', biome: 'coast', map: [690, 825], note: 'крепост · кожи', schools: [], craft: [{ k: 'leather', name: 'кожи' }],
    town: [60, 270], townR: 48, townH: 26, g: { rug: 1.1, calm: [70, 280], wall: 85, trees: 0.2 },
    sea: { planes: [[-0.97, 0.24, 300], [0.97, 0.24, 330], [0, 1, 470]], wob: 55, cliff: true }, islands: [[400, 330, 42, 2.2], [-430, 360, 50, 14]],
    ruin: { name: 'Корабът-призрак', kind: 'wreck', at: [400, 330] }, portal: { tier: 6, at: [-150, 120] }, feat: [{ k: 'plateau', at: [60, 270], r: 110, h: 26 }],
    npcs: [['tihomir', 'Пазачът на фара Тихомир', 'chief', 'Фарът свети, за да се върне всеки кораб.'], ['rayna', 'Кожарката Райна', 'craft', 'Тюленовата кожа не пуска вода. Ще ти ушия ботуши.'],
      ['niko', 'Нико', 'quarter', 'Бурята идва от юг. Винаги от юг.'], ['delcho', 'Делчо', 'portal', 'Порталът води към шесто ниво. Морето го пази.']] },
  dalbokite: { name: 'Дълбоките води', land: 'morenia', tier: 7, kind: 'wild', biome: 'coast', map: [995, 862], note: 'острови · Т7–8', schools: [], craft: [],
    town: [-330, -400], townR: 34, g: { rug: 1.2, calm: [50, 220], wall: 80, trees: 0.3 },
    sea: { planes: [[0.7071, 0.7071, -400]], wob: 80 }, portal: { tier: 8, at: [255, -25] },
    islands: [[-40, -130, 125, 22], [255, -25, 85, 16], [60, 230, 110, 20], [-190, 250, 78, 14], [310, 270, 95, 18], [440, 500, 58, 10], [-380, 460, 50, 9], [-120, 520, 40, 7]],
    paths: [[[-260, -330], [-120, -190], [-40, -130]], [[-40, -130], [120, -80], [255, -25]], [[-40, -130], [0, 60], [60, 230]], [[60, 230], [190, 260], [310, 270]], [[60, 230], [-70, 250], [-190, 250]]],
    npcs: [['angel', 'Лодкарят Ангел', 'scout', 'Плитчините свързват островите. При прилив внимавай.'], ['elitsa', 'Елица', 'trade', 'Корали и миди от дълбокото. Купувам перли.']] },

  // ---- Горания: земя на Земята ----
  kamenitsa: { name: 'Каменица', land: 'gorania', tier: 1, kind: 'start', biome: 'forest', map: [540, 515], note: 'магия Земя · дърво и камък', schools: ['earth'], craft: [{ k: 'wood', name: 'дърво' }, { k: 'stone', name: 'камък' }],
    town: [0, 0], townR: 64, g: { rug: 0.85, calm: [150, 420], wall: 100, trees: 0.55 },
    ruin: { name: 'Старият кладенец', kind: 'well', at: [165, -160] }, feat: [{ k: 'peak', at: [-250, -170], r: 110, h: 42, rock: 1, name: 'Кариерата' }], lakes: [[230, 230, 68, 44]],
    npcs: [['kamen', 'Учителят Камен', 'teacher', 'Земята е търпелива. Научи се да чакаш с нея.'], ['gorana', 'Дърварката Горана', 'craft', 'Сечи само старите дървета и сади нови.'],
      ['velin', 'Каменарят Велин', 'craft2', 'Кариерата е на северозапад. Камъкът там е мек и бял.'], ['dena', 'Баба Дена', 'elder', 'Добре дошла в Каменица. Тук къщите са от камък и помнят дълго.']] },
  mahovo: { name: 'Мъхово', land: 'gorania', tier: 3, kind: 'town', biome: 'forest', map: [470, 430], note: 'билки · укротяване', schools: ['tame'], craft: [{ k: 'herbs', name: 'билки' }],
    town: [0, 0], townR: 64, g: { rug: 1.0, calm: [120, 380], wall: 105, trees: 0.65 },
    ruin: { name: 'Корените', kind: 'roots', at: [-225, -260] }, lakes: [[-240, -110, 58, 40], [210, -200, 50, 34], [-130, 250, 54, 38]],
    npcs: [['detelina', 'Билкарката Детелина', 'craft', 'Мъхът расте там, където земята е доволна.'], ['valchan', 'Укротителят Вълчан', 'teacher', 'Животното ти вярва, когато ти не бързаш.'],
      ['goran', 'Дядо Горан', 'elder', 'Езерцата на Мъхово са лековити. Пий само от изворите.'], ['mirela', 'Мирела', 'trade', 'Семена, билки, корени. Всичко от гората.']] },
  skalograd: { name: 'Скалоград', land: 'gorania', tier: 4, kind: 'capital', biome: 'forest', map: [440, 610], note: 'столица · дъски +20%', schools: [], craft: [{ k: 'plank', name: 'дъски', bonus: 0.2, item: 'plank' }],
    town: [90, -20], townR: 88, g: { rug: 1.1, calm: [170, 440], wall: 110, trees: 0.55, base: 14 },
    ruin: { name: 'Каменният колос', kind: 'colossus', at: [-290, -140] }, portal: { tier: 4, at: [-10, 110] },
    canyons: [{ p: [[-120, -660], [-150, -380], [-95, -180], [-130, 40], [-250, 250], [-300, 660]], w: 70, floor: 1.5 }],
    rivers: [{ p: [[-120, -660], [-150, -380], [-95, -180], [-130, 40], [-250, 250], [-300, 660]], w: 8 }],
    npcs: [['zdravko', 'Кметът Здравко', 'keeper', 'Скалоград пази един от печатите. Колосът знае къде.'], ['vyara', 'Майсторката Вяра', 'guild', 'При нас от едно дърво излизат с една пета повече дъски.'],
      ['hristo', 'Христо', 'bank', 'Банката е издълбана в скалата. Няма по-сигурно място.'], ['tsvetana', 'Цветана', 'trade', 'Дъски, смола, свещи от пчелен восък.'],
      ['miladin', 'Миладин', 'portal', 'Порталът е в южния край на града.'], ['stefan', 'Стефан', 'guard', 'Каньонът е дълбок. Минавай само по моста.']] },
  koren: { name: 'Корен', land: 'gorania', tier: 6, kind: 'fort', biome: 'forest', map: [300, 500], note: 'крепост · призоваване', schools: ['summon'], craft: [],
    town: [-40, 30], townR: 48, g: { rug: 1.2, calm: [70, 280], wall: 115, trees: 0.75 },
    sea: { planes: [[-1, 0, 430]], wob: 70 }, ruin: { name: 'Древното дърво', kind: 'tree', at: [-175, -165] }, portal: { tier: 6, at: [-225, 150] },
    feat: [{ k: 'peak', at: [-175, -165], r: 70, h: 18 }],
    npcs: [['kremena', 'Командирката Кремена', 'chief', 'Корените на Древното дърво стигат под цялата крепост.'], ['vida', 'Призовавачката Вида', 'teacher', 'Не заповядвай на духа. Помоли го.'],
      ['lyuben', 'Любен', 'quarter', 'Гората пее нощем. Не ѝ отговаряй.'], ['samuil', 'Самуил', 'portal', 'Порталът към шесто ниво спи между корените.']] },
  divata: { name: 'Дивата гора', land: 'gorania', tier: 7, kind: 'wild', biome: 'forest', map: [255, 640], note: 'диви земи · Т7–8', schools: [], craft: [],
    town: [260, -60], townR: 34, g: { rug: 1.5, calm: [50, 220], wall: 125, trees: 0.8 },
    sea: { planes: [[-1, 0, 470], [0, 1, 450]], wob: 70 }, portal: { tier: 8, at: [-170, -175] },
    canyons: [{ p: [[110, -660], [10, -320], [-140, -110], [-300, 140], [-500, 250]], w: 50, floor: 2 }],
    rivers: [{ p: [[110, -660], [10, -320], [-140, -110], [-300, 140], [-500, 250]], w: 7 }],
    npcs: [['dragana', 'Ловджийката Драгана', 'scout', 'Тук дърветата са по-стари от пътищата. Не се отклонявай.'], ['metodi', 'Отшелникът Методи', 'trade', 'Смяна: твоите гъби за моите корени.']] },
};

// the roads of the map between settlements (world_map_v3.svg): each one is an exit on both zones' edges
const EDGES = [['valley', 'vetrilo'], ['valley', 'zharava'], ['valley', 'rositsa'], ['valley', 'kamenitsa'],
  ['vetrilo', 'perushina'], ['vetrilo', 'oblakovgrad'], ['perushina', 'orlovo'], ['oblakovgrad', 'burnite'],
  ['zharava', 'iskrovets'], ['zharava', 'plamengrad'], ['iskrovets', 'chervena'], ['plamengrad', 'pepelnite'],
  ['rositsa', 'biserno'], ['rositsa', 'morgrad'], ['biserno', 'fara'], ['morgrad', 'dalbokite'],
  ['kamenitsa', 'mahovo'], ['kamenitsa', 'skalograd'], ['mahovo', 'koren'], ['skalograd', 'divata'],
  ['oblakovgrad', 'iskrovets'], ['plamengrad', 'morgrad'], ['biserno', 'skalograd'], ['mahovo', 'perushina']];

// the valley's four passes: picked to fit today's valley (heightFn in game.js). Each partner arrives at the mirrored point (-x, -z) of its own edge
export const VALLEY_EXITS = {
  N: { to: 'vetrilo', at: [-200, -640], road: { w: 3, p: [[-60, -360], [-108, -450], [-155, -545], [-200, -640]] }, why: 'западно от Връх Снежанка, между езерото и боровата гора' },
  E: { to: 'zharava', at: [640, 125], road: { w: 2.5, p: [[520, 100], [580, 116], [640, 125]] }, why: 'от пътя за фара по скалите, над пролома на реката' },
  S: { to: 'rositsa', at: [320, 640], road: { w: 3, p: [[0, 480], [140, 500], [262, 552], [320, 640]] }, why: 'от южния плаж на изток, покрай лагуната' },
  W: { to: 'kamenitsa', at: [-640, 100], road: { w: 3, p: [[-300, 150], [-445, 122], [-560, 105], [-640, 100]] }, why: 'от Цветните ливади право на запад' },
};
const VX = Object.fromEntries(Object.values(VALLEY_EXITS).map((e) => [e.to, e.at]));

const sideOf = (x, z) => Math.abs(x) >= Math.abs(z) ? (x > 0 ? 'E' : 'W') : (z > 0 ? 'S' : 'N');
function edgePoint(dx, dz) {   // where a ray from the middle leaves the square, kept away from the corners
  const t = ZH / Math.max(Math.abs(dx), Math.abs(dz)); let x = dx * t, z = dz * t;
  if (Math.abs(x) >= Math.abs(z)) { x = Math.sign(x) * ZH; z = clamp(z, -EDGE, EDGE); } else { z = Math.sign(z) * ZH; x = clamp(x, -EDGE, EDGE); }
  return [Math.round(x), Math.round(z)];
}
const bearing = (x, z) => Math.round(((Math.atan2(x, -z) * 180 / Math.PI) + 360) % 360);

export const ZONES = {};
for (const [id, s] of Object.entries(SPEC)) {
  const z = ZONES[id] = { id, ...s, landName: LANDS[s.land].name, kindName: KINDS[s.kind], band: BAND[s.tier] || [s.tier, s.tier], tierMax: s.kind === 'wild' ? 8 : s.tier,
    start: s.kind === 'start', exits: [], seed: [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7) };
  z.townR = s.townR || 64; z.g = { rug: 1, calm: [120, 400], wall: 80, trees: 0.3, ...(s.g || {}) };
  if (z.ruin && !z.ruin.at) z.ruin = null;
  z.portal = s.portal || null; z.ruin = s.ruin || null;
}
for (const [a, b] of EDGES) {
  let p;
  if (a === 'valley') p = VX[b];
  else { const [ax, ay] = SPEC[a].map, [bx, by] = SPEC[b].map; p = edgePoint(bx - ax, by - ay); }   // the map's road leaves in this direction
  const q = [-p[0], -p[1]];
  ZONES[a].exits.push({ to: b, side: sideOf(...p), at: p, bearing: bearing(...p), name: ZONES[b].obl || ZONES[b].name });   // name after „към“
  ZONES[b].exits.push({ to: a, side: sideOf(...q), at: q, bearing: bearing(...q), name: ZONES[a].obl || ZONES[a].name });
}
export const zoneOf = (z) => typeof z === 'string' ? ZONES[z] : z;
export const ZONE_IDS = Object.keys(ZONES);
export const exitTo = (from, to) => zoneOf(from)?.exits.find((e) => e.to === to) || null;
// where she stands after arriving from another zone: a few metres inside the exit she came through, facing in
export function arrival(zone, from) {
  const e = exitTo(zone, from); if (!e) return null;
  const [x, z] = e.at, L = Math.hypot(x, z), ix = -x / L, iz = -z / L, d = 34;
  const nx = e.side === 'E' ? -1 : e.side === 'W' ? 1 : 0, nz = e.side === 'S' ? -1 : e.side === 'N' ? 1 : 0;
  return { x: x + nx * d + ix * 2, z: z + nz * d + iz * 2, yaw: Math.atan2(nx, nz) };
}

// ---------------- a zone's plan: roads, grades and the height function (built once per zone) ----------------
const PLANS = new Map();
function makeRoad(pts, w, main, to) {
  const r = { w, p: pts, main, to, cl: [0] };
  for (let i = 1; i < pts.length; i++) r.cl.push(r.cl[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  r.L = r.cl[r.cl.length - 1]; r.bb = box(pts, main ? 150 : 32); r.bi = box(pts, w + 28);
  r.px = Float64Array.from(pts, (q) => q[0]); r.pz = Float64Array.from(pts, (q) => q[1]); r.il = Float64Array.from(pts.slice(1), (q, i) => 1 / (((q[0] - pts[i][0]) ** 2 + (q[1] - pts[i][1]) ** 2) || 1));
  return r;
}
function wiggle(Z, a, b, k, amp) {   // a road between two points: bends a little, deterministically
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 95)), px = -(b[1] - a[1]) / L, pz = (b[0] - a[0]) / L, out = [];
  for (let i = 1; i < n; i++) { const t = i / n, w = (hash2(Z.seed * 0.37 + k * 3.1, i * 1.7) - 0.5) * 2 * Math.min(amp, L * 0.1) * Math.sin(Math.PI * t); out.push([a[0] + (b[0] - a[0]) * t + px * w, a[1] + (b[1] - a[1]) * t + pz * w]); }
  return out;
}
const plazaR = (Z) => ({ start: 10, town: 12, capital: 16, fort: 9, wild: 6 }[Z.kind] || 10);
function plan(Z) {
  let P = PLANS.get(Z.id); if (P) return P;
  P = { Z, roads: [], rivers: [], exits: [] }; PLANS.set(Z.id, P);
  const [tx, tz] = Z.town, pr = plazaR(Z);
  Z.exits.forEach((e, k) => {   // main roads: plaza edge -> map direction -> straight onto the edge
    const [ex, ez] = e.at, nx = e.side === 'E' ? 1 : e.side === 'W' ? -1 : 0, nz = e.side === 'S' ? 1 : e.side === 'N' ? -1 : 0;
    const L = Math.hypot(ex - tx, ez - tz), s = [tx + (ex - tx) / L * pr, tz + (ez - tz) / L * pr], pre = [ex - nx * 60, ez - nz * 60];
    const via = (Z.via && Z.via[e.to]) || [], ctl = [s, ...via, pre], pts = [s];
    for (let i = 0; i < ctl.length - 1; i++) { pts.push(...wiggle(Z, ctl[i], ctl[i + 1], k * 7 + i, 55)); pts.push(ctl[i + 1]); }
    pts.push([ex, ez]);
    P.roads.push(makeRoad(pts.map(([x, z]) => [Math.round(x), Math.round(z)]), 3, true, e.to));
    P.exits.push({ x: ex, z: ez, h: 0, to: e.to });
  });
  for (const r of Z.rivers || []) P.rivers.push({ p: r.p, w: r.w, v: r.w * 7, bank: 0.24, bb: box(r.p, r.w * 7), S: prep(r.p, Math.max(r.w * 7, 60)) });
  for (const c of Z.canyons || []) { c.bb = box(c.p, c.w * 1.1); c.S = prep(c.p, c.w * 1.1); }
  P.H = makeH(Z, P);
  // the settlement sits at the mean natural height around it; then each road gets a gentle grade that follows the land
  if (Z.townH === undefined) { let s = 0, n = 0; for (let a = 0; a < 6.28; a += 0.785) for (const d of [0, 25, 50]) { s += P.H(tx + Math.cos(a) * d, tz + Math.sin(a) * d, false); n++; } P.townH = clamp(s / n, 3, 70); }
  else P.townH = Z.townH;
  const minor = [];   // paths to the ruin and the portal branch off the nearest main road
  const branch = (to, k) => { let b = null, bd = 1e9; for (const r of P.roads) for (let s = 0; s <= r.L; s += 10) { const q = along(r, s), d = Math.hypot(q[0] - to[0], q[1] - to[1]); if (d < bd && Math.hypot(q[0] - tx, q[1] - tz) > Z.townR * 0.5) { bd = d; b = q; } }
    if (!b || bd < 25) return; const end = [to[0] + (b[0] - to[0]) / bd * 9, to[1] + (b[1] - to[1]) / bd * 9]; minor.push(makeRoad([b.map(Math.round), ...wiggle(Z, b, end, k === 'ruin' ? 41 : 42, 25).map((q) => q.map(Math.round)), end.map(Math.round)], 2, false, k)); };
  if (Z.ruin && Z.ruin.at) branch(Z.ruin.at, 'ruin');
  if (Z.portal && Z.portal.at && !Z.paths && Math.hypot(Z.portal.at[0] - tx, Z.portal.at[1] - tz) > Z.townR * 0.8) branch(Z.portal.at, 'portal');   // on the islands the sandbar paths lead there
  for (const pth of Z.paths || []) { const pts = [pth[0]]; for (let i = 0; i < pth.length - 1; i++) { pts.push(...wiggle(Z, pth[i], pth[i + 1], 60 + i, 20)); pts.push(pth[i + 1]); } minor.push(makeRoad(pts.map((q) => q.map(Math.round)), 2, false, 'path')); }
  P.roads.push(...minor);
  for (const r of P.roads) grade(P, r);
  for (const e of P.exits) e.h = P.roads.find((r) => r.main && r.to === e.to).g.at(-1);
  for (const r of P.roads) r.S = prep(r.p, r.w + 3);
  P.roadD = (x, z) => { let b = 99; for (const r of P.roads) { const d = prepD(r.S, x, z) - r.w; if (d < b) b = d; } return b; };   // metres off the nearest road's edge, 99 when far
  return P;
}
function along(r, s) {   // the point s metres along a road
  s = clamp(s, 0, r.L); let i = 1; while (i < r.cl.length - 1 && r.cl[i] < s) i++;
  const t = (s - r.cl[i - 1]) / (r.cl[i] - r.cl[i - 1] || 1); return [lerp(r.p[i - 1][0], r.p[i][0], t), lerp(r.p[i - 1][1], r.p[i][1], t)];
}
function grade(P, r) {   // the road's height every 8 m: the land under it, smoothed over ~130 m, never steeper than 1 in 7, above the water
  const GS = 8, n = Math.max(2, Math.ceil(r.L / GS) + 1), raw = new Float32Array(n), g = new Float32Array(n), fix = new Float32Array(n).fill(NaN), tx = P.Z.town[0], tz = P.Z.town[1];
  for (let i = 0; i < n; i++) { const [x, z] = along(r, i * r.L / (n - 1)); raw[i] = P.H(x, z, false); }
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -8; k <= 8; k++) { const j = clamp(i + k, 0, n - 1); s += raw[j]; c++; } g[i] = Math.max(s / c, r.main || r.to === 'path' ? 1.3 : 2); }
  for (let i = 0; i < n; i++) { const [x, z] = along(r, i * r.L / (n - 1)); if (len(x - tx, z - tz) < P.Z.townR * 0.9) fix[i] = P.townH; }   // inside the settlement the road is the plaza's level
  if (!r.main) { const a = pin(P, r, r.p[0]), b = pin(P, r, r.p[r.p.length - 1]); if (a !== null) fix[0] = a; if (b !== null) fix[n - 1] = b; }   // a branch meets its road at that road's height
  const ds = r.L / (n - 1), up = 0.14 * ds, hold = () => { for (let i = 0; i < n; i++) if (fix[i] === fix[i]) g[i] = fix[i]; };
  const limit = () => { hold(); for (let pass = 0; pass < 3; pass++) { for (let i = 1; i < n; i++) g[i] = clamp(g[i], g[i - 1] - up, g[i - 1] + up); for (let i = n - 2; i >= 0; i--) g[i] = clamp(g[i], g[i + 1] - up, g[i + 1] + up); hold(); } };
  limit();
  if (r.main) { const k0 = Math.max(0, n - 1 - Math.round(75 / ds)); for (let i = k0; i < n; i++) fix[i] = g[k0]; limit(); }   // level for the last 75 m: she arrives on open ground
  r.g = Array.from(g, (v) => Math.round(v * 100) / 100); r.gs = ds;
}
function pin(P, r, [x, z]) {   // the grade of an already graded road passing within 4 m of (x, z)
  for (const q of P.roads) { if (q === r || !q.g) continue; for (let k = 0; k < q.p.length - 1; k++) { const ax = q.p[k][0], az = q.p[k][1], dx = q.p[k + 1][0] - ax, dz = q.p[k + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (len(x - ax - dx * t, z - az - dz * t) < 4) return gradeAt(q, q.cl[k] + (q.cl[k + 1] - q.cl[k]) * t); } }
  return null;
}
const gradeAt = (r, s) => { const u = clamp(s / r.gs, 0, r.g.length - 1), i = Math.min(r.g.length - 2, Math.floor(u)); return lerp(r.g[i], r.g[i + 1], u - i); };

function makeH(Z, P) {
  const g = Z.g, tx = Z.town[0], tz = Z.town[1], TR = Z.townR, sd = Z.seed;
  const o1 = (sd * 0.131) % 40, o2 = (sd * 0.217) % 40, o3 = (sd * 0.093) % 40 + 20, o4 = (sd * 0.171) % 40 - 20, o5 = (sd * 0.057) % 40, o6 = (sd * 0.311) % 40;
  const B = { snow: 0, desert: 1, coast: 2, forest: 3 }[Z.biome], rug = g.rug, c0 = g.calm[0], c1 = g.calm[1], wall = g.wall, base = g.base ?? 0;
  const mesa = g.mesa ?? 0.62, dune = g.dune ?? 0.5, mass = g.mass ?? 0.5;
  // flat arrays: plain index loops stay fast in Safari's JavaScriptCore (for..of with destructuring does not)
  const flat = (a, n) => Float64Array.from((a || []).flatMap((q) => q.slice(0, n)));
  const FK = Int8Array.from((Z.feat || []).map((f) => ({ peak: 0, plateau: 1, crater: 2, volcano: 3 }[f.k]))), FE = flat((Z.feat || []).map((f) => [f.at[0], f.at[1], f.r, f.h, f.c || 0, (f.k === 'peak' ? f.r * 2.3 : f.k === 'volcano' ? f.r : f.r * 1.3) ** 2]), 6), nF = FK.length;
  const LK = flat(Z.lakes, 4), nL = LK.length / 4, IS = flat(Z.islands, 4), nI = IS.length / 4;
  const SEA = Z.sea, SP = flat(SEA && SEA.planes, 3), SC = flat(SEA && SEA.circles, 3), SL = flat(SEA && SEA.land, 3), wob = SEA ? SEA.wob : 0, cliff = SEA && SEA.cliff;
  const RD = P.roads, D = new Float64Array(32), T = new Float64Array(32), RV = P.rivers, CN = Z.canyons || [];
  return function H(x, z, full) {
    // the roads first: their distance opens the passes in the edge and carries the grade
    let dMain = 1e9; const nR = RD.length, rim = x > 415 || x < -415 || z > 415 || z < -415;
    for (let i = 0; i < nR; i++) {
      const r = RD[i]; D[i] = 1e9; if (full && !r.g) continue; const bb = r.main && rim ? r.bb : r.bi; if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) continue;
      const px = r.px, pz = r.pz; let b = 1e18, bk = 0, bt = 0;
      for (let k = 0; k < px.length - 1; k++) { const ax = px[k], az = pz[k], dx = px[k + 1] - ax, dz = pz[k + 1] - az; let t = ((x - ax) * dx + (z - az) * dz) * r.il[k]; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < b) { b = d; bk = k; bt = t; } }
      D[i] = Math.sqrt(b); T[i] = r.cl[bk] + (r.cl[bk + 1] - r.cl[bk]) * bt; if (r.main && D[i] < dMain) dMain = D[i];
    }
    const n1 = fbm(x * 0.0025 + o1, z * 0.0025 + o2), n2 = fbm(x * 0.0055 + o3, z * 0.0055 + o4), n3 = fbm(x * 0.018 + o5, z * 0.018 + o6);
    const dt = Math.sqrt((x - tx) * (x - tx) + (z - tz) * (z - tz)), rk = rug * (0.1 + 0.9 * sstep(c0, c1, dt));
    let h;
    if (B === 0) {   // high green meadows between big snowy massifs, ridged on top
      const m = sstep(mass - 0.16, mass + 0.3, n2), rr = 1 - Math.abs(2 * n3 - 1);
      h = 14 + (n1 - 0.5) * 40 + (n3 - 0.5) * 5 + rk * m * m * (120 + 60 * n1 + rr * 26);
    } else if (B === 1) {   // dune seas where n1 is high, flat-topped mesas on striped red walls where n2 is
      const dm = sstep(0.48, 0.62, n1), dn = Math.sin((x * 0.82 + z * 0.36) * 0.05 + n1 * 12 + n3 * 2.2) * 0.5 + 0.5;
      h = 6 + (n1 - 0.5) * 20 + dn * dn * (1 + (3 + 9 * dune) * dm) * (0.35 + 0.65 * rk) + (n3 - 0.5) * 2;
      const m = sstep(mesa, mesa + 0.02, n2); if (m > 0) h = lerp(h, 16 + rk * 26 + 10 * rk * sstep(mesa + 0.07, mesa + 0.085, n2) + (n3 - 0.5) * 2, m);
    } else if (B === 2) h = 9 + (n1 - 0.5) * 30 + (n2 - 0.4) * 34 * rk + (n3 - 0.5) * 4;   // soft green hills down to the water
    else h = 12 + base + (n1 - 0.5) * 40 + n2 * n2 * 64 * rk + (n3 - 0.5) * 5;                // rolling forest hills
    for (let i = 0; i < nF; i++) {
      const o = i * 6, dx = x - FE[o], dz = z - FE[o + 1], d2 = dx * dx + dz * dz; if (d2 > FE[o + 5]) continue;
      const d = Math.sqrt(d2), fr = FE[o + 2], fh = FE[o + 3], k = FK[i];
      if (k === 0) h += fh * Math.exp(-(d / fr) * (d / fr)) * (0.75 + 0.5 * n2);
      else if (k === 1) h = lerp(h, fh + (n3 - 0.5) * 2, 1 - sstep(fr * 0.8, fr * 1.25, d * (1 + (n2 - 0.5) * 0.9 + (n3 - 0.5) * 0.12)));
      else if (k === 2) { const u = d / fr; h -= fh * Math.max(0, 1 - u * u); h += fh * 0.45 * Math.exp(-(((d - fr) / (fr * 0.3)) ** 2)); }
      else {   // a cone with gullies and a crater; the crater floor is lava (see zoneColor)
        const u = d / fr, gul = 1 - 0.18 * Math.abs(Math.sin(Math.atan2(dz, dx) * 9 + n2 * 6)) * (1 - u), fc = FE[o + 4];
        h = Math.max(h, h * (1 - smooth(1 - u)) + fh * Math.pow(1 - smooth(u), 1.35) * gul * (0.92 + 0.16 * n3));
        if (d < fc * 1.3) h = lerp(h, fh * 0.66, 1 - sstep(fc * 0.6, fc * 1.05, d));
      }
    }
    for (let i = 0; i < CN.length; i++) { const c = CN[i]; const dc = prepD(c.S, x, z); if (dc < c.w) h = lerp(h, c.floor + (n3 - 0.5) * 1.5, 1 - sstep(c.w * 0.42, c.w * 0.8, dc)); }   // steep canyon walls
    if (h < 3) h = 3 - 2.2 * (1 - Math.exp((h - 3) / 2.2));   // dry land never dips under the water by chance: only the sea, lakes and rivers do
    // the zone edge: mountains, red cliffs or high forest hills, opened where a road leaves
    const e = (x > 0 ? x : -x) > (z > 0 ? z : -z) ? (x > 0 ? x : -x) : (z > 0 ? z : -z), bw = sstep(450, 600, e + (n1 - 0.5) * 90) * sstep(40, 150, dMain);
    if (bw > 0) { const wr = 1 - Math.abs(2 * n2 - 1); h = lerp(h, Math.max(h, wall * (0.45 + 0.55 * wr * wr) + (n3 - 0.5) * 10), bw); }
    let cw = -1;   // a middle-sized noise that bends coasts, islands and lake shores; only paid for near water
    if (SEA) {   // metres into the sea (negative on land)
      let d = -1e9;
      for (let i = 0; i < SP.length; i += 3) { const v = SP[i] * x + SP[i + 1] * z - SP[i + 2]; if (v > d) d = v; }
      for (let i = 0; i < SC.length; i += 3) { const v = SC[i + 2] - Math.sqrt((x - SC[i]) ** 2 + (z - SC[i + 1]) ** 2); if (v > d) d = v; }
      for (let i = 0; i < SL.length; i += 3) { const v = Math.sqrt((x - SL[i]) ** 2 + (z - SL[i + 1]) ** 2) - SL[i + 2]; if (v < d) d = v; }
      d += (n1 - 0.5) * wob;
      if (d > -260) {
        cw = fbm(x * 0.0068 + o2, z * 0.0068 + o1); d += (cw - 0.5) * wob * 2.4 + (n3 - 0.5) * 12;
        if (d > -110) {
          const beach = 0.9 + (n3 - 0.5) * 0.8;
          h = cliff ? lerp(h, Math.min(h, beach), sstep(-20, -4, d)) : lerp(h, Math.min(h, beach + Math.max(0, -d) * 0.11), sstep(-110, -3, d));
          h = lerp(h, -1.6 - 7.5 * sstep(25, 150, d), sstep(-3, 14, d));
        }
      }
      for (let i = 0; i < IS.length; i += 4) {
        const ir = IS[i + 2] * 1.35, ix = IS[i], iz = IS[i + 1]; if (x < ix - ir || x > ix + ir || z < iz - ir || z > iz + ir) continue;
        if (cw < 0) cw = fbm(x * 0.0068 + o2, z * 0.0068 + o1);
        const u = Math.sqrt((x - ix) ** 2 + (z - iz) ** 2) / IS[i + 2] + (cw - 0.5) * 0.9 + (n3 - 0.5) * 0.14;   // lobed, not round
        if (u < 1) { const k = 1 - u, it = IS[i + 3], top = k < 0.2 ? lerp(-1.5, 1.0, k / 0.2) : 1.0 + (it - 1.0) * smooth((k - 0.2) / 0.8) * (0.75 + 0.5 * n2); h = Math.max(h, top + (n3 - 0.5) * 0.6); }
      }
    }
    for (let i = 0; i < LK.length; i += 4) {
      const rx = LK[i + 2], rz = LK[i + 3], ux = (x - LK[i]) / rx, uz = (z - LK[i + 1]) / rz; if (ux > 3 || ux < -3 || uz > 3 || uz < -3) continue;
      const u = Math.sqrt(ux * ux + uz * uz) + (n2 - 0.5) * 0.5 + (n3 - 0.5) * 0.12;
      if (u < 2.8) { h = lerp(h, Math.min(h, 3 + u * 4), 1 - sstep(1.3, 2.8, u)); if (u < 1.3) h = lerp(h, -4.5 + (n3 - 0.5) * 2, 1 - sstep(0.75, 1.15, u)); }
    }
    if (!full) return h;
    for (let i = RD.length - 1; i >= 0; i--) { const r = RD[i], d = D[i]; if (d > r.w + 26) continue; h = lerp(h, gradeAt(r, T[i]), 1 - sstep(r.w + 1.2, r.w + 26, d)); }   // gentle road corridors; main roads last, so they win where a branch joins
    if (dt < TR * 1.3) h = lerp(h, P.townH + (n3 - 0.5) * 0.5, 1 - sstep(TR * 0.82, TR * 1.3, dt));   // the settlement stands on level ground
    for (let i = 0; i < P.exits.length; i++) { const q = P.exits[i], ex = x - q.x, ez = z - q.z; if (ex > 80 || ex < -80 || ez > 80 || ez < -80) continue; const d = Math.sqrt(ex * ex + ez * ez); if (d < 80) h = lerp(h, q.h, 1 - sstep(28, 80, d)); }   // open land where she arrives
    for (let i = 0; i < RV.length; i++) { const r = RV[i]; const dr = prepD(r.S, x, z); if (dr < r.v) { h = lerp(h, Math.min(h, 2.2 + dr * r.bank), 1 - sstep(r.w * 2.2, r.v, dr)); h = lerp(h, -1.7 + (n3 - 0.5) * 0.6, 1 - sstep(r.w * 0.45, r.w, dr)); } }
    return h;
  };
}

// the zone's height in metres, the same style as the valley: heightFn(x, z) for x, z in -640..640 (it stays sensible a little beyond)
export function zoneHeight(zone) { const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return null; const P = plan(Z); return (x, z) => P.H(x, z, true); }
export const zoneRoads = (zone) => { const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return [VALLEY_EXITS.N.road, VALLEY_EXITS.E.road, VALLEY_EXITS.S.road, VALLEY_EXITS.W.road]; return plan(Z).roads.map((r) => ({ w: r.w, p: r.p })); };
export const zoneRivers = (zone) => { const Z = zoneOf(zone); return Z && Z.kind !== 'hub' ? plan(Z).rivers.map((r) => r.p) : []; };

// ---------------- the painted ground ----------------
const PAL = {
  snow: { g1: 0x6fae80, g2: 0x52917a, g3: 0xa6d18f, forest: 0x2f6b5c, accent: 0xb9a6e0, rock: 0xa8a6bf, rock2: 0x8a8ca6, snow: 0xf4f6fb, shade: 0xd2ddf2, soil: 0xb59f88, plaza: 0xcbbfae, sand: 0xe8dcb4 },
  desert: { g1: 0xdcaa6a, g2: 0xc8844e, g3: 0xeccb8e, forest: 0x9aa152, accent: 0x7fae5a, rock: 0xbd5f3c, rock2: 0x9a4a32, band: 0xe6a874, top: 0xb8724a, ash: 0x6c6272, basalt: 0x463c4a, lava: 0xff6a2a, soil: 0x9c6c48, plaza: 0xe0bf94, sand: 0xf0d9a0 },
  coast: { g1: 0x66b884, g2: 0x4a9c78, g3: 0xa4dc98, forest: 0x37805f, accent: 0xf6b8c8, rock: 0xb3ada6, rock2: 0x8f8b88, soil: 0xbfa284, plaza: 0xd8cbb4, sand: 0xf2dfa6, wet: 0xd5bf8a },
  forest: { g1: 0x62a65e, g2: 0x47895a, g3: 0x9ccb70, forest: 0x2f6a48, accent: 0xe8d070, rock: 0x8f9282, rock2: 0x767a6c, band: 0xcf9c6c, band2: 0xa8705a, soil: 0x9e8062, plaza: 0xc6b49a, sand: 0xe8d4a0 },
};
for (const p of Object.values(PAL)) for (const k of Object.keys(p)) p[k] = col(p[k]);
const DEEP = col(0x4fb6c4);
export function zoneColor(zone) {
  const Z = zoneOf(zone), P = plan(Z), C = PAL[Z.biome], g = Z.g, N = natureOf(Z), tx = Z.town[0], tz = Z.town[1], pr = plazaR(Z) + 2;
  const snowAt = g.snow ?? 999, vol = (Z.feat || []).filter((f) => f.k === 'volcano'), RK = (Z.feat || []).filter((f) => f.rock), B = Z.biome, RV = P.rivers, L = Z.lakes || [], CN = Z.canyons || [];
  const wet = (x, z) => { let w = 0; for (const r of RV) w = Math.max(w, 1 - sstep(10, 60, prepD(r.S, x, z))); for (const [lx, lz, rx, rz] of L) w = Math.max(w, 1 - sstep(1.2, 2.2, len((x - lx) / rx, (z - lz) / rz))); return w; };
  return (c, x, z, h, sl, roads = true) => {
    const n = fbm(x * 0.06, z * 0.06), n2 = fbm(x * 0.02 + 9, z * 0.02), dm = N.dunes(x, z), fo = N.forest(x, z, h, dm);
    if (B === 'desert') {   // ochre plain, pale dune seas, red clay, olive scrub, striped walls under darker mesa tops
      const w = wet(x, z);
      c.copy(C.g1).lerp(C.g2, smooth((n - 0.4) * 2.2) * 0.55).lerp(C.g3, Math.max(dm * 0.85, sstep(0.62, 0.8, n2) * 0.4));
      if (fo > 0) c.lerp(C.forest, fo * 0.6); if (w > 0) c.lerp(C.accent, w * 0.8);
      if (h > 17 && sl < 0.3) c.lerp(C.top, sstep(17, 24, h) * 0.45);
      if (sl > 0.35) c.lerp(Math.sin(h * 0.55 + n * 1.5) > 0.1 ? C.band : C.rock, sstep(0.35, 0.7, sl) * 0.92);   // strata about 11 m apart
      if (g.ash) c.lerp(C.ash, sstep(0.45, 0.7, fbm(x * 0.008 + 4, z * 0.008)) * 0.55);
      for (const f of vol) { const d = len(x - f.at[0], z - f.at[1]); if (d < f.r) { c.lerp(C.basalt, (1 - sstep(f.r * 0.35, f.r * 0.95, d)) * 0.85); if (d < f.c) c.lerp(C.lava, 1 - sstep(f.c * 0.55, f.c * 0.8, d)); else if (d < f.r * 0.8) c.lerp(C.lava, (1 - sstep(0.012, 0.03, Math.abs(fbm(x * 0.02 + 7, z * 0.02 - 3) - 0.5))) * (1 - sstep(f.c, f.r * 0.8, d)) * 0.9); } }
    } else {
      c.copy(C.g1).lerp(C.g2, smooth((n - 0.35) * 2.5)).lerp(C.g3, sstep(0.6, 0.8, n2) * 0.7);
      if (fo > 0) c.lerp(C.forest, fo * 0.55);
      if (B === 'snow') { c.lerp(C.accent, sstep(0.66, 0.74, fbm(x * 0.05 + 3, z * 0.05 - 8)) * 0.4 * (1 - fo)); if (h > 55) c.lerp(C.rock2, sstep(55, 120, h) * 0.5); }   // heather in the high meadows
      else if (B === 'coast') { c.lerp(C.accent, sstep(0.68, 0.76, fbm(x * 0.05 + 3, z * 0.05 - 8)) * 0.35 * (1 - fo)); if (h < 2.2 && h > -0.5) c.lerp(C.wet, sstep(2.2, 0.6, h) * 0.5); }
      else {   // buttercups in the clearings; red sandstone only in the canyons, mossy rock elsewhere
        c.lerp(C.accent, sstep(0.7, 0.78, fbm(x * 0.05 + 3, z * 0.05 - 8)) * 0.4 * (1 - fo));
        let cn = 0; for (const k of CN) cn = Math.max(cn, 1 - sstep(k.w * 0.7, k.w * 1.1, prepD(k.S, x, z)));
        if (sl > 0.4) c.lerp(cn > 0 ? (Math.sin(h * 0.55 + n * 1.5) > 0 ? C.band : C.band2) : C.rock, sstep(0.4, 0.75, sl) * (cn > 0 ? 0.9 : 0.6));
      }
      c.lerp(C.rock, sstep(0.65, 0.95, sl) * 0.7);
    }
    if (h > snowAt) c.lerp(C.snow, sstep(snowAt, snowAt + 14, h + (n - 0.5) * 16) * (1 - sstep(0.9, 1.3, sl) * 0.6)).lerp(C.shade, sstep(0.5, 0.9, sl) * sstep(snowAt, snowAt + 20, h) * 0.3);
    for (const f of RK) { const d = len(x - f.at[0], z - f.at[1]); if (d < f.r) c.lerp(C.rock, (1 - sstep(f.r * 0.35, f.r * 0.9, d + (n - 0.5) * 20)) * 0.75); }
    const rd = roads ? P.roadD(x, z) : 99; if (rd < 2) c.lerp(C.soil, (1 - sstep(-0.6, 1.6, rd + (n - 0.5) * 0.8)) * 0.92);
    const dt = len(x - tx, z - tz); if (roads && dt < pr + 2) c.lerp(C.plaza, (1 - sstep(pr - 1, pr + 2, dt + (n - 0.5) * 1.5)) * 0.85);   // the packed square
    c.lerp(C.sand, 1 - sstep(0.4, 1.3, h)); c.lerp(DEEP, 1 - sstep(-2.5, -0.4, h));
    return c;
  };
}

// ---------------- nature: trees, rocks, ore, foes ----------------
const NAT = {
  vetria: { trees: [['pine', 0.85], ['birch', 0.15]], rocks: ['granite', 'snowstone'], ores: [['ore', 'желязна руда', 1], ['silver', 'сребърна руда', 3], ['crystal', 'небесен кристал', 4], ['frost', 'леден кристал', 6]],
    foes: [['gust', 'вихрушка', 1], ['frostling', 'ледено духче', 3], ['stormcrow', 'бурен гарван', 4], ['snowgiant', 'снежен великан', 6, true]] },
  zharania: { trees: [['acacia', 0.6], ['palm', 0.4]], rocks: ['redstone', 'basalt'], ores: [['ore', 'желязна руда', 1], ['coal', 'въглен', 1], ['copper', 'медна руда', 3], ['fireopal', 'огнен опал', 4], ['obsidian', 'обсидиан', 6]],
    foes: [['ember', 'жарава искрица', 1], ['ashlizard', 'пепелен гущер', 3], ['magmaball', 'лавено топче', 4], ['ashshade', 'пепелна сянка', 6, true]] },
  morenia: { trees: [['oak', 0.5], ['willow', 0.3], ['pine', 0.2]], rocks: ['seastone', 'chalk'], ores: [['salt', 'сол', 1], ['ore', 'желязна руда', 1], ['seaglass', 'морско стъкло', 3], ['pearl', 'бисер', 4], ['coral', 'червен корал', 6]],
    foes: [['mist', 'мъглена сянка', 1], ['rockcrab', 'скален рак', 3], ['jelly', 'светеща медуза', 4], ['drowned', 'удавена сянка', 6, true]] },
  gorania: { trees: [['oak', 0.55], ['pine', 0.3], ['birch', 0.15]], rocks: ['granite', 'sandstone'], ores: [['ore', 'желязна руда', 1], ['clay', 'глина', 1], ['amber', 'кехлибар', 3], ['jade', 'горски нефрит', 4], ['heartwood', 'вековна сърцевина', 6]],
    foes: [['thorn', 'бодливо храстче', 1], ['mossling', 'мъхест таласъм', 3], ['rootling', 'коренче', 4], ['oakshade', 'дъбова сянка', 6, true]] },
};
const enchantOf = (t) => Math.round((0.1 + 0.3 * (t - 1) / 7) * 1000) / 1000;   // .1 at T1 .. .4 at T8
function natureOf(Z) {
  if (Z._nat) return Z._nat;
  const g = Z.g, tx = Z.town[0], tz = Z.town[1], B = Z.biome, T0 = g.trees ?? 0.3, sd = Z.seed;
  const o1 = (sd * 0.131) % 40, o2 = (sd * 0.217) % 40;
  const RK = (Z.feat || []).filter((f) => f.rock);
  const dunes = (x, z) => B === 'desert' ? sstep(0.48, 0.62, fbm(x * 0.0025 + o1, z * 0.0025 + o2)) : 0;   // the same n1 as the height: where the dune seas are
  const forest = (x, z, h, dm = dunes(x, z)) => {   // 0..1: how much of a wood this spot is (the ground darkens under it too)
    if (h < 1.2) return 0;
    const gv = fbm(x * 0.006 + sd % 13, z * 0.006 - 4);
    let d = B === 'forest' ? T0 * (0.05 + 1.15 * sstep(0.4, 0.55, gv)) : B === 'desert' ? 0.5 * sstep(0.5, 0.64, gv) : T0 * sstep(0.42, 0.62, gv) * 1.3;   // woods with clearings; scrub in the desert
    if (B === 'snow') d *= 1 - sstep((g.snow ?? 120) - 25, (g.snow ?? 120) + 5, h);
    if (B === 'desert') d *= 1 - dm;
    for (const f of RK) d *= sstep(f.r * 0.5, f.r * 0.95, len(x - f.at[0], z - f.at[1]));   // the quarry and sea cliffs stay bare
    d *= sstep(Z.townR * 0.9, Z.townR * (B === 'forest' ? 2.4 : 1.6), len(x - tx, z - tz));   // meadows round the village
    return clamp(d, 0, 1);
  };
  const wet = (x, z) => { let w = 0; for (const r of plan(Z).rivers) w = Math.max(w, 1 - sstep(8, 40, prepD(r.S, x, z))); for (const [lx, lz, rx, rz] of Z.lakes || []) w = Math.max(w, 1 - sstep(1.1, 1.6, len((x - lx) / rx, (z - lz) / rz))); return w; };   // palms by the water
  return (Z._nat = { forest, dunes, wet });
}
export function zoneNature(zone) {
  const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return null;
  const P = plan(Z), N = natureOf(Z), D = NAT[Z.land], g = Z.g, tx = Z.town[0], tz = Z.town[1], B = Z.biome;
  const tierAt = (x, z) => Z.kind !== 'wild' ? Z.tier : Math.round(lerp(7, 8.49, sstep(150, 650, Math.hypot(x - tx, z - tz))));   // wild lands: T7 by the camp, T8 deep inside
  const lv = (t) => [t * 3 - 2, (Z.kind === 'wild' ? Z.tierMax : t) * 3 + 1];   // T1 1–4 … T6 16–19; the wild lands 19–25, stronger away from the camp
  return {
    tier: Z.tier, band: Z.band, tierAt,
    enchant: { chance: enchantOf(Z.tier), chanceAt: (x, z) => enchantOf(tierAt(x, z)), levels: [0.1, 0.2, 0.3, 0.4], weights: Z.tier < 3 ? [1, 0, 0, 0] : Z.tier < 4 ? [0.7, 0.3, 0, 0] : Z.tier < 6 ? [0.55, 0.3, 0.15, 0] : Z.tier < 7 ? [0.4, 0.3, 0.2, 0.1] : [0.25, 0.3, 0.25, 0.2] },
    trees: { kinds: D.trees.map(([k, w]) => ({ k, w })), grid: 7,
      density: (x, z, h, sl) => (sl > 0.7 || P.roadD(x, z) < 1.5) ? 0 : B === 'desert' ? clamp(N.forest(x, z, h) * 0.2 + N.wet(x, z) * 0.45 + 0.004, 0, 0.6) : clamp(N.forest(x, z, h) * 0.9 + 0.04, 0, 0.9),
      pine: (x, z, h) => B === 'snow' ? 0.85 : B === 'forest' ? (h > 30 ? 0.7 : 0.3) : B === 'coast' ? 0.2 : 0 },
    rocks: { kinds: D.rocks, grid: 14, density: (x, z, h, sl) => h < 0.5 ? 0 : clamp(0.1 + sl * 0.55 + (B === 'snow' ? 0.12 : 0) + (B === 'desert' ? 0.1 : 0) + g.rug * 0.06, 0, 0.8) },
    ores: D.ores.filter(([, , t]) => t <= Z.tierMax).map(([k, name, t]) => ({ k, name, tier: Z.tier, from: t, w: t <= Z.tier - 2 ? 1 : t <= Z.tier ? 0.6 : 0.25 })),
    bushes: B === 'desert' ? 0.03 : B === 'snow' ? 0.06 : 0.12, flowers: B === 'desert' ? 0.04 : B === 'snow' ? 0.12 : B === 'coast' ? 0.25 : 0.18, herbs: Z.id === 'mahovo' ? 0.35 : B === 'forest' ? 0.15 : 0.06,
    foes: [...D.foes.filter(([, , t]) => t <= Z.tierMax).map(([k, name, t, big]) => ({ k, name, lvl: lv(Math.max(Z.tier, t)), big: !!big, night: false, n: t === Z.tier || (big && Z.tier >= t) ? 6 : 3 })),
      { k: 'shade', name: 'сянка', lvl: lv(Z.tier), big: false, night: true, n: 5 }],
    safe: (x, z) => Math.hypot(x - tx, z - tz) < Z.townR * 1.5,   // no foes spawn in a settlement
  };
}

// ---------------- the settlement plan, in the terms buildVillage uses ----------------
// cells are the game's 2 m grid: cell (i, j) is centred on (2i, 2j). A house is cottage(i0, j0, w, d, door, roof) exactly as in buildVillage:
// w x d floor cells from (i0, j0), door = [i, j, r] with r 0 = +z side, 1 = +x, 2 = -z, 3 = -x, roof r 0/1 as buildVillage passes it.
const SIZE = { teacher: [3, 3], guild: [3, 3], keeper: [4, 3], chief: [3, 3], craft: [3, 2], craft2: [3, 2], bank: [3, 2], quarter: [3, 2], elder: [2, 2], trade: [2, 2], guard: [2, 2], portal: [2, 2], scout: [2, 2], home: [2, 2] };
const ROLE = { teacher: 'учител', guild: 'гилдия', keeper: 'пазител на печата', chief: 'командир', craft: 'майстор', craft2: 'майстор', bank: 'банка', quarter: 'интендант', elder: 'старейшина', trade: 'търговия', guard: 'пазач', portal: 'пазител на портала', scout: 'следотърсач', home: 'дом' };
const PROPS = { weave: ['loom'], bows: ['wb'], cloth: ['loom'], smelt: ['furnace', 'anvil'], weapons: ['anvil', 'furnace'], metal: ['furnace', 'anvil'], fish: ['barrel', 'crate'], cook: ['pot'], potions: ['pot'], harbour: ['crate', 'barrel'], leather: ['wb'], wood: ['saw'], stone: ['crate'], herbs: ['planter'], plank: ['saw', 'wb'] };
const QUILT = [0xf28fa8, 0xa8452e, 0xb38ad6, 0x6aa84a, 0x3a7ad0, 0xe8b84a, 0x5fb3a8, 0xd86a4a];
export function zoneLayout(zone) {
  const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return null;
  const P = plan(Z), H = (x, z) => P.H(x, z, true), [tx, tz] = Z.town, pr = plazaR(Z), lots = [], props = [], fences = [], homes = {};
  const main = P.roads.filter((r) => r.main);
  const npcs = (Z.npcs || []).map(([id, name, role, say]) => ({ id, name, role, roleName: role === 'teacher' && Z.schools[0] ? 'учител по ' + SCHOOLS[Z.schools[0]] : ROLE[role], say }));
  const want = [...npcs.map((n) => ({ who: n.id, role: n.role })), ...Array.from({ length: { start: 4, town: 5, capital: 9, fort: 2, wild: 1 }[Z.kind] }, (_, k) => ({ who: null, role: 'home', k }))];
  const rect = (l) => ({ x0: l.i0 * 2 - 1, x1: (l.i0 + l.w) * 2 - 1, z0: l.j0 * 2 - 1, z1: (l.j0 + l.d) * 2 - 1 });
  const free = (l) => {
    const r = rect(l), m = 2.2;
    if (lots.some((o) => { const q = rect(o); return r.x0 < q.x1 + m && r.x1 > q.x0 - m && r.z0 < q.z1 + m && r.z1 > q.z0 - m; })) return false;
    const pts = [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1], [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]];
    for (const [x, z] of pts) { if (Math.hypot(x - tx, z - tz) < pr + 1.5 || Math.hypot(x - tx, z - tz) > Z.townR * 0.97) return false; if (P.roadD(x, z) < 1.2) return false; if (H(x, z) < 1.5) return false; }
    return true;
  };
  // candidate spots: both sides of each street, then a ring round the square
  const cand = [];
  main.forEach((r, ri) => { for (let s = pr + 5; s < Z.townR * 0.95; s += 6) { const a = along(r, s), b = along(r, s + 2), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; for (const sd of [1, -1]) cand.push({ x: a[0], z: a[1], nx: -uz * sd, nz: ux * sd, off: r.w + 2.2, d: s + (sd > 0 ? 0 : 3) + ri * 0.5 }); } });
  for (let a = 0; a < 6.28; a += 0.33) cand.push({ x: tx + Math.cos(a) * pr, z: tz + Math.sin(a) * pr, nx: Math.cos(a), nz: Math.sin(a), off: 2.2, d: pr + 4 + (a * 7 % 5) });
  cand.sort((p, q) => p.d - q.d);
  for (const w of want) {
    const [sw, sd] = SIZE[w.role] || [2, 2];
    for (const c of cand) {
      const xs = Math.abs(c.nx) > Math.abs(c.nz), dep = sd, wid = sw;   // the door wall faces the street; the house reaches back from it
      const W = xs ? dep : wid, Dd = xs ? wid : dep, back = c.off + dep;   // metres from the street's middle to the house centre (dep cells of 2 m: half is dep)
      const cx = c.x + c.nx * back, cz = c.z + c.nz * back, l = { i0: Math.round((cx + 1 - W) / 2), j0: Math.round((cz + 1 - Dd) / 2), w: W, d: Dd };
      if (!free(l)) continue;
      const r = xs ? (c.nx > 0 ? 3 : 1) : (c.nz > 0 ? 2 : 0), mid = (a, n) => a + Math.floor((n - 1) / 2);
      l.door = r === 0 ? [mid(l.i0, W), l.j0 + Dd - 1, 0] : r === 2 ? [mid(l.i0, W), l.j0, 2] : r === 1 ? [l.i0 + W - 1, mid(l.j0, Dd), 1] : [l.i0, mid(l.j0, Dd), 3];
      l.roof = r % 2 === 0 ? 1 : 0; l.role = w.role; l.who = w.who; l.id = (w.who || 'home' + w.k);
      l.name = w.who ? `${npcs.find((n) => n.id === w.who).name}` : 'празна къща';
      lots.push(l); break;
    }
  }
  // what stands in front of each workshop, and a bed for everybody (VHOME: the head toward the back wall)
  lots.forEach((l, k) => {
    const [di, dj, r] = l.door, ox = [0, 1, 0, -1][r], oz = [1, 0, -1, 0][r], sx = -oz, sz = ox;
    const cr = l.role === 'trade' ? ['stall'] : l.role === 'craft' || l.role === 'guild' ? (PROPS[(Z.craft[0] || {}).k] || ['crate']) : l.role === 'craft2' ? (PROPS[(Z.craft[1] || Z.craft[0] || {}).k] || ['barrel']) : l.role === 'quarter' ? ['crate', 'barrel'] : [];
    cr.forEach((t, q) => props.push({ type: t, i: di + ox * 2 + sx * (q ? -2 : 2), j: dj + oz * 2 + sz * (q ? -2 : 2), r: (r + 2) % 4, for: l.id }));
    if (k % 2 === 0) props.push({ type: 'lamp', i: di + ox + sx, j: dj + oz + sz, r: 0, for: l.id });
    if (!l.who) return;
    const R0 = rect(l), hx = -ox, hz = -oz, yaw = hx === 1 ? -Math.PI / 2 : hx === -1 ? Math.PI / 2 : hz === 1 ? Math.PI : 0;
    const bx = hx ? (hx > 0 ? R0.x1 - 1.3 : R0.x0 + 1.3) : R0.x0 + 0.95, bz = hz ? (hz > 0 ? R0.z1 - 1.3 : R0.z0 + 1.3) : R0.z0 + 0.95;
    homes[l.who] = { lot: l.id, bed: [+bx.toFixed(2), +bz.toFixed(2), +yaw.toFixed(4)], side: [+(bx + (hx ? 0 : 1)).toFixed(2), +(bz + (hz ? 0 : 1)).toFixed(2)], quilt: QUILT[k % QUILT.length], top: 0.58 };
  });
  // the square
  const ti = Math.round(tx / 2), tj = Math.round(tz / 2);
  if (Z.kind === 'start' || Z.kind === 'fort' || Z.kind === 'wild') props.push({ type: 'fire', i: ti, j: tj, r: 0, for: 'plaza' });
  else { props.push({ type: 'planter', i: ti, j: tj, r: 0, for: 'plaza' }); for (let a = 0; a < 4; a++) props.push({ type: 'stall', i: ti + Math.round(Math.cos(a * 1.57 + 0.78) * pr * 0.32), j: tj + Math.round(Math.sin(a * 1.57 + 0.78) * pr * 0.32), r: (a + 2) % 4, for: 'market' }); }
  for (let a = 0; a < 4; a++) props.push({ type: Z.kind === 'wild' ? 'crate' : 'bench', i: ti + Math.round(Math.cos(a * 1.57) * (pr * 0.5 - 1) / 2), j: tj + Math.round(Math.sin(a * 1.57) * (pr * 0.5 - 1) / 2), r: [3, 2, 1, 0][a], for: 'plaza' });
  for (let a = 0; a < 6; a++) props.push({ type: 'lamp', i: ti + Math.round(Math.cos(a * 1.047 + 0.5) * (pr + 0.5) / 2), j: tj + Math.round(Math.sin(a * 1.047 + 0.5) * (pr + 0.5) / 2), r: 0, for: 'plaza' });
  if (Z.kind === 'fort') {   // a palisade round the fort, gaps where the road and the portal path pass
    const r0 = lots.length ? lots.map(rect).reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) })) : { x0: tx, x1: tx, z0: tz, z1: tz };
    const i0 = Math.round(Math.min(r0.x0, tx - pr) / 2) - 2, i1 = Math.round(Math.max(r0.x1, tx + pr) / 2) + 2, j0 = Math.round(Math.min(r0.z0, tz - pr) / 2) - 2, j1 = Math.round(Math.max(r0.z1, tz + pr) / 2) + 2;
    const add = (i, j, r) => { const x = i * 2 + [0, 1, 0, -1][r], z = j * 2 + [1, 0, -1, 0][r]; if (P.roadD(x, z) > 2.5 && H(x, z) > 1.5) fences.push([i, j, r]); };
    for (let i = i0; i <= i1; i++) { add(i, j0, 2); add(i, j1, 0); } for (let j = j0; j <= j1; j++) { add(i0, j, 3); add(i1, j, 1); }
  }
  const at2 = (q) => q && [Math.round(q[0]), Math.round(q[1])];
  const ruin = Z.ruin && (() => { const [x, z] = Z.ruin.at, rr = P.roads.find((r) => r.to === 'ruin'), e = rr ? rr.p.at(-1) : [tx, tz], L = Math.hypot(e[0] - x, e[1] - z) || 1;
    return { name: Z.ruin.name, kind: Z.ruin.kind, at: [x, z], door: at2([x + (e[0] - x) / L * 8, z + (e[1] - z) / L * 8]), yaw: +Math.atan2(e[0] - x, e[1] - z).toFixed(3), y: +H(x, z).toFixed(2) }; })();
  const portal = Z.portal && { tier: Z.portal.tier, name: `портал Т${Z.portal.tier}`, at: Z.portal.at, r: 5, y: +H(...Z.portal.at).toFixed(2), goes: 'Звездни пътеки' };
  const gates = Z.exits.map((e) => { const a = arrival(Z, e.to); return { to: e.to, name: `Към ${e.name}`, at: e.at, side: e.side, y: +H(...e.at).toFixed(2), arrive: [Math.round(a.x), Math.round(a.z)], yaw: +a.yaw.toFixed(3), r: 22 }; });
  const places = [{ k: 'town', name: Z.kind === 'wild' ? `Лагерът в ${Z.name}` : Z.name, x: tx, z: tz, r: Z.townR * 0.4 }];
  if (ruin) places.push({ k: 'ruin', name: ruin.name, x: ruin.at[0], z: ruin.at[1], r: 22 });
  if (portal) places.push({ k: 'portal', name: `Порталът (Т${portal.tier})`, x: portal.at[0], z: portal.at[1], r: 10 });
  for (const f of Z.feat || []) if (f.name) places.push({ k: f.k, name: f.name, x: f.at[0], z: f.at[1], r: f.r * 0.3 });
  for (const gt of gates) places.push({ k: 'exit_' + gt.to, name: `Пътят към ${ZONES[gt.to].obl || ZONES[gt.to].name}`, x: gt.at[0], z: gt.at[1], r: 25 });
  return { zone: Z.id, plaza: { x: tx, z: tz, r: pr, y: +P.townH.toFixed(2), i: ti, j: tj }, lots: lots.map(({ id, role, who, name, i0, j0, w, d, door, roof }) => ({ id, role, who, name, i0, j0, w, d, door, roof })),
    props, fences, npcs, homes, roads: zoneRoads(Z), rivers: zoneRivers(Z), ruin, portal, gates, places };
}

// ---------------- the valley: four passes through what is today the coast ----------------
// game.js heightFn calls this in place of its coast line (see INTEGRATION.md). rc is the wobbly rounded-square radius heightFn already computes.
const VROAD = Object.values(VALLEY_EXITS).map((e) => ({ p: e.road.p, bb: box(e.road.p, 130), north: e.to === 'vetrilo' }));
export function setValleyRoads(list) {   // v25 (game.js): the passes open where the game's own pass roads run, as it draws them: [{ p, north }]
  VROAD.length = 0; for (const r of list) VROAD.push({ p: r.p, bb: box(r.p, 130), north: !!r.north });
}
export const VLAGOON = { x: -40, z: 588, rx: 270, rz: 44 };   // the south beach keeps its water: a lagoon closed by a sand bar
export function valleyBorder(h, x, z, rc, n2, n3) {
  let dp = 1e9, north = false; for (const r of VROAD) if (inBox(r.bb, x, z)) { const d = polyD(x, z, r.p); if (d < dp) { dp = d; north = r.north; } }
  const pass = 1 - sstep(30, 125, dp);
  const south = sstep(380, 470, z) * (1 - sstep(330, 430, Math.abs(x + 30)));   // the lagoon side keeps a low dune bar instead of hills
  const ring = sstep(480 + 90 * south, 585 + 45 * south, rc) * (1 - pass);   // wooded hills all round where the sea was
  h = lerp(h, Math.max(h, lerp(46 + n2 * 74, 9 + n2 * 9, south) + (n3 - 0.5) * 10), ring);
  if (pass > 0 && north) h = lerp(h, Math.min(h, 6 + 34 * sstep(-360, -600, z) + (n3 - 0.5) * 2 + dp * 0.25), pass * sstep(-330, -420, z));   // the north road climbs to a saddle west of the peak (v25: only up in the mountains, not in the forest it starts from)
  const u = Math.hypot((x - VLAGOON.x) / VLAGOON.rx, (z - VLAGOON.z) / VLAGOON.rz);
  if (u < 1.3) h = lerp(h, -2.8 + (n3 - 0.5) * 1.2, 1 - sstep(0.72, 1.12, u));
  return h;
}

// ---------------- travel and the save ----------------
// One save, as today. What she carries (inv, learned, found, qi, stats, day, t, adv, hb, known, seen) stays at the top.
// What belongs to a place (pieces, chests, sites, nodes, pos) is the valley's at the top, as in every old save, and each other zone's in zones[id].
export function migrateSave(s) {   // old saves are valley saves; a missing or unknown field gets its default
  if (!s || typeof s !== 'object') return s;
  if (!ZONES[s.zone]) s.zone = 'valley';
  if (!s.zones || typeof s.zones !== 'object' || Array.isArray(s.zones)) s.zones = {};
  for (const [id, z] of Object.entries(s.zones)) if (!ZONES[id] || id === 'valley' || !z || typeof z !== 'object') delete s.zones[id]; else zoneState(s, id);
  if (!s.arrive || !exitTo(s.zone, s.arrive.from)) s.arrive = null;
  return s;
}
export function zoneState(s, id) {   // the part of the save that belongs to one place
  if (!id || id === 'valley') return s;
  s.zones = s.zones || {}; const z = s.zones[id] = s.zones[id] || {};
  if (!Array.isArray(z.pieces)) z.pieces = []; if (!Array.isArray(z.chests)) z.chests = []; if (!Array.isArray(z.sites)) z.sites = []; if (!Array.isArray(z.nodes)) z.nodes = [];
  if (!Array.isArray(z.pos) || z.pos.length !== 3 || !z.pos.every(Number.isFinite)) z.pos = null;
  return z;
}
export function travel(s, from, to) {   // call after save(): the next load builds zone `to` and puts her at the road from `from`
  if (!exitTo(from, to)) return false;
  s.zone = to; s.arrive = { from }; return true;
}
export function arrivalPos(s) {   // where to stand after a load: the road she came by, else where she last stood in this zone
  const a = s.arrive && arrival(s.zone, s.arrive.from); if (a) return a;
  const p = zoneState(s, s.zone).pos; return p ? { x: p[0], z: p[2], yaw: null } : null;
}
const IN = (Z) => Z.obl || Z.name;   // after „към“: Фара на бурите
export const travelText = (to) => { const Z = zoneOf(to); return Z ? { title: `Пътуваш към ${IN(Z)}…`, sub: Z.kind === 'hub' ? 'Светулково · пазар · банка · учители' : `${LANDS[Z.land].name} · ${Z.kindName} · Т${Z.tier}${Z.tierMax > Z.tier ? '–' + Z.tierMax : ''}` } : null; };
export const loadText = (s) => (s && s.zone && s.zone !== 'valley' && s.arrive) ? travelText(s.zone) : null;   // the boot screen: „Пътуваш към …“ instead of „Долината се събужда…“
export const _plan = (z) => plan(zoneOf(z));   // for tests and the preview
