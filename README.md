# Starlight Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/A1960606/starlight-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/A1960606/starlight-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Drift** is a hand-drawn 2D space exploration game about a small scout ship, the *Kite*, and one last survey of the Helios Reach. Chart all six lost worlds, recover at least 120 units of rare resources, and carry the expedition archive home to Beacon Prime before your fuel runs out. Every planet, ring, crater, derelict station, nebula and star is drawn procedurally on canvas from the run seed; every sound is a WebAudio oscillator. The game runs fully offline in desktop Chrome with no external fonts, images, libraries or network requests.

## Run it

Requires Node.js 22 or newer. From this repository:

```sh
node serve.ts
```

Then open [http://localhost:8080](http://localhost:8080) in Chrome. There is no install, build step, or CDN dependency — the game is plain HTML, CSS and JavaScript.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Main engine thrust |
| `S` / `↓` | Retro thrust / brake |
| `A` `D` / `←` `→` | Rotate the ship |
| Click a planet or station | Plot an autopilot course; the ship docks automatically on arrival |
| Click open space | Set a free-flight waypoint |
| `E` / `Space` | Dock, salvage or refuel when in range |
| `P` / `Esc` | Pause |
| `R` | Restart the expedition |
| `M` | Mute / unmute |

## The expedition

- Visit **Verdant Kestrel**, **Ember Reef**, **Frostveil**, **Cinder Hollow**, **Tideglass** and **Beacon Prime**.
- Recover Helium-3, Crystal Ore, Bio Samples, Ancient Data, Water Ice and Relic Parts. Docking collects the whole deposit and earns credits.
- Derelict stations — Wayfarer Wreck, Anchor Zero and Kite's End — refill your fuel tanks for free.
- The win condition is six worlds charted, 120 resource units aboard, and a final return to Beacon Prime. Run out of fuel beyond drift range of a station and the signal is lost.
- The discovery log records first contacts and important events with an expedition timestamp, and the HUD tracks fuel, cargo, credits, worlds visited, the current directive and the nearest target.

Deterministic review frames are available at `?shot=start`, `?shot=play` and `?shot=end`, each accepting a `seed` parameter.

## Project layout

- `game/index.html`, `game/styles.css` — the offline game shell.
- `game/src/rng.js` — seeded random helpers; no `Math.random`.
- `game/src/world.js`, `state.js` — procedural world, resources, docking, objectives and run state.
- `game/src/render.js` — canvas art, planets, stations, ship, HUD, minimap, title and summary screens.
- `game/src/input.js`, `main.js` — keyboard/pointer input, flight loop, autopilot and oscillator audio.
- `game/src/shots.js` — deterministic start/play/end review scenes.
- `main.ts` — make.fun packaging and dossier generation.
- `screenshots/` — three captured review frames.

Licensed under the terms in [LICENSE](LICENSE).

Built for [make.fun](https://make.fun?ref=89k0z65b).
