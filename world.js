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
  // ---- v26: отвъд облаците. The star paths behind the portals (Т4 · Т6 · Т8) and the city of the gods: skyZone() below lays them out, not the land generator ----
  star4: { name: 'Звездна пътека Т4', obl: 'Звездната пътека', land: 'sky', tier: 4, kind: 'path', biome: 'sky', sky: true, map: [1480, 150], note: 'острови в небето · Т4', schools: [], craft: [], town: [0, 0], townR: 16, npcs: [] },
  star6: { name: 'Звездна пътека Т6', obl: 'Звездната пътека', land: 'sky', tier: 6, kind: 'path', biome: 'sky', sky: true, map: [1500, 170], note: 'острови в небето · Т6', schools: [], craft: [], town: [0, 0], townR: 16, npcs: [] },
  star8: { name: 'Звездна пътека Т8', obl: 'Звездната пътека', land: 'sky', tier: 8, kind: 'path', biome: 'sky', sky: true, map: [1520, 190], note: 'острови в небето · Т8', schools: [], craft: [], town: [0, 0], townR: 16, npcs: [] },
  gods: { name: 'Градът на боговете', obl: 'Града на боговете', land: 'sky', tier: 8, kind: 'city', biome: 'sky', sky: true, map: [1480, 90], note: 'запечатан · отвъд облаците', schools: ['space', 'time', 'shadow'], craft: [], town: [0, 15], townR: 70,
    npcs: [['zvezdana', 'Звездана', 'sage', 'Пространството не е празно, мила. То е пътят между две прегръдки.'], ['veko', 'Дядо Веко', 'sage', 'Не бързай. Тук един миг трае толкова, колкото го оставиш.'], ['mara', 'Мара', 'sage', 'Сенките не са зли. Те са сънища, които не са намерили леглото си.']] },
};
LANDS.sky = { name: 'Отвъд облаците', sub: 'звездни пътеки и Градът на боговете', schools: ['space', 'time', 'shadow'] };   // v26: the places above the clouds
Object.assign(KINDS, { path: 'звездна пътека', city: 'град на боговете' }); BIOMES.sky = 'острови в звездното небе';   // v26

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
// v26: each land paints its own ground. Green land is drawn by the game's grass shader in the land's own grass colours (game.js LK.tut);
// these are the colours that stay: snow and its blue shade, red sand and clay, ash and lava, beach sand, forest floor and moss
const RE = (b, o) => { for (const k of Object.keys(o)) PAL[b][k] = col(o[k]); };
RE('snow', { rock: 0x9ea6bc, rock2: 0x7e88a2, snow: 0xf2f6fc, shade: 0xc4d4ee, forest: 0x3c5e58, accent: 0xa898d8, soil: 0xa89c90, plaza: 0xcfc8bc, sand: 0xdcd8c8 });
RE('desert', { g1: 0xd98a52, g2: 0xc0643a, g3: 0xedbb82, forest: 0x9c8a4a, rock: 0xb4502e, rock2: 0x8e3c28, band: 0xe2925c, top: 0xa4542f, ash: 0x5e5660, basalt: 0x38303c, lava: 0xff6618, soil: 0x9a5e3c, plaza: 0xe2b88c, sand: 0xf2c88c, crack: 0x7a3e26, scrub: 0x8c8442 });
RE('coast', { sand: 0xf6e4b0, wet: 0xd6bc86, rock: 0xbab4aa, rock2: 0x96908a, accent: 0xf6a8c0, dune: 0xe8d898 });
RE('forest', { forest: 0x3c4a2a, rock: 0x878c78, rock2: 0x6c7262, moss: 0x6e7440, litter: 0x6e5236, soil: 0x7c6044, band: 0xc88a5c, band2: 0x9a5c46 });
// a zone's own touches: the snow line (Ветрило low snow, the north all white), snow patches, ash and lava, a darker wild wood
const LOOKZ = {
  vetrilo: { snow: 84, patch: 0.42 }, perushina: { snow: 64, patch: 0.34 }, oblakovgrad: { snow: 62, patch: 0.4 }, orlovo: { snow: 24, patch: 0.72 }, burnite: { snow: 6, patch: 1 },
  chervena: { ash: 0.75, lava: 0.55 }, pepelnite: { ash: 1, lava: 1 }, divata: { dark: 0.3 }, koren: { dark: 0.12 },
};
export const zoneLook = (zone) => { const Z = zoneOf(zone); return Z ? { ...(LOOKZ[Z.id] || {}), snowAt: (LOOKZ[Z.id] || {}).snow ?? Z.g.snow ?? 999 } : null; };
export function zoneColor(zone) {
  const Z = zoneOf(zone), P = plan(Z), C = PAL[Z.biome], g = Z.g, N = natureOf(Z), tx = Z.town[0], tz = Z.town[1], pr = plazaR(Z) + 2;
  const LZ = LOOKZ[Z.id] || {}, snowAt = LZ.snow ?? g.snow ?? 999, vol = (Z.feat || []).filter((f) => f.k === 'volcano'), RK = (Z.feat || []).filter((f) => f.rock), B = Z.biome, RV = P.rivers, L = Z.lakes || [], CN = Z.canyons || [];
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
      if (fo <= 0 && !LZ.ash && dm < 0.5 && sl < 0.3) c.lerp(C.scrub, sstep(0.62, 0.7, fbm(x * 0.045 - 3, z * 0.045 + 6)) * 0.35);   // v26: dry olive scrub between the cracked flats
      if (LZ.ash) { const a = sstep(0.36, 0.52, fbm(x * 0.008 + 4, z * 0.008) + (n - 0.5) * 0.1) * LZ.ash; c.lerp(C.ash, a * 0.9);   // v26: grey ash fields...
        const lr = Math.abs(fbm(x * 0.0035 + 7, z * 0.0035 - 3) - 0.5) + (n - 0.5) * 0.002, far = sstep(Z.townR * 1.5, Z.townR * 2.4, len(x - tx, z - tz)) * sstep(5, 12, roads ? P.roadD(x, z) : 99);   // ...and slow lava rivers through them, never across a road or the camp
        const lv = a * LZ.lava * far * (1 - sstep(0.3, 0.45, sl)); if (lv > 0) { c.lerp(C.basalt, (1 - sstep(0.011, 0.024, lr)) * lv); c.lerp(C.lava, (1 - sstep(0.0035, 0.0085, lr)) * lv); } }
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
        if (fo > 0) c.lerp(fbm(x * 0.09 + 5, z * 0.09) > 0.52 ? C.litter : C.moss, fo * 0.5);   // v26: moss and old leaves on the forest floor
        if (sl > 0.45 && cn <= 0) c.lerp(C.moss, sstep(0.45, 0.6, sl) * (1 - sstep(0.85, 1.1, sl)) * 0.45);   // moss on the stone
      }
      if (B === 'coast') { const b = (1 - sstep(1.6, 3.4, h + (n - 0.5) * 1.4)) * (1 - sstep(0.25, 0.5, sl)); c.lerp(C.dune, (1 - sstep(3.4, 5.2, h + (n - 0.5) * 1.6)) * (1 - sstep(0.3, 0.5, sl)) * 0.45 * (1 - fo)); c.lerp(C.sand, b * 0.95); }   // v26: wide sand beaches, pale dune grass behind
      if (B === 'snow' && LZ.patch) { const p = fbm(x * 0.017 + 11, z * 0.017 - 5) + (n - 0.5) * 0.08 + (h - 30) * 0.003 + fo * 0.08 - (1 - LZ.patch) * 0.2; c.lerp(C.snow, sstep(0.5, 0.56, p) * (1 - sstep(0.75, 1.1, sl)) * 0.96); }   // v26: snow lying in patches, more of it higher and further north
      c.lerp(C.rock, sstep(0.65, 0.95, sl) * 0.7);
    }
    if (LZ.dark && B === 'forest') c.multiplyScalar(1 - LZ.dark * 0.45);   // v26: the wild wood is darker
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
// v26: which tree grows where, by land and zone: pine spots take .pine, broadleaf spots draw from .broad ([kind, weight], null = the game's own broad tree),
// by the water .wet, on the beach .shore. The game draws each kind (game.js TK)
const TREEK = {
  vetria: { pine: 'fpine', broad: [['birch', 1]] },
  zharania: { wet: 'palm', broad: [['acacia', 0.45], ['cactus', 0.35], ['dead', 0.2]] },
  morenia: { shore: 'palm', pine: 'upine', broad: [[null, 0.6], ['upine', 0.25], ['palm', 0.15]] },
  gorania: { pine: 'fir', broad: [[null, 1]] },
  iskrovets: { broad: [['cactus', 0.5], ['acacia', 0.25], ['dead', 0.25]] }, chervena: { wet: null, broad: [['dead', 0.55], ['cactus', 0.45]] }, pepelnite: { wet: null, broad: [['dead', 0.85], ['cactus', 0.15]] },
  fara: { broad: [['upine', 0.6], [null, 0.25], ['palm', 0.15]] }, dalbokite: { broad: [['palm', 0.6], ['upine', 0.4]] },
};
export function zoneNature(zone) {
  const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return null;
  const P = plan(Z), N = natureOf(Z), D = NAT[Z.land], g = Z.g, tx = Z.town[0], tz = Z.town[1], B = Z.biome;
  const tierAt = (x, z) => Z.kind !== 'wild' ? Z.tier : Math.round(lerp(7, 8.49, sstep(150, 650, Math.hypot(x - tx, z - tz))));   // wild lands: T7 by the camp, T8 deep inside
  const lv = (t) => [t * 3 - 2, (Z.kind === 'wild' ? Z.tierMax : t) * 3 + 1];   // T1 1–4 … T6 16–19; the wild lands 19–25, stronger away from the camp
  return {
    tier: Z.tier, band: Z.band, tierAt,
    enchant: { chance: enchantOf(Z.tier), chanceAt: (x, z) => enchantOf(tierAt(x, z)), levels: [0.1, 0.2, 0.3, 0.4], weights: Z.tier < 3 ? [1, 0, 0, 0] : Z.tier < 4 ? [0.7, 0.3, 0, 0] : Z.tier < 6 ? [0.55, 0.3, 0.15, 0] : Z.tier < 7 ? [0.4, 0.3, 0.2, 0.1] : [0.25, 0.3, 0.25, 0.2] },
    trees: { kinds: D.trees.map(([k, w]) => ({ k, w })), grid: 7,
      density: (x, z, h, sl) => (sl > 0.7 || P.roadD(x, z) < 1.5) ? 0 : B === 'desert' ? clamp(N.forest(x, z, h) * 0.2 + N.wet(x, z) * 0.45 + 0.004 + (1 - N.dunes(x, z)) * 0.014, 0, 0.6) : clamp(N.forest(x, z, h) * 0.9 + 0.04, 0, 0.9),
      pine: (x, z, h) => B === 'snow' ? 0.85 : B === 'forest' ? (h > 30 ? 0.7 : 0.3) : B === 'coast' ? 0.2 : 0 },
    rocks: { kinds: D.rocks, grid: 14, density: (x, z, h, sl) => h < 0.5 ? 0 : clamp(0.1 + sl * 0.55 + (B === 'snow' ? 0.12 : 0) + (B === 'desert' ? 0.1 : 0) + g.rug * 0.06, 0, 0.8) },
    ores: D.ores.filter(([, , t]) => t <= Z.tierMax).map(([k, name, t]) => ({ k, name, tier: Z.tier, from: t, w: t <= Z.tier - 2 ? 1 : t <= Z.tier ? 0.6 : 0.25 })),
    bushes: B === 'desert' ? 0.03 : B === 'snow' ? 0.06 : 0.12, flowers: B === 'desert' ? 0.04 : B === 'snow' ? 0.12 : B === 'coast' ? 0.25 : 0.18, herbs: Z.id === 'mahovo' ? 0.35 : B === 'forest' ? 0.15 : 0.06,
    foes: [...D.foes.filter(([, , t]) => t <= Z.tierMax).map(([k, name, t, big]) => ({ k, name, lvl: lv(Math.max(Z.tier, t)), big: !!big, night: false, n: t === Z.tier || (big && Z.tier >= t) ? 6 : 3 })),
      { k: 'shade', name: 'сянка', lvl: lv(Z.tier), big: false, night: true, n: 5 }],
    safe: (x, z) => Math.hypot(x - tx, z - tz) < Z.townR * 1.5,   // no foes spawn in a settlement
    look: (() => {   // v26: what the game needs to dress the land: the snow line, ash, wet ground, woods, dunes, and the tree kind for a spot
      const K = { ...TREEK[Z.land], ...(TREEK[Z.id] || {}) }, L = zoneLook(Z), LZ = LOOKZ[Z.id] || {}, sea = Z.sea;
      const ash = (x, z) => LZ.ash ? sstep(0.36, 0.52, fbm(x * 0.008 + 4, z * 0.008)) * LZ.ash : 0;
      const kind = (x, z, h, u, pine) => {
        if (pine) return K.pine || null;
        if (K.wet && N.wet(x, z) > 0.3) return K.wet;
        if (K.shore && sea && h < 5.5 && u < 0.75) return K.shore;
        if (B === 'snow' && h > L.snowAt - 12) return K.pine || null;   // above the snow line only pines
        let t = (u * 7.31) % 1; for (const [k, w] of K.broad || [[null, 1]]) { t -= w; if (t <= 0) return k; } return null;
      };
      const canyon = (x, z) => { let c = 0; for (const k of Z.canyons || []) c = Math.max(c, 1 - sstep(k.w * 0.7, k.w * 1.1, prepD(k.S, x, z))); return c; };
      return { ...L, land: Z.land, biome: B, ash, kind, canyon, wet: N.wet, forest: (x, z, h) => N.forest(x, z, h), dunes: N.dunes, roadD: P.roadD };
    })(),
  };
}

