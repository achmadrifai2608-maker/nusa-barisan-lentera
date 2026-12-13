// Board rules: terrain lookup, movement reach (Dijkstra over terrain
// costs with zone-of-control), weapon ranges, and the battle forecast
// every attack is previewed with before it is committed.
'use strict';

NUSA.key = (x, y) => x + ',' + y;
NUSA.dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

NUSA.terrainAt = function (state, x, y) {
  const ch = state.rows[y][x];
  return NUSA.TERRAIN[ch] || NUSA.TERRAIN['.'];
};

NUSA.unitAt = function (state, x, y) {
  return state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
};

// Tiles a unit can end its move on, with the path cost of each.
// Enemy zone-of-control: entering a tile beside a foe ends movement there,
// which makes spear walls and chokepoints actually hold.
NUSA.reachableTiles = function (state, unit) {
  const W = state.width, H = state.height;
  const cost = new Map(), prev = new Map();
  const start = NUSA.key(unit.x, unit.y);
  cost.set(start, 0);
  const queue = [[0, unit.x, unit.y]];
  const inZoC = (x, y) => state.units.some(u =>
    u.hp > 0 && u.side !== unit.side && Math.abs(u.x - x) + Math.abs(u.y - y) === 1);
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(NUSA.key(x, y))) continue;
    if (!(x === unit.x && y === unit.y) && inZoC(x, y)) continue; // ZoC stops
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const step = NUSA.terrainAt(state, nx, ny).moveCost;
      if (step >= 99) continue;
      const occupant = NUSA.unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass foes
      const nc = c + step;
      if (nc > unit.move) continue;
      const k = NUSA.key(nx, ny);
      if (cost.has(k) && cost.get(k) <= nc) continue;
      cost.set(k, nc);
      prev.set(k, NUSA.key(x, y));
      queue.push([nc, nx, ny]);
    }
  }
  const out = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    if (NUSA.unitAt(state, x, y) && !(x === unit.x && y === unit.y)) continue;
    out.set(k, { x, y, cost: c });
  }
  out.prev = prev;
  return out;
};

// Rebuild the walked path to a reachable tile for move animation.
NUSA.pathTo = function (reach, unit, tx, ty) {
  const path = [];
  let k = NUSA.key(tx, ty);
  while (k && k !== NUSA.key(unit.x, unit.y)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = reach.prev.get(k);
  }
  return path;
};

// Effective weapon range from a tile: hills and mountains extend bows.
NUSA.rangeFrom = function (state, unit, x, y) {
  const cls = NUSA.CLASSES[unit.cls];
  const bonus = cls.range[1] > 1 ? NUSA.terrainAt(state, x, y).rangeBonus : 0;
  return [cls.range[0], cls.range[1] + bonus];
};

NUSA.canHitFrom = function (state, unit, fx, fy, target) {
  const [lo, hi] = NUSA.rangeFrom(state, unit, fx, fy);
  const d = Math.abs(fx - target.x) + Math.abs(fy - target.y);
  return d >= lo && d <= hi;
};

// Every tile a unit could strike after moving: the union of weapon
// ranges from all reachable tiles. Drawn as the red threat overlay.
NUSA.threatTiles = function (state, unit) {
  const reach = NUSA.reachableTiles(state, unit);
  const out = new Set();
  for (const t of reach.values()) {
    const [lo, hi] = NUSA.rangeFrom(state, unit, t.x, t.y);
    for (let dx = -hi; dx <= hi; dx++) {
      for (let dy = -hi; dy <= hi; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < lo || d > hi) continue;
        const x = t.x + dx, y = t.y + dy;
        if (x < 0 || y < 0 || x >= state.width || y >= state.height) continue;
        out.add(NUSA.key(x, y));
      }
    }
  }
  return out;
};

// The forecast: expected damage and hit chance for attacker -> defender,
// plus the defender's counter if it survives and can reach back.
// Cover, terrain defense, guard auras and brace all show up here, so the
// player always knows why a shot might miss before committing.
NUSA.forecast = function (state, attacker, defender, opts) {
  opts = opts || {};
  const aCls = NUSA.CLASSES[attacker.cls];
  const dTerrain = NUSA.terrainAt(state, defender.x, defender.y);
  let atk = attacker.atk + (opts.atkBonus || 0) - (attacker.frightened ? 3 : 0);
  let def = defender.def + dTerrain.defense + (defender.guarding ? 4 : 0);
  if (opts.ignoreHalfDef) def = Math.ceil(def / 2);
  let dmg = Math.max(1, atk - def);
  if (defender.shieldedBy) dmg = Math.max(1, Math.ceil(dmg / 2));
  let hit = aCls.hit - (opts.ignoreCover ? 0 : dTerrain.cover);
  if (opts.hitBonus) hit += opts.hitBonus;
  hit = Math.max(5, Math.min(100, hit));
  const result = { dmg, hit, lethal: dmg >= defender.hp, counter: null };
  const canCounter = !opts.noCounter && defender.hp > dmg && defender.cls !== 'lantern' &&
    NUSA.canHitFrom(state, defender, defender.x, defender.y, attacker);
  if (canCounter) {
    const aTerrain = NUSA.terrainAt(state, attacker.x, attacker.y);
    let cAtk = defender.atk + (defender.braced ? 5 : 0) - (defender.frightened ? 3 : 0);
    let cDef = attacker.def + aTerrain.defense + (attacker.guarding ? 4 : 0);
    let cDmg = Math.max(1, cAtk - cDef);
    if (attacker.shieldedBy) cDmg = Math.max(1, Math.ceil(cDmg / 2));
    const cHit = Math.max(5, Math.min(100,
      NUSA.CLASSES[defender.cls].hit - aTerrain.cover));
    result.counter = { dmg: cDmg, hit: cHit, lethal: cDmg >= attacker.hp,
      first: !!defender.braced };
  }
  return result;
};

// Roll one strike. Returns {hit, dmg} and applies nothing.
NUSA.rollStrike = function (state, dmg, hitChance) {
  const roll = Math.floor(state.rng() * 100);
  return roll < hitChance ? { hit: true, dmg, roll } : { hit: false, dmg: 0, roll };
};
