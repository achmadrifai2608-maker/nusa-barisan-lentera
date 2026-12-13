// NUSA — Barisan Lentera: static game data.
// 8 hero classes with 2 abilities each (16 abilities), 7 enemy kinds plus
// the boss Umbra, 6 campaign missions (rout / defend / seize / escape),
// and seeded map generation for Skirmish, Daily and Endless modes.
// Terrain: moveCost = movement points to enter (99 = impassable),
// cover = hit-chance penalty for attackers shooting into the tile,
// defense = flat damage soaked, rangeBonus extends ranged attacks.
'use strict';
const NUSA = window.NUSA = {};

NUSA.TERRAIN = {
  '.': { name: 'Ricefield', moveCost: 1, cover: 0,  defense: 0, rangeBonus: 0 },
  'f': { name: 'Teak Forest', moveCost: 2, cover: 25, defense: 1, rangeBonus: 0 },
  'h': { name: 'Hill', moveCost: 2, cover: 10, defense: 1, rangeBonus: 1 },
  'v': { name: 'Village', moveCost: 1, cover: 15, defense: 2, rangeBonus: 0, heal: 5 },
  't': { name: 'Stone Fort', moveCost: 1, cover: 20, defense: 3, rangeBonus: 0 },
  '~': { name: 'River', moveCost: 99, cover: 0, defense: 0, rangeBonus: 0 },
  'b': { name: 'Bridge', moveCost: 1, cover: 0, defense: 0, rangeBonus: 0 },
  'r': { name: 'Road', moveCost: 1, cover: 0, defense: 0, rangeBonus: 0 },
  'm': { name: 'Mountain', moveCost: 3, cover: 20, defense: 2, rangeBonus: 1 },
};

