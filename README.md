# TUMBLEWORKS — Build. Break. Rebuild.

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/rungkad1111/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/rungkad1111/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game in a dusk construction yard, entered in the
[make.fun best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).
Build bridges, towers and carts from scrap with a custom verlet physics
engine — then watch them hold, or break, under the load.

## The game

- **11 tools** — Grab, Beam, Steel, Box, Ball, Wheel, Rope, Spring, Anchor,
  Bomb, Erase — each with a scrap cost, on keys 1–0 and X.
- **3 contracts, 9 stars** — SPAN THE GAP (roll the iron crate to the flag
  dock), SKYHOOK TOWER (hold the lantern above the line), WRECKING DAY
  (flatten the Old Mill with 3 bombs). Plus a free yard to play in.
- **A real engine** — verlet integration, force-based breaking (a beam snaps
  only after a sustained overload), solid beams a ball can rest on, ropes
  that only pull, a motor that is torque, and blasts that cut beams and throw
  rubble. Procedural WebAudio sound, no assets, no network.
- **4 yards** — gap, tower, wreck, free. Press N to open the next yard.

## Controls

| Keys | What they do |
| --- | --- |
| 1–0, X | Pick a tool (Grab, Beam, Steel, Box, Ball, Wheel, Rope, Spring, Anchor, Bomb, Erase) |
| Mouse drag | Build beams/ropes/springs, or grab and drag a part |
| Space | Drive the wheels (hold to roll) |
| G / W | Low gravity / wind |
| P | Pause · R reset yard · N next yard |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged scenes of the game's own code (`?shot=cover|bridge|tower|wreck&seed=1`).

## Entry

- `main.ts` hands the game in (`MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `game/` is the whole game: `index.html` plus `src/` — `config`, `physics`
  (the verlet engine), `parts` (the builders), `world` (rules and contracts),
  `shots` (the staged scenes), `render`, `input`, `audio`, `main`.
- Built from scratch in one agent session for this bounty; the engine, art,
  sounds and names are original.

Referral: `bpba5ngb` · Owner: rungkad1111 · License: MIT
