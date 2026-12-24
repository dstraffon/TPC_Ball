import '@fontsource/chango/latin-400.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './style.css';
import { Sound } from './audio';
import { Keys } from './keys';
import { RACERS } from './racers';
import { View } from './render/view';
import { Bot, Difficulty, botDraft } from './sim/bot';
import { Match } from './sim/match';
import { Race, RaceEvent, TICK } from './sim/race';
import { Rng } from './sim/rng';
import { generateTrack } from './sim/track';
import { UpgradeId, emptyLoadout } from './sim/upgrades';
import { Screen, UI } from './ui/ui';

const ME = 0;
const PLAYERS = RACERS.length;
const BOT_PICK_DELAY = 1.1;

const ui = new UI();
const sound = new Sound();
const view = new View(document.getElementById('view') as HTMLCanvasElement);

let screen: Screen = 'title';
let difficulty: Difficulty = 'normal';
let match = new Match(PLAYERS, 1);
let race: Race;
let bots: (Bot | null)[] = [];
let focus = 1;
let paused = false;
let pickT = 0;
let draftRng = new Rng(1);
const freshSeed = () => Math.floor(Math.random() * 1e9);

function show(s: Screen) {
  screen = s;
  ui.show(s);
}

function startRace(human: boolean) {
  const seed = human ? match.trackSeed() : freshSeed();
  const loadouts = human ? match.loadouts : RACERS.map(emptyLoadout);
  race = new Race(generateTrack(seed), loadouts, seed);
  bots = RACERS.map((_, i) => (human && i === ME ? null : new Bot(i, seed, difficulty, human ? ME : -1)));
  focus = human ? ME : 1 + (seed % (PLAYERS - 1));
  view.load(race, human ? match.round - 1 + (match.seed % 4) : seed % 4, human ? focus : -1);
  keys.clear();
}

function toTitle() {
  setPaused(false);
  startRace(false);
  // Skip the countdown behind the title.
  race.time = -0.01;
  show('title');
}

function setPaused(on: boolean) {
  paused = on;
  keys.clear();
  ui.paused(on);
}

function endRace() {
  const champ = match.finishRace(race.order());
  ui.results(race, match, champ);
  sound.fanfare();
  show('results');
}

function openDraft() {
  match.startDraft();
  pickT = BOT_PICK_DELAY;
  show('draft');
  ui.draft(match, ME);
}

function pick(id: UpgradeId) {
  if (!match.pick(id)) return;
  sound.pick();
  pickT = BOT_PICK_DELAY;
  ui.draft(match, ME);
}

function next() {
  if (screen === 'results') {
    const champ = match.champion();
    if (champ < 0) openDraft();
    else {
      ui.champion(match, champ);
      sound.fanfare();
      show('champion');
    }
  } else if (screen === 'draft' && match.picker() < 0) {
    match.nextRound();
    startRace(true);
    show('hud');
  } else if (screen === 'champion') toTitle();
}

const keys = new Keys((code) => {
  sound.unlock();
  if (code === 'KeyM') {
    toggleMute();
    return true;
  }
  if ((code === 'Escape' || code === 'KeyP') && screen === 'hud') {
    setPaused(!paused);
    return true;
  }
  if (code === 'Enter' && screen === 'hud' && !paused && race.balls[ME].state === 'finished') {
    race.closing = 0;
    return true;
  }
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code);
  if (digit && screen === 'draft' && match.picker() === ME) {
    pick(match.draft!.options[Number(digit[1]) - 1]);
    return true;
  }
  return false;
});

function toggleMute() {
  sound.muted = !sound.muted;
  ui.muted(sound.muted);
}

ui.onPlay = (d) => {
  sound.unlock();
  difficulty = d;
  match = new Match(PLAYERS, freshSeed());
  draftRng = new Rng(match.seed + 1);
  startRace(true);
  show('hud');
};
ui.onNext = next;
ui.onPick = (id) => {
  if (match.picker() === ME) pick(id);
};
ui.onResume = () => setPaused(false);
ui.onQuit = toTitle;
ui.onMute = toggleMute;
const autoPause = () => {
  if (screen === 'hud' && !race.over) setPaused(true);
};
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => document.hidden && autoPause());

