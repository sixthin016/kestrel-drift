# Kestrel Drift — Survey of the Virelia Reach

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sixthin016/kestrel-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sixthin016/kestrel-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A complete, original space exploration game for the [make.fun bounty "Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200). It runs offline in a desktop browser from its own static files — all art drawn on canvas, all sound synthesized with WebAudio, zero network requests.

## The game

You are the survey pilot of the KSV Kestrel. Chart all 7 worlds and 3 anomalies of the Virelia Reach before the mothership sails — 15 minutes on the mission clock.

- **Fly** with Newtonian thrust and drift; click anywhere to set an autopilot waypoint.
- **Scan** (hold E) to chart a world and earn survey credits; a scan that answers, with a ring, a beam and a CHARTED banner.
- **Mine** (hold F) charted worlds into a 12-unit hold, then **sell** the cargo at Hearthgate Station — or skim Helium-3 straight out of Mirell's rings.
- **Manage fuel and hull**: burn it, buy it back (1¢/unit), repair (1¢/2 hull), or run dry and get stranded.
- **Win** by charting all 10 targets; **lose** to a shattered hull, an empty tank, or the recall clock.

Seven named worlds (Aureline, Thessa, Kargath, Mirell, Veyl, Caldwen, The Pale), three anomalies (the derelict SS Meridian, the signal called The Choir, the Shatterfield belt), one station, and a sector map (M) that draws your route to the next uncharted targets.

## Play

```sh
node serve.ts   # http://127.0.0.1:8321/
```

Controls: WASD / arrows thrust & steer · E hold to scan · F hold to mine · Click autopilot waypoint · M sector map · P pause · U mute · 1/2/3 trade while docked.

## Layout

- `game/index.html` — shell + HUD
- `game/src/config.js` — tuning + sector tables
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — sector generation
- `game/src/ship.js` — flight physics, fuel, hull, collisions
- `game/src/scan.js` — survey, mining, salvage, trade, expedition log
- `game/src/render.js` — canvas: stars, nebulae, planets, ship, map
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesized sound
- `game/src/shots.js` — staged screenshot scenes (`?shot=cover|trade|scan|map`)
- `game/src/main.js` — boot, loop, screens, HUD
- `main.ts` — entry program (copies game/ + screenshots/, writes dossier.json)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE).