// Hero classes carry abilities[2]; enemy kinds carry one signature ability
// the AI weaves into its strikes. range is [min, max] Manhattan tiles.
NUSA.CLASSES = {
  knight: {
    title: 'Lantern Knight', glyph: '♞', hp: 34, atk: 11, def: 5, spd: 5,
    move: 4, range: [1, 1], mp: 8, hit: 90, hero: true,
    abilities: [
      { name: 'Shield Wall', cost: 3, kind: 'guard',
        text: 'Shield Wall: +4 defense and allies beside you take half damage until your next turn.' },
      { name: 'Lantern Charge', cost: 4, kind: 'charge',
        text: 'Lantern Charge: charge a foe within 3 tiles, ending beside it and striking for +3 damage.' },
    ],
    blurb: 'Front-line anchor in brass and teak.',
  },
  spear: {
    title: 'Spear Warden', glyph: '♟', hp: 28, atk: 10, def: 4, spd: 6,
    move: 5, range: [1, 1], mp: 8, hit: 92, hero: true,
    abilities: [
      { name: 'Brace', cost: 2, kind: 'brace',
        text: 'Brace: your counter-attack strikes first and hits for +5 this round.' },
      { name: 'Sweep', cost: 4, kind: 'sweep',
        text: 'Sweep: whirl the spear — every adjacent foe takes 7 damage, no counter.' },
    ],
    blurb: 'Counters anything foolish enough to charge.',
  },
  archer: {
    title: 'Dawn Archer', glyph: '♜', hp: 22, atk: 10, def: 2, spd: 7,
    move: 5, range: [2, 3], mp: 8, hit: 88, hero: true,
    abilities: [
      { name: 'Volley', cost: 4, kind: 'volley',
        text: 'Volley: rain arrows on a 3×3 area at range 2–4 for 7 damage, ignoring cover.' },
      { name: 'Piercing Shot', cost: 3, kind: 'piercing',
        text: 'Piercing Shot: one foe at range 2–4, ignores cover and half its defense, no counter.' },
    ],
    blurb: 'Longbow of the eastern terraces.',
  },
  mage: {
    title: 'Ember Sage', glyph: '♝', hp: 20, atk: 13, def: 1, spd: 6,
    move: 4, range: [1, 2], mp: 12, hit: 85, hero: true,
    abilities: [
      { name: 'Fireball', cost: 5, kind: 'fireball',
        text: 'Fireball: 11 fire damage in a plus-shaped blast at range 1–3. Friendly fire is real.' },
      { name: 'Frost Nova', cost: 4, kind: 'frost',
        text: 'Frost Nova: 6 damage in a plus blast at range 1–3; foes caught are slowed (half move) next turn.' },
    ],
    blurb: 'Carries the first lantern ever lit.',
  },
  healer: {
    title: 'Tide Healer', glyph: '♗', hp: 22, atk: 6, def: 2, spd: 7,
    move: 5, range: [1, 1], mp: 12, hit: 90, hero: true,
    abilities: [
      { name: 'Mend', cost: 4, kind: 'mend',
        text: 'Mend: restore 14 HP to an ally within 3 tiles.' },
      { name: 'Radiance', cost: 5, kind: 'radiance',
        text: 'Radiance: every ally within 2 tiles heals 8 HP and shakes off slow and fear.' },
    ],
    blurb: 'Sings wounds closed like tide pools.',
  },
  scout: {
    title: 'Kuda Scout', glyph: '♘', hp: 26, atk: 9, def: 3, spd: 9,
    move: 7, range: [1, 1], mp: 8, hit: 94, hero: true,
    abilities: [
      { name: 'Dash', cost: 3, kind: 'dash',
        text: 'Dash: move again up to 4 tiles after acting. Hit and vanish.' },
      { name: 'Trample', cost: 4, kind: 'trample',
        text: 'Trample: gallop up to 4 tiles; foes beside the landing tile take 6 damage.' },
    ],
    blurb: 'Fastest hooves in the archipelago.',
  },
  dancer: {
    title: 'Wayang Blade', glyph: '♛', hp: 24, atk: 12, def: 2, spd: 10,
    move: 6, range: [1, 1], mp: 8, hit: 93, hero: true,
    abilities: [
      { name: 'Shadow Step', cost: 3, kind: 'shadowstep',
        text: 'Shadow Step: slip through shadow to any open tile within 4 — past rivers, past spears.' },
      { name: 'Blade Dance', cost: 5, kind: 'bladedance',
        text: 'Blade Dance: twin keris whirl — every adjacent foe takes 9 damage, no counter.' },
    ],
    blurb: 'A shadow-puppet come alive, blades for strings.',
  },
  guardian: {
    title: 'Barong Guardian', glyph: '♚', hp: 38, atk: 10, def: 6, spd: 4,
    move: 4, range: [1, 1], mp: 8, hit: 87, hero: true,
    abilities: [
      { name: 'Barong Roar', cost: 4, kind: 'roar',
        text: 'Barong Roar: adjacent foes take 4 damage and are frightened (−3 attack) next turn.' },
      { name: 'Earth Aegis', cost: 4, kind: 'aegis',
        text: 'Earth Aegis: you and adjacent allies gain +4 defense, half damage, and heal 4 HP.' },
    ],
    blurb: 'The lion-dance spirit that guards every gate.',
  },
  brute: {
    title: 'Shadow Brute', glyph: '♞', hp: 36, atk: 12, def: 4, spd: 4,
    move: 4, range: [1, 1], mp: 4, hit: 84,
    ability: { name: 'Slam', cost: 3, kind: 'slam', text: 'Slam: heavy blow, +5 damage.' },
    blurb: 'A wall of ash and muscle.',
  },
  stalker: {
    title: 'Ash Stalker', glyph: '♟', hp: 24, atk: 11, def: 2, spd: 8,
    move: 6, range: [1, 1], mp: 4, hit: 92,
    ability: { name: 'Ambush', cost: 3, kind: 'ambush', text: 'Ambush: +4 damage from forest.' },
    blurb: 'You hear it only once.',
  },
  hexer: {
    title: 'Gloom Hexer', glyph: '♝', hp: 20, atk: 12, def: 1, spd: 6,
    move: 4, range: [1, 2], mp: 8, hit: 86,
    ability: { name: 'Hexbolt', cost: 4, kind: 'hexbolt', text: 'Hexbolt: ignores half of defense.' },
    blurb: 'Whispers the light out of lanterns.',
  },
  crossbow: {
    title: 'Dusk Crossbow', glyph: '♜', hp: 22, atk: 10, def: 2, spd: 6,
    move: 5, range: [2, 3], mp: 4, hit: 88,
    ability: { name: 'Pierce', cost: 3, kind: 'pierce', text: 'Pierce: ignores cover.' },
    blurb: 'Patient. Silent. One bolt.',
  },
  wraith: {
    title: 'Mist Wraith', glyph: '♗', hp: 21, atk: 11, def: 1, spd: 9,
    move: 6, range: [1, 2], mp: 6, hit: 90,
    ability: { name: 'Drain', cost: 3, kind: 'drain', text: 'Drain: heals itself for half the damage it deals.' },
    blurb: 'River mist that learned to hunger.',
  },
  bomber: {
    title: 'Ember Bomber', glyph: '♘', hp: 18, atk: 9, def: 1, spd: 7,
    move: 5, range: [1, 2], mp: 4, hit: 86,
    ability: { name: 'Cinder Lob', cost: 3, kind: 'cinder', text: 'Cinder Lob: splash — foes beside the target take 4.' },
    blurb: 'Carries a pot of stolen ember. Carefully.',
  },
  cultist: {
    title: 'Lantern Thief', glyph: '♛', hp: 23, atk: 9, def: 2, spd: 6,
    move: 5, range: [1, 2], mp: 8, hit: 88,
    ability: { name: 'Snuff', cost: 3, kind: 'snuff', text: 'Snuff: +4 damage against the great lantern and healers.' },
    blurb: 'Steals light to sell back to the dark.',
  },
  warlord: {
    title: 'Umbra Warlord', glyph: '♚', hp: 56, atk: 15, def: 6, spd: 7,
    move: 5, range: [1, 1], mp: 8, hit: 90, boss: true,
    ability: { name: 'Umbral Wave', cost: 5, kind: 'wave', text: 'Umbral Wave: hits every adjacent foe.' },
    blurb: 'He collects extinguished lanterns.',
  },
  lantern: {
    title: 'Great Lantern', glyph: '🏮', hp: 40, atk: 0, def: 2, spd: 0,
    move: 0, range: [1, 1], mp: 0, hit: 0,
    ability: { name: 'Burn', cost: 0, kind: 'burn', text: 'Burn: keep it lit.' },
    blurb: 'If this light dies, the terraces go dark.',
  },
};
for (const cls of Object.values(NUSA.CLASSES))
  if (cls.abilities && !cls.ability) cls.ability = cls.abilities[0];

