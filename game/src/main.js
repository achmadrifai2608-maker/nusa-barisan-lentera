// Game flow: campaign / skirmish / daily / endless state, selection and
// orders, animated movement, strike resolution with counters, two
// abilities per hero (16 total), objectives (rout, defend the lantern,
// seize the gate, escape to the boats), XP and level-ups between
// missions, S/A/B mission rank, the enemy phase, keyboard + mouse
// input, and screenshot staging (?shot=start|play|ability|end).
'use strict';

NUSA.Game = {
  state: null,
  canvas: null,
  ctx: null,
  progress: null,          // [{level, xp}] per roster hero, campaign-long
  progressSnapshot: null,  // restored when a chapter is retried

  boot() {
    this.canvas = document.getElementById('board');
    this.ctx = this.canvas.getContext('2d');
    const params = new URLSearchParams(location.search);
    const seed = parseInt(params.get('seed') || '7', 10);
    this.rng = NUSA.seededRng(seed * 2654435761);
    this.resetProgress();
    this.newBattle(NUSA.CHAPTERS[0], { mode: 'campaign', chapter: 0 });
    this.bindInput();
    document.getElementById('endTurnBtn').addEventListener('click', () => this.endPlayerTurn());
    document.getElementById('restartBtn').addEventListener('click', () => this.retryBattle());
    document.getElementById('menuBtn').addEventListener('click', () => {
      this.resetProgress();
      this.newBattle(NUSA.CHAPTERS[0], { mode: 'campaign', chapter: 0 });
      NUSA.UI.titleScreen(this.state);
      NUSA.UI.refresh(this.state);
    });
    document.getElementById('soundBtn').addEventListener('click', (e) => {
      NUSA.Audio.enabled = !NUSA.Audio.enabled;
      e.target.textContent = NUSA.Audio.enabled ? '♪' : '✕';
    });
    const shot = params.get('shot');
    if (shot === 'start') this.stageStartShot();
    else if (shot === 'play') this.stagePlayShot();
    else if (shot === 'ability') this.stageAbilityShot();
    else if (shot === 'end') this.stageEndShot();
    else NUSA.UI.titleScreen(this.state);
    NUSA.UI.refresh(this.state);
    const loop = (t) => {
      this.state.time = this.state.frozen != null ? this.state.frozen : t;
      const now = this.state.time;
      this.state.effects = this.state.effects.filter(e => now - e.born < e.life);
      this.state.floaters = this.state.floaters.filter(f => now - f.born < 1400);
      NUSA.drawBoard(this.ctx, this.state);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  resetProgress() {
    this.progress = NUSA.ROSTER.map(() => ({ level: 1, xp: 0 }));
    this.progressSnapshot = JSON.parse(JSON.stringify(this.progress));
  },

  // Build a battle from a mission definition (campaign chapter or a
  // generated skirmish/daily/endless map).
  newBattle(map, opts) {
    opts = opts || {};
    let id = 0;
    const mk = (cls, name, side, x, y, rosterIndex) => {
      const c = NUSA.CLASSES[cls];
      const prog = rosterIndex != null ? this.progress[rosterIndex] : { level: 1, xp: 0 };
      const lvl = prog.level;
      const maxHp = c.hp + (lvl - 1) * 3;
      return { id: id++, cls, name, side, x, y, px: x, py: y,
        hp: maxHp, maxHp, displayHp: maxHp, mp: c.mp, maxMp: c.mp,
        atk: c.atk + (lvl - 1), def: c.def + Math.floor((lvl - 1) / 2),
        spd: c.spd, move: c.move, baseMove: c.move,
        level: lvl, xp: prog.xp, rosterIndex: rosterIndex != null ? rosterIndex : null,
        acted: cls === 'lantern', guarding: false, braced: false, shieldedBy: null,
        slowed: false, frightened: false, escaped: false,
        flashUntil: 0, lungeX: 0, lungeY: 0, lungeUntil: 0 };
    };
    this._mkUnit = mk;
    const units = [];
    map.allies.forEach(([x, y], i) =>
      units.push(mk(NUSA.ROSTER[i].cls, NUSA.ROSTER[i].name, 'ally', x, y, i)));
    if (map.lantern) units.push(mk('lantern', 'Great Lantern', 'ally', map.lantern[0], map.lantern[1]));
    const foeShort = { brute: 'Brute', stalker: 'Stalker', hexer: 'Hexer',
      crossbow: 'Crossbow', wraith: 'Wraith', bomber: 'Bomber', cultist: 'Thief' };
    map.foes.forEach(([cls, x, y], i) =>
      units.push(mk(cls, cls === 'warlord' ? 'Umbra' : (foeShort[cls] || 'Ash') + '-' + (i + 1), 'foe', x, y)));
    this.state = {
      mode: opts.mode || 'campaign', chapter: opts.chapter || 0,
      seed: opts.seed || 0, wave: opts.wave || 1, map,
      rows: map.rows, width: map.rows[0].length, height: map.rows.length,
      weather: map.weather || 'dusk', objective: map.objective || 'rout',
      units, round: 1,
      totalRounds: opts.keepRounds ? (this.state ? this.state.totalRounds : 0) : 0,
      phase: 'player', selected: null, reach: null, threat: null,
      aimTiles: null, aimKind: null, aimAbility: null, hover: null, hoverUnit: null,
      cursor: null, pathPreview: null, pendingOpts: null, undoPoint: null,
      showDanger: false, dangerTiles: null,
      effects: [], floaters: [], time: 0, frozen: null, busy: false,
      rng: this.rng, movedThisTurn: new Set(), escapedCount: 0,
      banner: null, rankResult: null, xpAwarded: false,
    };
    return this.state;
  },

  startChapter(chapter, fresh) {
    if (chapter === 0 || fresh) this.resetProgress();
    this.progressSnapshot = JSON.parse(JSON.stringify(this.progress));
    const keep = chapter > 0;
    this.newBattle(NUSA.CHAPTERS[chapter],
      { mode: 'campaign', chapter, keepRounds: keep });
    document.getElementById('log').innerHTML = '';
    NUSA.UI.log('Mission ' + (chapter + 1) + ': <b>' + NUSA.CHAPTERS[chapter].name + '</b>');
    NUSA.UI.chapterScreen(this.state);
    NUSA.UI.refresh(this.state);
  },

  startMode(mode) {
    this.resetProgress();
    const seed = mode === 'daily' ? NUSA.dailySeed()
      : 1 + Math.floor(Math.random() * 99999);
    const map = NUSA.generateMap(seed, 1);
    this.newBattle(map, { mode, seed, wave: 1 });
    document.getElementById('log').innerHTML = '';
    NUSA.UI.modeScreen(this.state);
    NUSA.UI.refresh(this.state);
  },

  retryBattle() {
    const st = this.state;
    if (!st) return;
    if (st.mode === 'campaign') {
      this.progress = JSON.parse(JSON.stringify(this.progressSnapshot));
      const ch = st.chapter;
      this.newBattle(NUSA.CHAPTERS[ch], { mode: 'campaign', chapter: ch, keepRounds: ch > 0 });
      document.getElementById('log').innerHTML = '';
      NUSA.UI.chapterScreen(this.state);
    } else {
      this.resetProgress();
      this.newBattle(NUSA.generateMap(st.seed, 1), { mode: st.mode, seed: st.seed, wave: 1 });
      document.getElementById('log').innerHTML = '';
      NUSA.UI.modeScreen(this.state);
    }
    NUSA.UI.refresh(this.state);
  },

  beginBattle() {
    NUSA.UI.overlay(null);
    NUSA.Audio.fanfare();
    const st = this.state;
    this.showBanner(
      st.mode === 'campaign' ? 'MISSION ' + (st.chapter + 1) + ' — ' + st.map.name.toUpperCase()
        : st.mode.toUpperCase() + (st.mode === 'endless' ? ' · WAVE 1' : ''),
      NUSA.UI.objectiveText(st));
    NUSA.UI.log('The Lantern Guard advances. ' + NUSA.UI.objectiveText(st));
    this.selectNextUnit();
    NUSA.UI.refresh(st);
  },

  showBanner(text, sub) {
    this.state.banner = { text, sub: sub || '', born: this.state.time, life: 2400 };
  },

  // --- XP / levels ----------------------------------------------------------
  gainXp(unit, amount) {
    if (!unit || unit.side !== 'ally' || unit.rosterIndex == null) return;
    unit.xp += amount;
    const prog = this.progress[unit.rosterIndex];
    while (unit.xp >= 100) {
      unit.xp -= 100;
      unit.level++;
      unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 3);
      unit.atk += 1;
      if (unit.level % 2 === 0) unit.def += 1;
      this.floater(unit.x, unit.y, 'LEVEL ' + unit.level + '!', '#ffd98a', true);
      this.burst(unit, '#ffd98a', 'ring');
      NUSA.UI.log('⭐ <b>' + unit.name + '</b> reaches <b>level ' + unit.level +
        '</b> (+3 HP, +1 ATK' + (unit.level % 2 === 0 ? ', +1 DEF' : '') + ')', 'hit');
      NUSA.Audio.heal();
    }
    prog.level = unit.level; prog.xp = unit.xp;
  },

  computeRank(won) {
    const st = this.state;
    const heroes = st.units.filter(u => u.side === 'ally' && u.cls !== 'lantern');
    const alive = heroes.filter(u => u.hp > 0 || u.escaped);
    const hpFrac = heroes.reduce((s, u) =>
      s + (u.escaped ? 1 : Math.max(0, u.hp) / u.maxHp), 0) / heroes.length;
    const par = st.map.par || 8;
    const speed = Math.max(0, Math.min(1, 1 - (st.round - par) / (par + 4)));
    const score = Math.round(100 * (0.45 * (alive.length / heroes.length) +
      0.3 * hpFrac + 0.25 * speed));
    const rank = !won ? '—' : score >= 85 ? 'S' : score >= 68 ? 'A' : score >= 50 ? 'B' : 'C';
    return { rank, score, alive: alive.length, total: heroes.length,
      rounds: st.round, par, hpPct: Math.round(hpFrac * 100) };
  },

  // --- selection & orders -------------------------------------------------
  select(unit) {
    const st = this.state;
    st.selected = unit;
    st.aimTiles = null; st.aimKind = null; st.aimAbility = null; st.pendingOpts = null;
    st.pathPreview = null;
    if (unit && unit.side === 'ally' && unit.cls !== 'lantern' && !unit.acted &&
        st.phase === 'player') {
      st.reach = st.movedThisTurn.has(unit.id)
        ? new Map([[NUSA.key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0 }]])
        : NUSA.reachableTiles(st, unit);
      st.threat = st.movedThisTurn.has(unit.id) ? null : NUSA.threatTiles(st, unit);
    } else { st.reach = null; st.threat = null; }
    if (st.showDanger) this.computeDanger();
    NUSA.UI.refresh(st);
  },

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
      .filter(u => u.hp > 0 && !u.escaped && u.side === 'ally' &&
        u.cls !== 'lantern' && !u.acted)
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
      st.aimKind = 'attack'; st.aimAbility = null;
      st.aimTiles = this.targetTiles(u, 'attack');
      NUSA.UI.forecast(st.aimTiles.size
        ? 'Choose a target in the <b>orange</b> tiles. Hover previews the forecast.'
        : 'No foe in weapon range from here — move closer first (blue tiles), or Wait.');
      return;
    }
    if (act === 'ability0') this.beginAbility(u, 0);
    if (act === 'ability1') this.beginAbility(u, 1);
  },

  targetTiles(unit, kind) {
    const st = this.state, out = new Set();
    const add = (x, y) => {
      if (x >= 0 && y >= 0 && x < st.width && y < st.height) out.add(NUSA.key(x, y));
    };
    if (kind === 'attack') {
      for (const foe of st.units)
        if (foe.hp > 0 && foe.side !== unit.side &&
            NUSA.canHitFrom(st, unit, unit.x, unit.y, foe)) add(foe.x, foe.y);
    } else if (kind === 'volley' || kind === 'fireball' || kind === 'frost') {
      const [lo, hi] = kind === 'volley' ? [2, 4] : [1, 3];
      for (let x = 0; x < st.width; x++) for (let y = 0; y < st.height; y++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= lo && d <= hi) add(x, y);
      }
    } else if (kind === 'mend') {
      for (const ally of st.units)
        if (ally.hp > 0 && !ally.escaped && ally.side === 'ally' &&
            ally.cls !== 'lantern' && ally.hp < ally.maxHp &&
            NUSA.dist(unit, ally) <= 3) add(ally.x, ally.y);
    } else if (kind === 'dash' || kind === 'trample') {
      const ghost = { ...unit, move: 4 };
      for (const t of NUSA.reachableTiles(st, ghost).values()) add(t.x, t.y);
    } else if (kind === 'shadowstep') {
      for (let x = 0; x < st.width; x++) for (let y = 0; y < st.height; y++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= 1 && d <= 4 && st.rows[y][x] !== '~' && !NUSA.unitAt(st, x, y)) add(x, y);
      }
    } else if (kind === 'charge') {
      for (const foe of st.units) {
        if (foe.hp <= 0 || foe.side === unit.side) continue;
        const d = NUSA.dist(unit, foe);
        if (d < 1 || d > 3) continue;
        const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const x = foe.x + dx, y = foe.y + dy;
          return x >= 0 && y >= 0 && x < st.width && y < st.height &&
            st.rows[y][x] !== '~' && !NUSA.unitAt(st, x, y);
        });
        if (free) add(foe.x, foe.y);
      }
    } else if (kind === 'piercing') {
      for (const foe of st.units) {
        if (foe.hp <= 0 || foe.side === unit.side) continue;
        const d = NUSA.dist(unit, foe);
        if (d >= 2 && d <= 4) add(foe.x, foe.y);
      }
    }
    return out;
  },

  beginAbility(u, index) {
    const st = this.state;
    const ab = NUSA.CLASSES[u.cls].abilities[index];
    if (!ab || u.mp < ab.cost || u.acted) return;
    const instant = ['guard', 'brace', 'sweep', 'bladedance', 'roar', 'aegis', 'radiance'];
    if (instant.includes(ab.kind)) {
      st.aimAbility = ab;
      this.resolveAbility(u, u.x, u.y);
      return;
    }
    st.aimKind = ab.kind;
    st.aimAbility = ab;
    st.pendingOpts = ab.kind === 'piercing'
      ? { ignoreCover: true, ignoreHalfDef: true, noCounter: true }
      : ab.kind === 'charge' ? { atkBonus: 3 } : null;
    st.aimTiles = this.targetTiles(u, ab.kind);
    NUSA.UI.forecast('<b>' + ab.text + '</b>' +
      (st.aimTiles.size ? '<br>Click an orange tile to unleash it, Esc to cancel.'
        : '<br><span class="bad">No valid target from here.</span> Move first, Esc to cancel.'));
    NUSA.UI.refresh(st);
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
    st.aimTiles = null; st.aimKind = null; st.aimAbility = null;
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
    const doHit = async (from, to, dmg, hitChance, hitOpts) => {
      const d = NUSA.dist(from, to);
      // Lunge toward the target for melee, loose a projectile at range.
      from.lungeX = Math.sign(to.x - from.x) * 0.32;
      from.lungeY = Math.sign(to.y - from.y) * 0.32;
      from.lungeUntil = st.time + 300;
      if (d > 1) {
        st.effects.push({ kind: from.cls === 'mage' || from.cls === 'hexer' ||
            from.cls === 'wraith' || from.cls === 'cultist' ? 'magic' : 'arrow',
          x: to.x, y: to.y, fromX: from.x, fromY: from.y,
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
        if (to.hp <= 0) {
          NUSA.Audio.death(); this.burst(to, '#c65a3a');
          if (from.side === 'ally' && to.side === 'foe') this.gainXp(from, 35);
        }
        if (hitOpts && hitOpts.drain && from.hp > 0) {
          const healed = Math.min(Math.ceil(roll.dmg / 2), from.maxHp - from.hp);
          if (healed > 0) {
            from.hp += healed;
            this.floater(from.x, from.y, '+' + healed, '#c8a8ff');
            NUSA.UI.log('🌫 <b>' + from.name + '</b> drains ' + healed + ' HP from the wound.');
          }
        }
        if (hitOpts && hitOpts.splash) {
          for (const t of st.units)
            if (t.hp > 0 && t !== to && t.side === to.side &&
                Math.abs(t.x - to.x) + Math.abs(t.y - to.y) === 1) {
              t.hp = Math.max(0, t.hp - hitOpts.splash);
              t.flashUntil = st.time + 260;
              this.floater(t.x, t.y, '-' + hitOpts.splash, '#ffb84d');
              this.burst(t, '#ff8a3d');
            }
          NUSA.UI.log('🔥 Cinders splash onto guards beside <b>' + to.name + '</b>.', 'hit');
        }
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
      await doHit(defender, attacker, fc.counter.dmg, fc.counter.hit, null);
      if (attacker.hp > 0) await doHit(attacker, defender, fc.dmg, fc.hit, opts);
    } else {
      await doHit(attacker, defender, fc.dmg, fc.hit, opts);
      if (fc.counter && defender.hp > 0 && attacker.hp > 0)
        await doHit(defender, attacker, fc.counter.dmg, fc.counter.hit, null);
    }
  },

  wait(ms) { return new Promise(r => setTimeout(r, ms)); },
};

// --- ability resolution ------------------------------------------------------
NUSA.Game.resolveAbility = async function (u, tx, ty) {
  const st = this.state;
  const ab = st.aimAbility || NUSA.CLASSES[u.cls].ability;
  u.mp -= ab.cost;
  st.aimTiles = null; st.aimKind = null; st.aimAbility = null; st.pendingOpts = null;
  st.busy = true;
  const hurt = (target, dmg, color) => {
    if (target.hp <= 0) return;
    target.hp = Math.max(0, target.hp - dmg);
    target.flashUntil = st.time + 300;
    this.burst(target, color);
    this.floater(target.x, target.y, '-' + dmg, '#ffb84d', dmg >= 11);
    if (target.hp <= 0) {
      NUSA.Audio.death();
      if (u.side === 'ally' && target.side === 'foe') this.gainXp(u, 30);
    }
  };
  const heal = (target, amount) => {
    const healed = Math.min(amount, target.maxHp - target.hp);
    if (healed <= 0) return 0;
    target.hp += healed;
    this.burst(target, '#9fe6a8', 'ring');
    this.floater(target.x, target.y, '+' + healed, '#9fe6a8', healed >= 8);
    return healed;
  };
  const adjacentFoes = () => st.units.filter(t => t.hp > 0 &&
    t.side !== u.side && NUSA.dist(u, t) === 1);

  if (ab.kind === 'guard' || ab.kind === 'aegis') {
    u.guarding = true;
    for (const ally of st.units)
      if (ally.hp > 0 && !ally.escaped && ally.side === 'ally' && ally !== u &&
          NUSA.dist(u, ally) === 1) ally.shieldedBy = u.id;
    if (ab.kind === 'aegis') {
      heal(u, 4);
      for (const ally of st.units)
        if (ally.hp > 0 && ally.side === 'ally' && ally !== u && NUSA.dist(u, ally) === 1)
          heal(ally, 4);
      NUSA.UI.log('🦁 <b>' + u.name + '</b> raises the Earth Aegis — the line heals and hardens.');
    } else {
      NUSA.UI.log('🛡 <b>' + u.name + '</b> raises Shield Wall — adjacent allies take half damage.');
    }
    this.burst(u, '#8fe3ff', 'ring');
    NUSA.Audio.select();
    await this.wait(420);
  } else if (ab.kind === 'brace') {
    u.braced = true;
    NUSA.UI.log('⚔ <b>' + u.name + '</b> braces — her counter strikes first for +5.');
    this.burst(u, '#ffd98a', 'ring');
    NUSA.Audio.select();
    await this.wait(380);
  } else if (ab.kind === 'sweep' || ab.kind === 'bladedance' || ab.kind === 'roar') {
    const dmg = ab.kind === 'sweep' ? 7 : ab.kind === 'bladedance' ? 9 : 4;
    const foes = adjacentFoes();
    u.lungeUntil = st.time + 320;
    st.effects.push({ kind: 'ring', x: u.x, y: u.y,
      color: ab.kind === 'roar' ? '#ffb84d' : '#ffe9a8',
      born: st.time, life: 560, seed: 0 });
    if (ab.kind === 'roar') { NUSA.Audio.drum(); this.showBanner('🦁 BARONG ROAR', ''); }
    else NUSA.Audio.swing();
    await this.wait(320);
    for (const foe of foes) {
      hurt(foe, dmg, '#ffe9a8');
      if (ab.kind === 'roar' && foe.hp > 0) foe.frightened = true;
    }
    NUSA.UI.log((ab.kind === 'roar' ? '🦁' : '🌀') + ' <b>' + u.name + '</b> uses <b>' +
      ab.name + '</b> — ' + foes.length + ' foe(s) take ' + dmg +
      (ab.kind === 'roar' ? ' and are frightened (−3 ATK).' : ', no counter.'), 'hit');
    await this.wait(420);
  } else if (ab.kind === 'radiance') {
    NUSA.Audio.heal();
    let total = 0;
    for (const ally of st.units)
      if (ally.hp > 0 && !ally.escaped && ally.side === 'ally' &&
          ally.cls !== 'lantern' && NUSA.dist(u, ally) <= 2) {
        total += heal(ally, 8);
        ally.slowed = false; ally.frightened = false;
        ally.move = ally.baseMove;
      }
    this.burst(u, '#ffe9a8', 'ring');
    NUSA.UI.log('✨ <b>' + u.name + '</b>\u2019s Radiance restores ' + total + ' HP across the line.');
    this.gainXp(u, 12);
    await this.wait(480);
  } else if (ab.kind === 'volley' || ab.kind === 'fireball' || ab.kind === 'frost') {
    const dmg = ab.kind === 'volley' ? 7 : ab.kind === 'fireball' ? 11 : 6;
    if (ab.kind === 'volley') {
      NUSA.Audio.bow();
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
        st.effects.push({ kind: 'arrow', x: tx + dx, y: ty + dy, fromX: u.x, fromY: u.y,
          born: st.time + Math.abs(dx + dy) * 60, life: 420, seed: 0 });
    } else {
      NUSA.Audio.fire();
      st.effects.push({ kind: 'magic', x: tx, y: ty, fromX: u.x, fromY: u.y,
        born: st.time, life: 380, seed: 0 });
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
        st.effects.push({ kind: 'burst', x: tx + dx, y: ty + dy,
          color: ab.kind === 'frost' ? '#9fe6ff' : '#ff8a3d',
          born: st.time + 200, life: 700, seed: dx + dy });
    }
    await this.wait(560);
    let hits = 0;
    for (const t of st.units) {
      if (t.hp <= 0 || t.escaped) continue;
      const inBlast = ab.kind === 'volley'
        ? Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1
        : Math.abs(t.x - tx) + Math.abs(t.y - ty) <= 1;
      if (inBlast) {
        hurt(t, dmg, ab.kind === 'frost' ? '#9fe6ff' : '#ff8a3d');
        if (ab.kind === 'frost' && t.side === 'foe' && t.hp > 0) t.slowed = true;
        hits++;
      }
    }
    NUSA.UI.log((ab.kind === 'volley' ? '🏹' : ab.kind === 'frost' ? '❄' : '🔥') +
      ' <b>' + u.name + '</b> unleashes <b>' + ab.name + '</b> — ' + hits +
      ' unit(s) struck for ' + dmg + (ab.kind === 'frost' ? ', foes slowed.' : '!'), 'hit');
    await this.wait(420);
  } else if (ab.kind === 'mend') {
    const target = NUSA.unitAt(st, tx, ty);
    if (target) {
      const healed = heal(target, 14);
      NUSA.Audio.heal();
      NUSA.UI.log('✚ <b>' + u.name + '</b> mends <b>' + target.name + '</b> for ' + healed + ' HP.');
      this.gainXp(u, 12);
    }
    await this.wait(420);
  } else if (ab.kind === 'dash' || ab.kind === 'trample') {
    const ghost = { ...u, move: 4 };
    const reach = NUSA.reachableTiles(st, ghost);
    const path = NUSA.pathTo(reach, u, tx, ty);
    await this.animateMove(u, path);
    if (ab.kind === 'trample') {
      const foes = adjacentFoes();
      for (const foe of foes) hurt(foe, 6, '#ffe9a8');
      NUSA.UI.log('🐎 <b>' + u.name + '</b> tramples through — ' + foes.length + ' foe(s) take 6.', 'hit');
      await this.wait(420);
    } else {
      NUSA.UI.log('🐎 <b>' + u.name + '</b> dashes away.');
    }
  } else if (ab.kind === 'shadowstep') {
    this.burst(u, '#b48cff');
    NUSA.Audio.miss();
    await this.wait(260);
    u.x = tx; u.y = ty; u.px = tx; u.py = ty;
    this.burst(u, '#b48cff', 'ring');
    NUSA.UI.log('🎭 <b>' + u.name + '</b> steps through shadow to the far side.');
    await this.wait(320);
  } else if (ab.kind === 'charge') {
    const target = NUSA.unitAt(st, tx, ty);
    if (target) {
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
        .filter(p => p.x >= 0 && p.y >= 0 && p.x < st.width && p.y < st.height &&
          st.rows[p.y][p.x] !== '~' && !NUSA.unitAt(st, p.x, p.y))
        .sort((a, b) => NUSA.dist(u, a) - NUSA.dist(u, b));
      if (spots.length) {
        const dest = spots[0];
        const ghost = { ...u, move: 6 };
        const reach = NUSA.reachableTiles(st, ghost);
        if (reach.has(NUSA.key(dest.x, dest.y)))
          await this.animateMove(u, NUSA.pathTo(reach, u, dest.x, dest.y));
        else { u.x = dest.x; u.y = dest.y; u.px = dest.x; u.py = dest.y; }
      }
      NUSA.UI.log('🏮 <b>' + u.name + '</b> charges with lantern high!');
      await this.strike(u, target, { atkBonus: 3 });
    }
  } else if (ab.kind === 'piercing') {
    const target = NUSA.unitAt(st, tx, ty);
    if (target) {
      NUSA.UI.log('🎯 <b>' + u.name + '</b> looses a Piercing Shot at <b>' + target.name + '</b>.');
      await this.strike(u, target, { ignoreCover: true, ignoreHalfDef: true, noCounter: true });
    }
  }
  st.busy = false;
  this.afterAction(u);
};

// After any action: escape / seize checks, then hand over the unit.
NUSA.Game.afterAction = function (u) {
  const st = this.state;
  if (st.objective === 'escape' && u.hp > 0 && !u.escaped &&
      (st.map.exits || []).some(([x, y]) => x === u.x && y === u.y)) {
    st.escapedCount++;
    u.escaped = true;
    this.floater(u.x, u.y, 'ESCAPED ' + st.escapedCount + '/' + st.map.escapeNeed, '#9fe6a8', true);
    this.burst(u, '#9fe6a8', 'ring');
    NUSA.Audio.heal();
    NUSA.UI.log('⛵ <b>' + u.name + '</b> reaches the boats — ' + st.escapedCount +
      ' of ' + st.map.escapeNeed + ' escaped!', 'hit');
    u.x = -9; u.y = -9; u.px = -9; u.py = -9;
  }
  this.finishUnit(u);
};

NUSA.Game.spawnFoes = function (list, scale) {
  const st = this.state;
  const foeShort = { brute: 'Brute', stalker: 'Stalker', hexer: 'Hexer',
    crossbow: 'Crossbow', wraith: 'Wraith', bomber: 'Bomber', cultist: 'Thief' };
  let spawned = 0;
  for (const [cls, x, y] of list) {
    let spot = null;
    outer:
    for (let r = 0; r <= 3; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= st.width || ny >= st.height) continue;
          if (st.rows[ny][nx] === '~' || NUSA.unitAt(st, nx, ny)) continue;
          spot = { x: nx, y: ny }; break outer;
        }
    if (!spot) continue;
    const unit = this._mkUnit(cls, cls === 'warlord' ? 'Umbra'
      : (foeShort[cls] || 'Ash') + '-' + (st.units.length + 1), 'foe', spot.x, spot.y);
    if (scale) {
      unit.maxHp += scale.hp; unit.hp = unit.maxHp; unit.displayHp = unit.hp;
      unit.atk += scale.atk;
    }
    st.units.push(unit);
    this.burst(unit, '#b48cff');
    spawned++;
  }
  return spawned;
};

NUSA.Game.endPlayerTurn = async function () {
  const st = this.state;
  if (st.phase !== 'player' || st.busy) return;
  st.phase = 'enemy';
  st.selected = null; st.reach = null; st.threat = null; st.aimTiles = null;
  this.showBanner('🌑 SHADOW TURN', 'The Shadow Host moves…');
  NUSA.Audio.drum();
  NUSA.UI.log('🌑 The Shadow Host moves…');
  NUSA.UI.refresh(st);
  await this.wait(650);
  // Slowed foes crawl this phase; frightened foes hit softer (forecast).
  for (const u of st.units)
    if (u.side === 'foe') u.move = u.slowed ? Math.ceil(u.baseMove / 2) : u.baseMove;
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
    u.acted = u.cls === 'lantern';
    u.guarding = false; u.braced = false; u.shieldedBy = null;
    if (u.side === 'foe') { u.slowed = false; u.frightened = false; u.move = u.baseMove; }
    if (u.side === 'ally') u.move = u.slowed ? Math.ceil(u.baseMove / 2) : u.baseMove;
    if (u.hp > 0 && !u.escaped) {
      u.mp = Math.min(u.maxMp, u.mp + 2);
      const terr = NUSA.terrainAt(st, u.x, u.y);
      if (terr.heal && u.hp < u.maxHp && u.cls !== 'lantern') {
        const healed = Math.min(terr.heal, u.maxHp - u.hp);
        u.hp += healed;
        this.floater(u.x, u.y, '+' + healed, '#9fe6a8');
        NUSA.UI.log('🏡 <b>' + u.name + '</b> rests in the village (+' + healed + ' HP).');
      }
    }
  }
  // Timed reinforcements crash the party.
  for (const wave of st.map.reinforcements || [])
    if (wave.round === st.round) {
      const n = this.spawnFoes(wave.foes, null);
      if (n) {
        this.showBanner('⚠ REINFORCEMENTS', n + ' more of the Shadow Host arrive!');
        NUSA.UI.log('⚠ <b>Reinforcements!</b> ' + n + ' foes pour onto the field.', 'kill');
        NUSA.Audio.drum();
      }
    }
  if (this.checkBattleEnd()) return;
  this.showBanner('☀ ROUND ' + st.round, NUSA.UI.objectiveText(st));
  NUSA.UI.log('☀ Round ' + st.round + ' — your turn, commander.');
  this.selectNextUnit();
  NUSA.UI.refresh(st);
};