function onEvent(e: RaceEvent) {
  view.onEvent(e, race, focus);
  if (screen !== 'hud') return;
  const n = ui.name;
  switch (e.type) {
    case 'count': ui.big(String(e.n)); sound.count(); break;
    case 'go': ui.big('Go!', 0.8); sound.go(); break;
    case 'jump': if (e.ball === ME) sound.jump(); break;
    case 'land': if (e.ball === ME) sound.land(); break;
    case 'pad': if (e.ball === ME) e.kind === 'boost' ? sound.boost() : sound.bounce(); break;
    case 'bump': if (e.a === ME || e.b === ME) sound.bump(e.power); break;
    case 'boom': if (e.target === ME || e.owner === ME) sound.boom(); break;
    case 'pop':
      ui.feed(e.by >= 0 ? `${n(e.by)} popped ${n(e.ball)}` : `${n(e.ball)} popped`);
      sound.boom();
      break;
    case 'fall':
      ui.feed(e.by >= 0 ? `${n(e.by)} knocked off ${n(e.ball)}` : `${n(e.ball)} fell off`);
      if (e.ball === ME) sound.fall();
      break;
    case 'use': {
      const near = e.ball === ME || e.target === ME;
      if (e.target >= 0) ui.feed(`${n(e.ball)} ${e.ability === 'missile' ? 'fired at' : 'reversed'} ${n(e.target)}`);
      if (!near && e.ability !== 'pulse' && e.ability !== 'pull') break;
      ({ boost: () => sound.boost(), superjump: () => sound.bounce(), missile: () => sound.missile(), pull: () => sound.pull(), pulse: () => sound.pulse(), reverse: () => sound.reverse() })[e.ability]();
      break;
    }
    case 'finish':
      if (e.ball === ME) {
        ui.big(['1st!', '2nd!', '3rd', '4th'][e.place - 1], 2.5);
        sound.fanfare();
      }
      break;
    case 'over': endRace(); break;
  }
}

function stepRace() {
  const human = screen === 'hud';
  const mine = human ? keys.read(TICK) : null;
  race.step(race.balls.map((_, i) => bots[i]?.think(race, TICK) ?? mine ?? { throttle: 0, steer: 0, jump: false, use: -1 }));
  const events = race.events;
  race.events = [];
  events.forEach(onEvent);
}

let last = performance.now();
let acc = 0;
/** Advances everything by `dt` seconds and draws once. */
function frame(dt: number, draw = true) {
  if (!paused) {
    acc += dt;
    while (acc >= TICK) {
      acc -= TICK;
      stepRace();
    }
    if (screen === 'title' && race.over) toTitle();
    if (screen === 'draft' && match.picker() >= 0 && match.picker() !== ME && (pickT -= dt) <= 0)
      pick(botDraft(match.available(), match.loadouts[match.picker()], draftRng));
  }
  if (screen === 'hud') ui.hud(race, match, ME, dt);
  // The draft covers the whole window, so there is nothing to draw behind it.
  if (draw && screen !== 'draft') {
    const orbit = screen !== 'title' && race.balls[focus].state === 'finished';
    view.frame(race, acc / TICK, paused ? 0 : dt, focus, orbit || screen === 'results' || screen === 'champion');
  }
}
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}

// Name tags and banners are drawn to canvases, so the fonts have to be in first.
await Promise.all(['400 40px Chango', '800 40px "Baloo 2"'].map((f) => document.fonts.load(f))).catch(() => {});
toTitle();
// `?manual` hands the clock to an automated playtest.
if (location.search.includes('manual')) Object.assign(window, { game: { frame, get race() { return race; }, get match() { return match; }, get screen() { return screen; } } });
else requestAnimationFrame(loop);
