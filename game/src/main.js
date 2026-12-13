// Game flow: campaign state, selection and orders, animated movement,
// strike resolution with counters, class abilities, the enemy phase,
// keyboard + mouse input, and screenshot staging (?shot=start|play|end).
'use strict';

NUSA.Game = {
  state: null,
  canvas: null,
  ctx: null,

  boot() {
    this.canvas = document.getElementById('board');
    this.ctx = this.canvas.getContext('2d');
    const params = new URLSearchParams(location.search);
    const seed = parseInt(params.get('seed') || '7', 10);
    let s = seed * 2654435761 >>> 0;
    this.rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.newCampaignState(0);
    this.bindInput();
    document.getElementById('endTurnBtn').addEventListener('click', () => this.endPlayerTurn());
    document.getElementById('restartBtn').addEventListener('click', () =>
      this.startChapter(this.state.chapter));
    document.getElementById('soundBtn').addEventListener('click', (e) => {
      NUSA.Audio.enabled = !NUSA.Audio.enabled;
      e.target.textContent = NUSA.Audio.enabled ? '🔊' : '🔇';
    });
    const shot = params.get('shot');
    if (shot === 'start') this.stageStartShot();
    else if (shot === 'play') this.stagePlayShot();
    else if (shot === 'ability') this.stageAbilityShot();
    else if (shot === 'end') this.stageEndShot();
    else NUSA.UI.titleScreen(this.state);
    NUSA.UI.refresh(this.state);
    const loop = (t) => {
      this.state.time = t;
      this.state.effects = this.state.effects.filter(e => t - e.born < e.life);
      this.state.floaters = this.state.floaters.filter(f => t - f.born < 1150);
      NUSA.drawBoard(this.ctx, this.state);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  newCampaignState(chapter) {
    const ch = NUSA.CHAPTERS[chapter];
    let id = 0;
    const mk = (cls, name, side, x, y) => {
      const c = NUSA.CLASSES[cls];
      return { id: id++, cls, name, side, x, y, px: x, py: y,
        hp: c.hp, maxHp: c.hp, mp: c.mp, maxMp: c.mp,
        atk: c.atk, def: c.def, spd: c.spd, move: c.move,
        acted: false, guarding: false, braced: false, shieldedBy: null,
        flashUntil: 0 };
    };
    const units = [];
    ch.allies.forEach(([x, y], i) =>
      units.push(mk(NUSA.ROSTER[i].cls, NUSA.ROSTER[i].name, 'ally', x, y)));
    const foeNames = ['Ash-1', 'Ash-2', 'Ash-3', 'Ash-4', 'Ash-5', 'Ash-6', 'Ash-7', 'Ash-8'];
    ch.foes.forEach(([cls, x, y], i) =>
      units.push(mk(cls, cls === 'warlord' ? 'Umbra' : foeNames[i], 'foe', x, y)));
    this.state = {
      chapter, rows: ch.rows, width: ch.rows[0].length, height: ch.rows.length,
      units, round: 1, totalRounds: (this.state ? this.state.totalRounds : 0),
      phase: 'player', selected: null, reach: null, threat: null,
      aimTiles: null, aimKind: null, hover: null, hoverUnit: null, cursor: null,
      pathPreview: null, pendingOpts: null, undoPoint: null,
      showDanger: false, dangerTiles: null,
      effects: [], floaters: [], time: 0, busy: false, rng: this.rng,
      movedThisTurn: new Set(),
    };
  },

  startChapter(chapter) {
    const keepRounds = chapter === 0 ? 0 : this.state.totalRounds;
    this.newCampaignState(chapter);
    this.state.totalRounds = keepRounds;
    document.getElementById('log').innerHTML = '';
    NUSA.UI.log('Chapter ' + (chapter + 1) + ': <b>' + NUSA.CHAPTERS[chapter].name + '</b>');
    NUSA.UI.chapterScreen(this.state);
    NUSA.UI.refresh(this.state);
  },

  beginBattle() {
    NUSA.UI.overlay(null);
    NUSA.Audio.fanfare();
    NUSA.UI.log('The Lantern Guard advances. Rout the Shadow Host!');
    this.selectNextUnit();
    NUSA.UI.refresh(this.state);
  },

  // --- selection & orders -------------------------------------------------
  select(unit) {
    const st = this.state;
    st.selected = unit;
    st.aimTiles = null; st.aimKind = null; st.pendingOpts = null;
    st.pathPreview = null;
    if (unit && unit.side === 'ally' && !unit.acted && st.phase === 'player') {
      st.reach = st.movedThisTurn.has(unit.id)
        ? new Map([[NUSA.key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0 }]])
        : NUSA.reachableTiles(st, unit);
      st.threat = NUSA.threatTiles(st, unit);
      if (st.movedThisTurn.has(unit.id)) st.threat = null;
    } else { st.reach = null; st.threat = null; }
    if (st.showDanger) this.computeDanger();
    NUSA.UI.refresh(st);
  },

  // Union of every living foe's strike zone — the purple danger overlay.
  computeDanger() {
    const st = this.state;
    const out = new Set();
    for (const foe of st.units)
      if (foe.hp > 0 && foe.side === 'foe')
        for (const k of NUSA.threatTiles(st, foe)) out.add(k);
    st.dangerTiles = out;
  },

  selectNextUnit() {
    const next = this.state.units
      .filter(u => u.hp > 0 && u.side === 'ally' && !u.acted)
      .sort((a, b) => b.spd - a.spd)[0];
    this.select(next || null);
    return next;
  },

  order(act) {
    const st = this.state, u = st.selected;
    if (act === 'danger') {
      st.showDanger = !st.showDanger;
      if (st.showDanger) this.computeDanger();
      NUSA.UI.refresh(st);
      NUSA.UI.forecast(st.showDanger
        ? '<b>Danger zone on</b> — purple hatch is every tile the Shadow Host can strike next turn. Park guards outside it, or in forest cover inside it.'
        : 'Danger zone off. Press <b>D</b> to see where the Shadow Host can strike.');
      return;
    }
    if (!u || st.busy || st.phase !== 'player') return;
    if (act === 'wait') { this.finishUnit(u, u.name + ' holds position.'); return; }
    if (act === 'undo' && st.undoPoint) {
      u.x = st.undoPoint.x; u.y = st.undoPoint.y; u.px = u.x; u.py = u.y;
      st.movedThisTurn.delete(u.id);
      st.undoPoint = null;
      this.select(u);
      return;
    }
    if (act === 'attack') {
      st.aimKind = 'attack';
      st.aimTiles = this.targetTiles(u, 'attack');
      NUSA.UI.forecast(st.aimTiles.size
        ? 'Choose a target in the <b>orange</b> tiles. Hover previews the forecast.'
        : 'No foe in weapon range from here — move closer first (blue tiles), or Wait.');
      return;
    }
    if (act === 'ability') this.beginAbility(u);
  },

  targetTiles(unit, kind) {
    const st = this.state, out = new Set();
    const cls = NUSA.CLASSES[unit.cls];
    const add = (x, y) => {
      if (x >= 0 && y >= 0 && x < st.width && y < st.height) out.add(NUSA.key(x, y));
    };
    if (kind === 'attack') {
      for (const foe of st.units)
        if (foe.hp > 0 && foe.side !== unit.side &&
            NUSA.canHitFrom(st, unit, unit.x, unit.y, foe)) add(foe.x, foe.y);
    } else if (kind === 'volley' || kind === 'fireball') {
      const [lo, hi] = kind === 'volley' ? [2, 4] : [1, 3];
      for (let x = 0; x < st.width; x++) for (let y = 0; y < st.height; y++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= lo && d <= hi) add(x, y);
      }
    } else if (kind === 'mend') {
      for (const ally of st.units)
        if (ally.hp > 0 && ally.side === 'ally' && ally.hp < ally.maxHp &&
            NUSA.dist(unit, ally) <= 3) add(ally.x, ally.y);
    } else if (kind === 'dash') {
      const ghost = { ...unit, move: 4 };
      for (const t of NUSA.reachableTiles(st, ghost).values()) add(t.x, t.y);
    }
    return out;
  },

  beginAbility(u) {
    const st = this.state;
    const ab = NUSA.CLASSES[u.cls].ability;
    if (u.mp < ab.cost) return;
    if (ab.kind === 'guard' || ab.kind === 'brace') {
      u.mp -= ab.cost;
      if (ab.kind === 'guard') {
        u.guarding = true;
        for (const ally of st.units)
          if (ally.hp > 0 && ally.side === 'ally' && ally !== u && NUSA.dist(u, ally) === 1)
            ally.shieldedBy = u.id;
        NUSA.UI.log('🛡 <b>' + u.name + '</b> raises Shield Wall — adjacent allies take half damage.');
        this.burst(u, '#8fe3ff', 'ring');
      } else {
        u.braced = true;
        NUSA.UI.log('⚔ <b>' + u.name + '</b> braces — her counter strikes first for +5.');
        this.burst(u, '#ffd98a', 'ring');
      }
      NUSA.Audio.select();
      this.finishUnit(u);
      return;
    }
    st.aimKind = ab.kind;
    st.aimTiles = this.targetTiles(u, ab.kind);
    NUSA.UI.forecast('<b>' + ab.text + '</b>' +
      '<br>Click an orange tile to unleash it, Esc to cancel.');
  },

  burst(unit, color, kind) {
    this.state.effects.push({ kind: kind || 'burst', x: unit.x, y: unit.y,
      color, born: this.state.time, life: 620, seed: unit.id * 1.3 });
  },

  floater(x, y, text, color, big) {
    this.state.floaters.push({ x, y, text, color, big: !!big, born: this.state.time });
  },

  finishUnit(u, msg) {
    const st = this.state;
    u.acted = true;
    st.undoPoint = null;
    st.aimTiles = null; st.aimKind = null;
    if (msg) NUSA.UI.log(msg);
    if (this.checkBattleEnd()) return;
    const next = this.selectNextUnit();
    if (!next) {
      NUSA.UI.forecast('Every guard has acted. <b>End Turn</b> (Space) to face the Shadow Host.');
      NUSA.UI.refresh(st);
    }
  },

  // --- movement & strikes ---------------------------------------------------
  async animateMove(unit, path) {
    const st = this.state;
    NUSA.Audio.move();
    for (const step of path) {
      const fromX = unit.px, fromY = unit.py;
      const t0 = performance.now();
      await new Promise(resolve => {
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / 130);
          unit.px = fromX + (step.x - fromX) * k;
          unit.py = fromY + (step.y - fromY) * k - Math.sin(k * Math.PI) * 0.12;
          if (k < 1) requestAnimationFrame(tick); else resolve();
        };
        requestAnimationFrame(tick);
      });
      unit.x = step.x; unit.y = step.y; unit.px = step.x; unit.py = step.y;
    }
    st.effects.push({ kind: 'ring', x: unit.x, y: unit.y, color: '#ffe9a8',
      born: st.time, life: 450, seed: 0 });
  },

  async strike(attacker, defender, opts) {
    const st = this.state;
    opts = opts || {};
    const fc = NUSA.forecast(st, attacker, defender, opts);
    const ranged = NUSA.dist(attacker, defender) > 1;
    const doHit = async (from, to, dmg, hitChance) => {
      if (NUSA.dist(from, to) > 1) {
        st.effects.push({ kind: 'arrow', x: to.x, y: to.y, fromX: from.x, fromY: from.y,
          born: st.time, life: 380, seed: 0 });
        NUSA.Audio.bow();
        await this.wait(400);
      } else {
        st.effects.push({ kind: 'slash', x: to.x, y: to.y, color: '#ffffff',
          born: st.time, life: 340, seed: 0 });
        NUSA.Audio.swing();
        await this.wait(220);
      }
      const roll = NUSA.rollStrike(st, dmg, hitChance);
      if (roll.hit) {
        to.hp = Math.max(0, to.hp - roll.dmg);
        to.flashUntil = st.time + 260;
        this.burst(to, '#ffb84d');
        this.floater(to.x, to.y, '-' + roll.dmg, '#ffd98a', roll.dmg >= 12);
        NUSA.Audio.hit();
        NUSA.UI.log('⚔ <b>' + from.name + '</b> hits <b>' + to.name + '</b> for ' +
          roll.dmg + (to.hp <= 0 ? ' — <b>slain!</b>' : ' (' + to.hp + ' HP left)'),
          to.hp <= 0 ? 'kill' : 'hit');
        if (to.hp <= 0) { NUSA.Audio.death(); this.burst(to, '#c65a3a'); }
      } else {
        this.floater(to.x, to.y, 'MISS', '#b9c8e8');
        NUSA.Audio.miss();
        const terr = NUSA.terrainAt(st, to.x, to.y);
        NUSA.UI.log('💨 <b>' + from.name + '</b> misses <b>' + to.name + '</b>' +
          (terr.cover ? ' — ' + terr.name + ' cover turned the blow.' : '.'), 'miss');
      }
      await this.wait(430);
      return roll.hit;
    };
    if (fc.counter && fc.counter.first) {
      await doHit(defender, attacker, fc.counter.dmg, fc.counter.hit);
      if (attacker.hp > 0) await doHit(attacker, defender, fc.dmg, fc.hit);
    } else {
      await doHit(attacker, defender, fc.dmg, fc.hit);
      if (fc.counter && defender.hp > 0 && attacker.hp > 0)
        await doHit(defender, attacker, fc.counter.dmg, fc.counter.hit);
    }
    void ranged;
  },

  wait(ms) { return new Promise(r => setTimeout(r, ms)); },
};

