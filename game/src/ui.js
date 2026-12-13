// Side panels and overlays: turn-order chips, the selected unit card
// (level, XP, both abilities), order buttons, the battle forecast, war
// journal, and the title / mission / mode / victory (with S/A/B rank) /
// defeat screens.
'use strict';

NUSA.UI = {
  el(id) { return document.getElementById(id); },

  objectiveText(state) {
    const map = state.map;
    const foes = state.units.filter(u => u.hp > 0 && u.side === 'foe').length;
    if (state.mode === 'endless')
      return '≋ <b>Endless — survive wave ' + state.wave + '</b> · ' + foes + ' foes left';
    if (state.objective === 'defend') {
      const lantern = state.units.find(u => u.cls === 'lantern');
      return '◆ <b>Defend the Great Lantern</b> · survive to round ' +
        ((map.defendRounds || 6) + 1) + ' (now ' + state.round + ') · lantern ' +
        (lantern ? lantern.hp + '/' + lantern.maxHp + ' HP' : 'gone');
    }
    if (state.objective === 'seize')
      return '⚑ <b>Seize the fort gate</b> — stand a guard on the glowing tile';
    if (state.objective === 'escape')
      return '➤ <b>Escape to the boats</b> · ' + state.escapedCount + '/' +
        map.escapeNeed + ' escaped';
    return foes > 0
      ? '◎ <b>Rout the Shadow Host</b> · ' + foes + ' left'
      : '◎ Objective complete — <b>map cleared!</b>';
  },

  refresh(state) {
    const map = state.map;
    this.el('chapterInfo').innerHTML = state.mode === 'campaign'
      ? 'Mission <b>' + (state.chapter + 1) + '/' + NUSA.CHAPTERS.length +
        '</b> · <b>' + map.name + '</b>'
      : '<b>' + state.mode.toUpperCase() + '</b> · seed <b>' + state.seed + '</b>' +
        (state.mode === 'endless' ? ' · wave <b>' + state.wave + '</b>' : '') +
        ' · ' + map.weather;
    this.el('roundPill').innerHTML = 'Round <b>' + state.round + '</b>';
    const allies = state.units.filter(u => u.hp > 0 && !u.escaped &&
      u.side === 'ally' && u.cls !== 'lantern').length;
    const foes = state.units.filter(u => u.hp > 0 && u.side === 'foe').length;
    this.el('armyPill').innerHTML =
      'Lantern Guard <b>' + allies + '</b> · Shadow Host <b>' + foes + '</b>';
    const phase = this.el('phasePill');
    phase.textContent = state.phase === 'player' ? 'YOUR TURN' :
      state.phase === 'enemy' ? 'SHADOW TURN' : 'BATTLE OVER';
    phase.className = 'pill ' + (state.phase === 'player' ? 'player' : 'enemy');
    this.el('endTurnBtn').disabled = state.phase !== 'player' || state.busy;
    this.el('objective').innerHTML = this.objectiveText(state);
    this.turnOrder(state);
    this.unitCard(state);
    this.actions(state);
  },

  turnOrder(state) {
    const order = [...state.units].filter(u => u.hp > 0 && !u.escaped)
      .sort((a, b) => b.spd - a.spd || a.id - b.id);
    this.el('turnOrder').innerHTML = order.map(u => {
      const cls = NUSA.CLASSES[u.cls];
      const classes = ['chip', u.side === 'ally' ? 'ally' : 'foe',
        u.acted ? 'done' : '', state.selected === u ? 'active' : ''].join(' ');
      return '<div class="' + classes + '" title="' + u.name + ' — ' + cls.title +
        (u.side === 'ally' && u.cls !== 'lantern' ? ' · Lv' + u.level : '') +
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
    if (u.slowed) status.push('❄ slowed — half move');
    if (u.frightened) status.push('🦁 frightened — −3 ATK');
    if (state.movedThisTurn && state.movedThisTurn.has(u.id)) status.push('moved');
    if (u.acted && u.cls !== 'lantern') status.push('✓ acted');
    const abilities = cls.abilities || [cls.ability];
    const abilityHtml = abilities.map((ab, i) =>
      '<div id="abilityText"><b>' + (cls.abilities ? (i === 0 ? '✦ ' : '✧ ') : '') +
      ab.name + '</b> (' + ab.cost + ' MP) — ' +
      ab.text.split(': ').slice(1).join(': ') + '</div>').join('');
    body.innerHTML =
      '<div class="name">' + cls.glyph + ' ' + u.name +
      (u.side === 'ally' && u.cls !== 'lantern'
        ? ' <span style="color:#ffd98a;font-size:13px">Lv' + u.level + '</span>' : '') +
      '</div>' +
      '<div class="cls">' + cls.title.toUpperCase() + ' · ' + terr.name.toUpperCase() +
      ' · SPD ' + u.spd + '</div>' +
      '<div class="bar"><i style="width:' + (100 * u.hp / u.maxHp) + '%"></i></div>' +
      '<div style="font-size:11px;color:#b9c2d8">HP ' + u.hp + ' / ' + u.maxHp +
      ' &nbsp;·&nbsp; MP ' + u.mp + ' / ' + u.maxMp +
      (u.side === 'ally' && u.cls !== 'lantern'
        ? ' &nbsp;·&nbsp; XP ' + u.xp + '/100' : '') + '</div>' +
      '<div class="bar mp"><i style="width:' + (100 * u.mp / Math.max(1, u.maxMp)) + '%"></i></div>' +
      (u.side === 'ally' && u.cls !== 'lantern'
        ? '<div class="bar xp"><i style="width:' + u.xp + '%"></i></div>' : '') +
      '<div class="statgrid">' +
      '<div class="stat"><b>' + (u.atk - (u.frightened ? 3 : 0)) + '</b><span>ATTACK</span></div>' +
      '<div class="stat"><b>' + u.def + '</b><span>DEFENSE</span></div>' +
      '<div class="stat"><b>' + u.move + '</b><span>MOVE</span></div>' +
      '<div class="stat"><b>' + lo + '–' + hi + '</b><span>RANGE</span></div></div>' +
      (terrFx.length || status.length
        ? '<div class="terr">' +
          [terrFx.join(' · '), status.join(' · ')].filter(Boolean).join(' — ') +
          '</div>' : '') +
      abilityHtml;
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
    if (!u || state.phase !== 'player' || u.cls === 'lantern') {
      box.innerHTML = btn('⚔ Attack', 'attack', false) + btn('✦ Ability', 'ability0', false) +
        btn('✧ Ability 2', 'ability1', false) + btn('🛡 Wait', 'wait', false) + danger;
    } else {
      const abs = NUSA.CLASSES[u.cls].abilities;
      box.innerHTML =
        btn('⚔ Attack', 'attack', !u.acted, 'Strike a foe in range (A)') +
        btn('✦ ' + abs[0].name, 'ability0', !u.acted && u.mp >= abs[0].cost,
          abs[0].text + ' (F)') +
        btn('✧ ' + abs[1].name, 'ability1', !u.acted && u.mp >= abs[1].cost,
          abs[1].text + ' (G)') +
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
      (terr.cover && !(state.pendingOpts && state.pendingOpts.ignoreCover)
        ? ' <span class="bad">(' + terr.name + ' cover −' + terr.cover + '%)</span>' : '') +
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
      '<p style="margin:4px 0 8px">Eight lantern guards. Six missions that end. ' +
      'Position on hills and in teak forest, preview every strike before you commit, ' +
      'level up between missions — and keep the last light burning.</p>' +
      '<div class="features"><span>⚔ 8 classes</span><span>✦ 16 abilities</span>' +
      '<span>☾ 7 enemy kinds + boss Umbra</span><span>◆ 6 campaign missions</span>' +
      '<span>defend · seize · escape</span><span>★ XP &amp; S-rank</span></div>' +
      '<div class="roster">' + roster + '</div>' +
      '<div class="modes">' +
      '<button class="primary" id="campaignBtn">▶ Campaign — 6 missions</button>' +
      '<button id="skirmishBtn">⚔ Skirmish — seeded map</button>' +
      '<button id="dailyBtn">▦ Daily — today\u2019s seed</button>' +
      '<button id="endlessBtn">≋ Endless — rising waves</button></div>' +
      '<p style="font-size:12px;color:#93a3c0;margin:8px 0 0">Click a unit → blue tiles move, ' +
      'red tiles strike · F/G abilities · D danger zone · Tab next · Space end turn</p>');
    const bind = (id, fn) => document.getElementById(id).addEventListener('click', fn);
    bind('campaignBtn', () => NUSA.Game.startChapter(0, true));
    bind('skirmishBtn', () => NUSA.Game.startMode('skirmish'));
    bind('dailyBtn', () => NUSA.Game.startMode('daily'));
    bind('endlessBtn', () => NUSA.Game.startMode('endless'));
  },

  chapterScreen(state) {
    const ch = NUSA.CHAPTERS[state.chapter];
    const levels = NUSA.ROSTER.map((r, i) =>
      r.name + ' Lv' + NUSA.Game.progress[i].level).join(' · ');
    this.overlay(
      '<div class="kicker">MISSION ' + (state.chapter + 1) + ' OF ' + NUSA.CHAPTERS.length +
      ' · ' + ch.weather.toUpperCase() + '</div>' +
      '<h2>' + ch.name + '</h2><p>' + ch.intro + '</p>' +
      '<p style="font-size:13px;color:#ffd98a">' + this.objectiveText(state) +
      '<br><span style="color:#93a3c0">' + levels + '</span></p>' +
      '<div class="row"><button class="primary" id="goBtn">▶ &nbsp;To Battle</button></div>');
    document.getElementById('goBtn').addEventListener('click', () => NUSA.Game.beginBattle());
  },

  modeScreen(state) {
    const titles = { skirmish: '⚔ Skirmish', daily: '📅 Daily Challenge', endless: '🌊 Endless' };
    const blurbs = {
      skirmish: 'A seeded battlefield — river, bridge, forest and fort corners. Rout the Shadow Host.',
      daily: 'Today\u2019s seed (' + state.seed + '): the same battlefield for every commander today. Rout the host.',
      endless: 'Wave after wave of the Shadow Host, each tougher than the last. How many waves can the lanterns survive?',
    };
    this.overlay(
      '<div class="kicker">' + state.mode.toUpperCase() + ' · SEED ' + state.seed +
      ' · ' + state.weather.toUpperCase() + '</div>' +
      '<h2>' + titles[state.mode] + '</h2><p>' + blurbs[state.mode] + '</p>' +
      '<p style="font-size:13px;color:#ffd98a">' + this.objectiveText(state) + '</p>' +
      '<div class="row"><button class="primary" id="goBtn">▶ &nbsp;To Battle</button></div>');
    document.getElementById('goBtn').addEventListener('click', () => NUSA.Game.beginBattle());
  },

  endScreen(state, won) {
    const r = state.rankResult || NUSA.Game.computeRank(won);
    const rankHtml = won
      ? '<div class="rankwrap"><div class="rankbig rank' + r.rank + '">' + r.rank + '</div>' +
        '<div class="rankstats">Score <b>' + r.score + '</b> · ' + r.alive + '/' + r.total +
        ' guards standing · ' + r.hpPct + '% HP left<br>Finished round <b>' + r.rounds +
        '</b> (par ' + r.par + ') · +40 XP to every survivor</div></div>'
      : '';
    const last = state.chapter >= NUSA.CHAPTERS.length - 1;
    let html;
    if (won && state.mode === 'campaign' && last) {
      html = '<div class="kicker">THE GREAT LANTERN BURNS AGAIN</div><h2>🏮 VICTORY</h2>' +
        rankHtml +
        '<p>Umbra\u2019s host is scattered and every village lantern in the archipelago ' +
        'answers the great light. The Barisan Lentera stands undefeated in ' +
        state.totalRounds + ' rounds of war.</p>' +
        '<div class="row"><button class="primary" id="againBtn">↺ &nbsp;Play the Campaign Again</button>' +
        '<button id="menuBtn2">Modes</button></div>';
    } else if (won && state.mode === 'campaign') {
      html = '<div class="kicker">MISSION ' + (state.chapter + 1) + ' COMPLETE</div>' +
        '<h2>⚔ ' + state.map.name + ' — Cleared</h2>' + rankHtml +
        '<p>Your guards mend their wounds, refill their lanterns, and march on — ' +
        'stronger than before.</p>' +
        '<div class="row"><button class="primary" id="nextBtn">▶ &nbsp;Next Mission</button></div>';
    } else if (won) {
      html = '<div class="kicker">' + state.mode.toUpperCase() + ' COMPLETE · SEED ' +
        state.seed + '</div><h2>🏮 Victory</h2>' + rankHtml +
        '<p>The Shadow Host breaks and flees into the dark.</p>' +
        '<div class="row"><button class="primary" id="againBtn">↺ &nbsp;Play Again</button>' +
        '<button id="menuBtn2">Modes</button></div>';
    } else {
      const why = state.objective === 'defend' ? 'The great lantern is snuffed and the terraces go dark.'
        : state.mode === 'endless' ? 'The lanterns held for ' + state.wave + ' wave(s) before the dark closed in.'
        : 'The last lantern guard falls and the terraces go dark.';
      html = '<div class="kicker">THE LIGHTS GO OUT</div><h2>🌑 Defeat</h2>' +
        '<p>' + why + ' Reposition, use cover and the danger zone, and try again — ' +
        'tactics rewards patience.</p>' +
        '<div class="row"><button class="primary" id="retryBtn">↺ &nbsp;Retry</button>' +
        '<button id="menuBtn2">Modes</button></div>';
    }
    this.overlay(html);
    const bind = (id, fn) => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', fn);
    };
    bind('againBtn', () => state.mode === 'campaign'
      ? NUSA.Game.startChapter(0, true) : NUSA.Game.startMode(state.mode));
    bind('nextBtn', () => NUSA.Game.startChapter(state.chapter + 1));
    bind('retryBtn', () => NUSA.Game.retryBattle());
    bind('menuBtn2', () => document.getElementById('menuBtn').click());
  },
};
