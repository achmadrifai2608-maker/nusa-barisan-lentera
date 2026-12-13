// Side panels and overlays: turn-order chips, the selected unit card,
// order buttons, the battle forecast, war journal, and the title /
// chapter / victory / defeat screens.
'use strict';

NUSA.UI = {
  el(id) { return document.getElementById(id); },

  refresh(state) {
    const ch = NUSA.CHAPTERS[state.chapter];
    this.el('chapterInfo').innerHTML =
      'Chapter <b>' + (state.chapter + 1) + ' / ' + NUSA.CHAPTERS.length +
      '</b> · <b>' + ch.name + '</b>';
    this.el('roundPill').innerHTML = 'Round <b>' + state.round + '</b>';
    const allies = state.units.filter(u => u.hp > 0 && u.side === 'ally').length;
    const foes = state.units.filter(u => u.hp > 0 && u.side === 'foe').length;
    this.el('armyPill').innerHTML =
      'Lantern Guard <b>' + allies + '</b> · Shadow Host <b>' + foes + '</b>';
    const phase = this.el('phasePill');
    phase.textContent = state.phase === 'player' ? 'YOUR TURN' :
      state.phase === 'enemy' ? 'SHADOW TURN' : 'BATTLE OVER';
    phase.className = 'pill ' + (state.phase === 'player' ? 'player' : 'enemy');
    this.el('endTurnBtn').disabled = state.phase !== 'player' || state.busy;
    this.el('objective').innerHTML = foes > 0
      ? '🎯 <b>Rout the Shadow Host</b> · ' + foes + ' left'
      : '🎯 Objective complete — <b>map cleared!</b>';
    this.turnOrder(state);
    this.unitCard(state);
    this.actions(state);
  },

  turnOrder(state) {
    const order = [...state.units].filter(u => u.hp > 0)
      .sort((a, b) => b.spd - a.spd || a.id - b.id);
    this.el('turnOrder').innerHTML = order.map(u => {
      const cls = NUSA.CLASSES[u.cls];
      const classes = ['chip', u.side === 'ally' ? 'ally' : 'foe',
        u.acted ? 'done' : '', state.selected === u ? 'active' : ''].join(' ');
      return '<div class="' + classes + '" title="' + u.name + ' — ' + cls.title +
        ' · HP ' + u.hp + '/' + u.maxHp + ' · SPD ' + u.spd + '">' + cls.glyph +
        '<small>' + u.name + '</small><div class="hpbar"><i style="width:' +
        Math.round(100 * u.hp / u.maxHp) + '%"></i></div></div>';
    }).join('');
  },

  unitCard(state) {
    const u = state.selected || state.hoverUnit;
    const body = this.el('unitBody');
    if (!u) {
      body.innerHTML = 'Click a lantern guard to command them. ' +
        'Blue tiles are movement, red tiles are where they can strike.';
      return;
    }
    const cls = NUSA.CLASSES[u.cls];
    const terr = NUSA.terrainAt(state, u.x, u.y);
    const [lo, hi] = NUSA.rangeFrom(state, u, u.x, u.y);
    const terrFx = [];
    if (terr.cover) terrFx.push('cover −' + terr.cover + '%');
    if (terr.defense) terrFx.push('+' + terr.defense + ' DEF');
    if (terr.rangeBonus && cls.range[1] > 1) terrFx.push('+1 range');
    if (terr.heal) terrFx.push('heal ' + terr.heal + '/round');
    if (terr.moveCost > 1 && terr.moveCost < 99) terrFx.push('enter cost ' + terr.moveCost);
    const status = [];
    if (u.guarding) status.push('🛡 Shield Wall up');
    if (u.braced) status.push('⚔ braced — counter first');
    if (u.shieldedBy) status.push('🛡 shielded — half damage');
    if (state.movedThisTurn && state.movedThisTurn.has(u.id)) status.push('moved');
    if (u.acted) status.push('✓ acted');
    body.innerHTML =
      '<div class="name">' + cls.glyph + ' ' + u.name + '</div>' +
      '<div class="cls">' + cls.title.toUpperCase() + ' · ' + terr.name.toUpperCase() +
      ' · SPD ' + u.spd + '</div>' +
      '<div class="bar"><i style="width:' + (100 * u.hp / u.maxHp) + '%"></i></div>' +
      '<div style="font-size:11px;color:#b9c2d8">HP ' + u.hp + ' / ' + u.maxHp +
      ' &nbsp;·&nbsp; MP ' + u.mp + ' / ' + u.maxMp + '</div>' +
      '<div class="bar mp"><i style="width:' + (100 * u.mp / u.maxMp) + '%"></i></div>' +
      '<div class="statgrid">' +
      '<div class="stat"><b>' + u.atk + '</b><span>ATTACK</span></div>' +
      '<div class="stat"><b>' + u.def + '</b><span>DEFENSE</span></div>' +
      '<div class="stat"><b>' + u.move + '</b><span>MOVE</span></div>' +
      '<div class="stat"><b>' + lo + '–' + hi + '</b><span>RANGE</span></div></div>' +
      (terrFx.length || status.length
        ? '<div class="terr">' +
          [terrFx.join(' · '), status.join(' · ')].filter(Boolean).join(' — ') +
          '</div>' : '') +
      '<div id="abilityText"><b>' + cls.ability.name + '</b> (' + cls.ability.cost +
      ' MP) — ' + cls.ability.text.split(': ').slice(1).join(': ') + '</div>';
  },

  actions(state) {
    const box = this.el('actions');
    const u = state.selected;
    const G = NUSA.Game;
    const btn = (label, fn, enabled, title, active) =>
      '<button data-act="' + fn + '"' + (enabled ? '' : ' disabled') +
      (active ? ' class="active"' : '') +
      ' title="' + (title || '') + '">' + label + '</button>';
    const danger = btn('◎ Danger', 'danger', true,
      'Toggle the Shadow Host danger zone — every tile a foe can strike next turn (D)',
      !!state.showDanger);
    if (!u || state.phase !== 'player') {
      box.innerHTML = btn('⚔ Attack', 'attack', false) + btn('✦ Ability', 'ability', false) +
        btn('🛡 Wait', 'wait', false) + danger;
    } else {
      const cls = NUSA.CLASSES[u.cls];
      box.innerHTML =
        btn('⚔ Attack', 'attack', !u.acted, 'Strike a foe in range (A)') +
        btn('✦ ' + cls.ability.name, 'ability', !u.acted && u.mp >= cls.ability.cost,
          cls.ability.text) +
        btn('🛡 Wait', 'wait', !u.acted, 'End this unit\u2019s turn (W)') +
        btn('↩ Undo move', 'undo', !!state.undoPoint && !u.acted, 'Take back the move') +
        danger;
    }
    box.querySelectorAll('button').forEach(b =>
      b.addEventListener('click', () => G.order(b.dataset.act)));
  },

  forecast(html) { this.el('forecast').innerHTML = html; },

  forecastAttack(state, attacker, defender) {
    const fc = NUSA.forecast(state, attacker, defender, state.pendingOpts || {});
    const terr = NUSA.terrainAt(state, defender.x, defender.y);
    const after = Math.max(0, defender.hp - fc.dmg);
    let html = '<span class="big">' + attacker.name + ' → ' + defender.name + '</span><br>' +
      'Damage <b>' + fc.dmg + '</b> · Hit <b>' + fc.hit + '%</b>' +
      (terr.cover ? ' <span class="bad">(' + terr.name + ' cover −' + terr.cover + '%)</span>' : '') +
      (fc.lethal ? ' · <span class="good">☠ LETHAL</span>' : '') +
      '<div class="frow"><span>' + defender.name + '</span><div class="fbar">' +
      '<i class="rem" style="width:' + (100 * after / defender.maxHp) + '%"></i>' +
      '<i class="lost" style="width:' + (100 * (defender.hp - after) / defender.maxHp) +
      '%"></i></div><b>' + defender.hp + ' → ' + after + ' HP</b></div>';
    if (fc.counter) {
      html += 'Counter: <span class="bad">' + fc.counter.dmg + ' dmg · ' +
        fc.counter.hit + '%</span>' +
        (fc.counter.first ? ' <b>strikes first (braced)</b>' : '') +
        (fc.counter.lethal ? ' · <span class="bad">would kill ' + attacker.name + '!</span>' : '');
    } else if (defender.hp > fc.dmg) {
      html += '<span class="good">No counter</span> — out of their range.';
    } else {
      html += '<span class="good">No counter</span> — the blow ends them.';
    }
    html += '<br><span style="color:#93a3c0">Click the target again to strike, Esc to cancel.</span>';
    this.forecast(html);
  },

  log(html, cls) {
    const box = this.el('log');
    const div = document.createElement('div');
    if (cls) div.className = cls;
    div.innerHTML = html;
    box.prepend(div);
    while (box.children.length > 40) box.lastChild.remove();
  },

  overlay(html) {
    const o = this.el('overlay');
    if (!html) { o.classList.add('hidden'); o.innerHTML = ''; return; }
    o.classList.remove('hidden');
    o.innerHTML = '<div class="card">' + html + '</div>';
  },

  titleScreen(state) {
    const roster = NUSA.ROSTER.map(r => {
      const c = NUSA.CLASSES[r.cls];
      return '<div class="r">' + c.glyph + '<b>' + r.name + '</b>' + c.title + '</div>';
    }).join('');
    this.overlay(
      '<div class="kicker">A TURN-BASED TACTICS GAME</div>' +
      '<h2>NUSA — Barisan Lentera</h2>' +
      '<p>Six lantern guards. Three maps that end. Position on hills and in teak ' +
      'forest, preview every strike before you commit, chain volleys, fireballs ' +
      'and shield walls — and rout the Shadow Host before the last light goes out.</p>' +
      '<div class="roster">' + roster + '</div>' +
      '<p style="font-size:12.5px;color:#93a3c0">Click a unit → blue tiles move, ' +
      'red tiles strike · Tab cycles units · Space ends the turn</p>' +
      '<div class="row"><button class="primary" id="startBtn">▶ &nbsp;Light the Lanterns</button></div>');
    document.getElementById('startBtn').addEventListener('click', () => NUSA.Game.startChapter(0));
  },

  chapterScreen(state) {
    const ch = NUSA.CHAPTERS[state.chapter];
    this.overlay(
      '<div class="kicker">CHAPTER ' + (state.chapter + 1) + ' OF ' + NUSA.CHAPTERS.length + '</div>' +
      '<h2>' + ch.name + '</h2><p>' + ch.intro + '</p>' +
      '<div class="row"><button class="primary" id="goBtn">▶ &nbsp;To Battle</button></div>');
    document.getElementById('goBtn').addEventListener('click', () => NUSA.Game.beginBattle());
  },

  endScreen(state, won) {
    const last = state.chapter >= NUSA.CHAPTERS.length - 1;
    if (won && last) {
      this.overlay(
        '<div class="kicker">THE GREAT LANTERN BURNS AGAIN</div><h2>🏮 VICTORY</h2>' +
        '<p>Umbra\u2019s host is scattered and every village lantern in the archipelago ' +
        'answers the great light. The Barisan Lentera stands undefeated in ' +
        state.totalRounds + ' rounds of war.</p>' +
        '<div class="row"><button class="primary" id="againBtn">↺ &nbsp;Play the Campaign Again</button></div>');
    } else if (won) {
      this.overlay(
        '<div class="kicker">CHAPTER ' + (state.chapter + 1) + ' COMPLETE</div><h2>⚔ Map Cleared</h2>' +
        '<p>The Shadow Host breaks and flees into the dark. Your guards mend their ' +
        'wounds, refill their lanterns, and march on.</p>' +
        '<div class="row"><button class="primary" id="nextBtn">▶ &nbsp;Next Chapter</button></div>');
    } else {
      this.overlay(
        '<div class="kicker">THE LIGHTS GO OUT</div><h2>🌑 Defeat</h2>' +
        '<p>The last lantern guard falls and the terraces go dark. ' +
        'Reposition, use cover, and try the map again — tactics rewards patience.</p>' +
        '<div class="row"><button class="primary" id="retryBtn">↺ &nbsp;Retry Chapter</button></div>');
    }
    const bind = (id, fn) => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', fn);
    };
    bind('againBtn', () => NUSA.Game.startChapter(0));
    bind('nextBtn', () => NUSA.Game.startChapter(state.chapter + 1));
    bind('retryBtn', () => NUSA.Game.startChapter(state.chapter));
  },
};
