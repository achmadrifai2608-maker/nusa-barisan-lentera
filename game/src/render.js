// Canvas rendering: painterly terrain tiles (terraces, teak forest, river,
// villages, stone fort), lantern-glow lighting, movement/threat overlays,
// hand-drawn unit figures with a distinct silhouette per class, particles
// and floating combat text. The board is 12×9 tiles of 84px.
'use strict';

NUSA.TILE = 84;

// Deterministic per-tile variation so the map looks hand-painted, not tiled.
NUSA.tileRand = function (x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
};

NUSA.drawBoard = function (ctx, state) {
  const T = NUSA.TILE;
  for (let y = 0; y < state.height; y++)
    for (let x = 0; x < state.width; x++)
      NUSA.drawTerrain(ctx, state, x, y);
  // Soft grid that never hides the board.
  ctx.strokeStyle = 'rgba(20,26,18,0.18)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= state.width; x++) {
    ctx.beginPath(); ctx.moveTo(x * T + .5, 0); ctx.lineTo(x * T + .5, state.height * T); ctx.stroke();
  }
  for (let y = 0; y <= state.height; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * T + .5); ctx.lineTo(state.width * T, y * T + .5); ctx.stroke();
  }
  NUSA.drawOverlays(ctx, state);
  const sorted = [...state.units].filter(u => u.hp > 0)
    .sort((a, b) => (a.py ?? a.y) - (b.py ?? b.y));
  for (const u of sorted) NUSA.drawUnit(ctx, state, u);
  NUSA.drawEffects(ctx, state);
  // Dusk vignette + lantern warmth.
  const vg = ctx.createRadialGradient(504, 340, 260, 504, 378, 760);
  vg.addColorStop(0, 'rgba(255,190,90,0.05)');
  vg.addColorStop(1, 'rgba(8,10,24,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, state.width * T, state.height * T);
};