// --- ability resolution, enemy phase, battle end ---------------------------
NUSA.Game.resolveAbility = async function (u, tx, ty) {
  const st = this.state;
  const ab = NUSA.CLASSES[u.cls].ability;
  u.mp -= ab.cost;
  st.aimTiles = null; st.aimKind = null;
  st.busy = true;
  const hurt = (target, dmg, color) => {
    target.hp = Math.max(0, target.hp - dmg);
    target.flashUntil = st.time + 300;
    this.burst(target, color);
    this.floater(target.x, target.y, '-' + dmg, '#ffb84d', dmg >= 11);
    if (target.hp <= 0) NUSA.Audio.death();
  };
  if (ab.kind === 'volley') {
    NUSA.Audio.bow();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      st.effects.push({ kind: 'arrow', x: tx + dx, y: ty + dy, fromX: u.x, fromY: u.y,
        born: st.time + Math.abs(dx + dy) * 60, life: 420, seed: 0 });
    }
    await this.wait(520);
    let hits = 0;
    for (const t of st.units)
      if (t.hp > 0 && Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1) { hurt(t, 7, '#ffe9a8'); hits++; }
    NUSA.UI.log('🏹 <b>' + u.name + '</b> volleys the area — ' + hits + ' unit(s) struck for 7, cover ignored.', 'hit');
  } else if (ab.kind === 'fireball') {
    NUSA.Audio.fire();
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
      st.effects.push({ kind: 'burst', x: tx + dx, y: ty + dy, color: '#ff8a3d',
        born: st.time, life: 700, seed: dx + dy });
    await this.wait(420);
    let hits = 0;
    for (const t of st.units)
      if (t.hp > 0 && Math.abs(t.x - tx) + Math.abs(t.y - ty) <= 1) { hurt(t, 11, '#ff8a3d'); hits++; }
    NUSA.UI.log('🔥 <b>' + u.name + '</b>\u2019s fireball engulfs ' + hits + ' unit(s) for 11!', 'hit');
  } else if (ab.kind === 'mend') {
    const target = NUSA.unitAt(st, tx, ty);
    if (target) {
      const healed = Math.min(14, target.maxHp - target.hp);
      target.hp += healed;
      this.burst(target, '#9fe6a8', 'ring');
      this.floater(target.x, target.y, '+' + healed, '#9fe6a8', true);
      NUSA.Audio.heal();
      NUSA.UI.log('✚ <b>' + u.name + '</b> mends <b>' + target.name + '</b> for ' + healed + ' HP.');
    }
    await this.wait(420);
  } else if (ab.kind === 'dash') {
    const ghost = { ...u, move: 4 };
    const reach = NUSA.reachableTiles(st, ghost);
    const path = NUSA.pathTo(reach, u, tx, ty);
    await this.animateMove(u, path);
    NUSA.UI.log('🐎 <b>' + u.name + '</b> dashes away.');
  }
  st.busy = false;
  this.finishUnit(u);
};

