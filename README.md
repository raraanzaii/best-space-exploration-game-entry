# best-space-exploration-game-entry

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/raraanzaii/best-space-exploration-game-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/raraanzaii/best-space-exploration-game-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starward Survey** — a deep-field charting game in twelve systems. You fly the survey ship *SSV Far Lantern* across a seeded galaxy of twelve star systems and some three dozen worlds, on a charter from the Survey: three Elder Beacons sleep on three unlisted planets, and the chart is only complete when all three are secured in your hold.

Every world is worth the trip. Hold a scan at close range to learn what a planet hides — xenoflora beds, helium-3 skimmings, cryo-crystal lattices, listening reefs that answer your ping, drowned machines older than the chart — then sample it and crate the take. Samples sell at Meridian Station, where fuel is cheap; gas giants give fuel away free to a steady hand that skims their upper winds. Asteroid fields fine careless pilots in hull plate, and a captain who lets the tanks run dry drifts home as a cautionary tale. The HUD keeps the figures a surveyor lives by — fuel, hull, Survey Credits, samples, beacons — beside a galaxy chart and a running survey log of everything found.

The galaxy is generated from a seed, so every chart is the same on every machine: the screenshots in `screenshots/` are real frames of this code, staged by the game's own autopilot (`game/src/shots.js`) flying the real rules — the title over Meridian, a course laid in mid-flight, a held scan on a beacon world, and a completed survey. All art is drawn in code, all sound is synthesised live with WebAudio, and the game is plain static files: no build step, no library, no network request.

**Controls** — mouse steers · `W` thrust · `S` brake · `E` scan / sample / dock · click a world to lay in a course · `R` charts a new galaxy.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080 — open it in a desktop browser and play
node main.ts           # hands the entry in: copies game/ and screenshots/ to /output and writes dossier.json
```

`main.ts` needs Node 22.18 or later (it runs TypeScript as it stands) and the standard library only; outside the grader, `MAKEFUN_OUTPUT_DIR` stands in for `/output`. The game itself needs nothing but the browser: open `game/index.html` through any static server and it plays, offline.

## Verification

The world is DOM-free, so the whole game replays in Node: with seed 7 the autopilot in `game/src/shots.js` flies the survey to a win under the real rules — 36 worlds surveyed, 3 of 3 Elder Beacons, hull 63 of 100, final score 2596, in 397 seconds of simulated time — and `node main.ts` writes a byte-identical `dossier.json` on repeated runs. The four screenshots are headless-Chrome renders of the staged scenes at 1280×800, converted to JPEG (60–80 KiB each).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
