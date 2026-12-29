# TPC Ball

A party racing game. Two to five balls race along thin roads in the sky, and play a mini game to decide who drafts an upgrade first between races. Every finishing place scores points, and the first to 70 takes the match.

This is a browser prototype. Play alone against one to four bots, or with up to four friends using a lobby code. The game settings open when you press **Play**: races, mini games or both, which courses can come up, how many race, how good the bots are, and how many points win. They are remembered. In a lobby, the host changes them with **Game settings**, for that lobby only.

## Run it

```sh
npm install
npm run dev      # play at the address it prints
npm test         # rules, tracks and full simulated matches
npm run build    # dist/index.html, with the songs beside it in dist/music
```

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Move |
| Space | Jump |
| 1 to 5 | Fire the ability on that key |
| E | Fire the weapon from a yellow box |
| Tab (hold) | Compare everyone's stats and upgrades |
| Esc or P | Pause (online, the menu opens but the race goes on) |
| M | Sound and music on or off |
| A and D, or left and right | Once you have finished: watch someone else |
| Enter | Skip ahead once you have finished |
| W A S D or arrows, then Space or Enter | Choose an upgrade in the draft (1 to 4 picks one directly) |
| Space or Enter | Skip the wheel or the slot machine |

## Rules

- Every race is on a new random course that goes up a mountain and down it twice, usually well over 100 m from bottom to top. You ride straight up walls, wind up stacks of loops, bounce on giant trampolines and get fired out of cannons, then plunge down cliffs, skydive, slide or jump off a ski ramp.
- In between, the course is out to get you: geysers, stompers, pinball bumpers, wrecking balls, spinning bars, jelly, beach balls and logs rolling the wrong way, boxing gloves on springs, windmills, and moles that pop up out of the road. One section is given over to them, and more stand on the plain road in between.
- Flat out is not always the way. Every course has at least two slow stretches out of hairpins, street corners, quick flicks, a corkscrew tower and trapdoors, with red arrow boards outside the sharp bends. Some also have a road full of holes or walls to weave through.
- A hole with a green rim is the way on: drop through it to the road below. A hole with a red rim is not.
- Steer on walls, loops and skydives too. Every flaming ring gives a small burst of speed: on walls, skydives and flights, at both ends of a hidden pipe and on a hidden road.
- Mystery pipes block the whole road. One saves you a few seconds, one barely gets you past, and one goes back. They keep swapping.
- The road forks twice on every course, into two or three ways that part at a striped post with a yellow arrow sign and meet again later. Each way is its own challenge, such as a cave, an alley between buildings, a thin ledge, a jump or wrecking balls. Sometimes two ways cross, one over the other.
- Caves, alleys and rows of low bridges also turn up on the main road. Their walls stop you from falling off, but scraping along them costs speed. Steer round the striped posts.
- Every course has at least two broad stretches with room to race side by side: banked speedway bends, an open square full of posts and bumpers, three lanes to choose from, dunes, an hourglass, buses crossing the road, or floating islands to hop between. Fans beside the road blow you sideways.
- Shortcuts are hidden and nothing points to them. Up to three pipes and cannons hang beside the road: a small gold star on the edge marks where to jump out to one, or roll off and drop to one below. They are always open. Each saves a second or two. There is also a thin bridge above a detour (a tiny purple pad throws you up), a thin road below a bend, and a spiral with a gap in its rail or another tiny pad. Thin roads have a hole to jump and a wrecking ball on guard. They are a gamble: fall off one and you are back at your last checkpoint.
- Every course has at least one big contraption: a row of three lifts that take turns (a green lamp means the doors are open), or a plinko wall you clatter down behind glass, with five slots at the bottom. The slot with the gold star gives the biggest boost. Every course also has a moving floor: conveyor belts (green carries you forwards, red backwards) or giant turntables.
- Green hoops are checkpoints, about every 150 m, and one only counts if you go through it. The finish works the same way: jump over it, and you have to go back through. Fall off or pop, and you go back to the furthest one you have been through, or to the start. A small line above your abilities says which one you just passed. Only the wrong mystery pipe can undo one. Fall three times without reaching the next one and you are carried on to it.
- Before each round a wheel spins to pick the racecourse, and before each mini game a slot machine picks the game. Only places and games that have not come up yet are on them. Space, Enter or **Skip** stops them at once, and a second press starts the round. Online, only the host can skip.
- From the second race on, each race has a twist, such as giant balls, slippery roads or turbo speed.
- The wheel holds every racecourse in the level select, and a match visits them all before one comes back. Two of the same kind, such as two candylands, never follow each other. The kinds are candyland (five looks), jungle, desert, neon city, Atlantis, snowy peaks, a volcano, the suburbs, a house where the cars are toy size (living room or kitchen), a haunted hollow, a moon base and a funfair. To stay in one, add its name to the address, such as `?place=house`. This does nothing online.
- Hits from rivals and abilities cost health. The bar with the red cross at the bottom shows yours. At zero you pop, then return with full health.
- 1st to 5th place earn 10, 7, 4, 2 and 1 points. The match ends as soon as a round takes someone to the target, and the most points wins. That is 70 unless you pick 30, 50, 100 or 150 under **Points to win** in the settings or the lobby. Reaching 70 takes 7 to 13 rounds. Level on points, the most wins counts, then the most 2nd places, and so on.
- **Nutback Bonus:** win a race while 10 or more points behind the leader and you get 5 extra.
- **Ratbed Alert:** whoever comes last in a race or a mini game gets a hazard sign on the results, with a rat asleep in bed. The losing pair of a team game shares it. It costs nothing but pride.
- After each race, as many upgrades go up for draft as there are players. The better you did in the mini game, the sooner you pick (or last place picks first, in a match of just races), and a taken upgrade is gone for that round, so whoever picks last gets the one left over.
- Rows of yellow boxes stand on the road. Drive into one for a weapon and fire it with E: three rockets, two punches from a boxing glove that knocks rivals off the side, two cherry bombs, six seconds of being enormous, or a turbo. The further back you are, the better the odds of something that helps you catch up. In front, a bomb drops behind you. A box is back after 4 seconds.
- Picking an upgrade again makes it stronger. A sixth ability replaces your lowest-level one.
- The dots above each ability are the rivals it would reach now, in their colours. An arrow means they are behind you. On the road, the same rivals have a ring around them, which turns red while your missile is after them.
- During a race there is one line of text at a time, above the abilities. It tells you who hit you and with what. While a rival has your controls flipped, a pink frame and a countdown show how long is left. Falling off or popping also gets you a big "You got Squee'd!", with the name of the rival who did it if there was one. Whenever a player pops another or knocks them off, a killfeed at the top (at the left on a phone) shows who did it and with what for a few seconds.
- The label at the top left says which round it is, and whether you are racing or playing for the draft. The see-through map on the right shows the whole course from above with everyone on it. The yellow part is behind you. It shows every way through a fork, but no shortcuts.
- Two seconds after you finish a race, the camera follows someone who is still driving, a friend if there is one.
- The results show the course record: the best time a person (not a bot) has set in that environment. Beat it and it gets a gold plaque. Records are kept in your browser. In a lobby the host's records count, and guests keep a copy of any that are set.
- 30 seconds after the first finisher, everyone still racing is ranked by distance.