NUSA.Game.endPlayerTurn = async function () {
  const st = this.state;
  if (st.phase !== 'player' || st.busy) return;
  st.phase = 'enemy';
  st.selected = null; st.reach = null; st.threat = null; st.aimTiles = null;
  NUSA.Audio.drum();
  NUSA.UI.log('🌑 The Shadow Host moves…');
  NUSA.UI.refresh(st);
  await this.wait(650);
  const foes = st.units.filter(u => u.hp > 0 && u.side === 'foe')
    .sort((a, b) => b.spd - a.spd);
  for (const foe of foes) {
    if (foe.hp <= 0 || st.phase !== 'enemy') continue;
    const action = NUSA.aiChooseAction(st, foe);
    if (action && action.moveTo &&
        (action.moveTo.x !== foe.x || action.moveTo.y !== foe.y)) {
      const path = NUSA.pathTo(action.reach, foe, action.moveTo.x, action.moveTo.y);
      await this.animateMove(foe, path);
    }
    if (action && action.wave) {
      NUSA.Audio.fire();
      for (const t of action.wave) {
        t.hp = Math.max(0, t.hp - 9);
        t.flashUntil = st.time + 300;
        this.burst(t, '#b48cff');
        this.floater(t.x, t.y, '-9', '#d8b8ff', true);
      }
      NUSA.UI.log('🌑 <b>Umbra</b> unleashes Umbral Wave on ' + action.wave.length + ' guards!', 'kill');
      await this.wait(600);
    } else if (action && action.target && action.target.hp > 0) {
      await this.strike(foe, action.target, action.opts || {});
    }
    foe.acted = true;
    if (st.showDanger) this.computeDanger();
    NUSA.UI.refresh(st);
    if (this.checkBattleEnd()) return;
    await this.wait(240);
  }
  // New round: refresh, village healing, mana trickle, clear stances.
  st.round++;
  st.totalRounds++;
  st.phase = 'player';
  st.movedThisTurn.clear();
  for (const u of st.units) {
    u.acted = false; u.guarding = false; u.braced = false; u.shieldedBy = null;
    if (u.hp > 0) {
      u.mp = Math.min(u.maxMp, u.mp + 2);
      const terr = NUSA.terrainAt(st, u.x, u.y);
      if (terr.heal && u.hp < u.maxHp) {
        const healed = Math.min(terr.heal, u.maxHp - u.hp);
        u.hp += healed;
        this.floater(u.x, u.y, '+' + healed, '#9fe6a8');
        NUSA.UI.log('🏡 <b>' + u.name + '</b> rests in the village (+' + healed + ' HP).');
      }
    }
  }
  NUSA.UI.log('☀ Round ' + st.round + ' — your turn, commander.');
  this.selectNextUnit();
  NUSA.UI.refresh(st);
};

