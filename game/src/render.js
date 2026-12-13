// Canvas rendering: painterly terrain tiles (terraces, teak forest, river,
// villages, stone fort), lantern-glow lighting, weather (dusk / night /
// rain / fog), fireflies, objective markers (lantern, seize gate, escape
// boats), movement/threat/danger overlays, hand-drawn unit figures with a
// distinct silhouette per class (8 heroes, 7 enemy kinds, boss, lantern),
// attack lunges, projectiles, particles, floating combat text and turn
// banners. The board is 12×9 tiles of 84px.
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
  // Lantern light: every guard carries a warm pool of light into the
  // dusk; the Shadow Host smoulders faintly. Drawn under the overlays so
  // move/strike tiles stay crisp on top of the glow.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const gx = ((u.px ?? u.x) + .5) * T, gy = ((u.py ?? u.y) + .5) * T;
    const flicker = 0.9 + Math.sin(state.time / 360 + u.id * 2.1) * 0.1;
    const rad = (u.side === 'ally' ? 102 : 72) * flicker;
    const g = ctx.createRadialGradient(gx, gy, 6, gx, gy, rad);
    g.addColorStop(0, u.side === 'ally' ? 'rgba(255,190,90,0.20)' : 'rgba(255,90,60,0.10)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(gx, gy, rad, 0, 7); ctx.fill();
  }
  ctx.restore();
  NUSA.drawObjectiveMarkers(ctx, state);
  NUSA.drawOverlays(ctx, state);
  const sorted = [...state.units].filter(u => u.hp > 0 && !u.escaped)
    .sort((a, b) => (a.py ?? a.y) - (b.py ?? b.y));
  for (const u of sorted) NUSA.drawUnit(ctx, state, u);
  NUSA.drawEffects(ctx, state);
  NUSA.drawWeather(ctx, state);
  // Dusk vignette + lantern warmth.
  const vg = ctx.createRadialGradient(504, 340, 260, 504, 378, 760);
  vg.addColorStop(0, 'rgba(255,190,90,0.05)');
  vg.addColorStop(1, 'rgba(8,10,24,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, state.width * T, state.height * T);
  NUSA.drawBanner(ctx, state);
};

// Objective markers that read at a glance: pulsing seize gate, glowing
// escape boats, and a halo around the great lantern to defend.
NUSA.drawObjectiveMarkers = function (ctx, state) {
  const T = NUSA.TILE;
  const pulse = 0.55 + Math.sin(state.time / 280) * 0.3;
  const marker = (x, y, color, label) => {
    ctx.fillStyle = color.replace('A', String(0.22 + pulse * 0.18));
    ctx.fillRect(x * T + 3, y * T + 3, T - 6, T - 6);
    ctx.strokeStyle = color.replace('A', String(0.55 + pulse * 0.4));
    ctx.lineWidth = 3;
    ctx.strokeRect(x * T + 3, y * T + 3, T - 6, T - 6);
    NUSA.labelPill(ctx, (x + .5) * T, y * T + 14, label, '#ffffff');
  };
  if (state.objective === 'seize' && state.map.seize)
    marker(state.map.seize[0], state.map.seize[1], 'rgba(255,205,80,A)', '🚩 SEIZE');
  if (state.objective === 'escape')
    for (const [x, y] of state.map.exits || [])
      marker(x, y, 'rgba(110,230,190,A)', '⛵ EXIT');
  if (state.objective === 'defend') {
    const lantern = state.units.find(u => u.cls === 'lantern' && u.hp > 0);
    if (lantern) {
      const gx = (lantern.x + .5) * T, gy = (lantern.y + .5) * T;
      const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, 120 + pulse * 26);
      g.addColorStop(0, 'rgba(255,205,110,0.4)');
      g.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(gx, gy, 146, 0, 7); ctx.fill();
      ctx.restore();
      NUSA.labelPill(ctx, gx, lantern.y * T + 12, '🏮 DEFEND', '#ffe9b8');
    }
  }
};

