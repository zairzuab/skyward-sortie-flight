# skyward-sortie-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zairzuab/skyward-sortie-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zairzuab/skyward-sortie-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

SKYWARD SORTIE — an original island flight game in the browser. Thread ten
sky rings over a procedural archipelago, buzz the harbour lighthouse below
90 m, then land the little coral-and-teal plane on runway 36 before the fuel
runs dry. Chase view over recognisable terrain, a big readable aircraft,
lit instruments, and altitude / speed / heading on the HUD at all times.

Controls: arrow keys or A/D bank and turn, W/S or ↑/↓ climb and dive (mouse
steering works too), Shift/Ctrl throttle, P pause, R restart, M sound.
Stall below 58 kt; land under 101 kt, wings level, heading north.

## Run it

```sh
python3 -m http.server 8000 --directory game
# then open http://localhost:8000
```

The submission program is `main.ts` (Node 22): it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