NUSA.Game.checkBattleEnd = function () {
  const st = this.state;
  const allies = st.units.some(u => u.hp > 0 && u.side === 'ally');
  const foes = st.units.some(u => u.hp > 0 && u.side === 'foe');
  if (allies && foes) return false;
  st.phase = 'over';
  st.selected = null; st.reach = null; st.threat = null; st.aimTiles = null;
  if (!foes) { NUSA.Audio.fanfare(); NUSA.UI.endScreen(st, true); }
  else { NUSA.Audio.defeat(); NUSA.UI.endScreen(st, false); }
  NUSA.UI.refresh(st);
  return true;
};

// --- input ------------------------------------------------------------------
NUSA.Game.bindInput = function () {
  const st = () => this.state;
  const tileFromEvent = (e) => {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / rect.width * st().width);
    const y = Math.floor((e.clientY - rect.top) / rect.height * st().height);
    return { x, y };
  };
  this.canvas.addEventListener('mousemove', (e) => {
    const t = tileFromEvent(e);
    st().hover = t;
    st().hoverUnit = NUSA.unitAt(st(), t.x, t.y);
    this.updateHoverForecast(t);
    if (!st().selected) NUSA.UI.unitCard(st());
  });
  this.canvas.addEventListener('click', (e) => {
    NUSA.Audio.ensure();
    const t = tileFromEvent(e);
    this.clickTile(t.x, t.y);
  });
  window.addEventListener('keydown', (e) => {
    const s = st();
    if (e.key === 'Tab') { e.preventDefault(); this.cycleUnit(); }
    else if (e.key === ' ') { e.preventDefault(); this.endPlayerTurn(); }
    else if (e.key === 'Escape') {
      s.aimTiles = null; s.aimKind = null;
      if (s.selected) this.select(s.selected);
    }
    else if (e.key === 'a' || e.key === 'A') this.order('attack');
    else if (e.key === 'f' || e.key === 'F') this.order('ability');
    else if (e.key === 'w' || e.key === 'W') this.order('wait');
    else if (e.key === 'd' || e.key === 'D') this.order('danger');
    else if (e.key === 'm' || e.key === 'M')
      document.getElementById('soundBtn').click();
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const cur = s.cursor || { x: 0, y: 0 };
      if (e.key === 'ArrowLeft') cur.x = Math.max(0, cur.x - 1);
      if (e.key === 'ArrowRight') cur.x = Math.min(s.width - 1, cur.x + 1);
      if (e.key === 'ArrowUp') cur.y = Math.max(0, cur.y - 1);
      if (e.key === 'ArrowDown') cur.y = Math.min(s.height - 1, cur.y + 1);
      s.cursor = cur; s.hover = cur;
      s.hoverUnit = NUSA.unitAt(s, cur.x, cur.y);
      this.updateHoverForecast(cur);
      NUSA.UI.unitCard(s);
    }
    else if (e.key === 'Enter' && s.cursor) this.clickTile(s.cursor.x, s.cursor.y);
  });
};