// ---------------- the settlement plan, in the terms buildVillage uses ----------------
// cells are the game's 2 m grid: cell (i, j) is centred on (2i, 2j). A house is cottage(i0, j0, w, d, door, roof) exactly as in buildVillage:
// w x d floor cells from (i0, j0), door = [i, j, r] with r 0 = +z side, 1 = +x, 2 = -z, 3 = -x, roof r 0/1 as buildVillage passes it.
const SIZE = { teacher: [3, 3], guild: [3, 3], keeper: [4, 3], chief: [3, 3], craft: [3, 2], craft2: [3, 2], bank: [3, 2], quarter: [3, 2], elder: [2, 2], trade: [2, 2], guard: [2, 2], portal: [2, 2], scout: [2, 2], home: [2, 2] };
const ROLE = { teacher: 'учител', guild: 'гилдия', keeper: 'пазител на печата', chief: 'командир', craft: 'майстор', craft2: 'майстор', bank: 'банка', quarter: 'интендант', elder: 'старейшина', trade: 'търговия', guard: 'пазач', portal: 'пазител на портала', scout: 'следотърсач', home: 'дом' };
const PROPS = { weave: ['loom'], bows: ['wb'], cloth: ['loom'], smelt: ['furnace', 'anvil'], weapons: ['anvil', 'furnace'], metal: ['furnace', 'anvil'], fish: ['barrel', 'crate'], cook: ['pot'], potions: ['pot'], harbour: ['crate', 'barrel'], leather: ['wb'], wood: ['saw'], stone: ['crate'], herbs: ['planter'], plank: ['saw', 'wb'] };
const QUILT = [0xf28fa8, 0xa8452e, 0xb38ad6, 0x6aa84a, 0x3a7ad0, 0xe8b84a, 0x5fb3a8, 0xd86a4a];
// ---------------- v26: the people of every place: two more lines for everybody on the map, and the townsfolk who live with them ----------------
// more: lines 2 and 3 (the first is SPEC's). folk: [id, name, role, roleName, [three lines], job]
const TOWNFOLK = {
  vetrilo: { more: {
      vedrana: ['Нарисувай руната с цялата ръка, не само с пръста.', 'Сутрин вятърът е най-послушен. Ела рано.'],
      nada: ['Вълната от Ветрило е най-меката. Овцете пасат високо.', 'Станът ми е по-стар от мен. Още пее, като тъче.'],
      vihren: ['Слушай звънчетата по стрехите. Те казват откъде духа.', 'Покривите ни са стръмни, за да не задържат снега.'],
      slavka: ['Ако тръгваш нагоре, вземи си шал. Вятърът хапе.', 'Ръкавиците от Облаковград са хубави, но нашите са по-топли.'] },
    folk: [['snezhana', 'Снежана', 'inn', 'гостилничарка', ['Влез, мила, стопли се! Чаят от мащерка е готов.', 'Пътниците от долината спират все при мен.', 'Вечер тук се събира цялото село.']],
      ['radko', 'Овчарят Радко', 'folk', 'овчар', ['Стадото ми пасе горе, при Свирещата арка.', 'Чуваш ли? Арката свири, когато духа от запад.', 'Овцете не обичат бурите. И аз не ги обичам.'], 'herd'],
      ['yana', 'Яна', 'folk', 'предачка', ['Преда вълна за Леля Нада. Хурката не спира.', 'Като порасна, ще отида в Облаковград, в гилдията на тъкачите.', 'Харесва ли ти шалът ми? Сама съм го изпрела.'], 'spin']] },
  perushina: { more: {
      boryan: ['Тисът е най-добър за лък. Огъва се, но не се чупи.', 'Опънеш ли тетивата, слушай я. Тя ще ти каже дали е готова.'],
      perunika: ['Перото трябва да е от едно и също крило. Тогава стрелата лети право.', 'Сутрин обикалям скалите и събирам пера.'],
      tsveta: ['На младини улучвах ябълка от петдесет крачки.', 'Вечер всички се събират на площада. Ела и ти.'],
      dobri: ['Пътят до Мъхово е дълъг, но е хубав.', 'Купувам кожи, продавам плат. Така живея.'],
      yasen: ['Пазя портата от изгрев до залез.', 'Видиш ли бурен гарван, не тичай. Те гонят само бягащите.'] },
    folk: [['mircho', 'Кръчмарят Мирчо', 'inn', 'кръчмар', ['Седни, мила. Супата с гъби е топла.', 'Стрелците идват тук след стрелбището. Гладни са като вълци.', 'Покривът ми е стръмен, но кръчмата е широка.']],
      ['velko', 'Ловецът Велко', 'folk', 'ловец', ['Ходя на лов само за толкова, колкото ни трябва.', 'Елените слизат от планината, когато падне първият сняг.', 'Лъкът ми е от Борян. Двайсет години не ме е излъгал.'], 'hunt'],
      ['gergana', 'Пекарката Гергана', 'folk', 'пекарка', ['Хлябът ми втасва цяла нощ. Затова ставам рано.', 'Опитай питката с мед. Медът е от Мъхово.', 'Миризмата на хляб събужда цялата улица.'], 'bake']] },
  oblakovgrad: { more: {
      velina: ['Градът е построен на тераси. Колкото по-високо, толкова по-силен е вятърът.', 'Ветровата кула звъни за всеки празник.'],
      zvezdan: ['В гилдията тъчем от изгрев до залез. Плат от Облаковград носят чак до морето.', 'Донесеш ли вълна, ще ти покажа как става на облак.'],
      groz: ['Всяка монета си има място. Всяко място си има ключ.', 'Сейфът ми е от желязо и дъб. Вятърът не може да го отвори.'],
      mariya: ['Сирене от Ветрило, стрели от Перушина, плат от гилдията.', 'Пазарен ден е всеки ден, в който грее слънце.'],
      lazara: ['Звездите тук горе са близо. Затова порталът е тук.', 'Като малка видях как някой мина през него. Още помня светлината.'],
      boyan: ['Стената е стара, но държи. Като мен.', 'От кулата при портата се вижда чак до Перушина.'] },
    folk: [['ruzha', 'Гостилничарката Ружа', 'inn', 'гостилничарка', ['Добре дошла в „Облачето“! Най-топлата гостилница на терасите.', 'Пътници от четирите земи пият чай на моите маси.', 'Вечер тук свирят на гайда. Остани!']],
      ['boyko', 'Бойко', 'folk', 'пазач на Ветровата кула', ['Ветровата кула е най-високата в целия град.', 'Когато перките спрат, значи идва буря.', 'Качвал съм се до върха хиляда пъти. Още ми е страшно.'], 'tower'],
      ['delyana', 'Тъкачката Деляна', 'folk', 'тъкачка', ['Работя в гилдията при Майстор Звездан.', 'Нишката от облачна вълна е лека като дъх.', 'Някой ден ще изтъка платно с цялото небе.'], 'weave'],
      ['stoil', 'Пекарят Стоил', 'folk', 'пекар', ['Хлябът на терасите се пече на вятър. Затова е хрупкав.', 'Кифлите свършват до обяд. Побързай!', 'Фурната ми е долу, до портата.'], 'bake'],
      ['kaloyan', 'Писарят Калоян', 'folk', 'писар', ['Записвам всичко, което става в града. Всичко.', 'Кметицата Велина ми диктува писма до другите столици.', 'Мастилото замръзва зиме. Затова пиша до огъня.'], 'scribe'],
      ['radoslav', 'Стражът Радослав', 'guard', 'страж', ['Стоя на портата. Никой не минава без поздрав.', 'Нощем стената е студена, но звездите са хубави.', 'Боян ме научи да пазя. Аз ще науча другите.']],
      ['ina', 'Шивачката Ина', 'folk', 'шивачка', ['Шия плащове за пътници. Вятърът тук е безмилостен.', 'Синьото е цветът на Ветрия. Небесносиньо.', 'Ела, ще ти взема мярка.'], 'sew']] },
  orlovo: { more: {
      stoyan: ['Крепостта е строена от камъка на самата скала.', 'Войниците ми спят в казармата до стената. Никой не спи на поста.'],
      ineya: ['Задръж дъха си и усети студа. Той не хапе, ако не се страхуваш.', 'Ледът помни всяка форма. Затова е силна магия.'],
      rumen: ['В склада има кожи, въглища и сушено месо. За една зима.', 'Ако ти трябва нещо, кажи. Ако го нямам, ще го намерим.'],
      mraz: ['Порталът е студен на пипане. Но вътре гори светлина.', 'Само силните минават. Слабите се връщат с треперене.'] },
    folk: [['peyu', 'Готвачът Пею', 'inn', 'готвач', ['Казанът е винаги пълен. Войниците ядат за трима.', 'Боб с наденица. В студа няма по-хубаво.', 'Седни при огъня, мила. Тук вятърът не стига.']],
      ['kalin', 'Стражът Калин', 'soldier', 'страж', ['Стената е дълга, а нощта – още по-дълга.', 'От кулата видях ледените духчета. Светят като звезди.', 'Капитан Стоян е строг, но справедлив.']],
      ['teya', 'Стражарката Тея', 'soldier', 'стражарка', ['Пазя северната кула. Морето долу никога не мълчи.', 'Нощем в казармата е топло. Денем – на поста.', 'Ако срещнеш снежен великан, бягай към стената.']]] },
  burnite: { more: {
      vela: ['Тук горе пътеките се движат. Снегът ги мести.', 'Палатката ми е малка, но издържа на всяка буря.'],
      kiril: ['Хижата ми е на същото място от трийсет години.', 'Кристалите светят най-силно след гръмотевица.'] }, folk: [] },
  zharava: { more: {
      plamena: ['Пламъкът танцува, но ти водиш. Не обратното.', 'Нарисувай руната бързо и смело. Огънят обича смелите.'],
      zhelyazko: ['Пещта ми гори от три поколения. Не е изгасвала нито ден.', 'Добрият слитък звъни като камбана. Чуй.'],
      zharo: ['Покривите ни са плоски. Вечер се качваме горе да гледаме звездите.', 'Сянката е ценна като вода. Затова сме опънали платна.'],
      zlata: ['Тази глина е от реката. За една нощ в пещта става на гърне.', 'Шафранът е скъп, но една щипка стига за цял казан.'] },
    folk: [['zhana', 'Гостилничарката Жана', 'inn', 'гостилничарка', ['Влез на сянка, мила! Имам студен айрян и топли питки.', 'Тук всички обядват при мен. В горещото никой не работи.', 'Вечер палим мангала на площада и пеем.']],
      ['penyo', 'Грънчарят Пеньо', 'folk', 'грънчар', ['Глината трябва да се меси дълго. Като тесто.', 'Червените гърнета са от Жарава. Ще ги познаеш навсякъде.', 'Пещта ми е зад къщата. Не я пипай – гори.'], 'pottery'],
      ['iskra', 'Тъкачката Искра', 'folk', 'тъкачка на черги', ['Тъка черги с цветовете на пустинята.', 'Червено за огъня, жълто за пясъка, синьо за реката.', 'Всяка черга разказва история. Тази е за баба ми.'], 'weave']] },
  iskrovets: { more: {
      ognyan: ['Чукът пада сто пъти, докато острието запее.', 'Водата за каляване е от извора. Друга вода не става.'],
      kalina: ['Кожата трябва да е от пепелен гущер. Пламъкът не я хваща.', 'Ризницата се плете халка по халка. Цяла зима.'],
      kremen: ['Цял Искровец звъни от сутрин до вечер. Свиква се.', 'Комините ни пушат ден и нощ. Затова небето тук е сиво.'],
      zornitsa: ['Остриетата са от Огнян, дръжките – от мен.', 'Точилото е безплатно за всяка, която купи нож.'],
      branimir: ['Пазя пътя към каньоните. Гущерите са по-бързи, отколкото мислиш.', 'Мечът ми е от Огнян. Звъни като камбана.'] },
    folk: [['zharko', 'Кръчмарят Жарко', 'inn', 'кръчмар', ['Ковачите пият много вода. И ядат още повече.', 'В „Наковалнята“ е най-шумно по обяд. И най-весело.', 'Мангалът ми е стар колкото града.']],
      ['stoimen', 'Ковачът Стоимен', 'folk', 'ковач на подкови', ['Подкови, гвоздеи, панти. Без мен Искровец ще се разпадне.', 'Огнян прави мечове, аз правя всичко останало.', 'Чуваш ли? Моят чук е по-тих. Но не е по-слаб.'], 'smith'],
      ['mitko', 'Чиракът Митко', 'folk', 'чирак', ['Уча се при Майстор Огнян. Засега само духам меха.', 'Един ден ще изкова меч, който пее.', 'Пазя искрите да не паднат на покрива.'], 'smith'],
      ['tinka', 'Въглищарката Тинка', 'folk', 'въглищарка', ['Без въглища няма огън. Без огън няма Искровец.', 'Нося въглища на всички ковачници по два пъти на ден.', 'Ръцете ми са черни, но сърцето ми е чисто.'], 'coal']] },
  plamengrad: { more: {
      plamen: ['Храмът на огъня е сърцето на града. Огънят там гори от основаването му.', 'На пазара ще намериш всичко – от игла до наковалня.'],
      dobromir: ['Свещената пещ в храма топи и най-упоритата руда.', 'Гилдията ни пази тайната на огнения метал.'],
      stamen: ['Пазя златото на половин Жарания.', 'Броя монетите два пъти сутрин и два пъти вечер.'],
      radost: ['Под платната на пазара е хладно дори по обяд.', 'Купувам руда, продавам тави. Ще се пазарим ли?'],
      zhiva: ['Звездите над портала са червени. Не знам защо.', 'Огънят и звездите са роднини. Знаеш ли това?'],
      zhelyu: ['Стражата е до портата. Ако се загубиш, питай мен.', 'Нощем градът свети от мангалите. Красиво е, нали?'] },
    folk: [['zlatka', 'Ханджийката Златка', 'inn', 'ханджийка', ['Ханът ми е най-големият в Жарания. Има място за всички.', 'Кервани идват от пустинята и разказват чудни истории.', 'Опитай пълнените чушки. Рецептата е от баба ми.']],
      ['ognyana', 'Огняна', 'folk', 'пазителка на огъня', ['Пазя свещения огън в храма. Не е изгасвал от хиляда години.', 'Всеки ковач в града пали пещта си от нашия огън.', 'Седни за малко. Огънят успокоява.'], 'temple'],
      ['trayan', 'Траян', 'folk', 'търговец на платове', ['Платовете ми са боядисани с шафран и червена глина.', 'Без платната над пазара всички щяхме да изгорим.', 'Пътувам до Морград два пъти в годината.'], 'cloth'],
      ['lazar', 'Медникарят Лазар', 'folk', 'медникар', ['Медта е мека и топла. Като слънцето.', 'Тава, котле, джезве. Всичко блести, като го излъскам.', 'Чукам медта тихичко. Не като ковачите.'], 'smith'],
      ['miroslava', 'Мирослава', 'folk', 'продавачка на подправки', ['Подправките ми идват от другия край на пустинята.', 'Канела, кимион, сушен пипер. Помириши!', 'Една щипка от това и супата пее.'], 'spice'],
      ['borimir', 'Стражът Боримир', 'guard', 'страж', ['Пазя пазара. Тук джебчиите са повече от сергиите.', 'Желю е моят началник. Строг е, но е добър.', 'Нощем обикалям храма. Огънят трябва да е спокоен.']],
      ['zara', 'Зара', 'folk', 'тъкачка на килими', ['Тъка килими за хана на Златка.', 'Шарките са стари колкото града.', 'Всеки килим ми отнема по една луна.'], 'weave'],
      ['zorana', 'Учителката Зорана', 'teacher', 'учителка по Светлина', ['Светлината не гори като огъня, мила. Тя показва.', 'Сутрин посрещам слънцето в храма. То идва всеки ден, но аз пак се радвам.', 'Ковачите отсреща правят мечове от огън. Ние правим път от светлина.']]] },
  chervena: { more: {
      burya: ['Кулата е видяла три войни и сто бури. Още стои.', 'Войниците ми спят в казармата. Аз – в кулата.'],
      risto: ['Усети как въздухът настръхва. Тогава мълнията е близо.', 'Руната на мълнията се рисува с един замах. Не спирай по средата.'],
      todorka: ['В склада има вода за месец. Тук водата е по-ценна от злато.', 'Вулканът изригна, когато бях малка. Небето беше червено цяла седмица.'],
      asen: ['Пазя портала ден и нощ.', 'Понякога от него излиза горещ вятър. Мирише на сяра.'] },
    folk: [['gancho', 'Готвачът Ганчо', 'inn', 'готвач', ['Боб с люти чушки. Войниците го обичат.', 'Водата се пести, но супата – никога.', 'Седни, мила. Изглеждаш гладна.']],
      ['nedko', 'Стражът Недко', 'soldier', 'страж', ['На кулата е най-горещо по обяд. И най-красиво по залез.', 'Мълнията удари кулата миналата седмица. Още ми настръхва косата.', 'Командирката Буря не се страхува от нищо.']],
      ['vihra', 'Стражарката Вихра', 'soldier', 'стражарка', ['Пазя портата. Пясъкът влиза навсякъде, дори в обувките.', 'Нощем в пустинята е студено. Не вярваш, нали?', 'От стената се вижда вулканът. Нощем свети.']]] },
  pepelnite: { more: {
      dragan: ['Палатката ми е под скалата. Там пепелта не вали.', 'Ако се загубиш, търси дима от моя огън.'],
      stanka: ['Кладенецът ми е единственият на ден път наоколо.', 'Навесът ми пази сянка за всеки пътник. Седни.'] }, folk: [] },
  rositsa: { more: {
      bistra: ['Нарисувай руната като вълна – меко и без спиране.', 'Морето е най-добрият учител. Слушай го.'],
      petko: ['Лодката ми е на пристана, отвъд ливадата. Ела да видиш мрежите.', 'Сушената риба се прави на вятър и слънце. Без сол не става.'],
      zorka: ['Гостилницата ми мирише на риба и мащерка. Цялото село идва на обяд.', 'Рибената чорба се вари бавно. Бързата чорба е лоша чорба.'],
      mara: ['Къщите ни са бели, за да ги виждат рибарите от морето.', 'Сините врати пазят от лош късмет. Така казваше майка ми.'] },
    folk: [['kolyo', 'Рибарят Кольо', 'folk', 'рибар', ['Излизам в морето преди изгрев. Рибата не чака.', 'Мрежите ми са от Ваня. Не се късат.', 'Живея на кокили над водата. Нощем вълните ме приспиват.'], 'fish'],
      ['vanya', 'Мрежарката Ваня', 'folk', 'мрежарка', ['Плета мрежи за цялото село.', 'Възел по възел, и мрежата става по-здрава от въже.', 'Ако някоя мрежа се скъса, носят я на мен.'], 'nets'],
      ['dona', 'Търговката Дона', 'trade', 'търговка', ['Сол, сушена риба, мидени черупки. Какво ти трябва, мила?', 'Солта ми е от солниците на брега. По-бяла няма.', 'Купувам всичко, което морето изхвърли. Дори стъкълцата.']]] },
  biserno: { more: {
      nevena: ['Морската трева се бере при отлив. Само тогава е сладка.', 'Отварата за сила е червена, за сън – синя. Не ги бъркай.'],
      marin: ['Корабът ми е на пристанището, долу на брега.', 'Плавал съм до островите сто пъти. Морето още ме изненадва.'],
      perla: ['Бисерно е кръстено на бисерите от залива.', 'Улиците ни слизат към морето. Всички пътища водят до пристанището.'],
      evgeni: ['Корабчетата в бутилка правя сам. Едно ми отнема цяла зима.', 'Купувам миди. Продавам спомени.'],
      ilko: ['Нощем обикалям улиците с фенер.', 'Чух, че в Раковата пещера живее рак, голям колкото лодка.'] },
    folk: [['moryana', 'Кръчмарката Моряна', 'inn', 'кръчмарка', ['Моряците пеят в кръчмата ми до среднощ.', 'Мидите са пресни, хлябът е топъл.', 'Седни до прозореца. Оттам се вижда морето.']],
      ['todor', 'Рибарят Тодор', 'folk', 'рибар', ['Къщата ми е на кокили, точно над водата.', 'Нощем ловя калмари с фенер.', 'Капитан Марин ме взема на кораба при голям улов.'], 'fish'],
      ['gela', 'Мрежарката Гела', 'folk', 'мрежарка', ['Мрежите се сушат на пристанището. Не ги настъпвай!', 'Плета от изгрев до залез. Пръстите ми знаят пътя.', 'В Бисерно всяко момиче може да изплете мрежа.'], 'nets']] },
  morgrad: { more: {
      morena: ['Морград е стар като прилива. Стените му са бели като пяната.', 'Пристанището е долу на брега. Там е и банката на Димитър.'],
      zdravka: ['Всяка рана иска време и топла вода.', 'В Дома на изцелението лекуваме и хора, и животни.'],
      dimitar: ['Банката е до пристанището, за да пазя и корабните съкровища.', 'Морето взема много. Аз пазя каквото остане.'],
      velislava: ['Солта е от солниците на юг. Най-бялата в Морения.', 'Бисерите идват от Бисерно с кораба на Капитан Марин.'],
      ganka: ['Седем пъти съм виждала портала буден. Седем пъти!', 'Звездните пътеки миришат на море. Ще разбереш.'],
      ivaylo: ['Морград няма стени. Морето ни пази.', 'Нощем обикалям пристанището и площада.'] },
    folk: [['bisera', 'Ханджийката Бисера', 'inn', 'ханджийка', ['„Синята котва“ е най-старият хан в Морград.', 'Рибена чорба, печена скумрия и хляб с маслини.', 'Моряците разказват тук най-хубавите лъжи.']],
      ['kircho', 'Рибарят Кирчо', 'folk', 'рибар', ['Лодката ми е на пристанището. Синя е, като всичко тук.', 'Живея на кокили над водата. Ловя риба направо от прозореца.', 'При буря всички лодки се прибират. Фарът ни води.'], 'fish'],
      ['yakim', 'Корабостроителят Яким', 'folk', 'корабостроител', ['Строя лодки от дъб от Горания.', 'Една лодка се прави цяла пролет.', 'Чуеш ли чук на пристанището, значи съм аз.'], 'boat'],
      ['roska', 'Пекарката Роска', 'folk', 'пекарка', ['Хлябът ми е с морска сол. Хрупкав отвън, мек отвътре.', 'Пека от тъмно. Моряците тръгват рано.', 'Опитай погачата с маслини.'], 'bake'],
      ['siya', 'Сия', 'folk', 'ученичка на лечителката', ['Уча се при Лечителката Здравка. Днес научих билката за треска.', 'Нося вода от извора за Дома на изцелението.', 'Някой ден ще лекувам цял град.'], 'heal'],
      ['pano', 'Солничарят Пано', 'folk', 'солничар', ['Солта се събира, когато морето се оттегли.', 'Без сол няма сушена риба. Без риба няма Морград.', 'Ръцете ми са бели от сол. Не се измиват.'], 'salt'],
      ['dara', 'Стражарката Дара', 'guard', 'стражарка', ['Пазя площада. Нощем тук е най-тихо.', 'Ивайло е мой началник. И мой брат.', 'Видиш ли светеща медуза, не я пипай.']]] },
  fara: { more: {
      tihomir: ['Живея във фара. До лампата има двеста стъпала.', 'Всяка вечер паля лампата преди залез. Никога не закъснявам.'],
      rayna: ['Кожите се сушат на вятъра от морето. Стават меки като кадифе.', 'Ботушите ми държат сухо и в най-голямата буря.'],
      niko: ['Складът е пълен с въже, катран и сухари.', 'Когато бурята дойде, всички спим в казармата.'],
      delcho: ['Порталът е на запад, сред скалите.', 'Морето шепне на портала. Или порталът на морето.'] },
    folk: [['stamo', 'Готвачът Стамо', 'inn', 'готвач', ['Рибена чорба за войниците, всеки ден.', 'Ако ти е студено, супата ми ще те стопли.', 'Тихомир яде последен. Първо фарът, после яденето.']],
      ['bozhil', 'Стражът Божил', 'soldier', 'страж', ['От стената виждам корабите отдалеч.', 'При буря вълните стигат чак до скалите под нас.', 'Фарът ни пази всички. Ние пазим фара.']],
      ['milka', 'Стражарката Милка', 'soldier', 'стражарка', ['Пазя портата към морето.', 'Ветровете тук носят сол. Косата ми е вечно рошава.', 'Нощем светлината на фара минава през казармата. Свикнах.']]] },
  dalbokite: { more: {
      angel: ['Колибата ми е на брега, до лодката.', 'Островите се виждат само при отлив. После изчезват.'],
      elitsa: ['Палатката ми е при огъня. Ела, ако носиш перли.', 'Червеният корал расте най-дълбоко. Само смелите го вадят.'] }, folk: [] },
  kamenitsa: { more: {
      kamen: ['Сложи ръка на камъка и почакай. Той ще ти отговори.', 'Руната на земята се рисува бавно. Като планина, която расте.'],
      gorana: ['Брадвата ми е стара колкото тази къща.', 'За всяко отсечено дърво садя две.'],
      velin: ['Всяка къща в Каменица е строена от баща ми или от мен.', 'Белият камък се реже лесно, но с годините става твърд.'],
      dena: ['Покривите ни са покрити с мъх. Зиме е топло, лете – хладно.', 'Вечер палим огъня на площада и си разказваме приказки.'] },
    folk: [['lipa', 'Кръчмарката Липа', 'inn', 'кръчмарка', ['Влез, мила! Имам липов чай и баница.', 'Огнището ми е от бял камък. Велин го направи.', 'Тук се хапва добре и се говори много.']],
      ['dragomir', 'Пчеларят Драгомир', 'folk', 'пчелар', ['Кошерите ми са на ливадата зад селото.', 'Медът от липа е най-сладък. Пчелите го знаят.', 'Пчелите не жилят добрите хора. Ела по-близо.'], 'bees'],
      ['tsonka', 'Грънчарката Цонка', 'folk', 'грънчарка', ['Глината е от реката, огънят – от гората.', 'Направих гърне за всяка къща в Каменица.', 'Опитай да завъртиш колелото. Не е лесно!'], 'pottery']] },
  mahovo: { more: {
      detelina: ['Билките се берат сутрин, докато росата е още по тях.', 'Мъхът лекува рани. Знаеш ли това?'],
      valchan: ['Оборът ми е зад къщата. Животните там спят на сено.', 'Не гледай животното в очите отначало. Покажи му ръката си.'],
      goran: ['Голямото дърво в селото е по-старо от всички ни.', 'Къщата на Мирела е построена около ствола му.'],
      mirela: ['Живея в дървото. Нощем го чувам как диша.', 'Семената ми поникват навсякъде. Опитай!'] },
    folk: [['bilyana', 'Кръчмарката Биляна', 'inn', 'кръчмарка', ['Чай от мента, ябълков сок, гъбена супа.', 'Всичко на масата ми е от гората.', 'Вечер тук свири гъдулка. Остани да чуеш.']],
      ['zhivko', 'Пастирът Живко', 'folk', 'пастир', ['Козите ми пасат по хълмовете.', 'Вълчан ме научи да говоря с животните. Е, почти.', 'Козето мляко е най-полезно. Пробвай!'], 'herd'],
      ['malina', 'Малина', 'folk', 'бъчварка', ['Правя бъчви за мед и ябълков сок.', 'Дъбът трябва да лежи три години, преди да стане бъчва.', 'Обръчите ги кове Стоимен от Искровец.'], 'wood']] },
  skalograd: { more: {
      zdravko: ['Кметството е издълбано в скалата. Лете е хладно, зиме – топло.', 'Колосът пази града от векове. Казват, че спи.'],
      vyara: ['Гилдията ни реже дъски за половин Горания.', 'Дървото от Дивата гора е твърдо като камък.'],
      hristo: ['Сейфовете ми са в самата планина.', 'Тук и гръмотевица не може да влезе.'],
      tsvetana: ['Свещите ми горят цяла нощ и миришат на мед.', 'Смолата е за лодки, за лампи, за всичко.'],
      miladin: ['Порталът е в южния край, след последната къща.', 'Камъкът около портала е топъл. Сложи ръка.'],
      stefan: ['Мостът над каньона е здрав. Аз го проверявам всяка сутрин.', 'Скалата е най-добрата стена.'] },
    folk: [['bozhana', 'Ханджийката Божана', 'inn', 'ханджийка', ['Ханът ми е наполовина в скалата. Затова е тих.', 'Агнешко с картофи и хляб от пещта.', 'Пътниците от Каменица винаги спират тук.']],
      ['krum', 'Каменоделецът Крум', 'folk', 'каменоделец', ['Издълбах три къщи в скалата. Четвъртата е за сина ми.', 'Камъкът казва къде да го удариш. Трябва само да слушаш.', 'Длетото ми е от Искровец.'], 'stone'],
      ['nedelya', 'Неделя', 'folk', 'свещарка', ['Правя свещите за Цветана.', 'Пчелният восък мирише на лято.', 'Една свещ – една нощ. Две свещи – цяла приказка.'], 'candle'],
      ['vasil', 'Дърварят Васил', 'folk', 'дървар', ['Свалям трупите от гората с волове.', 'Гилдията на Вяра ги реже на дъски.', 'Брадвата ми се казва Мълния. Не питай защо.'], 'wood'],
      ['yordanka', 'Йорданка', 'folk', 'тъкачка', ['Тъка завеси за скалните къщи.', 'Вътре в скалата е тъмно. Затова тъка в жълто.', 'Мама тъчеше, баба тъчеше, сега аз.'], 'weave'],
      ['bogdan', 'Стражът Богдан', 'guard', 'страж', ['Пазя пътя към каньона.', 'Стефан е най-добрият страж в Горания.', 'Нощем скалата пее от вятъра.']]] },
  koren: { more: {
      kremena: ['Крепостта е и в дърветата, и под тях.', 'Войниците ми спят в къщичките по клоните.'],
      vida: ['Къщата ми е горе, в най-старото дърво.', 'Духовете на гората са срамежливи. Говори тихо.'],
      lyuben: ['Складът е долу, при корените. Там е сухо.', 'Въжените мостове ги плетохме цяло лято.'],
      samuil: ['Порталът е на юг, между корените.', 'Дърветата тук помнят първите звезди.'] },
    folk: [['grozdana', 'Готвачката Гроздана', 'inn', 'готвачка', ['Гъби, жълъди, горски плодове. Всичко е от гората.', 'Казанът ми е долу при корените.', 'Хапни, мила. Пътят по въжетата отваря апетит.']],
      ['bozho', 'Стражът Божо', 'soldier', 'страж', ['Пазя портата на палисадата. През нея минава само приятел.', 'Въжените мостове се люлеят, но не падат.', 'Нощем гората пее. Командирката казва да не ѝ отговаряме.']],
      ['yasna', 'Стражарката Ясна', 'soldier', 'стражарка', ['Като малка спях в къщичка на клона. Сега спя в казармата.', 'Вятърът люлее дърветата като люлка.', 'От палисадата виждам всеки, който идва.']]] },
  divata: { more: {
      dragana: ['Палатката ми е при огъня. Нощем между дърветата светят очи.', 'Дъбовите сенки излизат само по тъмно.'],
      metodi: ['Колибата ми е построена около стар пън.', 'Гъбите тук са големи колкото шапка. Някои са отровни.'] }, folk: [] },
};
// what the people of each land say over a meal, by the fire at night, and to each other in the evening (the first line of a chat is the first one's)
const LANDTALK = {
  vetria: { meal: ['Мм, топла супа в студения ден!', 'Хлябът с овче сирене е най-хубав.', 'Чаят от мащерка стопля до петите.', 'Приятен апетит!'],
    fire: ['Вятърът утихна. Хубава вечер.', 'Звънчетата пеят тихичко.', 'Утре пак ще вали сняг, усещам го.', 'Звездите тук горе са на една ръка разстояние.', 'Кой иска още чай?', 'Разкажи пак за бурята от миналата зима.'],
    chat: [['Видя ли облаците над прохода?', 'Видях ги. Утре ще вали.'], ['Как е вълната тази година?', 'Мека като облак!', 'Значи ще има много плат.'], ['Звънчетата ти звънят цял ден.', 'Вятърът ги обича.'], ['Ще дойдеш ли утре на пазара?', 'Само ако ми донесеш чай.']] },
  zharania: { meal: ['Студеният айрян е спасение в тая жега.', 'Приятен апетит!', 'Питката е още топла от пещта.', 'Една смокиня и пак съм като нова.'],
    fire: ['Най-сетне е прохладно.', 'Мангалът пука весело.', 'Вижте, падаща звезда над пустинята!', 'Утре пак ще е горещо.', 'Кой ще изпее нещо?', 'Пясъкът още пази топлината на деня.'],
    chat: [['Пещта ти пак гори до късно.', 'Работата не чака, приятелю.'], ['Горещо беше днес, а?', 'Като в пещ. Като винаги.'], ['Донесоха нова руда от мините.', 'Хубава ли е?', 'Червена като залез.'], ['Ще дойдеш ли на пазара утре?', 'Ако духне прохладен вятър.']] },
  morenia: { meal: ['Рибената чорба е като на баба ми.', 'Приятен апетит!', 'Хляб с маслини и малко сол. Друго не трябва.', 'Печената скумрия мирише на море.'],
    fire: ['Чувате ли? Вълните пеят.', 'Фарът свети. Всички лодки са си у дома.', 'Утре приливът ще е рано.', 'Луната е пълна. Рибата ще кълве.', 'Кой иска чай с мед?', 'Мирише на сол и на дъжд.'],
    chat: [['Как беше уловът?', 'Пълна лодка. Морето беше добро днес.'], ['Чу ли бурята снощи?', 'Чух я. Фарът светеше цяла нощ.'], ['Утре е пазарен ден.', 'Ще нося сушена риба.', 'А аз – мрежи.'], ['Видях делфини в залива.', 'Значи ще е хубаво време.']] },
  gorania: { meal: ['Гъбената супа е гъста като мед.', 'Приятен апетит!', 'Баницата е с горски спанак.', 'Мед, орехи и топъл хляб. Чудо!'],
    fire: ['Гората пее нощем. Чуйте.', 'Светулките излязоха.', 'Совата пак е тук.', 'Огънят пука като стара песен.', 'Утре ще събираме гъби.', 'Кой ще разкаже приказка?'],
    chat: [['Видя ли новите гъби под дъба?', 'Видях ги. Не са за ядене!'], ['Как са пчелите?', 'Весели. Липата цъфна.'], ['Чу ли совата снощи?', 'Чух я. Каза, че утре ще вали.'], ['Ще ми помогнеш ли с дървата утре?', 'Само ако после има баница.']] },
};
// what makes each place itself, beyond its land's way of building (v26): walls, terraces, towers, the harbour, the cliff, the trees
const TOWNPLAN = {
  perushina: { range: 1 },
  oblakovgrad: { wall: 'stone', terraces: 3, wind: 'boyko' },
  orlovo: { wall: 'stone' },
  burnite: { camp: 'snow' },
  iskrovets: { smithy: 1 },
  plamengrad: { wall: 'adobe', temple: 'ognyana', bazaar: 1, sun: 'zorana' },
  chervena: { wall: 'red', red: 'burya' },
  pepelnite: { camp: 'well' },
  rositsa: { harbour: ['petko', 'kolyo'], inn: 'zorka' },
  biserno: { harbour: ['marin', 'todor'] },
  morgrad: { harbour: ['dimitar', 'kircho', 'yakim'] },
  fara: { wall: 'stone', light: 'tihomir' },
  dalbokite: { harbour: ['angel'], camp: 'shore' },
  kamenitsa: { white: 1 },
  mahovo: { big: 'mirela' },
  skalograd: { cliff: ['zdravko', 'hristo', 'bozhana', 'krum', 'yordanka'] },
  koren: { wall: 'palisade', trees: ['vida', 'bozho', 'yasna'] },
  divata: { big: 'metodi', camp: 'forest' },
};
// what each role lives and works in: kind (the shape), furn (what is inside), W x D metres, storeys, where it wants to stand
const HOUSE = {
  teacher: { kind: 'school', furn: 'teacher', W: 8.5, D: 7, pri: 2, at: ['plaza', 'street'] },
  elder: { kind: 'hall', furn: 'elder', W: 8, D: 6.5, pri: 1, at: ['plaza'] },
  keeper: { kind: 'hall', furn: 'hall', W: 12, D: 9, st: 2, pri: 0, at: ['plaza'] },
  chief: { kind: 'hall', furn: 'command', W: 9, D: 7, pri: 0, at: ['plaza'] },
  guild: { kind: 'craft', furn: 'craft', W: 11, D: 8, st: 2, pri: 1, at: ['plaza', 'street'] },
  craft: { kind: 'craft', furn: 'craft', W: 8, D: 6.5, yard: 2, pri: 3, at: ['street', 'plaza'] },
  craft2: { kind: 'craft', furn: 'craft', W: 8, D: 6.5, yard: 2, pri: 3, at: ['street', 'plaza'] },
  bank: { kind: 'bank', furn: 'bank', W: 8.5, D: 7, st: 2, pri: 1, at: ['plaza'] },
  trade: { kind: 'shop', furn: 'shop', W: 7, D: 6, pri: 2, at: ['plaza', 'street'] },
  quarter: { kind: 'store', furn: 'store', W: 8, D: 6, pri: 2, at: ['plaza', 'lane', 'street'] },
  guard: { kind: 'guard', furn: 'guard', W: 6.5, D: 6, pri: 4, at: ['gate', 'street'] },
  portal: { kind: 'house', furn: 'portal', W: 7, D: 6, pri: 4, at: ['lane', 'street'] },
  scout: { kind: 'tent', furn: 'camp', W: 4.4, D: 4.4, pri: 1, at: ['plaza'] },
  inn: { kind: 'inn', furn: 'inn', W: 10.5, D: 8, pri: 0, at: ['plaza'] },
  folk: { kind: 'house', furn: 'home', W: 6.5, D: 5.5, pri: 5, at: ['street', 'lane', 'plaza'] },
  home: { kind: 'house', furn: 'home', W: 6.5, D: 5.5, pri: 6, at: ['lane', 'street'] },
  barracks: { kind: 'barracks', furn: 'barracks', W: 12, D: 6.5, pri: 1, at: ['plaza', 'lane'] },
};
const SIGNS = { teacher: '📖 Школа', elder: '🏡 Старейшината', keeper: '🏛️ Кметство', chief: '⚔️ Командване', bank: '💰 Банка', trade: '🛒 Дюкян', quarter: '📦 Склад', guard: '🛡️ Стража', portal: '✨ Звездобройна', scout: '⛺ Лагер', inn: '🍲 Гостилница', barracks: '🛡️ Казарма' };
const CRAFTSIGN = { weave: '🧵 Тъкачница', bows: '🏹 Лъкарница', cloth: '🧵 Гилдия на тъкачите', smelt: '🔥 Леярна', weapons: '⚔️ Оръжейна', metal: '⚒️ Гилдия на ковачите', fish: '🐟 Рибарница', cook: '🍲 Гостилница', potions: '⚗️ Отвари', harbour: '⚓ Корабна къща', leather: '🧥 Кожарница', wood: '🪓 Дърварница', stone: '🪨 Каменоделна', herbs: '🌿 Билкарница', plank: '🪚 Гилдия на дърводелците' };
const JOBSIGN = { smith: '🔨 Ковачница', bake: '🥖 Фурна', pottery: '🏺 Грънчарница', weave: '🧵 Тъкачница', spin: '🧶 Предачница', sew: '🪡 Шивачница', boat: '⛵ Корабостроителница', heal: '🌿 Билки', salt: '🧂 Солница', candle: '🕯️ Свещи', stone: '🪨 Каменоделна', wood: '🪵 Бъчварница', spice: '🌶️ Подправки', cloth: '🧣 Платове', coal: '⚫ Въглища', bees: '🍯 Мед', nets: '🕸️ Мрежи', scribe: '📜 Писар', hunt: '🦌 Ловец' };
export function zoneLayout(zone) {
  const Z = zoneOf(zone); if (!Z || Z.kind === 'hub') return null;
  const P = plan(Z), H = (x, z) => P.H(x, z, true), [tx, tz] = Z.town, pr = plazaR(Z), TR = Z.townR, K = Z.kind, F = TOWNFOLK[Z.id] || {}, X = TOWNPLAN[Z.id] || {};
  const rnd = mulberry(Z.seed * 131 + 7), main = P.roads.filter((r) => r.main), lots = [], props = [], fences = [], homes = {}, big = K === 'capital';
  const wallR = X.wall ? Math.min(TR * 0.9, TR - 6) : 0, lim = wallR ? wallR - 5 : TR * 0.93;
  const extra = { walls: null, terraces: [], stairs: [], towers: [], trees: [], ropes: [], harbour: null, cliff: null, bazaar: null, lanes: [], camp: X.camp || null, white: !!X.white, range: !!X.range, smithy: !!X.smithy };
  // the people: SPEC's, with two more lines each, and the townsfolk (v26)
  const npcs = (Z.npcs || []).map(([id, name, role, say]) => ({ id, name, role, roleName: role === 'teacher' && Z.schools[0] ? 'учител по ' + SCHOOLS[Z.schools[0]] : ROLE[role], say, lines: [say, ...((F.more || {})[id] || [])] }));
  for (const [id, name, role, roleName, lines, job] of F.folk || []) npcs.push({ id, name, role, roleName, say: lines[0], lines, job: job || null, folk: true });
  // ---- the oriented boxes already taken ----
  const placed = [], obb = (x, z, yaw, W, D, m = 0) => ({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw: W / 2, hd: D / 2, m });
  const rad = (A, ax, az) => A.hw * Math.abs(A.c * ax - A.s * az) + A.hd * Math.abs(A.s * ax + A.c * az);
  const sepOn = (A, B, ax, az, m) => Math.abs((B.x - A.x) * ax + (B.z - A.z) * az) > rad(A, ax, az) + rad(B, ax, az) + m;
  const hit = (A, B, m) => !(sepOn(A, B, A.c, -A.s, m) || sepOn(A, B, A.s, A.c, m) || sepOn(A, B, B.c, -B.s, m) || sepOn(A, B, B.s, B.c, m));
  const W2 = (o, lx, lz) => [o.x + lx * o.c + lz * o.s, o.z - lx * o.s + lz * o.c];   // a point of the box in the world: local x is (cos, -sin), local z (the door's way) is (sin, cos)
  const fits = (o, m, opt = {}) => {
    for (const q of placed) if (hit(o, q, Math.max(m, q.m))) return false;
    for (let a = -1; a <= 1.01; a += 0.25) for (let b = -1; b <= 1.01; b += 0.5) { const [x, z] = W2(o, a * o.hw, b * o.hd), d = Math.hypot(x - tx, z - tz);
      if (!opt.free && (d < pr + 1.2 || d > (opt.lim || lim))) return false; if (P.roadD(x, z) < (opt.road ?? 0.9)) return false; if (!opt.free && Math.abs(H(x, z) - P.townH) > 1.3) return false; }
    return true;
  };
  const take = (o) => { placed.push(o); return o; };
  // ---- where a house may stand: round the square, along each street, along a ring lane, by a gate ----
  const slots = [], roadAt = [];
  for (let a = 0; a < 6.2832; a += 0.035) slots.push({ t: 'plaza', x: tx + Math.cos(a) * (pr + 1.4), z: tz + Math.sin(a) * (pr + 1.4), fx: -Math.cos(a), fz: -Math.sin(a), d: 0 });
  main.forEach((r, ri) => { for (let s = 0; s < lim + 8; s += 0.7) { const a = along(r, s), b = along(r, s + 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, dc = Math.hypot(a[0] - tx, a[1] - tz);
    if (dc > pr + 2 && dc < lim) for (const sd of [1, -1]) { const nx = -dz / l * sd, nz = dx / l * sd; slots.push({ t: dc > lim - 14 ? 'gate' : 'street', x: a[0] + nx * (r.w + 1.5), z: a[1] + nz * (r.w + 1.5), fx: -nx, fz: -nz, d: dc, ri }); }
    if (Math.abs(dc - (wallR || lim)) < 0.6 && !roadAt.some((q) => q.ri === ri)) roadAt.push({ ri, a: Math.atan2(a[1] - tz, a[0] - tx), x: a[0], z: a[1], dx: dx / l, dz: dz / l }); } });
  const RL = K === 'capital' ? pr + 30 : K === 'town' ? pr + 22 : K === 'fort' ? pr + 16 : 0;
  if (RL) { for (let a = 0; a < 6.2832; a += 0.025) { const ux = Math.cos(a), uz = Math.sin(a), x = tx + ux * RL, z = tz + uz * RL; if (P.roadD(x, z) < 4) continue;
      slots.push({ t: 'lane', x: x + ux * 1.9, z: z + uz * 1.9, fx: -ux, fz: -uz, d: RL + 1 }, { t: 'lane', x: x - ux * 1.9, z: z - uz * 1.9, fx: ux, fz: uz, d: RL - 1 }); }
    extra.lanes.push({ ring: [tx, tz], r: RL, w: 3 }); }
  // the angles between streets, widest first: where the terraces, the cliff and the quiet lanes go
  const ra = main.map((r) => { const q = along(r, pr + 20); return Math.atan2(q[1] - tz, q[0] - tx); }).sort((p, q) => p - q), gaps = [];
  ra.forEach((a, i) => { const b = i + 1 < ra.length ? ra[i + 1] : ra[0] + 6.2832; gaps.push({ a: (a + b) / 2, w: b - a }); }); gaps.sort((p, q) => q.w - p.w);
  // ---- the walls (capitals that keep one and the forts): a ring of segments, a gate with two towers where each street passes ----
  if (wallR) {
    const gates = roadAt.map((g) => g.a), towers = [];
    for (const g of gates) towers.push(g - 6 / wallR, g + 6 / wallR);
    const n = Math.max(6, Math.round(6.2832 * wallR / 26)); for (let k = 0; k < n; k++) { const a = k / n * 6.2832; if (!gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 14 / wallR)) towers.push(a); }
    extra.walls = { r: wallR, kind: X.wall, gates, towers };
    for (let a = 0; a < 6.2832; a += 4 / wallR) take(obb(tx + Math.cos(a) * wallR, tz + Math.sin(a) * wallR, a, 4.5, 4.5, 0));
  }
  // ---- the buildings: who needs which house ----
  const want = [], role = (n) => n.role === 'craft2' && Z.craft[1]?.k === 'cook' ? 'inn' : X.inn === n.id ? 'inn' : n.role;
  const craftOf = (n) => n.role === 'craft' || n.role === 'guild' ? Z.craft[0]?.k : n.role === 'craft2' ? (Z.craft[1] || Z.craft[0])?.k : null;
  const special = (id) => (X.harbour || []).includes(id) ? 'harbour' : (X.cliff || []).includes(id) ? 'cliff' : (X.trees || []).includes(id) ? 'tree' : X.wind === id ? 'wind' : X.temple === id ? 'temple' : X.sun === id ? 'sun' : X.light === id ? 'light' : X.red === id ? 'red' : X.big === id ? 'big' : null;
  for (const n of npcs) {
    const r = role(n); if (r === 'soldier') continue;   // soldiers sleep in the barracks
    const H0 = HOUSE[r] || HOUSE.folk, c = craftOf(n), sp = special(n.id);
    const b = { ...H0, id: n.id, who: n.id, role: r, craft: c, job: n.job, sp, st: H0.st || 1, W: H0.W + (rnd() - 0.5) * 1.2, D: H0.D + (rnd() - 0.5) * 0.8 };
    if (K === 'start' || K === 'wild') { b.st = 1; b.W = Math.min(b.W, r === 'inn' ? 9.5 : 8.5); }
    if (K === 'wild') { b.kind = r === 'scout' ? 'tent' : 'hut'; b.furn = 'camp'; b.W = r === 'scout' ? 4.4 : 6; b.D = r === 'scout' ? 4.4 : 5; b.at = ['plaza']; }
    if (n.job === 'smith') { b.kind = 'craft'; b.furn = 'craft'; b.craft = 'smelt'; b.W = 7.5; b.D = 6.5; b.yard = 1.5; }
    if (sp === 'temple') Object.assign(b, { kind: 'temple', furn: 'temple', W: 15, D: 12, st: 1, pri: -1, at: ['plaza'] });
    if (sp === 'red') Object.assign(b, { kind: 'tower', furn: 'command', W: 8, D: 8, st: 5, pri: -1, at: ['plaza'] });
    if (sp === 'sun') { Object.assign(b, { kind: 'suntemple', furn: 'sun', W: 9.4, D: 9.4, st: 1, pri: 2, at: ['street', 'plaza'] }); want.push({ ...HOUSE.home, id: 'home_' + n.id, who: null, role: 'home', sleeper: n.id, st: 1, W: 6.4, D: 5.4 }); }   // an open temple: she sleeps in a house of her own
    if (sp === 'big') Object.assign(b, { kind: 'house', W: 8.5, D: 8.5, big: 1, pri: 1 });
    if (big && r === 'trade') Object.assign(b, { kind: 'market', W: 11, D: 8, st: 1 });
    if (big && r === 'inn') Object.assign(b, { W: 12, D: 9, st: 2 });
    if (K === 'fort' && r === 'inn') Object.assign(b, { W: 8.5, D: 7 });
    if (K === 'fort' && r === 'quarter') b.at = ['plaza', 'lane'];
    want.push(b);
  }
  if (K === 'fort') want.push({ ...HOUSE.barracks, id: 'barracks', who: null, role: 'barracks', st: 1 });
  const nHome = { start: 1, town: 3, capital: 13, fort: 0, wild: 0 }[K] || 0;
  for (let k = 0; k < nHome; k++) want.push({ ...HOUSE.home, id: 'home' + k, who: null, role: 'home', st: rnd() < (big ? 0.6 : 0.3) ? 2 : 1, W: 6 + rnd() * 1.6, D: 5.2 + rnd() * 1.2 });
  want.sort((p, q) => p.pri - q.pri);
  // ---- the special places first ----
  const facing = (x, z) => Math.atan2(tx - x, tz - z), lotOf = (b, x, z, yaw, o) => { const l = { ...b, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(4), W: +b.W.toFixed(2), D: +b.D.toFixed(2) }; lots.push(l); return l; };
  const done = new Set();
  if (X.terraces) {   // Облаковград: stone terraces between the streets, stairs down to the square; the wind tower on the biggest
    gaps.slice(0, X.terraces).forEach((g, k) => {
      const r0 = (pr + lim) / 2 + 9, Wt = Math.min(30, g.w * r0 - 12), Dt = 15, h = k ? 2.4 : 3.6;
      for (let tries = 0; tries < 6; tries++) { const r1 = r0 - tries * 2, x = tx + Math.cos(g.a) * r1, z = tz + Math.sin(g.a) * r1, yaw = facing(x, z), o = obb(x, z, yaw, Wt, Dt, 2);
        if (Wt < 14 || !fits(o, 2, { road: 2.5 })) continue;
        take(o); const T = { x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(4), W: +Wt.toFixed(1), D: Dt, h }; extra.terraces.push(T);
        const [sx, sz] = W2(o, 0, Dt / 2 + h / 0.84), so = obb(sx, sz, yaw, 3.2, h / 0.42 + 0.4, 0); take(so); extra.stairs.push({ x: +sx.toFixed(2), z: +sz.toFixed(2), yaw: T.yaw, L: +(h / 0.42).toFixed(2), w: 3, h0: 0, h1: h });
        const seats = k === 0 && X.wind ? [[-Wt / 2 + 5, 'wind'], [Wt / 2 - 5.5, 'home']] : [[-Wt / 4 - 1, 'home'], [Wt / 4 + 1, 'home']];
        for (const [lx, what] of seats) {
          const b = what === 'wind' ? want.find((q) => q.sp === 'wind') : want.find((q) => !done.has(q) && (q.role === 'home' || q.role === 'folk') && q.sp !== 'wind'); if (!b) continue;
          if (what === 'wind') Object.assign(b, { kind: 'tower', furn: 'wind', W: 7, D: 7, st: 4 }); else { b.W = Math.min(b.W, Wt / 2 - 4); b.D = Math.min(b.D, Dt - 6); }
          const [hx, hz] = W2(o, lx, -Dt / 2 + b.D / 2 + 2.2); lotOf({ ...b, on: 'terrace', lift: h }, hx, hz, yaw); done.add(b);
        }
        break; }
    });
  }
  if (X.cliff) {   // Скалоград: a cliff in the widest quiet side of the town, houses cut into its face
    const g = gaps[0], rc = lim - 6, span = Math.min(0.62, g.w / 2 - 0.3), who = X.cliff.map((id) => want.find((q) => q.who === id)).filter(Boolean);
    extra.cliff = { x: tx, z: tz, r: +rc.toFixed(1), a0: +(g.a - span).toFixed(3), a1: +(g.a + span).toFixed(3), h: 15 };
    who.forEach((b, k) => { const a = g.a - span + (k + 0.5) * span * 2 / who.length, D = b.D, x = tx + Math.cos(a) * (rc + D / 2 - 1.6), z = tz + Math.sin(a) * (rc + D / 2 - 1.6);
      lotOf({ ...b, on: 'cliff', W: Math.min(b.W, 9) }, x, z, facing(x, z)); done.add(b); });
    for (let a = g.a - span - 0.05; a <= g.a + span + 0.05; a += 3 / rc) take(obb(tx + Math.cos(a) * (rc + 7), tz + Math.sin(a) * (rc + 7), a, 4, 17, 1));
  }
  if (X.trees) {   // Корен: old trees inside the palisade, a little house round each trunk on a deck, a stair up to each, rope bridges between near crowns
    const pts = [], obs = []; for (let k = 0; k < 60 && pts.length < 4; k++) { const a = gaps[0].a + (k % 2 ? 1 : -1) * (0.3 + Math.floor(k / 2) * 0.2), r = pr + 13 + (k % 3) * 3, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r, yaw = facing(x, z), o = obb(x, z, yaw, 10.4, 10.4, 2);
      if (pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 14) || !fits(o, 2, { road: 3 })) continue;
      let st = null; for (const q of [1, 3, 2, 0]) { const sy = yaw + q * Math.PI / 2, L = 14, c = Math.cos(sy), sn = Math.sin(sy), sx = x + sn * (5.2 + L / 2), sz = z + c * (5.2 + L / 2), so = obb(sx, sz, sy, 2.2, L, 1);
        if (fits(so, 1, { road: 0.5 })) { st = { so, x: +sx.toFixed(2), z: +sz.toFixed(2), yaw: +sy.toFixed(4), L }; break; } }
      if (!st) continue; take(o); take(st.so); obs.push(o); pts.push([x, z, yaw, st]); }
    pts.forEach(([x, z, yaw, st], k) => { const T = { x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(4), r: 1.35 + (k % 2) * 0.2, h: 5.4 + (k % 3) * 0.5, deck: 9.6, stair: { x: st.x, z: st.z, yaw: st.yaw, L: st.L, w: 1.8 } }; extra.trees.push(T);
      const id = X.trees[k], b = id && want.find((q) => q.who === id);
      lotOf({ ...(b || { ...HOUSE.home, id: 'tree' + k, who: null, role: 'home' }), kind: 'house', on: 'tree', lift: T.h, W: 6, D: 6, st: 1, tree: k, stay: 1 }, x, z, st.yaw); if (b) done.add(b); });
    for (let k = 0; k < pts.length; k++) for (let q = k + 1; q < pts.length; q++) { const [ax, az] = pts[k], [bx, bz] = pts[q], d = Math.hypot(ax - bx, az - bz); if (d > 24) continue;   // rope bridges only between near crowns, and never over a roof
      let ok = true; for (let t = 0.3; t <= 0.7 && ok; t += 0.05) { const m = obb(ax + (bx - ax) * t, az + (bz - az) * t, 0, 1.6, 1.6, 0); if (placed.some((o) => o !== obs[k] && o !== obs[q] && hit(m, o, 0.5))) ok = false; }
      if (ok) extra.ropes.push([k, q]); }
  }
  if (X.harbour) {   // a quay where the land meets the sea: a pier, boats, nets, houses on stilts; Морград keeps its bank there
    let best = null; for (let a = 0; a < 6.2832; a += 0.02) for (let r = 20; r < 300; r += 2) { const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r; if (H(x, z) < -0.3) { if (!best || r < best.r) best = { a, r }; break; } }
    if (best) {
      const ux = Math.cos(best.a), uz = Math.sin(best.a), vx = -uz, vz = ux; let rl = best.r; while (rl > 10 && H(tx + ux * rl, tz + uz * rl) < 1.4) rl -= 1;
      const S = [tx + ux * best.r, tz + uz * best.r], Q = [tx + ux * rl, tz + uz * rl];
      extra.harbour = { x: +S[0].toFixed(1), z: +S[1].toFixed(1), ux: +ux.toFixed(4), uz: +uz.toFixed(4), land: +rl.toFixed(1), sea: best.r, qx: +Q[0].toFixed(1), qz: +Q[1].toFixed(1) };
      X.harbour.map((id) => want.find((q) => q.who === id)).filter(Boolean).forEach((b, k) => {
        if (b.role === 'bank' || b.kind === 'craft' || b.role === 'scout' || k === 0 && b.role !== 'folk') {   // on the land behind the quay, door to the water
          const s = k % 2 ? -1 : 1, x = Q[0] - ux * (b.D / 2 + 3) + vx * s * (b.W / 2 + 4.5), z = Q[1] - uz * (b.D / 2 + 3) + vz * s * (b.W / 2 + 4.5);
          let top = -1e9; for (let p = -1; p <= 1; p += 0.5) for (let q = -1; q <= 1; q += 0.5) top = Math.max(top, H(x + ux * q * b.D / 2 - uz * p * b.W / 2, z + uz * q * b.D / 2 + ux * p * b.W / 2));
          const fall = top - Math.max(H(x + ux * (b.D / 2 + 3), z + uz * (b.D / 2 + 3)), -0.3);   // a steep shore: the door goes to the uphill side, no stair could reach the quay
          lotOf({ ...b, on: 'harbour', at: ['harbour'], st: 1, kind: b.kind === 'tent' ? 'hut' : b.kind }, x, z, fall > 2.2 ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz));
        } else { const s = k % 2 ? 1 : -1, a = 7 + Math.floor(k / 2) * 7, x = S[0] + ux * a + vx * s * 5.2, z = S[1] + uz * a + vz * s * 5.2;   // on stilts over the water beside the pier, the door onto it
          lotOf({ ...b, on: 'stilt', W: 6, D: 5, st: 1, kind: 'house' }, x, z, Math.atan2(-vx * s, -vz * s)); }
        done.add(b);
      });
    }
  }
  if (X.light) {   // Фарът на бурите: the lighthouse at the plateau's edge over the sea
    let best = null; for (let a = 0; a < 6.2832; a += 0.03) { let r = 20; while (r < 140 && H(tx + Math.cos(a) * r, tz + Math.sin(a) * r) > P.townH - 1.6) r += 2; const w = (() => { for (let q = r; q < r + 90; q += 3) if (H(tx + Math.cos(a) * q, tz + Math.sin(a) * q) < 0) return q; return 999; })(); if (r < 140 && (!best || w < best.w)) best = { a, r: r - 7, w }; }
    if (best) { const b = want.find((q) => q.who === X.light), x = tx + Math.cos(best.a) * best.r, z = tz + Math.sin(best.a) * best.r;
      extra.towers.push({ kind: 'light', x: +x.toFixed(2), z: +z.toFixed(2), r: 3.4, h: 19 });
      if (b) { lotOf({ ...b, kind: 'lighthouse', furn: 'light', on: 'free', W: 6.4, D: 6.4, st: 1 }, x, z, Math.atan2(-Math.cos(best.a), -Math.sin(best.a))); done.add(b); } }
  }
  // ---- everybody else round the square, along the streets and lanes ----
  for (const b of want) {
    if (done.has(b)) continue;
    const td = b.pri > 2 && K !== 'start' && K !== 'wild' ? pr + 4 + rnd() * (lim - pr - 10) * (b.pri > 4 ? 1 : 0.5) : 0;   // the workshops and homes spread out along the streets, the hall and the inn keep to the square
    const opts = slots.filter((s) => b.at.includes(s.t) || (b.at.includes('street') && s.t === 'gate')).map((s) => ({ s, k: Math.abs(s.d - td) + rnd() * (b.pri > 4 ? 10 : 4) + (b.at[0] === s.t ? 0 : 7) + (b.at[0] === 'gate' && s.t !== 'gate' ? 30 : 0) })).sort((p, q) => p.k - q.k);
    for (const { s } of opts) {
      const back = b.D / 2 + rnd() * 0.7, x = s.x - s.fx * back, z = s.z - s.fz * back, yaw = Math.atan2(s.fx, s.fz), o = obb(x, z, yaw, b.W + (b.yard || 0) * 2, b.D, b.kind === 'house' ? 1.5 : 2);
      if (!fits(o, o.m)) continue;
      take(o); lotOf(b, x, z, yaw); done.add(b); break;
    }
  }
  // ---- what every house shows and how the v25 code still reads it ----
  lots.forEach((l, k) => {
    const n = npcs.find((q) => q.id === l.who), nm = n ? n.name.replace(/^(Кметицата|Кметът|Управителката|Майстор|Майсторката|Капитан|Командирката|Учителят|Пазачът на фара|Пазачът|Следотърсачката|Следотърсачът|Самотникът|Отшелникът|Ловджийката|Лодкарят) /, '') : '';
    const t1 = l.sp === 'temple' ? '🔥 Храмът на огъня' : l.sp === 'sun' ? '☀️ Слънчевият храм' : l.sp === 'wind' ? '🌬️ Ветровата кула' : l.sp === 'light' ? '🗼 Фарът' : l.sp === 'red' ? '⚔️ Червената кула' : l.role === 'inn' ? (Z.land === 'zharania' && big ? '🍲 Хан' : SIGNS.inn) : l.craft ? CRAFTSIGN[l.craft] || '🛠️ Работилница' : l.job && JOBSIGN[l.job] ? JOBSIGN[l.job] : SIGNS[l.role] || (n ? '🏡 ' + nm : '');
    l.sign = t1 ? [t1, n ? (l.role === 'teacher' ? `${n.roleName} · ${nm}` : l.role === 'home' || l.role === 'folk' && !l.job ? 'тук живее' : n.name) : l.role === 'barracks' ? 'войниците на крепостта' : ''] : null;
    l.name = t1 ? t1.replace(/^\S+ /, '') : 'дом';
    l.col = k; l.seed = Math.floor(rnd() * 1e6);
    const ci = Math.round(l.x / 2), cj = Math.round(l.z / 2), ax = Math.abs(Math.sin(l.yaw)) > Math.abs(Math.cos(l.yaw)), w = Math.max(1, Math.round((ax ? l.D : l.W) / 2)), d = Math.max(1, Math.round((ax ? l.W : l.D) / 2));
    l.i0 = ci - Math.floor(w / 2); l.j0 = cj - Math.floor(d / 2); l.w = w; l.d = d;   // v25 terms: the 2 m cells it covers (old saves and TOWN.B read these)
    const r = ax ? (Math.sin(l.yaw) > 0 ? 1 : 3) : (Math.cos(l.yaw) > 0 ? 0 : 2);
    l.door = r === 0 ? [ci, l.j0 + d - 1, 0] : r === 2 ? [ci, l.j0, 2] : r === 1 ? [l.i0 + w - 1, cj, 1] : [l.i0, cj, 3]; l.roof = r % 2 === 0 ? 1 : 0;
  });
  // ---- the people's days: where they sleep, work, eat and talk (game.js turns these into beds, seats and spots) ----
  const lotBy = (id) => lots.find((l) => l.who === id) || null, inn = lots.find((l) => l.role === 'inn'), barracks = lots.find((l) => l.role === 'barracks');
  const harbourFolk = new Set(X.harbour || []), plazaEat = [];
  npcs.forEach((n, k) => {
    const own = lotBy(n.id), r = role(n), bed = lots.find((l) => l.sleeper === n.id);
    n.home = r === 'soldier' ? barracks?.id || null : bed?.id || own?.id || null;
    n.work = r === 'soldier' || r === 'guard' ? 'gate' : n.job === 'herd' ? 'meadow' : n.job === 'fish' ? 'pier' : n.job === 'hunt' ? 'meadow' : own ? own.id : 'plaza';
    n.eat = harbourFolk.has(n.id) && extra.harbour ? 'harbour' : K === 'wild' ? 'plaza' : inn && (k % 3 !== 2 || r === 'inn') ? 'inn' : 'plaza';
    n.hOff = +((rnd() - 0.5) * 1.1).toFixed(2);
    if (n.eat === 'plaza') plazaEat.push(n.id);
  });
  const pairs = []; { const L = npcs.filter((n) => n.role !== 'inn' && n.eat !== 'harbour'); for (let k = 0; k + 1 < L.length; k += 2) pairs.push([L[k].id, L[k + 1].id]); }
  for (const n of npcs) if (n.home) { const l = lots.find((q) => q.id === n.home); homes[n.id] = { lot: l.id, quilt: QUILT[npcs.indexOf(n) % QUILT.length] }; }
  // ---- the square ----
  const ti = Math.round(tx / 2), tj = Math.round(tz / 2);
  if (K === 'start' || K === 'fort' || K === 'wild' || Z.land === 'gorania') props.push({ type: 'fire', i: ti, j: tj, r: 0, for: 'plaza' });
  if (X.bazaar) extra.bazaar = { r: pr - 3.2, n: 10 };
  const at2 = (q) => q && [Math.round(q[0]), Math.round(q[1])];
  const ruin = Z.ruin && (() => { const [x, z] = Z.ruin.at, rr = P.roads.find((r) => r.to === 'ruin'), e = rr ? rr.p.at(-1) : [tx, tz], L = Math.hypot(e[0] - x, e[1] - z) || 1;
    return { name: Z.ruin.name, kind: Z.ruin.kind, at: [x, z], door: at2([x + (e[0] - x) / L * 8, z + (e[1] - z) / L * 8]), yaw: +Math.atan2(e[0] - x, e[1] - z).toFixed(3), y: +H(x, z).toFixed(2) }; })();
  const portal = Z.portal && { tier: Z.portal.tier, name: `портал Т${Z.portal.tier}`, at: Z.portal.at, r: 5, y: +H(...Z.portal.at).toFixed(2), goes: 'Звездни пътеки' };
  const gates = Z.exits.map((e) => { const a = arrival(Z, e.to); return { to: e.to, name: `Към ${e.name}`, at: e.at, side: e.side, y: +H(...e.at).toFixed(2), arrive: [Math.round(a.x), Math.round(a.z)], yaw: +a.yaw.toFixed(3), r: 22 }; });
  const places = [{ k: 'town', name: K === 'wild' ? `Лагерът в ${Z.name}` : Z.name, x: tx, z: tz, r: TR * 0.4 }];
  if (ruin) places.push({ k: 'ruin', name: ruin.name, x: ruin.at[0], z: ruin.at[1], r: 22 });
  if (portal) places.push({ k: 'portal', name: `Порталът (Т${portal.tier})`, x: portal.at[0], z: portal.at[1], r: 10 });
  for (const f of Z.feat || []) if (f.name) places.push({ k: f.k, name: f.name, x: f.at[0], z: f.at[1], r: f.r * 0.3 });
  for (const gt of gates) places.push({ k: 'exit_' + gt.to, name: `Пътят към ${ZONES[gt.to].obl || ZONES[gt.to].name}`, x: gt.at[0], z: gt.at[1], r: 25 });
  if (extra.harbour) places.push({ k: 'harbour', name: K === 'wild' ? 'Брегът' : 'Пристанището', x: extra.harbour.qx, z: extra.harbour.qz, r: 18 });
  for (const t of extra.towers) if (t.kind === 'light') places.push({ k: 'light', name: 'Фарът', x: t.x, z: t.z, r: 10 });
  return { zone: Z.id, land: Z.land, plaza: { x: tx, z: tz, r: pr, y: +P.townH.toFixed(2), i: ti, j: tj }, lots, props, fences, npcs, homes, pairs, talk: LANDTALK[Z.land] || null, extra,
    roads: zoneRoads(Z), rivers: zoneRivers(Z), ruin, portal, gates, places };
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

