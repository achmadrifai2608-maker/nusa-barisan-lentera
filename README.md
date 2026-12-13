# NUSA — Barisan Lentera: 8 classes, 16 abilities, 6 campaign missions, terrain & forecasts, Skirmish/Daily/Endless

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/achmadrifai2608-maker/nusa-barisan-lentera/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/achmadrifai2608-maker/nusa-barisan-lentera/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game built for the make.fun competition
[best-turn-based-tactics-game-20261213-1600](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Eight lantern guards — Bima the Lantern Knight, Sari the Spear Warden,
Laras the Dawn Archer, Agni the Ember Sage, Tirta the Tide Healer, Kala
the Kuda Scout, Rara the Wayang Blade and Barong the Barong Guardian —
face 7 enemy kinds plus the boss Umbra across 6 campaign missions that
end. Every name, drawing and sound is invented for this game.

## The campaign

1. **Sawah at Dusk** (rout, dusk) — hold the bridge over the rice terraces.
2. **The Teak Ambush** (rout, fog) — stalkers strike from forest cover.
3. **Lantern of the Terraces** (defend, rain) — keep the Great Lantern
   lit for 6 rounds against timed reinforcements.
4. **Gate of the Stone Fort** (seize, fog) — fight up the road and stand
   a guard on the glowing gate tile.
5. **Escape Across the Strait** (escape, rain) — get 4 guards to the
   boats before the pursuit closes in.
6. **Fortress of the Last Light** (rout, night) — Umbra himself holds
   the stone fort.

Plus **Skirmish** (seeded battlefield), **Daily** (today's seed, same
map for everyone) and **Endless** (rising waves, tougher each time).

## The tactics

- **8 classes, 16 abilities** — two per hero: Shield Wall + Lantern
  Charge, Brace + Sweep, Volley + Piercing Shot, Fireball + Frost Nova
  (slows), Mend + Radiance, Dash + Trample, Shadow Step + Blade Dance,
  Barong Roar (frightens) + Earth Aegis. Paid with mana that trickles
  back each round.
- **7 enemy kinds + boss** — Shadow Brute, Ash Stalker, Gloom Hexer,
  Dusk Crossbow, Mist Wraith (drains HP), Ember Bomber (splash cinders),
  Lantern Thief (snuffs lanterns and healers), and Umbra the Warlord
  with his Umbral Wave.
- **Grid, moves, ranges** — Dijkstra movement over terrain costs with
  enemy zone-of-control; blue tiles move, red tiles strike.
- **Terrain changes the plan** — teak forest gives cover (−25% to be
  hit), hills extend bow range, villages heal, forts soak damage, the
  river blocks and the bridge is a chokepoint.
- **Forecast before you commit** — every strike previews damage, hit
  chance, cover, lethality, the target's HP bar before/after and the
  counter-attack (including a braced spear counter that strikes first).
  Hovering a move tile shows its path cost, who can strike it, and who
  you could strike from there; hovering a blast shows every unit caught
  in it, friendly fire included.
- **Danger zone** — press **D** (or the ◎ Danger order) to hatch every
  tile the Shadow Host can strike next turn, then park outside it or in
  forest cover inside it.
- **XP, levels, rank** — kills, heals and mission wins earn XP; heroes
  level up (+HP/+ATK/+DEF) and carry levels through the campaign. Every
  mission ends with an S/A/B/C rank from rounds vs par, guards standing
  and HP left.
- **An enemy that thinks** — the Shadow Host scores every reachable
  tile: expected damage, kill bonuses, focus on wounded guards, healers
  and the great lantern, cover to hide in, and counters it would rather
  not eat. Reinforcements arrive on schedule.
- **Weather and light** — dusk, night, rain and fog per mission,
  fireflies, lantern glow, attack lunges, projectiles, floating damage
  numbers, turn banners, synthesised sound, keyboard + mouse.

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080). No network, no build step, no assets.

- **Click** — select a guard, move, attack (hover previews the forecast)
- **Tab** — next unit · **Space** — end turn · **Esc** — cancel
- **A** attack · **F/G** abilities · **W** wait · **D** danger zone
- **Arrows + Enter** cursor · **M** mute · **R** restart mission

## Hand in

`node main.ts` copies `game/` and `screenshots/` to `/output` and writes
the judge's `dossier.json` with the vendored make.fun library.