NUSA.Game.cycleUnit = function () {
  const ready = this.state.units
    .filter(u => u.hp > 0 && u.side === 'ally' && !u.acted)
    .sort((a, b) => b.spd - a.spd);
  if (!ready.length) return;
  const i = ready.indexOf(this.state.selected);
  this.select(ready[(i + 1) % ready.length]);
  NUSA.Audio.select();
};

NUSA.Game.updateHoverForecast = function (t) {
  const st = this.state, u = st.selected;
  st.pathPreview = null;
  if (!u || st.phase !== 'player' || st.busy) return;
  // Ability aiming: preview exactly who the blast/mend would touch.
  if (st.aimKind && st.aimKind !== 'attack' && st.aimTiles) {
    const ab = NUSA.CLASSES[u.cls].ability;
    if (!st.aimTiles.has(NUSA.key(t.x, t.y))) {
      NUSA.UI.forecast('<b>' + ab.name + '</b> — that tile is out of range. ' +
        'Orange tiles are valid targets, Esc cancels.');
      return;
    }
    if (st.aimKind === 'volley' || st.aimKind === 'fireball') {
      const dmg = st.aimKind === 'volley' ? 7 : 11;
      const shape = st.aimKind === 'volley'
        ? st.units.filter(v => v.hp > 0 && Math.abs(v.x - t.x) <= 1 && Math.abs(v.y - t.y) <= 1)
        : st.units.filter(v => v.hp > 0 && Math.abs(v.x - t.x) + Math.abs(v.y - t.y) <= 1);
      const foesHit = shape.filter(v => v.side === 'foe');
      const alliesHit = shape.filter(v => v.side === 'ally');
      const names = (list) => list.map(v =>
        '<b>' + v.name + '</b> ' + v.hp + '→' + Math.max(0, v.hp - dmg) +
        (v.hp <= dmg ? ' ☠' : '')).join(', ');
      NUSA.UI.forecast('<span class="big">' + ab.name + ' −' + dmg + '</span><br>' +
        (foesHit.length ? 'Hits ' + names(foesHit) + '.'
                        : 'No foe in the blast — wasted lantern oil.') +
        (alliesHit.length
          ? '<br><span class="bad">⚠ Friendly fire: ' + names(alliesHit) + '!</span>' : '') +
        '<br><span style="color:#93a3c0">Click to unleash, Esc to cancel.</span>');
      return;
    }
    if (st.aimKind === 'mend') {
      const target = NUSA.unitAt(st, t.x, t.y);
      if (target) NUSA.UI.forecast('<span class="big">Mend ' + target.name + '</span><br>' +
        'Restores <b>' + Math.min(14, target.maxHp - target.hp) + ' HP</b> (' +
        target.hp + ' → ' + Math.min(target.maxHp, target.hp + 14) + '). Click to sing.');
      return;
    }
    if (st.aimKind === 'dash') {
      NUSA.UI.forecast('<b>Dash</b> — ' + u.name + ' slips to the orange tile and vanishes from reach.');
      return;
    }
  }
  const hovered = NUSA.unitAt(st, t.x, t.y);
  if (hovered && hovered.side === 'foe') {
    if (NUSA.canHitFrom(st, u, u.x, u.y, hovered)) {
      NUSA.UI.forecastAttack(st, u, hovered);
    } else {
      const [lo, hi] = NUSA.rangeFrom(st, u, u.x, u.y);
      const d = NUSA.dist(u, hovered);
      NUSA.UI.forecast('<span class="big">' + hovered.name + '</span> · ' +
        NUSA.CLASSES[hovered.cls].title + ' · HP ' + hovered.hp + '/' + hovered.maxHp +
        '<br><span class="bad">Out of ' + u.name + '\u2019s range</span> (' + d +
        ' tiles away, strikes at ' + lo + '–' + hi + '). ' +
        'Move onto a blue tile inside the red hatch, then strike.');
    }
    return;
  }
  if (st.reach && st.reach.has(NUSA.key(t.x, t.y)) &&
      !(t.x === u.x && t.y === u.y)) {
    st.pathPreview = NUSA.pathTo(st.reach, u, t.x, t.y);
    const terr = NUSA.terrainAt(st, t.x, t.y);
    const cost = st.reach.get(NUSA.key(t.x, t.y)).cost;
    const threats = st.units.filter(f => f.hp > 0 && f.side === 'foe' &&
      NUSA.canHitFrom(st, f, f.x, f.y, { x: t.x, y: t.y })).length;
    const ghost = { ...u, x: t.x, y: t.y };
    const canStrike = st.units.filter(f => f.hp > 0 && f.side === 'foe' &&
      NUSA.canHitFrom(st, ghost, t.x, t.y, f)).length;
    NUSA.UI.forecast('Move <b>' + u.name + '</b> to <b>' + terr.name + '</b> · cost ' +
      cost + '/' + u.move +
      (terr.cover ? ' · cover −' + terr.cover + '% to be hit' : '') +
      (terr.defense ? ' · +' + terr.defense + ' defense' : '') +
      (terr.rangeBonus && NUSA.CLASSES[u.cls].range[1] > 1 ? ' · +1 range' : '') +
      (terr.heal ? ' · heals ' + terr.heal + ' HP/round' : '') + '.<br>' +
      (canStrike ? '<span class="good">From there ' + u.name + ' can strike ' +
        canStrike + ' foe(s).</span> ' : '') +
      (threats ? '<span class="bad">' + threats + ' foe(s) can strike this tile.</span>'
               : '<span class="good">No foe can strike this tile.</span>'));
  }
};

