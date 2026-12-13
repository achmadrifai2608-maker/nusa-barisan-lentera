# NUSA — Barisan Lentera

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/achmadrifai2608-maker/nusa-barisan-lentera/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/achmadrifai2608-maker/nusa-barisan-lentera/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game built for the make.fun competition
[best-turn-based-tactics-game-20261213-1600](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Six lantern guards — Bima the knight, Sari the spear warden, Laras the
dawn archer, Agni the ember sage, Tirta the tide healer and Kala the kuda
scout — rout the Shadow Host across three maps that end: the rice
terraces of Sawah at Dusk, the Teak Ambush, and the Fortress of the Last
Light, where Umbra himself holds the stone fort. Every name, drawing and
sound is invented for this game.

## The tactics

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
- **Abilities that combine** — Shield Wall, Brace, Volley, Fireball,
  Mend and Dash, paid with mana that trickles back each round.
- **An enemy that thinks** — the Shadow Host scores every reachable
  tile: expected damage, kill bonuses, focus on wounded guards and
  healers, cover to hide in, and counters it would rather not eat.
- **Turn order, war journal, synthesised sound**, keyboard + mouse.

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080). No network, no build step, no assets.

- **Click** — select a guard, move, attack (hover previews the forecast)
- **Tab** — next unit · **Space** — end turn · **Esc** — cancel
- **A** attack · **F** ability · **W** wait · **D** danger zone · **Arrows + Enter** cursor
- **M** mute · **R** restart chapter

## Hand in

`node main.ts` copies `game/` and `screenshots/` to `/output` and writes
the judge's `dossier.json` with the vendored make.fun library.