// Ambient life: drifting fireflies everywhere, rain streaks or fog banks
// or nightfall depending on the mission weather. Never over the UI.
NUSA.drawWeather = function (ctx, state) {
  const W = state.width * NUSA.TILE, H = state.height * NUSA.TILE;
  const t = state.time;
  ctx.save();
  // Fireflies / embers.
  for (let i = 0; i < 42; i++) {
    const fx = (NUSA.tileRand(i, 7, 3) * W + Math.sin(t / 1600 + i * 1.7) * 26 + W) % W;
    const fy = (NUSA.tileRand(i, 13, 5) * H + Math.cos(t / 1900 + i * 2.3) * 18 + H) % H;
    const glow = 0.25 + 0.55 * Math.abs(Math.sin(t / 700 + i * 2.9));
    ctx.fillStyle = 'rgba(255,220,130,' + glow.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, 7); ctx.fill();
  }
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(180,215,255,0.4)';
    ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = (NUSA.tileRand(i, 21, 9) * (W + 120) + t * 0.22) % (W + 120) - 60;
      const ry = (NUSA.tileRand(i, 31, 11) * H + t * 0.55) % H;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(30,50,80,0.16)';
    ctx.fillRect(0, 0, W, H);
  } else if (state.weather === 'fog') {
    for (let i = 0; i < 7; i++) {
      const fy = (i / 7) * H + Math.sin(t / 2400 + i * 2) * 16;
      const fx = ((t * 0.012 * (i % 2 ? 1 : -1) + i * 260) % (W + 500) + W + 500) % (W + 500) - 250;
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 270);
      g.addColorStop(0, 'rgba(215,228,240,0.20)');
      g.addColorStop(1, 'rgba(215,228,240,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(fx, fy, 270, 62, 0, 0, 7); ctx.fill();
    }
  } else if (state.weather === 'night') {
    ctx.fillStyle = 'rgba(10,14,40,0.37)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(240,245,255,0.8)';
    for (let i = 0; i < 40; i++) {
      const sx = NUSA.tileRand(i, 41, 13) * W, sy = NUSA.tileRand(i, 43, 17) * H * 0.5;
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t / 900 + i));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else { // dusk
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,140,70,0.10)');
    g.addColorStop(1, 'rgba(60,30,80,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
};

