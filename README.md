# TPC Ball

A party racing game. Four balls race along thin roads in the sky, and between races everyone drafts an upgrade. First to five wins takes the match.

This is the first prototype: one human against three bots, in the browser.

## Run it

```sh
npm install
npm run dev      # play at the address it prints
npm test         # rules, tracks and full simulated matches
npm run build    # one self-contained file: dist/index.html
```

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Move |
| Space | Jump |
| 1 to 5 | Fire the ability on that key |
| Esc or P | Pause |
| M | Sound on or off |
| Enter | Skip ahead once you have finished |

## Rules

- Every race is on a new random course with bends, hills, spirals, drops, jumps and bounce pads.
- Fall off, and you are put back on the road after a delay. You are moved back if you need a run-up.
- Hits from rivals and abilities cost health. At zero you pop, then return with full health.
- After each race, five upgrades go up for draft. Last place picks first, and a taken upgrade is gone for that round.
- Picking an upgrade again makes it stronger. A sixth ability replaces your lowest-level one.
- 25 seconds after the first finisher, everyone still racing is ranked by distance.

## Code

`src/sim` holds the whole game with no rendering or browser code. It advances in fixed 1/120 s steps from one small input per player, so a multiplayer host could run it as it is.

| File | What to change there |
| --- | --- |
| `src/sim/upgrades.ts` | Upgrades, base speed, jump, health and cooldowns |
| `src/sim/track.ts` | Course pieces and how they are mixed |
| `src/sim/race.ts` | Physics, collisions, damage, respawns, abilities |
| `src/sim/bot.ts` | Bot driving, difficulty and draft taste |
| `src/sim/match.ts` | Wins needed and draft rules |
| `src/render` | three.js view, camera, effects and colour themes |
| `src/ui`, `src/style.css` | Menus, HUD and draft screen |