NUSA.Game.clickTile = async function (x, y) {
  const st = this.state;
  if (st.phase !== 'player' || st.busy) return;
  const clicked = NUSA.unitAt(st, x, y);
  const u = st.selected;
  // Ability / attack targeting.
  if (u && st.aimTiles && st.aimTiles.has(NUSA.key(x, y))) {
    if (st.aimKind === 'attack' && clicked && clicked.side === 'foe') {
      st.aimTiles = null; st.aimKind = null; st.busy = true;
      await this.strike(u, clicked, {});
      st.busy = false;
      this.finishUnit(u);
      return;
    }
    if (st.aimKind && st.aimKind !== 'attack') {
      await this.resolveAbility(u, x, y);
      return;
    }
  }
  // Select own ready unit.
  if (clicked && clicked.side === 'ally' && !clicked.acted) {
    this.select(clicked);
    NUSA.Audio.select();
    return;
  }
  if (!u) return;
  // Attack a foe in range directly.
  if (clicked && clicked.side === 'foe' && !u.acted &&
      NUSA.canHitFrom(st, u, u.x, u.y, clicked)) {
    st.busy = true;
    await this.strike(u, clicked, {});
    st.busy = false;
    this.finishUnit(u);
    return;
  }
  // Move along the previewed path, then stay selected to attack or wait.
  if (st.reach && st.reach.has(NUSA.key(x, y)) && !(x === u.x && y === u.y) &&
      !st.movedThisTurn.has(u.id)) {
    st.undoPoint = { x: u.x, y: u.y };
    const path = NUSA.pathTo(st.reach, u, x, y);
    st.busy = true;
    await this.animateMove(u, path);
    st.busy = false;
    st.movedThisTurn.add(u.id);
    this.select(u);
    const targets = this.targetTiles(u, 'attack');
    NUSA.UI.forecast(targets.size
      ? '<b>' + u.name + '</b> is in position — ' + targets.size +
        ' foe(s) in range. Click one to strike (hover previews), or press <b>' +
        NUSA.CLASSES[u.cls].ability.name + '</b> / Wait.'
      : '<b>' + u.name + '</b> moved. No foe in range — Wait, or Undo move.');
    return;
  }
  if (clicked) { st.hoverUnit = clicked; NUSA.UI.unitCard(st); }
};