// Turn / objective banner sweeping across the top of the board.
NUSA.drawBanner = function (ctx, state) {
  const b = state.banner;
  if (!b) return;
  const age = state.time - b.born;
  if (age < 0 || age > b.life) return;
  const W = state.width * NUSA.TILE;
  const fade = Math.min(1, age / 220, (b.life - age) / 420);
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  const slide = Math.min(1, age / 260);
  const bw = 620 * slide, bx = (W - bw) / 2;
  ctx.fillStyle = 'rgba(12,18,32,0.82)';
  ctx.beginPath(); ctx.roundRect(bx, 18, bw, b.sub ? 66 : 50, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '900 27px sans-serif';
  ctx.fillText(b.text, W / 2, 52);
  if (b.sub) {
    ctx.fillStyle = '#c6cede';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(b.sub.replace(/<[^>]+>/g, ''), W / 2, 74);
  }
  ctx.restore();
};

// Terrain bonus label on a dark pill, so "+RNG" / "heal" / "+3 DEF" stay
// readable over bright ground and never merge with the neighbouring tile.
NUSA.labelPill = function (ctx, cx, cy, text, fg) {
  ctx.font = 'bold 12px sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(12,18,14,0.62)';
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - 9, w, 17, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = 'center';
  ctx.fillText(text, cx, cy + 4);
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
    // Sandy banks where the river meets land, so the water reads as a
    // carved channel instead of a blue rectangle.
    ctx.fillStyle = 'rgba(216,194,142,0.65)';
    const bank = (bx, by) => bx >= 0 && by >= 0 && bx < state.width && by < state.height &&
      state.rows[by][bx] !== '~' && state.rows[by][bx] !== 'b';
    if (bank(x - 1, y)) ctx.fillRect(px, py, 5, T);
    if (bank(x + 1, y)) ctx.fillRect(px + T - 5, py, 5, T);
    if (bank(x, y - 1)) ctx.fillRect(px, py, T, 5);
    if (bank(x, y + 1)) ctx.fillRect(px, py + T - 5, T, 5);
    return;
  }
  // Base ground: ricefield greens with terrace banding.
  const hueShift = (r(1) - .5) * 14;
  ctx.fillStyle = grad(`hsl(${96 + hueShift},42%,${34 + r(2) * 6}%)`,
                       `hsl(${100 + hueShift},46%,${26 + r(3) * 5}%)`);
  ctx.fillRect(px, py, T, T);
  // Painted ground patches break up the flat tile colour.
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i ? 'rgba(255,246,190,0.07)' : 'rgba(18,44,20,0.13)';
    ctx.beginPath();
    ctx.ellipse(px + 14 + r(80 + i) * (T - 28), py + 14 + r(90 + i) * (T - 28),
      20 + r(95 + i) * 18, 9 + r(97 + i) * 8, r(99 + i) * 3, 0, 7);
    ctx.fill();
  }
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
  if (ch === '.') {
    // Flooded sawah glints: animated water sparkles between the seedlings.
    for (let i = 0; i < 5; i++) {
      const sx = px + 8 + r(110 + i) * (T - 16), sy = py + 10 + r(120 + i) * (T - 20);
      const tw = 0.25 + 0.5 * Math.abs(Math.sin(state.time / 620 + x * 1.3 + y + i * 2.1));
      ctx.strokeStyle = 'rgba(200,240,255,' + tw.toFixed(2) + ')';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy); ctx.stroke();
    }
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
    // Layered canopy shadow + falling leaves for depth.
    ctx.fillStyle = 'rgba(10,34,16,0.28)';
    ctx.beginPath(); ctx.ellipse(px + T / 2, py + T - 10, 34, 9, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const lx = px + ((r(130 + i) * T + state.time * 0.014 * (i + 1)) % T);
      const ly = py + ((r(140 + i) * T + state.time * 0.02) % T);
      ctx.fillStyle = 'rgba(170,230,130,0.75)';
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(state.time / 500 + i * 2);
      ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.2, 0, 0, 7); ctx.fill(); ctx.restore();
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
    NUSA.labelPill(ctx, px + T / 2, py + T - 13, '▲ +RNG', '#ffd98a');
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
    NUSA.labelPill(ctx, px + T / 2, py + 13, '✚ heal', '#b8ffb0');
  }
  if (ch === 't') {
    ctx.fillStyle = grad('#8d94a6', '#646b7d');
    ctx.fillRect(px + 3, py + 3, T - 6, T - 6);
    ctx.strokeStyle = 'rgba(30,34,46,0.5)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + 3, py + 3 + i * (T - 6) / 4);
      ctx.lineTo(px + T - 3, py + 3 + i * (T - 6) / 4); ctx.stroke();
    }
    // Staggered stone courses + moss in the cracks.
    ctx.strokeStyle = 'rgba(30,34,46,0.35)';
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 3; i++) {
        const vx = px + 12 + i * 26 + (row % 2) * 12;
        ctx.beginPath(); ctx.moveTo(vx, py + 4 + row * 19);
        ctx.lineTo(vx, py + 22 + row * 19); ctx.stroke();
      }
    ctx.fillStyle = 'rgba(90,140,80,0.5)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + r(150 + i) * (T - 20), py + T - 8 - r(160 + i) * 12, 7, 3, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#767e92';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 20, py + 2, 12, 10);
    const glow = 0.6 + Math.sin(state.time / 380 + x) * 0.25;
    ctx.fillStyle = `rgba(255,190,90,${glow})`;
    ctx.beginPath(); ctx.arc(px + T / 2, py + 24, 5, 0, 7); ctx.fill();
    NUSA.labelPill(ctx, px + T / 2, py + T - 13, 'FORT +3', '#ffe9b8');
  }
};