// ---------------- v26: отвъд облаците: a star path (Т4 · Т6 · Т8) or the city of the gods ----------------
// Islands over a sea of clouds. The ground is the islands' tops; around them is the void, far below the clouds.
// A path is laid out anew for every trip from its seed (the day and the portal she came through); the city is always the same.
// skyZone(id, save) gives what zoneHeight, zoneColor, zoneLayout and zoneNature give for a land, plus the islands, the bridges and the spots GODS (game.js) builds on.
export const SKY_VOID = -60;
const SKYC = new Map();
const SKYP = { g1: col(0x86c9a6), g2: col(0x6cb2b4), g3: col(0xb9e3a6), bloom: col(0xc6b0ff), rock: col(0x9288b4), rock2: col(0x6a6290), pave: col(0xe4def0) };
function skyIsl(x, z, r, y, k, R, flat) { return { x: Math.round(x), z: Math.round(z), r, y: +y.toFixed(1), k, flat, w1: 0.05 + R() * 0.08, w2: 0.03 + R() * 0.05, p1: R() * 6.28, p2: R() * 6.28 }; }
const skyRim = (s, a) => s.r * (1 + s.w1 * Math.sin(3 * a + s.p1) + s.w2 * Math.sin(5 * a + s.p2));
function skyAt(I, x, z) {   // the island under (x, z), or null over the void
  for (const s of I) { const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) < s.r * 1.2 && Math.abs(dz) < s.r * 1.2 && len(dx, dz) < skyRim(s, Math.atan2(dz, dx))) return s; }
  return null;
}
function skyH(I) {   // a soft top inside each wobbly rim, a rounded edge, the void outside
  return (x, z) => {
    let h = SKY_VOID;
    for (let k = 0; k < I.length; k++) {
      const s = I[k], dx = x - s.x, dz = z - s.z, m = s.r * 1.2; if (dx > m || dx < -m || dz > m || dz < -m) continue;
      const u = len(dx, dz) / skyRim(s, Math.atan2(dz, dx)); if (u >= 1) continue;
      const t = s.y + (s.flat ? 0 : (fbm(x * 0.045 + s.p1, z * 0.045) - 0.5) * 1.8 * sstep(0.05, 0.4, 1 - u)) - sstep(0.88, 1, u) * 1.2;
      if (t > h) h = t;
    }
    return h;
  };
}
function skyBridge(H, A, B, w = 3.2) {   // a bridge of light from island A to island B: it starts and ends 6.5 m inside their rims (the game's ground grid is 4 m: its edge lies inside the true rim)
  const L0 = len(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L0, dz = (B.z - A.z) / L0;
  let ta = 0; while (ta < L0 && H(A.x + dx * ta, A.z + dz * ta) > A.y - 3) ta += 0.5;
  let tb = L0; while (tb > ta && H(A.x + dx * tb, A.z + dz * tb) > B.y - 3) tb -= 0.5;
  const t0 = ta - 6.5, t1 = tb + 6.5, x0 = A.x + dx * t0, z0 = A.z + dz * t0, x1 = A.x + dx * t1, z1 = A.z + dz * t1;
  return { x0: +x0.toFixed(2), z0: +z0.toFixed(2), x1: +x1.toFixed(2), z1: +z1.toFixed(2), y0: +H(x0, z0).toFixed(2), y1: +H(x1, z1).toFixed(2), L: +(t1 - t0).toFixed(2), w, d: { x: dx, z: dz }, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}
const skyBench = (props, x, z, n, skip) => { for (let a = 0; a < 4; a++) if (![].concat(skip).includes(a)) props.push({ type: 'bench', i: Math.round(x / 2) + [n, 0, -n, 0][a], j: Math.round(z / 2) + [0, n, 0, -n][a], r: [3, 2, 1, 0][a], for: 'rest' }); };   // facing the middle, as on a square
function skyColor(PAVE, bloom) {
  return (c, x, z, h, sl) => {
    const n = fbm(x * 0.06, z * 0.06), n2 = fbm(x * 0.02 + 9, z * 0.02);
    c.copy(SKYP.g1).lerp(SKYP.g2, smooth((n - 0.35) * 2.5)).lerp(SKYP.g3, sstep(0.6, 0.8, n2) * 0.6);
    c.lerp(SKYP.bloom, sstep(0.68 - bloom, 0.76 - bloom, fbm(x * 0.05 + 3, z * 0.05 - 8)) * 0.45);   // star-bell meadows
    c.lerp(SKYP.rock, sstep(0.45, 0.8, sl) * 0.85); if (h < 12) c.lerp(SKYP.rock2, 1 - sstep(2, 12, h));
    for (const p of PAVE) { const d = p.length === 3 ? len(x - p[0], z - p[1]) - p[2] : p.length === 5 ? polyD(x, z, [[p[0], p[1]], [p[2], p[3]]]) - p[4] : 99; if (d < 1.2) c.lerp(SKYP.pave, (1 - sstep(-1, 1.2, d + (n - 0.5) * 1.2)) * 0.9); }
    return c;
  };
}
function skyPath(Z, seed) {
  const R = mulberry(seed * 7919 + Z.tier * 131), T = Z.tier;
  const mid = T === 4 ? ['gather', 'rest', 'foes', 'shrine', 'gather'] : T === 6 ? ['foes', 'gather', 'rest', 'shrine', 'foes', 'gather'] : ['foes', 'gather', 'rest', 'foes', 'shrine', 'gather', 'rest'];
  for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); if (mid[i] !== 'rest' && mid[j] !== 'rest') [mid[i], mid[j]] = [mid[j], mid[i]]; }   // the seed shuffles the fights, the gathering and the shrine; the rests keep their places
  const kinds = ['entry', ...mid, 'gold', 'exit'], RAD = { entry: 16, gather: 24, foes: 23, rest: 12, shrine: 13, gold: 25, exit: 14, blue: 17 }, FLAT = new Set(['entry', 'rest', 'shrine', 'exit', 'blue']);
  const I = []; let x = (R() - 0.5) * 160, z = -380, a = (R() - 0.5) * 0.8, y = 22;
  kinds.forEach((k, i) => {
    const r = RAD[k] * (0.92 + R() * 0.16);
    if (i) { const p = I[i - 1], d = p.r + r + 11 + R() * 7; a = clamp(a + (R() - 0.5) * 1.3, -1.15, 1.15); if (p.x > 300) a = Math.min(a, -0.4); if (p.x < -300) a = Math.max(a, 0.4); x = p.x + Math.sin(a) * d; z = p.z + Math.cos(a) * d; y = clamp(p.y + (R() - 0.5) * 6, 16, 32); }
    I.push(skyIsl(x, z, r, y, k, R, FLAT.has(k)));
  });
  const main = I.slice(), links = main.slice(1).map((q, i) => [[main[i].x, main[i].z], [q.x, q.z]]);
  const free = (x, z, r, m) => I.every((q) => len(x - q.x, z - q.z) > r + q.r + m) && links.every((l) => polyD(x, z, l) > r + 9) && Math.abs(x) < 590 && Math.abs(z) < 590;
  let side = null;   // the blue chest waits on a side island off the middle of the path
  for (let tries = 0; tries < 30 && !side; tries++) {
    const j = 2 + Math.floor(R() * (main.length - 4)), p = main[j], q = main[j + 1], o = main[j - 1], tx = q.x - o.x, tz = q.z - o.z, tl = len(tx, tz) || 1, sd = R() < 0.5 ? 1 : -1;
    const r = RAD.blue, d = p.r + r + 12 + R() * 5, bx = p.x - tz / tl * sd * d, bz = p.z + tx / tl * sd * d;
    if (I.every((s) => s === p || len(bx - s.x, bz - s.z) > r + s.r + 10) && links.every((l) => polyD(bx, bz, l) > r + 6) && Math.abs(bx) < 590 && Math.abs(bz) < 590) { side = skyIsl(bx, bz, r, clamp(p.y + (R() - 0.5) * 4, 16, 32), 'blue', R, true); side.from = j; I.push(side); }
  }
  if (side) links.push([[main[side.from].x, main[side.from].z], [side.x, side.z]]);
  for (let tries = 0; tries < 90 && I.length < main.length + 20; tries++) {   // little islands all round, out of reach: trees and blossom that give the sky its depth
    const p = main[Math.floor(R() * main.length)], an = R() * 6.28, r = 4 + R() * 9, d = p.r + r + 26 + R() * 90;
    if (free(p.x + Math.cos(an) * d, p.z + Math.sin(an) * d, r, 16)) I.push(skyIsl(p.x + Math.cos(an) * d, p.z + Math.sin(an) * d, r, clamp(p.y + (R() - 0.5) * 34, 8, 48), 'deco', R, false));
  }
  const H = skyH(I), BR = main.slice(1).map((q, i) => skyBridge(H, main[i], q));
  if (side) BR.push(skyBridge(H, main[side.from], side));
  const E = main[0], X = main.at(-1), G = main.find((s) => s.k === 'gold'), d0 = BR[0].d, dl = BR[main.length - 2].d;
  const spot = (s, dx, dz, o = {}) => ({ x: +(s.x + dx).toFixed(2), z: +(s.z + dz).toFixed(2), y: +H(s.x + dx, s.z + dz).toFixed(2), ...o });
  const gi = main.findIndex((s) => s.k === 'foes'), gs = main[gi > 0 ? gi : 1], gd = BR[(gi > 0 ? gi : 1) - 1].d;
  const spots = {
    home: spot(E, -d0.x * E.r * 0.45, -d0.z * E.r * 0.45, { yaw: Math.atan2(d0.x, d0.z) }),   // the portal back stands behind her as she arrives
    exit: spot(X, dl.x * X.r * 0.35, dl.z * X.r * 0.35, { yaw: Math.atan2(-dl.x, -dl.z) }),
    rests: main.filter((s) => s.k === 'rest').map((s) => spot(s, 0, 0)), shrines: main.filter((s) => s.k === 'shrine').map((s) => spot(s, 0, 0)),
    chests: [spot(gs, -gd.z * gs.r * 0.45, gd.x * gs.r * 0.45, { k: 'green' }), side && spot(side, 0, 0, { k: 'blue', r: side.r }), spot(G, dl.x * 3, dl.z * 3, { k: 'gold', r: G.r, gx: G.x, gz: G.z })].filter(Boolean),
  };
  const PAVE = [[E.x, E.z, 7], [spots.home.x, spots.home.z, 3.5], [spots.exit.x, spots.exit.z, 4], ...spots.rests.map((s) => [s.x, s.z, 5.5]), ...spots.shrines.map((s) => [s.x, s.z, 4.5]), ...spots.chests.map((s) => [s.x, s.z, 2.2])];
  const props = [], lamp = (x, z) => props.push({ type: 'lamp', i: Math.round(x / 2), j: Math.round(z / 2), r: 0, for: 'plaza' });
  for (let k = 0; k < 4; k++) lamp(E.x + Math.cos(k * 1.571 + 0.78) * 8.5, E.z + Math.sin(k * 1.571 + 0.78) * 8.5);
  for (const s of spots.rests) { props.push({ type: 'fire', i: Math.round(s.x / 2), j: Math.round(s.z / 2), r: 0, for: 'rest' }); skyBench(props, s.x, s.z, 2, Math.floor(R() * 4)); lamp(s.x + 6.5, s.z - 2.5); }
  const places = [{ k: 'town', name: 'Входът на пътеката', x: E.x, z: E.z, r: 8 }, ...spots.rests.map((s) => ({ k: 'rest', name: 'Почивка', x: s.x, z: s.z, r: 6 })), ...spots.shrines.map((s) => ({ k: 'shrine', name: 'Светилище', x: s.x, z: s.z, r: 6 })),
    { k: 'gold', name: 'Островът на пазача', x: G.x, z: G.z, r: 12 }, { k: 'exit', name: 'Изходният портал', x: spots.exit.x, z: spots.exit.z, r: 6 }, ...(side ? [{ k: 'blue', name: 'Синият остров', x: side.x, z: side.z, r: 8 }] : [])];
  const layout = { zone: Z.id, plaza: { x: E.x, z: E.z, r: 6, y: E.y, i: Math.round(E.x / 2), j: Math.round(E.z / 2) }, lots: [], props, fences: [], npcs: [], homes: {}, roads: [], rivers: [], ruin: null, portal: null, gates: [], places };
  const lv = { 4: [10, 13], 6: [16, 19], 8: [22, 25] }[T] || [T * 3 - 2, T * 3 + 1], at = (x, z) => skyAt(I, x, z), SAFE = new Set(['entry', 'rest', 'shrine', 'exit']);
  const OR = { 4: [['crystal', 1], ['pearl', 0.7], ['jade', 0.7], ['fireopal', 0.7], ['silver', 0.4]], 6: [['frost', 1], ['obsidian', 0.8], ['coral', 0.8], ['heartwood', 0.8], ['crystal', 0.5], ['pearl', 0.4]], 8: [['frost', 0.9], ['obsidian', 0.9], ['coral', 0.9], ['heartwood', 0.9], ['crystal', 0.4], ['fireopal', 0.4], ['amber', 0.4]] }[T] || [['crystal', 1]];
  const nature = {
    tier: T, band: [T - 1, T], tierAt: () => T,
    enchant: { chance: 0.2 + T * 0.02, chanceAt: () => 0.2 + T * 0.02, levels: [0.1, 0.2, 0.3, 0.4], weights: T < 6 ? [0.55, 0.3, 0.15, 0] : T < 7 ? [0.4, 0.3, 0.2, 0.1] : [0.25, 0.3, 0.25, 0.2] },
    trees: { kinds: [{ k: 'oak', w: 1 }], grid: 7, density: (x, z) => { const s = at(x, z); return !s ? 0 : s.k === 'deco' ? 0.6 : s.k === 'gather' || s.k === 'foes' ? 0.12 : s.k === 'gold' ? 0.05 : 0; }, pine: () => 0.25 },
    rocks: { kinds: ['basalt', 'chalk'], grid: 14, density: (x, z) => { const s = at(x, z); return !s ? 0 : s.k === 'gather' ? 0.85 : s.k === 'foes' ? 0.2 : s.k === 'deco' ? 0.15 : 0; } },
    ores: OR.map(([k, w]) => ({ k, name: k, tier: T, from: T, w })), bushes: 0.06, flowers: 0.24, herbs: 0.05,
    foes: [{ k: 'starling', name: 'звездна сянка', lvl: lv, big: false, night: false, n: 6 }, { k: 'warden', name: 'звезден страж', lvl: lv, big: true, night: false, n: 2 }, { k: 'shade', name: 'сянка', lvl: lv, big: false, night: true, n: 4 }],
    safe: (x, z) => { const s = at(x, z); return !s || SAFE.has(s.k); },
  };
  return { kind: 'path', tier: T, H, C: skyColor(PAVE, 0), layout, nature, isl: I, main, side, bridges: BR, spots, at };
}
function skyCity(Z) {
  const R = mulberry(4242), I = [], main = skyIsl(0, 0, 100, 30, 'city', R, true), land = skyIsl(0, 178, 15, 28.5, 'landing', R, true);
  main.w1 = 0.035; main.w2 = 0.025; land.w1 = land.w2 = 0.03; I.push(main, land);
  for (let tries = 0; tries < 90 && I.length < 22; tries++) {   // garden islands round the city: out of reach, full of trees and blossom
    const an = R() * 6.28, d = 140 + R() * 280, r = 6 + R() * 16, x = Math.cos(an) * d, z = Math.sin(an) * d;
    if (I.every((q) => len(x - q.x, z - q.z) > r + q.r + 20) && polyD(x, z, [[0, 95], [0, 170]]) > r + 14 && Math.abs(x) < 580 && Math.abs(z) < 580) I.push(skyIsl(x, z, r, 14 + R() * 34, 'deco', R, false));
  }
  // the temples stand on low terraces; the Mirror on a high one at the north end, the plaza in the middle, the avenue south to the landing
  const T = { space: { x: -46, z: -40, w: 18, d: 18, h: 0.8, door: 0 }, time: { x: 46, z: -40, w: 16, d: 20, h: 0.8, door: 0 }, shadow: { x: -62, z: 24, w: 18, d: 18, h: 0.5, door: 1 }, mirror: { x: 0, z: -80, w: 22, d: 16, h: 2.2, door: 0 } };
  const TER = Object.values(T).map((t) => [t.x - t.w / 2, t.z - t.d / 2, t.x + t.w / 2, t.z + t.d / 2, t.h]), base = skyH(I);
  const H = (x, z) => { const h = base(x, z); if (h < 20 || Math.abs(x) > 110 || Math.abs(z) > 110) return h; let t = 0; for (const [x0, z0, x1, z1, th] of TER) { const d = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0); if (d < 4) t = Math.max(t, th * (1 - d / 4)); } return h + t; };
  const BR = [skyBridge(H, land, main, 5)];
  const SEG = [[0, 33, 0, 100, 2.6], [0, 15, T.space.x, T.space.z + 9, 1.8], [0, 15, T.time.x, T.time.z + 10, 1.8], [0, 15, T.shadow.x + 9, T.shadow.z, 1.8], [0, 0, 0, T.mirror.z + 8, 2.2]];
  const PAVE = [[0, 15, 17], ...SEG, ...Object.values(T).map((t) => [t.x, t.z, Math.min(t.w, t.d) / 2 + 0.5])];
  const paveD = (x, z) => { let b = 99; for (const p of PAVE) b = Math.min(b, p.length === 3 ? len(x - p[0], z - p[1]) - p[2] : polyD(x, z, [[p[0], p[1]], [p[2], p[3]]]) - p[4]); return b; };
  const props = [], lamp = (x, z) => props.push({ type: 'lamp', i: Math.round(x / 2), j: Math.round(z / 2), r: 0, for: 'plaza' });
  for (let z = 38; z <= 94; z += 14) { lamp(-5.5, z); lamp(5.5, z); }
  skyBench(props, 0, 15, 5, [1, 3]);   // east and west: the avenues run south to the landing and north to the Mirror
  const roleName = { zvezdana: 'учителка по Пространство', veko: 'учител по Време', mara: 'учителка по Сянка' };
  const npcs = (Z.npcs || []).map(([id, name, role, say]) => ({ id, name, role, roleName: roleName[id] || 'пазител', say }));
  const layout = { zone: Z.id, plaza: { x: 0, z: 15, r: 16, y: 30, i: 0, j: 8 }, lots: [], props, fences: [], npcs, homes: {}, roads: [], rivers: [], ruin: null, portal: null, gates: [],
    places: [{ k: 'town', name: 'Площадът на звездите', x: 0, z: 15, r: 14 }, { k: 'space', name: 'Храмът на Пространството', x: T.space.x, z: T.space.z, r: 10 }, { k: 'time', name: 'Храмът на Времето', x: T.time.x, z: T.time.z, r: 10 },
      { k: 'shadow', name: 'Храмът на Сянката', x: T.shadow.x, z: T.shadow.z, r: 10 }, { k: 'mirror', name: 'Огледалото', x: T.mirror.x, z: T.mirror.z, r: 10 }, { k: 'landing', name: 'Пристанът на облаците', x: land.x, z: land.z, r: 10 }] };
  const at = (x, z) => skyAt(I, x, z);
  const nature = {
    tier: Z.tier, band: [1, 1], tierAt: () => Z.tier, enchant: { chance: 0, chanceAt: () => 0, levels: [0.1, 0.2, 0.3, 0.4], weights: [1, 0, 0, 0] },
    trees: { kinds: [{ k: 'oak', w: 1 }], grid: 7, density: (x, z) => { const s = at(x, z); return !s ? 0 : s.k === 'deco' ? 0.6 : s.k === 'city' && paveD(x, z) > 7 ? 0.3 : 0; }, pine: () => 0.15 },
    rocks: { kinds: ['chalk'], grid: 14, density: (x, z) => { const s = at(x, z); return s && s.k === 'city' && paveD(x, z) > 6 ? 0.22 : 0; } }, ores: [{ k: 'crystal', name: 'crystal', tier: 8, from: 8, w: 1 }], bushes: 0.12, flowers: 0.45, herbs: 0.05, foes: [], safe: () => true,
  };
  const spots = { landing: { x: land.x, z: land.z + 5, y: land.y, yaw: Math.PI }, arrive: { x: land.x, z: land.z - 6, yaw: Math.PI }, temples: T,
    teachers: { zvezdana: [T.space.x, T.space.z - 2.5, 0], veko: [T.time.x, T.time.z - 4, 0], mara: [T.shadow.x - 3, T.shadow.z, Math.PI / 2] } };
  return { kind: 'city', tier: Z.tier, H, C: skyColor(PAVE, 0.12), layout, nature, isl: I, main: [main, land], side: null, bridges: BR, spots, at };
}
export function skyZone(id, save) {
  const Z = zoneOf(id); if (!Z || !Z.sky) return null;
  const trip = save && save.adv && save.adv.gods && save.adv.gods.trip;
  const seed = Z.kind !== 'path' ? 1 : trip && trip.tier === Z.tier && Number.isFinite(trip.seed) ? trip.seed : ((save && save.day) || 1) * 31 + Z.tier;
  const key = id + ':' + seed; if (SKYC.has(key)) return SKYC.get(key);
  const S = Z.kind === 'path' ? skyPath(Z, seed) : skyCity(Z); S.id = id; S.seed = seed; SKYC.set(key, S); return S;
}