## What a match is made of

Pick one in the game settings, which open when you press **Play** or, in a lobby, **Game settings**.

- **Everything:** races, each followed by a mini game that decides who drafts first.
- **Just races:** no mini games or battles. Last place drafts first.
- **Just mini games:** one after another, with no races and no drafts. Each scores 10, 7, 4, 2 and 1 points, like a race.

## Level select

**Level select** on the main menu plays one race or one mini game on its own, picked from pictures of all of them. There are no points, no draft and no upgrades. Afterwards you can play it again or pick another. A race can be repeated on the very same road, while picking its place again makes a new one. Records count here too. In a lobby, the host can pick for everyone.

## Platform Battle

One of the mini games that decide draft order. It comes out of the same bag as the rest, but plays with the keys, cars and drafted upgrades of a race.

- Everyone starts on one round platform with three lives. Get knocked off or popped and you lose one. Last one standing drafts first.
- There are five platforms: Pinball Table, The Blender, King of the Hill, The Doughnut and Geyser Gardens.
- Ramming hurts the one who gets rammed. The more damage you have taken, the further you fly.
- Drafted abilities work here too. They go for the nearest rival, favouring whoever is in front of you.
- Yellow boxes drop from the sky. Drive into one for a weapon and fire it with E: three rockets, two punches from a boxing glove, two cherry bombs, or six seconds of being enormous.
- The outer ring blinks and falls away after 32, 50 and 68 seconds. After 110 seconds, whoever has the most lives wins.

## Mini games for draft order

Everyone plays a short game after each race, and the better you do, the sooner you draft. The top three also score 3, 2 and 1 points, which count towards the target, so a mini game can end the match. Except in Platform Battle, no upgrades count in here, everyone sees the whole floor, and the keys move you up, down, left and right on screen.