NUSA.HERO_CLASSES = Object.keys(NUSA.CLASSES).filter(k => NUSA.CLASSES[k].hero);
NUSA.ENEMY_KINDS = ['brute', 'stalker', 'hexer', 'crossbow', 'wraith', 'bomber', 'cultist'];

// The Lantern Guard: eight heroes carried through the campaign, gaining
// XP and levels between missions.
NUSA.ROSTER = [
  { cls: 'knight', name: 'Bima' },
  { cls: 'spear', name: 'Sari' },
  { cls: 'archer', name: 'Laras' },
  { cls: 'mage', name: 'Agni' },
  { cls: 'healer', name: 'Tirta' },
  { cls: 'scout', name: 'Kala' },
  { cls: 'dancer', name: 'Rara' },
  { cls: 'guardian', name: 'Barong' },
];

// Six campaign missions. allies are [x, y] in roster order; foes are
// [class, x, y]. objective: rout | defend | seize | escape.
NUSA.CHAPTERS = [
  {
    name: 'Sawah at Dusk', weather: 'dusk', objective: 'rout', par: 6,
    intro: 'Shadow raiders cross the rice terraces to snuff the village lanterns. ' +
      'Hold the bridge, use the teak forest for cover, and rout the raiders before dark.',
    rows: [
      '....ff....h.',
      '.vv..ff...h.',
      '.vv...~~....',
      '...f..~~.f..',
      '..f...bb....',
      '....r.~~..f.',
      '.h..r.~~....',
      '.h....~~.vv.',
      '....ff...vv.',
    ],
    allies: [[2, 4], [3, 5], [1, 6], [2, 7], [1, 3], [3, 3], [2, 5], [1, 4]],
    foes: [
      ['stalker', 9, 1], ['crossbow', 10, 3], ['brute', 8, 4],
      ['stalker', 9, 6], ['hexer', 11, 4], ['crossbow', 10, 7],
      ['brute', 11, 2], ['wraith', 8, 6], ['bomber', 11, 5],
    ],
  },
  {
    name: 'The Teak Ambush', weather: 'fog', objective: 'rout', par: 7,
    intro: 'The road to the capital runs through old teak forest — perfect ambush ground. ' +
      'Stalkers strike from cover; answer with volleys and fire, and keep Tirta close.',
    rows: [
      'ff..f....ff.',
      'f...rr...f..',
      '..f.rr.f....',
      '....rr..t...',
      '.f..rr......',
      '....rr.f..h.',
      '..f.rr...hh.',
      '.vv.rr.f....',
      '.vv...f...ff',
    ],
    allies: [[4, 8], [5, 7], [3, 8], [6, 7], [4, 6], [5, 8], [6, 8], [3, 7]],
    foes: [
      ['stalker', 2, 2], ['stalker', 8, 1], ['hexer', 6, 3],
      ['crossbow', 9, 4], ['brute', 5, 2], ['stalker', 3, 5],
      ['hexer', 8, 6], ['brute', 6, 0], ['wraith', 1, 4], ['cultist', 10, 2],
    ],
  },
  {
    name: 'Lantern of the Terraces', weather: 'rain', objective: 'defend', par: 6,
    defendRounds: 6, lantern: [5, 4],
    intro: 'Rain hisses on the great lantern and the Shadow Host comes to snuff it. ' +
      'Keep the lantern lit for 6 rounds — reinforcements will test every side.',
    rows: [
      'ff....~~..f.',
      'f..v..~~....',
      '...f..bb..h.',
      '.h...vv...f.',
      '..f.vvvv....',
      '....vvvv..f.',
      '.f...vv..~~.',
      '....f...~~..',
      '..h....~~.v.',
    ],
    allies: [[4, 4], [6, 4], [5, 3], [6, 3], [4, 5], [7, 4], [3, 4], [5, 5]],
    foes: [
      ['stalker', 0, 0], ['bomber', 11, 0], ['brute', 11, 4],
      ['crossbow', 10, 8], ['hexer', 0, 8], ['cultist', 11, 2],
      ['wraith', 0, 5], ['stalker', 9, 8], ['brute', 1, 0],
    ],
    reinforcements: [
      { round: 3, foes: [['stalker', 11, 6], ['cultist', 0, 2], ['bomber', 5, 0], ['wraith', 11, 8]] },
      { round: 5, foes: [['brute', 11, 1], ['hexer', 0, 6], ['stalker', 5, 8]] },
    ],
  },
  {
    name: 'Gate of the Stone Fort', weather: 'fog', objective: 'seize', par: 7,
    seize: [6, 1],
    intro: 'The fort gate flies Umbra\u2019s banner. Fight up the road through the fog ' +
      'and seize the gate tile — one guard standing there ends the siege.',
    rows: [
      '....tttt....',
      '..f.t..t.f..',
      '....t..t....',
      '.h...tt...h.',
      '..f..rr..f..',
      '.v...rr...v.',
      '..f..rr..f..',
      '.h...rr...h.',
      '....f..f....',
    ],
    allies: [[4, 8], [5, 7], [3, 8], [6, 8], [4, 7], [7, 7], [5, 8], [6, 7]],
    foes: [
      ['brute', 5, 2], ['brute', 7, 2], ['crossbow', 4, 0],
      ['crossbow', 7, 0], ['hexer', 4, 3], ['stalker', 2, 4],
      ['stalker', 9, 4], ['cultist', 6, 3], ['wraith', 9, 6], ['bomber', 2, 6],
    ],
  },
  {
    name: 'Escape Across the Strait', weather: 'rain', objective: 'escape', par: 8,
    escapeNeed: 4, exits: [[11, 2], [11, 3], [11, 4], [11, 5], [11, 6]],
    intro: 'The host has cut the road home. Boats wait on the far shore — ' +
      'get at least 4 guards to the glowing exit tiles before the pursuit closes in.',
    rows: [
      'ff....~~....',
      'f..h..~~.f..',
      '...f..~~....',
      '.v....~~..v.',
      '..f...bb....',
      '....f.~~.f..',
      '.h....~~....',
      '..v...~~..v.',
      '....ff~~....',
    ],
    allies: [[2, 4], [3, 4], [1, 2], [2, 3], [1, 5], [3, 6], [2, 7], [1, 7]],
    foes: [
      ['stalker', 0, 0], ['wraith', 5, 1], ['crossbow', 9, 1],
      ['brute', 9, 4], ['hexer', 10, 6], ['stalker', 4, 8],
      ['bomber', 10, 2], ['cultist', 9, 7], ['stalker', 0, 8], ['crossbow', 11, 0],
    ],
    reinforcements: [
      { round: 4, foes: [['stalker', 0, 4], ['wraith', 0, 6], ['bomber', 5, 8]] },
    ],
  },
  {
    name: 'Fortress of the Last Light', weather: 'night', objective: 'rout', par: 8,
    intro: 'Umbra himself holds the stone fort above the strait. Break his guard, ' +
      'seize the high ground, and relight the great lantern. This map ends the war.',
    rows: [
      '....tttt....',
      '..f.t..t.f..',
      '....t..t....',
      '.h...bb...h.',
      '.hh..~~..hh.',
      '....f~~f....',
      '..v..~~..v..',
      '..v..~~..v..',
      '....f....f..',
    ],
    allies: [[4, 8], [4, 7], [3, 8], [6, 8], [3, 7], [7, 7], [5, 8], [8, 7]],
    foes: [
      ['warlord', 5, 1], ['brute', 4, 2], ['brute', 7, 2],
      ['hexer', 3, 1], ['hexer', 8, 1], ['crossbow', 2, 3],
      ['crossbow', 9, 3], ['stalker', 4, 4], ['wraith', 4, 5],
      ['cultist', 7, 5], ['bomber', 9, 6],
    ],
  },
];

