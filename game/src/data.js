// NUSA — Barisan Lentera: static game data.
// Terrain table, unit classes with abilities, and the three campaign maps.
// Everything the rules need is declared here so balance lives in one place.
'use strict';
const NUSA = window.NUSA = {};

// Terrain: moveCost = movement points to enter (99 = impassable),
// cover = hit-chance penalty for attackers shooting into the tile,
// defense = flat damage soaked, rangeBonus extends ranged attacks.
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

// Unit classes. range is [min, max] in Manhattan tiles. Ability is the
// class signature move, paid with mana (mp) and usable once per turn.
NUSA.CLASSES = {
  knight: {
    title: 'Lantern Knight', glyph: '♞', hp: 34, atk: 11, def: 5, spd: 5,
    move: 4, range: [1, 1], mp: 6, hit: 90,
    ability: { name: 'Shield Wall', cost: 3, kind: 'guard',
      text: 'Shield Wall: +4 defense and allies beside you take half damage until your next turn.' },
    blurb: 'Front-line anchor in brass and teak.',
  },
  spear: {
    title: 'Spear Warden', glyph: '♟', hp: 28, atk: 10, def: 4, spd: 6,
    move: 5, range: [1, 1], mp: 6, hit: 92,
    ability: { name: 'Brace', cost: 2, kind: 'brace',
      text: 'Brace: your counter-attack strikes first and hits for +5 this round.' },
    blurb: 'Counters anything foolish enough to charge.',
  },
  archer: {
    title: 'Dawn Archer', glyph: '♜', hp: 22, atk: 10, def: 2, spd: 7,
    move: 5, range: [2, 3], mp: 6, hit: 88,
    ability: { name: 'Volley', cost: 4, kind: 'volley',
      text: 'Volley: rain arrows on a 3×3 area at range 2–4 for 7 damage, ignoring cover.' },
    blurb: 'Longbow of the eastern terraces.',
  },
  mage: {
    title: 'Ember Sage', glyph: '♝', hp: 20, atk: 13, def: 1, spd: 6,
    move: 4, range: [1, 2], mp: 10, hit: 85,
    ability: { name: 'Fireball', cost: 5, kind: 'fireball',
      text: 'Fireball: 11 fire damage in a plus-shaped blast at range 1–3. Friendly fire is real.' },
    blurb: 'Carries the first lantern ever lit.',
  },
  healer: {
    title: 'Tide Healer', glyph: '♗', hp: 22, atk: 6, def: 2, spd: 7,
    move: 5, range: [1, 1], mp: 10, hit: 90,
    ability: { name: 'Mend', cost: 4, kind: 'mend',
      text: 'Mend: restore 14 HP to an ally within 3 tiles.' },
    blurb: 'Sings wounds closed like tide pools.',
  },
  scout: {
    title: 'Kuda Scout', glyph: '♘', hp: 26, atk: 9, def: 3, spd: 9,
    move: 7, range: [1, 1], mp: 6, hit: 94,
    ability: { name: 'Dash', cost: 3, kind: 'dash',
      text: 'Dash: move again up to 4 tiles after acting. Hit and vanish.' },
    blurb: 'Fastest hooves in the archipelago.',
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
  warlord: {
    title: 'Umbra Warlord', glyph: '♚', hp: 52, atk: 15, def: 6, spd: 7,
    move: 5, range: [1, 1], mp: 8, hit: 90, boss: true,
    ability: { name: 'Umbral Wave', cost: 5, kind: 'wave', text: 'Umbral Wave: hits every adjacent foe.' },
    blurb: 'He collects extinguished lanterns.',
  },
};

// The Lantern Guard roster, carried through the campaign.
NUSA.ROSTER = [
  { cls: 'knight', name: 'Bima' },
  { cls: 'spear', name: 'Sari' },
  { cls: 'archer', name: 'Laras' },
  { cls: 'mage', name: 'Agni' },
  { cls: 'healer', name: 'Tirta' },
  { cls: 'scout', name: 'Kala' },
];

// Three chapters. Rows are terrain glyphs; allies/foes list [class, x, y]
// (allies use roster order). Each map ends: rout the Shadow Host.
NUSA.CHAPTERS = [
  {
    name: 'Sawah at Dusk',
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
    allies: [[1, 2], [2, 4], [1, 5], [2, 6], [0, 3], [3, 4]],
    foes: [
      ['stalker', 9, 1], ['crossbow', 10, 3], ['brute', 8, 4],
      ['stalker', 9, 6], ['hexer', 11, 4], ['crossbow', 10, 7], ['brute', 11, 2],
    ],
  },
  {
    name: 'The Teak Ambush',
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
    allies: [[4, 8], [5, 7], [3, 8], [6, 7], [4, 6], [5, 8]],
    foes: [
      ['stalker', 2, 2], ['stalker', 8, 1], ['hexer', 6, 3],
      ['crossbow', 9, 4], ['brute', 5, 2], ['stalker', 3, 5],
      ['hexer', 8, 6], ['brute', 6, 0],
    ],
  },
  {
    name: 'Fortress of the Last Light',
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
    allies: [[4, 8], [5, 7], [3, 8], [6, 8], [4, 6], [7, 7]],
    foes: [
      ['warlord', 5, 1], ['brute', 4, 2], ['brute', 7, 2],
      ['hexer', 3, 1], ['hexer', 8, 1], ['crossbow', 2, 3],
      ['crossbow', 9, 3], ['stalker', 5, 4],
    ],
  },
];