NUSA.Game.checkBattleEnd = function () {
  const st = this.state;
  if (st.phase === 'over') return true;
  const heroes = st.units.filter(u => u.side === 'ally' && u.cls !== 'lantern');
  const aliveHeroes = heroes.filter(u => u.hp > 0 && !u.escaped);
  const foes = st.units.filter(u => u.hp > 0 && u.side === 'foe');
  const lantern = st.units.find(u => u.cls === 'lantern');
  let won = null;
  if (st.objective === 'defend') {
    if (lantern && lantern.hp <= 0) won = false;
    else if (st.round > (st.map.defendRounds || 6)) won = true;
    else if (foes.length === 0 && !(st.map.reinforcements || [])
      .some(w => w.round > st.round)) won = true;
  } else if (st.objective === 'seize') {
    const [sx, sy] = st.map.seize;
    if (aliveHeroes.some(u => u.x === sx && u.y === sy)) won = true;
    else if (foes.length === 0) won = true;
  } else if (st.objective === 'escape') {
    if (st.escapedCount >= st.map.escapeNeed) won = true;
    else if (st.escapedCount + aliveHeroes.length < st.map.escapeNeed) won = false;
  } else if (foes.length === 0) {
    if (st.mode === 'endless' && aliveHeroes.length > 0) {
      // Next wave: fresh host, harder, heroes catch their breath.
      st.wave++;
      for (const u of aliveHeroes) {
        u.hp = Math.min(u.maxHp, u.hp + 8);
        u.mp = u.maxMp; u.acted = false;
        this.gainXp(u, 25);
      }
      const next = NUSA.generateMap(st.seed, st.wave);
      const n = this.spawnFoes(next.foes,
        { hp: (st.wave - 1) * 3, atk: Math.floor((st.wave - 1) / 2) });
      st.phase = 'player';
      st.movedThisTurn.clear();
      this.showBanner('🌊 WAVE ' + st.wave, n + ' foes — hold the lanterns!');
      NUSA.UI.log('🌊 <b>Wave ' + st.wave + '</b> — ' + n +
        ' foes, tougher than the last. Guards recover 8 HP.', 'kill');
      NUSA.Audio.drum();
      this.selectNextUnit();
      NUSA.UI.refresh(st);
      return false;
    }
    won = true;
  }
  if (won === null && aliveHeroes.length === 0 && st.escapedCount === 0) won = false;
  if (won === null) return false;
  st.phase = 'over';
  st.selected = null; st.reach = null; st.threat = null; st.aimTiles = null;
  if (won && !st.xpAwarded) {
    st.xpAwarded = true;
    for (const u of heroes) if (u.hp > 0 || u.escaped) this.gainXp(u, 40);
  }
  st.rankResult = this.computeRank(won);
  if (won) { NUSA.Audio.fanfare(); } else { NUSA.Audio.defeat(); }
  NUSA.UI.endScreen(st, won);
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
      s.aimTiles = null; s.aimKind = null; s.aimAbility = null;
      if (s.selected) this.select(s.selected);
    }
    else if (e.key === 'a' || e.key === 'A') this.order('attack');
    else if (e.key === 'f' || e.key === 'F') this.order('ability0');
    else if (e.key === 'g' || e.key === 'G') this.order('ability1');
    else if (e.key === 'w' || e.key === 'W') this.order('wait');
    else if (e.key === 'd' || e.key === 'D') this.order('danger');
    else if (e.key === 'r' || e.key === 'R') this.retryBattle();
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
    .filter(u => u.hp > 0 && !u.escaped && u.side === 'ally' &&
      u.cls !== 'lantern' && !u.acted)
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
  if (st.aimKind && st.aimKind !== 'attack' && st.aimTiles) {
    const ab = st.aimAbility || NUSA.CLASSES[u.cls].ability;
    if (!st.aimTiles.has(NUSA.key(t.x, t.y))) {
      NUSA.UI.forecast('<b>' + ab.name + '</b> — that tile is out of range. ' +
        'Orange tiles are valid targets, Esc cancels.');
      return;
    }
    if (['volley', 'fireball', 'frost'].includes(st.aimKind)) {
      const dmg = st.aimKind === 'volley' ? 7 : st.aimKind === 'fireball' ? 11 : 6;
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
        (st.aimKind === 'frost' && foesHit.length ? ' Foes are <b>slowed</b>.' : '') +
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
    if (st.aimKind === 'piercing' || st.aimKind === 'charge') {
      const target = NUSA.unitAt(st, t.x, t.y);
      if (target) NUSA.UI.forecastAttack(st, u, target);
      return;
    }
    if (['dash', 'trample', 'shadowstep'].includes(st.aimKind)) {
      NUSA.UI.forecast('<b>' + ab.name + '</b> — ' + u.name + ' ' +
        (st.aimKind === 'shadowstep' ? 'slips through shadow to the orange tile.'
          : st.aimKind === 'trample' ? 'gallops there; adjacent foes take 6.'
          : 'slips to the orange tile and vanishes from reach.'));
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
    const isExit = st.objective === 'escape' &&
      (st.map.exits || []).some(([x, y]) => x === t.x && y === t.y);
    const isSeize = st.objective === 'seize' &&
      st.map.seize[0] === t.x && st.map.seize[1] === t.y;
    NUSA.UI.forecast('Move <b>' + u.name + '</b> to <b>' + terr.name + '</b> · cost ' +
      cost + '/' + u.move +
      (terr.cover ? ' · cover −' + terr.cover + '% to be hit' : '') +
      (terr.defense ? ' · +' + terr.defense + ' defense' : '') +
      (terr.rangeBonus && NUSA.CLASSES[u.cls].range[1] > 1 ? ' · +1 range' : '') +
      (terr.heal ? ' · heals ' + terr.heal + ' HP/round' : '') + '.<br>' +
      (isExit ? '<span class="good">⛵ Exit tile — ' + u.name + ' escapes!</span> ' : '') +
      (isSeize ? '<span class="good">🚩 Seize tile — standing here wins the mission!</span> ' : '') +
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
  if (u && st.aimTiles && st.aimTiles.has(NUSA.key(x, y))) {
    if (st.aimKind === 'attack' && clicked && clicked.side === 'foe') {
      st.aimTiles = null; st.aimKind = null; st.busy = true;
      await this.strike(u, clicked, {});
      st.busy = false;
      this.afterAction(u);
      return;
    }
    if (st.aimKind && st.aimKind !== 'attack') {
      await this.resolveAbility(u, x, y);
      return;
    }
  }
  if (clicked && clicked.side === 'ally' && clicked.cls !== 'lantern' && !clicked.acted) {
    this.select(clicked);
    NUSA.Audio.select();
    return;
  }
  if (!u) return;
  if (clicked && clicked.side === 'foe' && !u.acted &&
      NUSA.canHitFrom(st, u, u.x, u.y, clicked)) {
    st.busy = true;
    await this.strike(u, clicked, {});
    st.busy = false;
    this.afterAction(u);
    return;
  }
  if (st.reach && st.reach.has(NUSA.key(x, y)) && !(x === u.x && y === u.y) &&
      !st.movedThisTurn.has(u.id)) {
    st.undoPoint = { x: u.x, y: u.y };
    const path = NUSA.pathTo(st.reach, u, x, y);
    st.busy = true;
    await this.animateMove(u, path);
    st.busy = false;
    st.movedThisTurn.add(u.id);
    // Stepping on the seize gate or an escape boat ends things now.
    if ((st.objective === 'seize' && st.map.seize[0] === u.x && st.map.seize[1] === u.y) ||
        (st.objective === 'escape' &&
          (st.map.exits || []).some(([ex, ey]) => ex === u.x && ey === u.y))) {
      this.afterAction(u);
      return;
    }
    this.select(u);
    const targets = this.targetTiles(u, 'attack');
    const abs = NUSA.CLASSES[u.cls].abilities;
    NUSA.UI.forecast(targets.size
      ? '<b>' + u.name + '</b> is in position — ' + targets.size +
        ' foe(s) in range. Click one to strike (hover previews), or press <b>' +
        abs[0].name + '</b> / <b>' + abs[1].name + '</b> / Wait.'
      : '<b>' + u.name + '</b> moved. No foe in range — use an ability, Wait, or Undo move.');
    return;
  }
  if (clicked) { st.hoverUnit = clicked; NUSA.UI.unitCard(st); }
};

// --- screenshot staging -------------------------------------------------------
// Deterministic mid-battle scenes so the dossier screenshots show the real
// game: title with modes, a forecast + danger zone mid-battle with all
// eight heroes, a fireball blast preview against Umbra, and an S-rank
// victory. Frozen time keeps floaters/effects exactly where staged.
NUSA.Game.stageStartShot = function () {
  this.state.frozen = 10000;
  NUSA.UI.titleScreen(this.state);
};

NUSA.Game.stagePlayShot = function () {
  const st = this.state;
  st.frozen = 10000;
  NUSA.UI.overlay(null);
  const place = (name, x, y, hp, level) => {
    const u = st.units.find(v => v.name === name);
    u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp) { u.hp = hp; u.displayHp = hp; }
    if (level) u.level = level;
    return u;
  };
  // All eight heroes advanced to the bridge line, Laras on the hill.
  place('Bima', 5, 4, null, 2); place('Sari', 5, 3); place('Laras', 1, 6, null, 2);
  place('Agni', 3, 6); place('Tirta', 2, 5); place('Kala', 6, 4);
  place('Rara', 4, 6, null, 2); place('Barong', 3, 4);
  // Stalker-1 stands 4 tiles from Laras's hill — inside her extended
  // 2–4 range, so the forecast on screen is a shot she can really take.
  place('Stalker-1', 4, 5, 15);
  place('Brute-3', 8, 4, 24); place('Wraith-8', 8, 5, 12);
  place('Crossbow-2', 10, 3); place('Hexer-5', 9, 4, 14);
  place('Bomber-9', 8, 6); place('Crossbow-6', 10, 7);
  st.round = 3;
  st.units.find(u => u.name === 'Kala').acted = true;
  st.showDanger = true;
  this.computeDanger();
  st.effects.push({ kind: 'slash', x: 8, y: 4, color: '#ffffff', born: 9750, life: 900, seed: 0 });
  st.effects.push({ kind: 'burst', x: 8, y: 5, color: '#ffb84d', born: 9700, life: 900, seed: 1 });
  st.floaters.push({ x: 8.45, y: 4, text: '-9', color: '#ffd98a', big: true, born: 9650 });
  st.floaters.push({ x: 4.55, y: 6, text: 'LEVEL 2!', color: '#ffd98a', big: false, born: 9500 });
  NUSA.UI.log('☀ Round 3 — your turn, commander.');
  NUSA.UI.log('⭐ <b>Rara</b> reaches <b>level 2</b> (+3 HP, +1 ATK)', 'hit');
  NUSA.UI.log('⚔ <b>Kala</b> hits <b>Brute-3</b> for 9 (24 HP left)', 'hit');
  NUSA.UI.log('🏹 <b>Laras</b> holds the hill — +1 range over the river.');
  const laras = st.units.find(u => u.name === 'Laras');
  this.select(laras);
  st.hover = { x: 4, y: 5 };
  st.cursor = { x: 4, y: 5 };
  NUSA.UI.forecastAttack(st, laras, st.units.find(u => u.name === 'Stalker-1'));
  NUSA.UI.refresh(st);
};

NUSA.Game.stageAbilityShot = function () {
  this.newBattle(NUSA.CHAPTERS[5], { mode: 'campaign', chapter: 5 });
  const st = this.state;
  st.frozen = 10000;
  NUSA.UI.overlay(null);
  const place = (name, x, y, hp, level) => {
    const u = st.units.find(v => v.name === name);
    u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp) { u.hp = hp; u.displayHp = hp; }
    if (level) u.level = level;
    return u;
  };
  place('Bima', 5, 3, null, 3); place('Sari', 6, 3); place('Laras', 3, 4);
  // Agni at (4,4) puts the fort gate (5,2) inside Fireball range 1–3;
  // the blast preview then shows Umbra — and Bima in the fire.
  place('Agni', 4, 4, null, 3); place('Tirta', 4, 6); place('Kala', 7, 4);
  place('Rara', 7, 3); place('Barong', 6, 4);
  place('Umbra', 5, 1, 38);
  place('Stalker-8', 2, 5, 17);
  st.round = 4;
  st.effects.push({ kind: 'burst', x: 7, y: 3, color: '#b48cff', born: 9700, life: 900, seed: 2 });
  st.floaters.push({ x: 7.45, y: 3, text: '-9', color: '#d8b8ff', big: true, born: 9600 });
  NUSA.UI.log('🌑 <b>Umbra</b> unleashes Umbral Wave on 2 guards!', 'kill');
  NUSA.UI.log('🛡 <b>Bima</b> raises Shield Wall — adjacent allies take half damage.');
  const agni = st.units.find(u => u.name === 'Agni');
  this.select(agni);
  this.beginAbility(agni, 0);
  st.cursor = { x: 5, y: 2 };
  st.hover = { x: 5, y: 2 };
  this.updateHoverForecast({ x: 5, y: 2 });
  NUSA.UI.refresh(st);
};

NUSA.Game.stageEndShot = function () {
  this.progress = NUSA.ROSTER.map(() => ({ level: 3, xp: 40 }));
  this.newBattle(NUSA.CHAPTERS[5], { mode: 'campaign', chapter: 5 });
  const st = this.state;
  st.frozen = 10000;
  for (const u of st.units) if (u.side === 'foe') { u.hp = 0; u.displayHp = 0; }
  const hurt = { Bima: 26, Sari: 22, Laras: 18, Agni: 15, Tirta: 20, Kala: 21, Rara: 19, Barong: 33 };
  for (const u of st.units)
    if (hurt[u.name]) { u.hp = hurt[u.name]; u.displayHp = u.hp; }
  st.round = 6; st.totalRounds = 31;
  st.phase = 'over';
  st.rankResult = this.computeRank(true);
  NUSA.UI.log('⚔ <b>Laras</b> hits <b>Umbra</b> for 13 — <b>slain!</b>', 'kill');
  NUSA.UI.log('⭐ <b>Agni</b> reaches <b>level 3</b> (+3 HP, +1 ATK)', 'hit');
  NUSA.UI.endScreen(st, true);
  NUSA.UI.refresh(st);
};

window.addEventListener('DOMContentLoaded', () => NUSA.Game.boot());
