// Shadow Host AI. Each foe scores every reachable tile: expected damage
// dealt, kill bonuses, focus on wounded lantern guards, cover it can hide
// in, and the counter-attack it would eat. It advances when nothing is in
// reach, holds chokepoints when hurt, and the Warlord waves when crowded.
'use strict';

NUSA.aiChooseAction = function (state, unit) {
  const reach = NUSA.reachableTiles(state, unit);
  const foes = state.units.filter(u => u.hp > 0 && !u.escaped && u.side !== unit.side);
  const cls = NUSA.CLASSES[unit.cls];
  let best = null;

  const scoreTile = (t) => {
    const terr = NUSA.terrainAt(state, t.x, t.y);
    let s = terr.cover * 0.06 + terr.defense * 1.6 + (terr.heal ? 3 : 0);
    // Prefer tiles that threaten many guards next turn.
    for (const f of foes) if (NUSA.dist(t, f) <= unit.move + cls.range[1]) s += 0.7;
    return s;
  };

  for (const t of reach.values()) {
    const ghost = { ...unit, x: t.x, y: t.y };
    for (const target of foes) {
      if (!NUSA.canHitFrom(state, ghost, t.x, t.y, target)) continue;
      const opts = {};
      if (cls.ability.kind === 'pierce') opts.ignoreCover = true;
      if (cls.ability.kind === 'hexbolt') opts.ignoreHalfDef = true;
      if (cls.ability.kind === 'slam') opts.atkBonus = 5;
      if (cls.ability.kind === 'ambush' &&
          NUSA.terrainAt(state, t.x, t.y).cover >= 20) opts.atkBonus = 4;
      if (cls.ability.kind === 'drain') opts.drain = true;
      if (cls.ability.kind === 'cinder') opts.splash = 4;
      if (cls.ability.kind === 'snuff' &&
          (target.cls === 'lantern' || target.cls === 'healer')) opts.atkBonus = 4;
      const fc = NUSA.forecast(state, ghost, target, opts);
      let score = fc.dmg * (fc.hit / 100) * 3 + scoreTile(t);
      if (fc.lethal) score += 40;                       // finish kills
      score += (1 - target.hp / target.maxHp) * 9;      // focus the wounded
      if (target.cls === 'healer' || target.cls === 'mage') score += 6;
      if (target.cls === 'lantern') score += 22;   // snuff the light
      if (opts.splash) score += foes.filter(f => f !== target &&
        Math.abs(f.x - target.x) + Math.abs(f.y - target.y) === 1).length * 5;
      if (opts.drain && unit.hp < unit.maxHp) score += 5;
      if (fc.counter) score -= fc.counter.dmg * (fc.counter.hit / 100) * 1.7;
      if (fc.counter && fc.counter.lethal) score -= 26; // do not suicide
      if (!best || score > best.score)
        best = { score, moveTo: t, target, opts, reach };
    }
    // Warlord: wave when two or more guards stand adjacent.
    if (cls.ability.kind === 'wave' && unit.mp >= cls.ability.cost) {
      const adjacent = foes.filter(f => NUSA.dist(t, f) === 1);
      if (adjacent.length >= 2) {
        const score = adjacent.length * 16 + scoreTile(t);
        if (!best || score > best.score)
          best = { score, moveTo: t, wave: adjacent, reach };
      }
    }
  }
  if (best) return best;

  // Nothing in reach: advance toward the nearest guard, but a badly hurt
  // foe falls back to cover or a village instead of feeding.
  const hurt = unit.hp <= unit.maxHp * 0.3;
  let bestMove = null;
  for (const t of reach.values()) {
    const nearest = Math.min(...foes.map(f => NUSA.dist(t, f)));
    let score = scoreTile(t) + (hurt ? nearest * 1.4 : -nearest * 2.2);
    if (hurt && NUSA.terrainAt(state, t.x, t.y).heal) score += 12;
    if (!bestMove || score > bestMove.score)
      bestMove = { score, moveTo: t, target: null, reach };
  }
  return bestMove;
};
