# TPC Ball

A party racing game for two to five friends, right in the browser. Race wind-up toys and hot dogs up a mountain and down again, knock each other off the road, settle scores in a mini game, then draft a new power-up and go again.

### [▶ Play it now](https://dstraffon.github.io/TPC_Ball/)

Nothing to install. You need a computer with a keyboard.

[![The main menu, with a race going on behind it](docs/images/title.jpg)](https://dstraffon.github.io/TPC_Ball/)

| | |
| --- | --- |
| ![Racing down a chequered road through a funfair](docs/images/funfair.jpg) | ![A fork in the road in a neon city at night](docs/images/neon-city.jpg) |
| ![Toy-sized cars racing across a kitchen](docs/images/kitchen.jpg) | ![The draft, with an upgrade in each capsule](docs/images/draft.jpg) |
| ![Two against two in the Soccer mini game](docs/images/soccer.jpg) | ![Paint Party, where the most painted tiles win](docs/images/paint-party.jpg) |

## What is in it

- **A new road every race**, with loops, cannons, trampolines, lifts, plinko walls, forks and hidden shortcuts, in 17 places from candyland to a haunted hollow to someone's kitchen.
- **23 upgrades to draft**, 11 abilities and 12 passives. Missiles, wings, goo, swapping places with whoever is ahead. Pick one twice and it gets stronger.
- **23 mini games**, including team games, mini golf, Dota 2 trivia and a battle on a crumbling platform. They decide who drafts first.
- **Ten cars** (or a plain ball), with hats, skins and colors.
- **Friends or bots.** Host a lobby and share a four letter code, or play alone against one to four bots.
- **Free drive** under Level select, to practice any course on your own.
- **Its own soundtrack**, with a song for every course and every mini game.

## How a match goes

1. **Race.** 1st to 5th place earn 10, 7, 4, 2 and 1 points. Fall off or run out of health and you go back to your last checkpoint.
2. **Mini game.** The top three earn 3, 2 and 1 points, and the better you do, the sooner you draft.
3. **Draft.** Everyone takes one upgrade. What is taken is gone, so whoever picks last gets the one left over.

The first to 70 points wins, but only a race can end the match. If two or more get there together, a sudden death race between them decides it. You can change that, the courses, the number of players and more in the game settings, or play only races or only mini games. [How TPC Ball works](docs/rules.md) has all the rules, every mini game and what the obstacles do.

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Move |
| Space | Jump |
| 1 to 5 | Fire the ability on that key |
| E | Fire the weapon from a yellow box |
| R and N | In a free drive: back to the last checkpoint, or on to the next |
| Tab (hold) | Compare everyone's stats and upgrades |
| Esc or P | Pause (online, the menu shows the lobby code and the race goes on) |
| M | Sound and music on or off |
| A and D, or left and right | Once you have finished: watch someone else |
| Enter | Skip ahead once you have finished |
| W A S D or arrows, then Space or Enter | Choose an upgrade in the draft (1 to 4 picks one directly) |
| Space or Enter | Skip the wheel or the slot machine |

In most mini games the keys move you up, down, left and right on screen. Each one says what its keys do before it starts.

## Play with friends

1. Choose **Play with friends**, type a name and press **Host a lobby**.
2. Send the four letter code, or the invite link, to your friends.
3. Press **Start the match**. Bots fill empty seats, unless you set **Empty seats** to **Stay empty**. Then it takes two people to start. If someone leaves during a match, a bot always takes over.

Anyone who joins mid-match takes over a bot, and a bot takes over for anyone who leaves. The host's browser runs the match, so it ends if the host leaves. Everyone needs the same version of the game.

## If a lobby does not work

The browser's console says what went wrong. Look on both the host's and the friend's computer, as each only sees its own side.

1. Open the console with F12, or Cmd+Option+J on a Mac, and pick the Console tab. Type `TPC` in its filter box to hide everything else.
2. Type `copy(tpcLog())` and press Enter. The whole log is now on the clipboard, ready to paste into a message. It holds player names and the lobby code, but no network addresses.

Do this before reloading the page, as that starts a new log. Add `?debug` to the address for everything the connection library has to say. Those extra lines do show network addresses, and only appear in the console.

## If it runs slowly

First set **Graphics** to Low, in the settings or with Esc during a game. On a laptop, plug it in and turn off the browser's energy saver.

Add `?fps` to the address to see frames a second, how long the game itself works on each one, how sharp the picture is and which graphics card is drawing it.

- Little work but few frames: the graphics card or the browser is the limit. The game lowers its own sharpness step by step when that helps, and puts it back when it does not.
- A name like SwiftShader or Basic Render means that Chrome draws without the graphics card. Turn on graphics acceleration in Chrome's system settings.
- Smooth in an Incognito window only: an extension is slowing the page down.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer (24 is what the published game is built with).

```sh
git clone https://github.com/dstraffon/TPC_Ball.git
cd TPC_Ball
npm install
npm run dev      # play at the address it prints
npm test         # rules, tracks and full simulated matches
npm run build    # dist/index.html, with the songs beside it in dist/music
```

[Working on TPC Ball](docs/development.md) explains how the code is laid out, how online play works and how the game is published.

## Credits

Game and music by [Dylan](https://github.com/dstraffon), built with [Claude Code](https://claude.com/claude-code). It runs on [three.js](https://threejs.org) and [PeerJS](https://peerjs.com), with the fonts [Chango](https://fonts.google.com/specimen/Chango) and [Baloo 2](https://fonts.google.com/specimen/Baloo+2).