| Game | Idea |
| --- | --- |
| Platform Battle | Knock everyone off with abilities and weapons, as above |
| Color Panic | A color is called and every other tile drops |
| Hot Potato | Touch someone to hand over the bomb before it blows. It cannot go straight back |
| Bar Hop | Jump the sweeping bar, which speeds up and turns back |
| Paint Party | Paint the most tiles. Buckets make a big splash |
| Candy Rain | Catch candy and stars, dodge bombs |
| Egg Heist | Carry eggs to your nest and rob the others |
| Thin Ice | The ice breaks behind you, so keep moving |
| Cannon Alley | Get out of the way of cannons that light up before they fire |
| Snowball Fight | Space throws a snowball. A hit earns a point and costs the other one |
| Crown Thief | Score for every second you wear the crown |
| Beach Bash | Knock beach balls into the other goals, not your own |
| Balloon Bounce | Pump for points, but stop before the balloon bursts. Curtains hide the others until the round ends |
| Button Basher | Hammer Space to lift your rocket |
| Critter Count | Count the ducks, pigs or frogs that rush past |
| Quick Draw | Press Space when the lamp turns green, and not before |
| Copy Cat | Watch a row of arrows, then repeat it |
| Soccer | Two teams. Push or kick the ball into their goal |
| Flag Heist | Two teams. Bring their flag home and catch whoever takes yours |
| Tug of War | Two teams. Press Space on the beat to pull |
| Night Owl | Sneak across while the owl sleeps, and freeze when it looks |

With three or five players the teams are uneven, and the smaller one is a little faster (or pulls a little harder) to make up for it.

Each takes between half a minute and a minute, and no game comes up twice until all of them have been played. Level scores go to whoever got there first. In the team games, the winning team drafts first, and whoever did more for their side goes ahead of their teammates. Teams change from game to game.

Snowball Fight, Hot Potato, Crown Thief, Egg Heist, Soccer and Flag Heist are seen from behind your own ball or car and steer like a race. A small map in the corner turns with you and shows where everyone is. The other games are seen from above, where the keys are directions on screen.

## Garage

**Garage** on the title screen, or **Change my car** in a lobby, is where you pick one of ten cars (or a plain ball), a hat, a skin and a color. It only changes the picture: everything races by the same rules. Your pick is remembered, and friends in a lobby see it.

Colors tell racers apart, so no two are the same. If two friends want the same one, the earlier seat keeps it. Bots wear whatever is left, and they are balls if you are.

## Music

Every racecourse and every mini game has its own song, and the menus shuffle through five. A song that ends before its round does comes around again. Songs cross-fade, and it goes quiet while the wheel or the slot machine spins. The name of each new song shows in the corner for a few seconds.

**Settings** has the sound switch, the music volume and a switch for the song names. The volume is in the pause menu too.

**Graphics** is there as well, for each player's own computer. It changes nothing about the race, so everyone in a lobby can pick differently:

- **Auto** is the full picture, a little less sharp where the computer cannot keep up.
- **High** is always the full picture.
- **Medium** is less sharp on high-density screens such as a MacBook's, with haze a bit closer.
- **Low** draws about a seventh of the dots on such a screen, sees less far, and leaves out specks in the air and half the confetti. From the next visit on, edges are no longer smoothed either.

What plays where is in `src/songs.ts`. To give a place or a game another song, change its line there. To add a song, put an mp3 in `public/music`, named after the id you give it in `SONGS`. The ones there are all levelled to -18 LUFS, with the silence at both ends cut off, so do the same to a new one or it will stand out.

The page works without its `music` folder, only without music.

## Play with friends

1. Choose **Play with friends**, type a name and press **Host a lobby**.
2. Send the four letter code, or the invite link, to your friends.
3. Press **Start the match**. Bots fill empty seats, unless you set **Empty seats** to **Stay empty**. Then it takes two people to start. If someone leaves during a match, a bot always takes over.

Anyone who joins mid-match takes over a bot, and a bot takes over for anyone who leaves. The host's browser runs the match, so it ends if the host leaves. Everyone needs the same version of the game.

Browsers connect straight to the host. [PeerJS](https://peerjs.com)'s free public server introduces them and relays traffic for networks that block direct connections. To use your own [PeerServer](https://github.com/peers/peerjs-server) instead, for example while working offline:

```sh
npx -p peer peerjs --port 9000 --path /
VITE_PEER_HOST=localhost:9000 npm run dev
```

## If it runs slowly

First set **Graphics** to Low, in the settings or with Esc during a game. On a laptop, plug it in and turn off the browser's energy saver.

Add `?fps` to the address to see frames a second, how long the game itself works on each one, how sharp the picture is and which graphics card is drawing it.

- Little work but few frames: the graphics card or the browser is the limit. The game lowers its own sharpness step by step when that helps, and puts it back when it does not.
- A name like SwiftShader or Basic Render means that Chrome draws without the graphics card. Turn on graphics acceleration in Chrome's system settings.
- Smooth in an Incognito window only: an extension is slowing the page down.

## Code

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