// --- screenshot staging -------------------------------------------------------
// Deterministic mid-battle scenes so the dossier screenshots show the real
// game: title over chapter 1, a selected archer with overlays + forecast,
// a fireball aim, and the victory screen.
NUSA.Game.stageStartShot = function () {
  NUSA.UI.titleScreen(this.state);
};

NUSA.Game.stagePlayShot = function () {
  const st = this.state;
  NUSA.UI.overlay(null);
  // Mid-battle: guards advanced, two foes wounded, archer selected on hill.
  const place = (name, x, y, hp) => {
    const u = st.units.find(v => v.name === name);
    u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp;
    return u;
  };
  place('Bima', 5, 4); place('Sari', 5, 5); place('Laras', 1, 6);
  place('Agni', 3, 5); place('Tirta', 2, 4); place('Kala', 6, 3);
  // Ash-3 stands 4 tiles from Laras's hill — inside her extended 2–4
  // range, so the forecast on screen is a shot she can really take.
  place('Ash-1', 8, 3, 15); place('Ash-3', 4, 5, 24); place('Ash-5', 8, 5, 12);
  st.round = 3;
  st.units.find(u => u.name === 'Kala').acted = true;
  NUSA.UI.log('☀ Round 3 — your turn, commander.');
  NUSA.UI.log('⚔ <b>Kala</b> hits <b>Ash-1</b> for 9 (15 HP left)', 'hit');
  NUSA.UI.log('🏹 <b>Laras</b> holds the hill — +1 range over the river.');
  const laras = st.units.find(u => u.name === 'Laras');
  this.select(laras);
  st.hover = { x: 4, y: 5 };
  st.cursor = { x: 4, y: 5 };
  NUSA.UI.forecastAttack(st, laras, st.units.find(u => u.name === 'Ash-3'));
  NUSA.UI.refresh(st);
};

