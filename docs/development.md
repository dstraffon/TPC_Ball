# Working on TPC Ball

TypeScript, [three.js](https://threejs.org) and [Vite](https://vite.dev), with no server of its own. To get it running, see the [README](../README.md#run-it-yourself).

## How online play works

Browsers connect straight to the host. [PeerJS](https://peerjs.com)'s free public server introduces them and relays traffic for networks that block direct connections. To use your own [PeerServer](https://github.com/peers/peerjs-server) instead, for example while working offline:

```sh
npx -p peer peerjs --port 9000 --path /
VITE_PEER_HOST=localhost:9000 npm run dev
```

`npm test` covers the rules, the tracks, the online code and full simulated matches. It takes a minute or two.

## Publishing

Every push to `main` runs the tests, builds the game and puts it on GitHub Pages (`.github/workflows/pages.yml`). In a fork, first set **Settings > Pages > Source** to **GitHub Actions**. The build is a single `index.html` with the songs beside it, so it can also be hosted anywhere else or opened straight from disk.

## Changing the music

What plays where is in `src/songs.ts`. To give a place or a game another song, change its line there. To add a song, put an mp3 in `public/music`, named after the id you give it in `SONGS`. The ones there are all levelled to -18 LUFS, with the silence at both ends cut off, so do the same to a new one or it will stand out.

The page works without its `music` folder, only without music.

## Where things are

`src/sim` holds the whole game with no rendering or browser code. It advances in fixed 1/120 s steps from one small input per player, so the host of an online match runs exactly the same code.

| File | What to change there |
| --- | --- |
| `src/sim/mini.ts` | The list of mini games, their names and rules text, and which comes up when |
| `src/sim/minis` | Rules and bots of each mini game. `base.ts` has what they share |
| `src/render/minis.ts` | What each mini game looks like, with `minisMore.ts` and `minisStand.ts` for the newer ones and `miniKit.ts` for what they share |
| `src/cries.ts` | Sound bites that a player with a certain name hears when they are Squee'd |
| `src/songs.ts` | The songs, and which place or mini game each one is for |
| `src/music.ts` | Playing, fading and looping songs. `score` in `src/main.ts` says what is on when |
| `src/sim/upgrades.ts` | Upgrades, base speed, jump, health and cooldowns |
| `src/sim/track.ts` | Course pieces and how they are mixed |
| `src/sim/toys.ts` | Loops, walls, dives, cannons and pipes, and the things that swing, spin, stomp and roll |
| `src/sim/twist.ts` | The twist each race can have |
| `src/sim/race.ts` | Physics, collisions, damage, respawns, abilities |
| `src/sim/free.ts` | The free drive: a race with one ball and no end |
| `src/sim/battle.ts` | Battle rules: lives, knock-backs, boxes and what weapons do. It is a mini game built on a race with the road taken out |
| `src/sim/arena.ts` | The platforms, their obstacles, and when rings fall |
| `src/sim/weapons.ts` | What comes out of the boxes, in races and battles. `race.ts` says what each one does |
| `src/sim/crates.ts` | Where the item boxes stand on a course |
| `src/sim/battleBot.ts` | How bots fight |
| `src/sim/bot.ts` | Bot driving, difficulty and draft taste |
| `src/sim/match.ts` | Points for each place and mini game, the Nutback Bonus, the winning score and draft rules |
| `src/net/sync.ts` | Prediction and correction, which hide lag |
| `src/net/protocol.ts` | Messages between host and guests. Raise `VERSION` when they or the race rules change |
| `src/net/room.ts` | Lobby codes and connections |
| `src/net/watch.ts` | Logs how a connection comes about, and which route it takes |
| `src/log.ts` | The console log, and `tpcLog()` to copy it |
| `src/render/theme.ts` | Environments: names, colours, light, and the order they come up in |
| `src/render/scenery` | What each environment is built from, one file each. `kit.ts` has the shared tools |
| `src/render/covers.ts` | What caves, alleys and bridges over the road look like in each environment |
| `src/render` | three.js view, camera, effects. `podium.ts` is the champions screen |
| `src/render/fuse.ts` | Drawing the same picture with less work: joining parts that move together, and skipping scenery out of sight. Use `stage.scatter` for things that stand still and `stage.swarm` for things that move |
| `src/render/quality.ts` | What each level of the Graphics setting draws |
| `src/render/tiles.ts` | Mini game floors made of loose tiles, drawn in one go |
| `src/render/pace.ts` | When to lower the sharpness on slow computers |
| `src/render/effects.ts` | Paints that first show up mid-race, made ready beforehand |
| `src/ui/dom.ts` | Changing the page only when something is different. Use it for anything on the race screen |
| `src/render/arena.ts` | Battle platforms and the glove |
| `src/render/loot.ts` | Item boxes and cherry bombs, on the road and in battles |
| `src/racers.ts` | The lists of cars, hats, skins and colors, and who gets what |
| `src/render/car.ts` | How each car is built, its wheels and springs. A new one also needs a name in `src/racers.ts` |
| `src/render/ballMesh.ts`, `src/render/skins.ts` | Hats, and skins |
| `src/ui/garage.ts`, `src/render/showroom.ts` | The garage screen and its turntable |
| `src/render/gadgets.ts` | The contraption that pops out of a ball for each active ability. For show only, and it should match the icon |
| `src/render/flames.ts` | The burning tail and tracks of anyone who is boosted, by a pad or by Speed Boost |
| `src/records.ts`, `src/ui/record.ts` | Course records, and how the results show them. When courses get clearly longer or shorter, change `KEY` so that old times stop counting |
| `src/ui/spin.ts` | The wheel and the slot machine, and how long they take. They only show what the match has already picked |
| `src/ui/emblems.ts` | The picture of each environment and mini game on them and in the level select. A new one needs an entry here |
| `src/ui/levels.ts` | The level select. It lists every environment and mini game by itself |
| `src/ui/courses.ts` | The course picker in the game settings |
| `src/ui/map.ts` | The see-through course map |
| `src/ui/icons.ts` | The character and colour for each upgrade |
| `src/ui`, `src/style.css` | Menus, HUD and draft screen |
