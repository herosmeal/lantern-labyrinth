# lantern-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/herosmeal/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/herosmeal/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** is a lantern-lit maze game. You are the keeper of a
small flame in five depths of stone and shadow: hunt down the brass keys
hidden in the deep corridors, dodge the sentry wraiths that patrol (and,
once they spot your light, hunt) the maze, and escape through the Deep
Gate before the bell tolls.

Every level is a fresh procedurally carved labyrinth (seeded, so a seed
always builds the same maze — try `?seed=42`), growing larger and darker
as you descend, with more keys, more gems and more sentries. Past the
fifth depth the labyrinth keeps going in endless mode.

Features:

- **Lantern light and fog of war** — your flame lights a radius around
  you; explored corridors stay faintly remembered, and the sidebar map
  fills in as you walk. Lantern oil drains over time and the light
  shrinks as it runs low, so oil flasks matter.
- **Sentry wraiths** — they patrol the corridors, give chase when your
  light comes near, and cost you a heart on touch. Slip past a chasing
  wraith for a graze bonus; chain gems quickly for combo points.
- **Keys, gems, hearts and oil** scattered through braided mazes with
  loops to dodge through, a countdown bell per level, score with time
  bonuses, and a persistent best score.
- **Title, pause, level-clear, game-over and victory screens**, a full
  HUD (hearts, keys, gems, score, time), quest checklist, minimap,
  particles, floating score text and screen shake.
- **Synthesised WebAudio sound** — chimes, key arpeggios, wraith alarms
  and a low ambient drone; no audio files, no network requests, no
  external assets. Pure canvas, fixed 1/60 timestep, 1280×720.

Controls: **WASD / arrow keys** to move, **click or tap** a corridor to
walk there along a breadcrumb path, **P** pause, **R** restart, **M**
mute, **Enter** to descend.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=k2gx7yjv&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