NUSA.Game.stageAbilityShot = function () {
  const st = this.state;
  this.newCampaignState(2);
  const s2 = this.state;
  NUSA.UI.overlay(null);
  const place = (name, x, y, hp) => {
    const u = s2.units.find(v => v.name === name);
    u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp;
    return u;
  };
  place('Bima', 5, 3); place('Sari', 6, 3); place('Laras', 3, 4);
  // Agni at (4,4) puts the fort gate (5,2) inside Fireball range 1–3;
  // the blast preview then shows Umbra, a brute — and Bima in the fire.
  place('Agni', 4, 4); place('Tirta', 4, 6); place('Kala', 7, 4);
  place('Umbra', 5, 1, 38);
  s2.round = 4;
  NUSA.UI.log('🌑 <b>Umbra</b> unleashes Umbral Wave on 2 guards!', 'kill');
  NUSA.UI.log('🛡 <b>Bima</b> raises Shield Wall — adjacent allies take half damage.');
  const agni = s2.units.find(u => u.name === 'Agni');
  this.select(agni);
  this.beginAbility(agni);
  s2.cursor = { x: 5, y: 2 };
  s2.hover = { x: 5, y: 2 };
  this.updateHoverForecast({ x: 5, y: 2 });
  NUSA.UI.refresh(s2);
};

NUSA.Game.stageEndShot = function () {
  const st = this.state;
  this.newCampaignState(2);
  const s2 = this.state;
  for (const u of s2.units) if (u.side === 'foe') u.hp = 0;
  s2.round = 6; s2.totalRounds = 14;
  s2.phase = 'over';
  NUSA.UI.log('⚔ <b>Laras</b> hits <b>Umbra</b> for 13 — <b>slain!</b>', 'kill');
  NUSA.UI.endScreen(s2, true);
  NUSA.UI.refresh(s2);
};

window.addEventListener('DOMContentLoaded', () => NUSA.Game.boot());