// Deterministic seeded RNG (mulberry32) for Skirmish / Daily / Endless.
NUSA.seededRng = function (seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

NUSA.dailySeed = function (date) {
  const d = date || new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};

// A seeded 12×9 battlefield: river with one bridge, scattered forest,
// hills, villages and a fort corner. Heroes deploy west, the host east.
NUSA.generateMap = function (seed, wave) {
  const rng = NUSA.seededRng(seed * 7919 + (wave || 1) * 104729);
  const W = 12, H = 9, grid = [];
  for (let y = 0; y < H; y++) grid.push(new Array(W).fill('.'));
  const bridgeY = 1 + Math.floor(rng() * (H - 2));
  for (let y = 0; y < H; y++) grid[y][6] = y === bridgeY ? 'b' : '~';
  const scatter = (ch, n, x0, x1) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + Math.floor(rng() * (x1 - x0 + 1));
      const y = Math.floor(rng() * H);
      if (grid[y][x] === '.') grid[y][x] = ch;
    }
  };
  scatter('f', 11, 0, 11); scatter('h', 4, 0, 11);
  scatter('v', 3, 0, 4); scatter('t', 3, 8, 11); scatter('m', 2, 8, 11);
  const allies = [[1, 1], [2, 2], [1, 3], [2, 4], [1, 5], [2, 6], [1, 7], [2, 7]];
  for (const [x, y] of allies) if (grid[y][x] === '~' || grid[y][x] === 'm') grid[y][x] = '.';
  const kinds = [...NUSA.ENEMY_KINDS];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const foeCount = Math.min(12, 7 + (wave || 1));
  const spots = [];
  for (let x = 9; x < W; x++) for (let y = 0; y < H; y++)
    if (grid[y][x] !== '~') spots.push([x, y]);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const foes = [];
  for (let i = 0; i < foeCount && i < spots.length; i++)
    foes.push([kinds[i % kinds.length], spots[i][0], spots[i][1]]);
  const weathers = ['dusk', 'night', 'rain', 'fog'];
  return {
    name: 'Seeded Battlefield #' + seed,
    weather: weathers[Math.floor(rng() * weathers.length)],
    objective: 'rout', par: 8,
    rows: grid.map(r => r.join('')), allies, foes,
  };
};