NUSA.drawOverlays = function (ctx, state) {
  const T = NUSA.TILE;
  const tile = (x, y, fill, stroke, lw) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2;
      ctx.strokeRect(x * T + 2, y * T + 2, T - 4, T - 4); }
  };
  // Diagonal hatch: strike/danger zones read as "danger" at a glance and
  // never turn into the muddy solid wash that hid the terrain before.
  const hatch = (x, y, fill, line, stroke) => {
    tile(x, y, fill, stroke);
    ctx.save();
    ctx.beginPath(); ctx.rect(x * T + 2, y * T + 2, T - 4, T - 4); ctx.clip();
    ctx.strokeStyle = line; ctx.lineWidth = 3;
    for (let d = -T; d < T; d += 15) {
      ctx.beginPath();
      ctx.moveTo(x * T + d, y * T + T);
      ctx.lineTo(x * T + d + T, y * T);
      ctx.stroke();
    }
    ctx.restore();
  };
  const aiming = !!state.aimTiles;
  // Enemy danger zone (D): every tile any foe can strike next turn.
  if (state.showDanger && state.dangerTiles) for (const k of state.dangerTiles) {
    const [x, y] = k.split(',').map(Number);
    hatch(x, y, 'rgba(150,60,200,0.10)', 'rgba(224,140,255,0.24)', 'rgba(224,140,255,0.32)');
  }
  // Strike zone of the selected guard (red hatch), dimmed while aiming.
  if (state.threat) for (const k of state.threat) {
    if (state.reach && state.reach.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    hatch(x, y, aiming ? 'rgba(224,80,60,0.08)' : 'rgba(224,80,60,0.13)',
      aiming ? 'rgba(255,120,100,0.13)' : 'rgba(255,120,100,0.26)',
      'rgba(255,150,130,0.45)');
  }
  // Movement (solid blue) with the path cost in each tile's corner, so
  // forest/hill costs are visible before committing to a route.
  if (state.reach) for (const t of state.reach.values()) {
    tile(t.x, t.y, aiming ? 'rgba(70,160,255,0.20)' : 'rgba(70,160,255,0.32)',
      'rgba(190,228,255,0.9)');
    ctx.fillStyle = 'rgba(235,248,255,0.9)';
    ctx.beginPath(); ctx.arc((t.x + .5) * T, (t.y + .5) * T, 3.2, 0, 7); ctx.fill();
    if (t.cost > 0) {
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,24,48,0.8)';
      ctx.strokeText(t.cost, t.x * T + 6, t.y * T + 15);
      ctx.fillStyle = '#eaf6ff';
      ctx.fillText(t.cost, t.x * T + 6, t.y * T + 15);
    }
  }
  if (state.aimTiles) for (const k of state.aimTiles) {
    const [x, y] = k.split(',').map(Number);
    tile(x, y, 'rgba(255,150,40,0.24)', 'rgba(255,226,160,0.9)', 2.5);
  }
  // Blast preview: the exact tiles a volley/fireball would scorch from
  // the hovered tile, with a damage badge on every unit caught in it.
  const aimAt = state.cursor || state.hover;
  if (aimAt && state.aimTiles && state.aimTiles.has(NUSA.key(aimAt.x, aimAt.y)) &&
      (state.aimKind === 'volley' || state.aimKind === 'fireball' || state.aimKind === 'frost')) {
    const dmg = state.aimKind === 'volley' ? 7 : state.aimKind === 'fireball' ? 11 : 6;
    const shape = state.aimKind === 'volley'
      ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
      : [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of shape) {
      const x = aimAt.x + dx, y = aimAt.y + dy;
      if (x < 0 || y < 0 || x >= state.width || y >= state.height) continue;
      tile(x, y, 'rgba(255,66,28,0.48)', '#ffd98a', 3);
      const caught = NUSA.unitAt(state, x, y);
      if (caught) {
        ctx.fillStyle = caught.side === 'ally' ? '#7a2a8f' : '#a8231a';
        ctx.beginPath(); ctx.roundRect(x * T + T - 34, y * T + 4, 30, 17, 8); ctx.fill();
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('−' + dmg, x * T + T - 19, y * T + 17);
      }
    }
  }
  if (state.pathPreview && state.pathPreview.length) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
    ctx.beginPath();
    const s = state.selected;
    ctx.moveTo((s.x + .5) * T, (s.y + .5) * T);
    for (const p of state.pathPreview) ctx.lineTo((p.x + .5) * T, (p.y + .5) * T);
    ctx.stroke(); ctx.setLineDash([]);
    const end = state.pathPreview[state.pathPreview.length - 1];
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc((end.x + .5) * T, (end.y + .5) * T, 11, 0, 7); ctx.stroke();
  }
  const cur = state.cursor || state.hover;
  if (cur && state.phase === 'player') {
    const hovered = NUSA.unitAt(state, cur.x, cur.y);
    const targetable = hovered && hovered.side === 'foe' && state.selected &&
      NUSA.canHitFrom(state, state.selected, state.selected.x, state.selected.y, hovered);
    ctx.strokeStyle = targetable ? '#ff6a55' : '#ffe9a8'; ctx.lineWidth = 3.5;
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
  const lunging = u.lungeUntil && state.time < u.lungeUntil;
  const lungeK = lunging ? Math.sin((1 - (u.lungeUntil - state.time) / 320) * Math.PI) : 0;
  const cx = ((u.px ?? u.x) + .5 + (u.lungeX || 0) * lungeK) * T;
  const cy = ((u.py ?? u.y) + .5 + (u.lungeY || 0) * lungeK) * T;
  const ally = u.side === 'ally';
  const boss = !!NUSA.CLASSES[u.cls].boss;
  const s = boss ? 1.42 : u.cls === 'lantern' ? 1.25 : u.cls === 'guardian' ? 1.3 : 1.18;
  // HP bar eases toward the real value so hits visibly drain.
  if (u.displayHp == null) u.displayHp = u.hp;
  u.displayHp += (u.hp - u.displayHp) * 0.16;
  if (Math.abs(u.hp - u.displayHp) < 0.05) u.displayHp = u.hp;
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
    case 'dancer': {
      // Wayang Blade: tall shadow-puppet headdress, twin keris, sash tails.
      robe(13, 4, '#7a2a4a');
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.moveTo(-8, 10); ctx.quadraticCurveTo(-26, 22, -30, 32);
      ctx.lineTo(-14, 26); ctx.quadraticCurveTo(-10, 18, -4, 12); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, 10); ctx.quadraticCurveTo(26, 22, 30, 32);
      ctx.lineTo(14, 26); ctx.quadraticCurveTo(10, 18, 4, 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = trim; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(10, -6); ctx.stroke();
      head(-15);
      ctx.fillStyle = '#e8b34d';                                   // wayang crown
      ctx.beginPath(); ctx.moveTo(-11, -20); ctx.quadraticCurveTo(-14, -44, 0, -50);
      ctx.quadraticCurveTo(14, -44, 11, -20); ctx.quadraticCurveTo(0, -27, -11, -20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a2a4a';
      ctx.beginPath(); ctx.arc(0, -34, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(0, -34, 1.8, 0, 7); ctx.fill();
      blade(20, 2, 26, 0.95);                                      // twin keris
      blade(-20, 2, 26, -0.95);
      break;
    }
    case 'guardian': {
      // Barong Guardian: lion mane, fanged mask, bell collar, big paws.
      robe(20, 4, '#a83a2e');
      ctx.fillStyle = '#e8b34d'; ctx.fillRect(-14, -4, 28, 7);
      head(-14);
      for (let i = 0; i < 12; i++) {                               // mane spikes
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = i % 2 ? '#e8b34d' : '#c65a3a';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 13, -14 + Math.sin(a) * 13);
        ctx.lineTo(Math.cos(a) * 24, -14 + Math.sin(a) * 24);
        ctx.lineTo(Math.cos(a + 0.4) * 13, -14 + Math.sin(a + 0.4) * 13);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#f3ead8';                                   // fangs
      ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(-3.4, 1); ctx.lineTo(-1, -6);
      ctx.moveTo(6, -6); ctx.lineTo(3.4, 1); ctx.lineTo(1, -6); ctx.fill();
      ctx.fillStyle = '#ffd98a';                                   // bells
      for (const bx of [-9, 0, 9]) { ctx.beginPath(); ctx.arc(bx, 6, 3.4, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#e8d9b8';                                   // paws
      ctx.beginPath(); ctx.arc(-19, 16, 8, 0, 7); ctx.arc(19, 16, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2;
      for (const px2 of [-19, 19]) for (const o of [-4, 0, 4]) {
        ctx.beginPath(); ctx.moveTo(px2 + o, 11); ctx.lineTo(px2 + o, 20); ctx.stroke();
      }
      break;
    }
    case 'wraith': {
      // Mist Wraith: translucent tattered shroud, hollow eyes, claw hands.
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = flash ? '#fff' : '#8fa8c8';
      ctx.beginPath();
      ctx.moveTo(-15, 30); ctx.quadraticCurveTo(-18, -6, -8, -18);
      ctx.quadraticCurveTo(0, -30, 8, -18); ctx.quadraticCurveTo(18, -6, 15, 30);
      ctx.lineTo(8, 22); ctx.lineTo(3, 31); ctx.lineTo(-3, 22); ctx.lineTo(-8, 31);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#141c2c';
      ctx.beginPath(); ctx.ellipse(-4, -13, 2.6, 4, 0, 0, 7);
      ctx.ellipse(4, -13, 2.6, 4, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -4, 3, 4.6, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#c8d8ee'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const sideSign of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(sideSign * 15, 4 + i * 3);
        ctx.lineTo(sideSign * (24 + i * 2), 12 + i * 4);
        ctx.stroke();
      }
      break;
    }
    case 'bomber': {
      // Ember Bomber: soot hood, goggles, glowing ember pot on the back.
      robe(15, 4, '#5d3a2a');
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.arc(-15, -8, 10, 0, 7); ctx.fill();     // ember pot
      ctx.fillStyle = '#6b4423'; ctx.fillRect(-24, -20, 18, 5);
      const ember = 0.6 + Math.sin(state.time / 200 + u.id) * 0.35;
      ctx.fillStyle = 'rgba(255,220,130,' + ember + ')';
      ctx.beginPath(); ctx.arc(-15, -13, 4.6, 0, 7); ctx.fill();
      head(-15);
      ctx.fillStyle = main;
      ctx.beginPath(); ctx.arc(0, -18, 10.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = trim; ctx.lineWidth = 2.6;                 // goggles
      ctx.beginPath(); ctx.arc(-4, -15, 4, 0, 7); ctx.arc(4, -15, 4, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath(); ctx.arc(16, 8, 6, 0, 7); ctx.fill();        // lit cinder in hand
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(16, 6, 2.6, 0, 7); ctx.fill();
      break;
    }
    case 'cultist': {
      // Lantern Thief: dark cowl, stolen lantern in a cage, hooked staff.
      robe(15, 6, '#33244a');
      head(-15);
      ctx.fillStyle = '#241636';                                   // deep cowl
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.quadraticCurveTo(-10, -34, 4, -36);
      ctx.quadraticCurveTo(14, -30, 12, -12); ctx.quadraticCurveTo(0, -20, -12, -12);
      ctx.fill();
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.4;            // hook staff
      ctx.beginPath(); ctx.moveTo(19, 27); ctx.lineTo(21, -24);
      ctx.quadraticCurveTo(21, -32, 13, -31); ctx.stroke();
      ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 2.2;            // caged stolen light
      ctx.strokeRect(6, -30, 13, 16);
      const stolen = 0.45 + Math.sin(state.time / 300) * 0.25;
      ctx.fillStyle = 'rgba(255,205,110,' + stolen + ')';
      ctx.beginPath(); ctx.arc(12.5, -22, 4.4, 0, 7); ctx.fill();
      blade(-17, 8, 20, -0.6);
      break;
    }
    case 'lantern': {
      // The Great Lantern: stone plinth, huge glowing paper lantern.
      ctx.fillStyle = '#646b7d';
      ctx.fillRect(-20, 16, 40, 13);
      ctx.fillStyle = '#767e92'; ctx.fillRect(-15, 4, 30, 13);
      const lg = 0.75 + Math.sin(state.time / 340) * 0.2;
      const g = ctx.createRadialGradient(0, -14, 4, 0, -14, 30);
      g.addColorStop(0, 'rgba(255,240,190,' + lg + ')');
      g.addColorStop(0.55, 'rgba(255,190,90,' + (lg * 0.9) + ')');
      g.addColorStop(1, 'rgba(184,92,30,0.95)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, -14, 19, 23, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(107,68,35,0.8)'; ctx.lineWidth = 2;
      for (const o of [-12, -6, 0, 6, 12]) {
        ctx.beginPath(); ctx.ellipse(0, -14, Math.abs(o) + 3, 23, 0, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(-11, -40, 22, 6); ctx.fillRect(-11, 7, 22, 6);
      ctx.strokeStyle = '#c65a3a'; ctx.lineWidth = 3;              // tassel
      ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(0, 24); ctx.stroke();
      break;
    }
    default: robe(15, 5, cloth); head(-15);
  }
  ctx.restore();

  // Nameplate: class glyph + name on a side-tinted pill, a chunky HP bar
  // with the numbers inside, and status badges a judge can read at a glance.
  const bw = boss ? 66 : 58, bx = cx - bw / 2, by = cy - (boss ? 68 : 54) + bob;
  ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  const label = NUSA.CLASSES[u.cls].glyph + ' ' + u.name +
    (ally && u.cls !== 'lantern' && u.level > 1 ? ' Lv' + u.level : '');
  const tw = ctx.measureText(label).width + 14;
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  ctx.beginPath(); ctx.roundRect(cx - tw / 2, by - 17, tw, 16, 7); ctx.fill();
  ctx.strokeStyle = ally ? 'rgba(110,230,190,0.65)' : 'rgba(255,110,85,0.65)';
  ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = ally ? '#d8fff0' : '#ffe0d6';
  ctx.fillText(label, cx, by - 5);
  ctx.fillStyle = 'rgba(10,14,24,0.85)';
  ctx.beginPath(); ctx.roundRect(bx - 1, by, bw + 2, 11, 5); ctx.fill();
  const frac = Math.max(0, (u.displayHp != null ? u.displayHp : u.hp) / u.maxHp);
  ctx.fillStyle = frac > .5 ? '#63c96e' : frac > .25 ? '#e8b34d' : '#e05a4d';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(bx, by + 1, bw * frac, 9, 4); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,14,24,0.75)';
  ctx.strokeText(u.hp + '/' + u.maxHp, cx, by + 9.5);
  ctx.fillText(u.hp + '/' + u.maxHp, cx, by + 9.5);
  if (state.selected === u) {
    // Bouncing gold chevron over the active guard.
    const chy = by - 26 + Math.sin(state.time / 220) * 3;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(cx - 9, chy); ctx.lineTo(cx + 9, chy); ctx.lineTo(cx, chy + 11);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,58,10,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  if (ally && u.acted) {
    ctx.fillStyle = 'rgba(20,60,40,0.9)';
    ctx.beginPath(); ctx.arc(cx + tw / 2 + 2, by - 9, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#9fe6a8'; ctx.font = 'bold 11px sans-serif';
    ctx.fillText('✓', cx + tw / 2 + 2, by - 5);
  }
  if (u.guarding || u.braced || u.slowed || u.frightened) {
    ctx.font = '14px sans-serif';
    ctx.fillText(u.guarding ? '🛡' : u.braced ? '⚔' : u.slowed ? '❄' : '🦁',
      cx + bw / 2 + 10, by + 10);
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
    } else if (e.kind === 'magic') {
      const fx = (e.fromX + .5) * T, fy = (e.fromY + .5) * T - 22;
      const tx = x, ty = y - 18;
      for (let i = 0; i < 6; i++) {
        const k = Math.max(0, age - i * 0.07);
        const mx = fx + (tx - fx) * k, my = fy + (ty - fy) * k - Math.sin(k * Math.PI) * 34;
        ctx.globalAlpha = (1 - i / 6) * (1 - age * 0.4);
        ctx.fillStyle = i === 0 ? '#fff3d6' : '#ff9a4d';
        ctx.beginPath(); ctx.arc(mx, my, 8 - i, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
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