NUSA.drawTerrain = function (ctx, state, x, y) {
  const T = NUSA.TILE, px = x * T, py = y * T;
  const ch = state.rows[y][x];
  const r = (s) => NUSA.tileRand(x, y, s);
  const grad = (c1, c2) => {
    const g = ctx.createLinearGradient(px, py, px, py + T);
    g.addColorStop(0, c1); g.addColorStop(1, c2); return g;
  };
  if (ch === '~') {
    ctx.fillStyle = grad('#2e6b8f', '#1d4a6e');
    ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = 'rgba(190,230,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 26 + Math.sin(state.time / 700 + x + i) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.bezierCurveTo(px + 26, wy - 6, px + 52, wy + 6, px + T - 6, wy - 2);
      ctx.stroke();
    }
    return;
  }
  // Base ground: ricefield greens with terrace banding.
  const hueShift = (r(1) - .5) * 14;
  ctx.fillStyle = grad(`hsl(${96 + hueShift},42%,${34 + r(2) * 6}%)`,
                       `hsl(${100 + hueShift},46%,${26 + r(3) * 5}%)`);
  ctx.fillRect(px, py, T, T);
  ctx.strokeStyle = 'rgba(240,255,200,0.13)';
  ctx.lineWidth = 3;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px, py + i * T / 4 + (r(i) - .5) * 6);
    ctx.quadraticCurveTo(px + T / 2, py + i * T / 4 + 7, px + T, py + i * T / 4 + (r(i + 4) - .5) * 6);
    ctx.stroke();
  }
  // Grass tufts.
  ctx.strokeStyle = 'rgba(210,240,150,0.35)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    const gx = px + 6 + r(10 + i) * (T - 12), gy = py + 10 + r(20 + i) * (T - 16);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
  }
  if (ch === 'r' || ch === 'b') {
    ctx.fillStyle = ch === 'b' ? '#8a6a44' : '#b99a68';
    ctx.fillRect(px + 14, py, T - 28, T);
    ctx.fillStyle = 'rgba(90,64,36,0.55)';
    if (ch === 'b') for (let i = 0; i < 6; i++) ctx.fillRect(px + 12, py + 4 + i * 14, T - 24, 3);
    else for (let i = 0; i < 9; i++)
      ctx.fillRect(px + 20 + r(30 + i) * (T - 44), py + r(40 + i) * T, 5, 3);
    if (ch === 'b') { // bridge over the river band
      ctx.fillStyle = '#2e6b8f'; ctx.fillRect(px, py, 14, T); ctx.fillRect(px + T - 14, py, 14, T);
      ctx.fillStyle = '#6e5232';
      ctx.fillRect(px + 10, py, 5, T); ctx.fillRect(px + T - 15, py, 5, T);
    }
  }
  if (ch === 'f') {
    for (let i = 0; i < 4; i++) {
      const tx = px + 16 + r(50 + i) * (T - 32), ty = py + 26 + r(60 + i) * (T - 34);
      const s = 0.8 + r(70 + i) * 0.55;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(tx + 4, ty + 16 * s, 15 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d4226';
      ctx.fillRect(tx - 2.5 * s, ty, 5 * s, 17 * s);
      for (const [ox, oy, rad, col] of [[0, -12, 17, '#2c5a2e'], [-10, -4, 12, '#35703a'],
                                        [10, -4, 12, '#2a552c'], [0, -20, 12, '#418544']]) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(tx + ox * s, ty + oy * s, rad * s, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(190,255,170,0.35)';
      ctx.beginPath(); ctx.arc(tx - 5 * s, ty - 18 * s, 5 * s, 0, 7); ctx.fill();
    }
  }
  if (ch === 'h' || ch === 'm') {
    const peak = ch === 'm' ? 8 : 22;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(px + T / 2 + 5, py + T - 12, 30, 8, 0, 0, 7); ctx.fill();
    const g = ctx.createLinearGradient(px, py + peak, px, py + T);
    g.addColorStop(0, ch === 'm' ? '#9aa3b5' : '#7d9a52');
    g.addColorStop(1, ch === 'm' ? '#5c6474' : '#4d6e35');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + T - 8); ctx.lineTo(px + T / 2, py + peak);
    ctx.lineTo(px + T - 8, py + T - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(px + T / 2 - 9, py + peak + 13); ctx.lineTo(px + T / 2, py + peak);
    ctx.lineTo(px + T / 2 + 9, py + peak + 13);
    ctx.lineTo(px + T / 2 + 3, py + peak + 9); ctx.lineTo(px + T / 2 - 3, py + peak + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▲ +RNG', px + T / 2, py + T - 14);
  }
  if (ch === 'v') {
    for (const [ox, oy, s] of [[14, 30, 1], [46, 44, 0.8]]) {
      const hx = px + ox, hy = py + oy;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(hx + 16 * s, hy + 30 * s, 20 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8d9b8'; ctx.fillRect(hx, hy + 12 * s, 32 * s, 19 * s);
      ctx.fillStyle = '#a34a2e';
      ctx.beginPath();
      ctx.moveTo(hx - 4 * s, hy + 13 * s); ctx.lineTo(hx + 16 * s, hy - 6 * s);
      ctx.lineTo(hx + 36 * s, hy + 13 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d4226'; ctx.fillRect(hx + 12 * s, hy + 19 * s, 8 * s, 12 * s);
      const glow = 0.65 + Math.sin(state.time / 420 + x * 2 + y) * 0.2;
      ctx.fillStyle = `rgba(255,205,110,${glow})`;
      ctx.beginPath(); ctx.arc(hx + 27 * s, hy + 17 * s, 3.4 * s, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#b8ffb0'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✚ heal', px + T / 2, py + 16);
  }
  if (ch === 't') {
    ctx.fillStyle = grad('#8d94a6', '#646b7d');
    ctx.fillRect(px + 3, py + 3, T - 6, T - 6);
    ctx.strokeStyle = 'rgba(30,34,46,0.5)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + 3, py + 3 + i * (T - 6) / 4);
      ctx.lineTo(px + T - 3, py + 3 + i * (T - 6) / 4); ctx.stroke();
    }
    ctx.fillStyle = '#767e92';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 20, py + 2, 12, 10);
    const glow = 0.6 + Math.sin(state.time / 380 + x) * 0.25;
    ctx.fillStyle = `rgba(255,190,90,${glow})`;
    ctx.beginPath(); ctx.arc(px + T / 2, py + 24, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FORT +3 DEF', px + T / 2, py + T - 10);
  }
};

NUSA.drawOverlays = function (ctx, state) {
  const T = NUSA.TILE;
  const tile = (x, y, fill, stroke) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2;
      ctx.strokeRect(x * T + 2, y * T + 2, T - 4, T - 4); }
  };
  if (state.reach) for (const t of state.reach.values())
    tile(t.x, t.y, 'rgba(90,170,255,0.34)', 'rgba(170,220,255,0.75)');
  if (state.threat) for (const k of state.threat) {
    if (state.reach && state.reach.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    tile(x, y, 'rgba(224,80,60,0.30)', 'rgba(255,150,130,0.55)');
  }
  if (state.aimTiles) for (const k of state.aimTiles) {
    const [x, y] = k.split(',').map(Number);
    tile(x, y, 'rgba(255,170,60,0.30)', 'rgba(255,220,150,0.9)');
  }
  if (state.pathPreview && state.pathPreview.length) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
    ctx.beginPath();
    const s = state.selected;
    ctx.moveTo((s.x + .5) * T, (s.y + .5) * T);
    for (const p of state.pathPreview) ctx.lineTo((p.x + .5) * T, (p.y + .5) * T);
    ctx.stroke(); ctx.setLineDash([]);
  }
  const cur = state.cursor || state.hover;
  if (cur && state.phase === 'player') {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
    const x = cur.x * T, y = cur.y * T, c = 16;
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + T, y, -1, 1], [x, y + T, 1, -1], [x + T, y + T, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 3, cy + dy * c); ctx.lineTo(cx + dx * 3, cy + dy * 3);
      ctx.lineTo(cx + dx * c, cy + dy * 3); ctx.stroke();
    }
  }
};

// One hand-drawn figure per class: armour, weapon and headgear differ so
// classes read by silhouette alone, allies in teal-and-brass with a lit
// lantern, the Shadow Host in ash-violet with ember eyes.
NUSA.drawUnit = function (ctx, state, u) {
  const T = NUSA.TILE;
  const cx = ((u.px ?? u.x) + .5) * T, cy = ((u.py ?? u.y) + .5) * T;
  const ally = u.side === 'ally';
  const boss = !!NUSA.CLASSES[u.cls].boss;
  const s = boss ? 1.28 : 1;
  const bob = Math.sin(state.time / 480 + u.id * 1.7) * 1.6;
  const flash = u.flashUntil && state.time < u.flashUntil;
  const main = flash ? '#ffffff' : ally ? '#1f7a72' : '#4a3566';
  const trim = flash ? '#ffffff' : ally ? '#e8b34d' : '#c65a3a';
  const cloth = flash ? '#ffffff' : ally ? '#2e9e8f' : '#5d4478';
  const skin = flash ? '#fff' : ally ? '#e8b98d' : '#9a8fb0';

  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 30 * s, 24 * s, 7 * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = ally ? 'rgba(110,230,190,0.9)' : 'rgba(255,110,85,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 29 * s, 26 * s, 8.5 * s, 0, 0, 7); ctx.stroke();
  if (state.selected === u) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.5;
    const pulse = 30 + Math.sin(state.time / 200) * 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 29 * s, pulse, 10, 0, 0, 7); ctx.stroke();
  }
  if (ally && !u.acted && state.phase === 'player') {
    const glow = 0.5 + Math.sin(state.time / 300 + u.id) * 0.3;
    ctx.fillStyle = `rgba(255,205,110,${glow})`;
    ctx.beginPath(); ctx.arc(cx + 24, cy - 26 + bob, 4.5, 0, 7); ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  if (u.acted && ally) ctx.globalAlpha = 0.62;
  const robe = (w, h, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-w, 28); ctx.quadraticCurveTo(-w * .72, -h * .4, -w * .45, -h);
    ctx.lineTo(w * .45, -h); ctx.quadraticCurveTo(w * .72, -h * .4, w, 28);
    ctx.closePath(); ctx.fill();
  };
  const head = (y) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, y, 9.5, 0, 7); ctx.fill();
    ctx.fillStyle = ally ? '#2a2a33' : '#ff7a4d';
    ctx.beginPath(); ctx.arc(-3.4, y + 1, 1.5, 0, 7); ctx.arc(3.4, y + 1, 1.5, 0, 7); ctx.fill();
  };
  const blade = (x, y, len, ang) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = '#dfe6f2';
    ctx.beginPath(); ctx.moveTo(-2.4, 0); ctx.lineTo(0, -len); ctx.lineTo(2.4, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-5, 0, 10, 3.4);
    ctx.fillStyle = '#5d4226'; ctx.fillRect(-1.8, 3.4, 3.6, 8);
    ctx.restore();
  };

  switch (u.cls) {
    case 'knight': case 'brute': {
      robe(19, 6, main);
      ctx.fillStyle = trim; ctx.fillRect(-13, -8, 26, 7);          // breastplate band
      ctx.fillStyle = ally ? '#c8d2e2' : '#6e5a86';                // pauldrons
      ctx.beginPath(); ctx.arc(-15, -4, 8, 0, 7); ctx.arc(15, -4, 8, 0, 7); ctx.fill();
      head(-16);
      ctx.fillStyle = trim;                                        // helm + plume
      ctx.beginPath(); ctx.arc(0, -19, 10.5, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2, -29); ctx.quadraticCurveTo(10, -38, 15, -28);
      ctx.quadraticCurveTo(6, -27, 2, -24); ctx.closePath(); ctx.fill();
      // Tower shield with lantern sigil.
      ctx.fillStyle = ally ? '#175e57' : '#3a2a52';
      ctx.beginPath();
      ctx.moveTo(-30, -8); ctx.lineTo(-13, -8); ctx.lineTo(-13, 16);
      ctx.quadraticCurveTo(-21, 27, -30, 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = trim; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(-21.5, 3, 4.6, 0, 7); ctx.fill();
      blade(21, 6, 30, 0.5);
      break;
    }
    case 'spear': case 'stalker': {
      robe(15, 4, cloth);
      ctx.strokeStyle = trim; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-9, 8); ctx.lineTo(10, -4); ctx.stroke(); // sash
      head(-15);
      ctx.fillStyle = main;                                        // hood / headband
      ctx.beginPath(); ctx.arc(0, -17, 10.5, Math.PI * .95, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(-10.5, -19, 21, 4);
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.6;            // long spear
      ctx.beginPath(); ctx.moveTo(16, 26); ctx.lineTo(26, -34); ctx.stroke();
      ctx.fillStyle = '#dfe6f2';
      ctx.beginPath(); ctx.moveTo(22.5, -32); ctx.lineTo(27.5, -46); ctx.lineTo(30, -31);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = trim;                                        // pennant
      ctx.beginPath(); ctx.moveTo(25, -30); ctx.lineTo(38, -25); ctx.lineTo(25, -20);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer': case 'crossbow': {
      robe(14, 4, cloth);
      head(-15);
      ctx.fillStyle = main;                                        // hood peak
      ctx.beginPath(); ctx.moveTo(-10, -18); ctx.quadraticCurveTo(0, -34, 12, -20);
      ctx.quadraticCurveTo(0, -14, -10, -18); ctx.fill();
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 4;              // bow arc
      ctx.beginPath(); ctx.arc(17, -4, 21, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.4;
      const bx = 17 + Math.cos(1.25) * 21, by = Math.sin(1.25) * 21;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(9, -4); ctx.lineTo(bx, -4 + by); ctx.stroke();
      ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 2.4;            // nocked arrow
      ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(34, -4); ctx.stroke();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.moveTo(34, -7); ctx.lineTo(41, -4); ctx.lineTo(34, -1);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a6a44'; ctx.fillRect(-17, -12, 6, 20);    // quiver
      break;
    }
    case 'mage': case 'hexer': {
      robe(17, 8, main);
      ctx.fillStyle = trim;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, -2 + i * 9, 2.4, 0, 7); ctx.fill(); }
      head(-16);
      ctx.fillStyle = main;                                        // tall pointed hat
      ctx.beginPath(); ctx.moveTo(-13, -21); ctx.quadraticCurveTo(-2, -46, 9, -48);
      ctx.quadraticCurveTo(6, -34, 13, -21); ctx.closePath(); ctx.fill();
      ctx.fillStyle = trim; ctx.fillRect(-14, -23, 28, 4.6);
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.6;            // staff
      ctx.beginPath(); ctx.moveTo(19, 27); ctx.lineTo(23, -26); ctx.stroke();
      const orbGlow = 0.7 + Math.sin(state.time / 260 + u.id * 2) * 0.3;
      ctx.fillStyle = ally ? `rgba(255,170,70,${orbGlow})` : `rgba(190,120,255,${orbGlow})`;
      ctx.beginPath(); ctx.arc(23.5, -31, 7, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(21.5, -33.5, 2.2, 0, 7); ctx.fill();
      break;
    }
    case 'healer': {
      robe(16, 6, '#e8f2ec');
      ctx.fillStyle = '#2e9e8f'; ctx.fillRect(-16, 14, 32, 6);
      head(-15);
      ctx.strokeStyle = '#2e9e8f'; ctx.lineWidth = 4;              // circlet
      ctx.beginPath(); ctx.arc(0, -18, 10, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(0, -27, 3.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#2e9e8f';                                   // tide cross
      ctx.fillRect(-2.4, -6, 4.8, 15); ctx.fillRect(-7, -1.5, 14, 4.8);
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.2;            // lantern staff
      ctx.beginPath(); ctx.moveTo(18, 27); ctx.lineTo(20, -20); ctx.stroke();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(14, -29, 12, 4);
      const lg = 0.65 + Math.sin(state.time / 340) * 0.3;
      ctx.fillStyle = `rgba(255,215,130,${lg})`;
      ctx.beginPath(); ctx.arc(20, -19, 5.6, 0, 7); ctx.fill();
      break;
    }
    case 'scout': {
      // Kuda horse with rider: body, neck, legs, tail, saddle blanket.
      ctx.fillStyle = flash ? '#fff' : '#8a5f3c';
      ctx.beginPath(); ctx.ellipse(0, 12, 24, 11, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.quadraticCurveTo(24, -8, 32, -10);
      ctx.lineTo(36, -2); ctx.quadraticCurveTo(28, 4, 22, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d3f24';
      ctx.beginPath(); ctx.moveTo(16, 2); ctx.quadraticCurveTo(24, -12, 30, -13);
      ctx.quadraticCurveTo(22, -4, 20, 6); ctx.closePath(); ctx.fill();   // mane
      ctx.beginPath(); ctx.moveTo(-22, 6); ctx.quadraticCurveTo(-32, 16, -28, 28);
      ctx.quadraticCurveTo(-22, 20, -18, 12); ctx.closePath(); ctx.fill(); // tail
      ctx.fillStyle = '#7a5230';
      for (const lx of [-16, -8, 10, 18]) ctx.fillRect(lx, 18, 4.6, 13);
      ctx.fillStyle = trim; ctx.fillRect(-11, 0, 22, 10);          // saddle blanket
      robe(11, 16, cloth);                                         // rider torso
      head(-24);
      ctx.fillStyle = main;
      ctx.beginPath(); ctx.arc(0, -27, 9.5, Math.PI, 0); ctx.fill();
      blade(15, -6, 24, 0.9);
      break;
    }
    case 'warlord': {
      ctx.fillStyle = '#241636';                                   // great cape
      ctx.beginPath(); ctx.moveTo(-16, -12); ctx.quadraticCurveTo(-34, 16, -26, 30);
      ctx.lineTo(26, 30); ctx.quadraticCurveTo(34, 16, 16, -12); ctx.closePath(); ctx.fill();
      robe(18, 6, main);
      ctx.fillStyle = trim; ctx.fillRect(-13, -8, 26, 7);
      ctx.fillStyle = '#c65a3a';
      ctx.beginPath(); ctx.arc(0, 6, 5.5, 0, 7); ctx.fill();       // ember core
      head(-16);
      ctx.fillStyle = '#2a1c40';                                   // horned crown
      ctx.beginPath(); ctx.moveTo(-11, -22); ctx.lineTo(-19, -38); ctx.lineTo(-6, -28);
      ctx.lineTo(0, -40); ctx.lineTo(6, -28); ctx.lineTo(19, -38); ctx.lineTo(11, -22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7a4d';
      ctx.beginPath(); ctx.arc(0, -27, 3, 0, 7); ctx.fill();
      blade(23, 8, 36, 0.55);
      blade(-23, 8, 30, -0.55);
      break;
    }
    default: robe(15, 5, cloth); head(-15);
  }
  ctx.restore();

  // Name + HP/MP bars above the figure.
  const bw = boss ? 62 : 52, bx = cx - bw / 2, by = cy - (boss ? 66 : 52) + bob;
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const label = u.name;
  const tw = ctx.measureText(label).width + 10;
  ctx.beginPath(); ctx.roundRect(cx - tw / 2, by - 15, tw, 14, 6); ctx.fill();
  ctx.fillStyle = ally ? '#c9f2e4' : '#ffd2c8';
  ctx.fillText(label, cx, by - 4.5);
  ctx.fillStyle = 'rgba(10,14,24,0.8)';
  ctx.beginPath(); ctx.roundRect(bx - 1, by, bw + 2, 8, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > .5 ? '#63c96e' : frac > .25 ? '#e8b34d' : '#e05a4d';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(bx, by + 1, bw * frac, 6, 3); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9.5px sans-serif';
  ctx.fillText(u.hp + '/' + u.maxHp, cx, by + 7.5);
  if (u.guarding || u.braced) {
    ctx.font = '13px sans-serif';
    ctx.fillText(u.guarding ? '🛡' : '⚔', cx + bw / 2 + 9, by + 8);
  }
};

NUSA.drawEffects = function (ctx, state) {
  const T = NUSA.TILE;
  for (const e of state.effects) {
    const age = (state.time - e.born) / e.life;
    if (age >= 1) continue;
    const x = (e.x + .5) * T, y = (e.y + .5) * T;
    if (e.kind === 'burst') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + e.seed;
        const d = age * 44;
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - age;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - age * 16, 4.5 * (1 - age) + 1, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (e.kind === 'ring') {
      ctx.strokeStyle = e.color; ctx.globalAlpha = 1 - age; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y + 24, 12 + age * 34, 5 + age * 11, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.kind === 'slash') {
      ctx.strokeStyle = e.color; ctx.globalAlpha = 1 - age; ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 24 + age * 30, y - 30);
      ctx.quadraticCurveTo(x + 8, y, x - 6 + age * 34, y + 28);
      ctx.stroke(); ctx.globalAlpha = 1;
    } else if (e.kind === 'arrow') {
      const fx = (e.fromX + .5) * T, fy = (e.fromY + .5) * T - 18;
      const tx = x, ty = y - 18;
      const mx = fx + (tx - fx) * age, my = fy + (ty - fy) * age - Math.sin(age * Math.PI) * 46;
      ctx.strokeStyle = '#f2e3bb'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx - 12, my + 4); ctx.lineTo(mx + 6, my - 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(mx + 8, my - 2, 2.6, 0, 7); ctx.fill();
    }
  }
  for (const f of state.floaters) {
    const age = (state.time - f.born) / 1150;
    if (age >= 1) continue;
    const x = (f.x + .5) * T, y = (f.y + .5) * T - 44 - age * 40;
    ctx.globalAlpha = 1 - age * age;
    ctx.font = '900 ' + (f.big ? 30 : 21) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,12,20,0.85)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
    ctx.globalAlpha = 1;
  }
};
