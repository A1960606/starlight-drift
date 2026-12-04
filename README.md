# Starlight Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/A1960606/starlight-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/A1960606/starlight-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Drift** is a hand-drawn 2D space exploration game about a small scout ship, the *Kite*, and one last survey of the Helios Reach. Chart the five lost worlds, recover at least 120 units of rare resources, and carry the expedition archive home to Beacon Prime — your home port — before your fuel or hull run out. Every planet, ring, crater, derelict station, nebula and star is drawn procedurally on canvas from the run seed; every sound is a WebAudio oscillator. The game runs fully offline in desktop Chrome with no external fonts, images, libraries or network requests.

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
| `Shift` (held) | Boost — double thrust, double fuel burn |
| `S` / `↓` | Retro thrust / brake |
| `A` `D` / `←` `→` | Rotate the ship |
| Click a planet or station | Plot an autopilot course; the ship docks automatically on arrival |
| Click open space | Set a free-flight waypoint |
| `E` / `Space` | Dock, salvage or refuel when in range |
| `P` / `Esc` | Pause |
| `R` | Restart the expedition |
| `M` | Mute / unmute |

## The expedition

- Visit **Verdant Kestrel**, **Ember Reef**, **Frostveil**, **Cinder Hollow** and **Tideglass**, then return the archive to **Beacon Prime**, the home port.
- Recover Helium-3, Crystal Ore, Bio Samples, Ancient Data, Water Ice and Relic Parts. Docking collects the whole deposit and earns salvage credits at **8 credits per unit** of cargo.
- Derelict stations — Wayfarer Wreck, Anchor Zero and Kite's End — refill your fuel tanks and patch your hull for free.
- **The asteroid fields bite back.** The Kite has 100 points of hull integrity; grazing a rock at drift speed costs 6 hull, a solid bump 10, and a full-speed ram 14, with the impact throwing you back off the rock. A hull-breach plating window gives you 1.5 seconds of immunity after each hit. Hull at zero means the signal is lost — dock at a station to patch up, and fly the fields gently.
- The win condition is five lost worlds charted plus a final archive delivery at Beacon Prime. Run out of fuel beyond drift range of a station and the signal is lost.
- The expedition is graded on arrival: **S** for a fast, fuel-rich, undamaged run (≤ 8:00, ≥ 40 fuel, ≥ 80 hull), **A** for a solid one (≤ 10:00, ≥ 25 fuel), otherwise **B**.
- The discovery log records first contacts and important events with an expedition timestamp, and the HUD tracks fuel, hull, cargo, salvage, worlds visited, the current directive and the nearest target.

Deterministic review frames are available at `?shot=start`, `?shot=play`, `?shot=dock` and `?shot=end`, each accepting a `seed` parameter.

## Project layout

- `game/index.html`, `game/styles.css` — the offline game shell.
- `game/src/rng.js` — seeded random helpers; no `Math.random`.
- `game/src/world.js`, `state.js` — procedural world, resources, docking, hull and asteroid collisions, objectives and run state.
- `game/src/render.js` — canvas art, planets, stations, ship, HUD, minimap, title and summary screens.
- `game/src/input.js`, `main.js` — keyboard/pointer input, flight loop, boost, autopilot and oscillator audio.
- `game/src/shots.js` — deterministic start/play/dock/end review scenes.
- `main.ts` — make.fun packaging and dossier generation.
- `screenshots/` — four captured review frames.

Licensed under the terms in [LICENSE](LICENSE).

Built for [make.fun](https://make.fun?ref=89k0z65b).
