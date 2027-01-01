import '@fontsource/chango/latin-400.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './style.css';
import { Sound } from './audio';
import { cryOf } from './cries';
import { Keys } from './keys';
import { Music, shuffled } from './music';
import { ColorId, RACERS, Style, USUAL, cleanStyle, dress, painted, settle } from './racers';
import { logoReady, logoUrl } from './render/logo';
import { CLOUDS, findTheme, pickTheme, themeNamed } from './render/theme';
import { QUALITIES } from './render/quality';
import { View } from './render/view';
import { FromGuest, FromHost, Phase, Seat, Sync, VERSION, checkSync, cleanName } from './net/protocol';
import { Link, Room, RoomError, cleanCode, hostRoom, joinRoom } from './net/room';
import { Predictor, RemoteInput, SNAPSHOT_EVERY, snapshot } from './net/sync';
import { startTicker } from './net/ticker';
import { RecordNews, enter } from './records';
import { logger, startLog } from './log';
import { isBattle } from './sim/battle';
import { BattleBot } from './sim/battleBot';
import { Bot, Difficulty, botDraft } from './sim/bot';
import { FreeDrive } from './sim/free';
import { Level, Match, PLAYS, Play, SIZES, Size, TARGETS, Target, USUAL_SIZE, USUAL_TARGET } from './sim/match';
import { MiniBot, TeamMini, isMini, miniDef } from './sim/mini';
import { BallState, Race, RaceEvent, TICK, WEAPON_SLOT, noInput } from './sim/race';
import { Rng } from './sim/rng';
import { generateTrack } from './sim/track';
import { twistFor } from './sim/twist';
import { ActiveId, UpgradeId, emptyLoadout } from './sim/upgrades';
import { GAME_SONGS, MENU_SONGS, RACE_SONGS, SONGS, SongId } from './songs';
import { loadStyle, saveStyle, sitIn } from './style';
import { Garage } from './ui/garage';
import { Courses } from './ui/courses';
import { Levels } from './ui/levels';
import { Meter } from './ui/meter';
import { ROLL, SPIN_TIME } from './ui/spin';
import { Screen, UI } from './ui/ui';

const BOT_PICK_DELAY = 1.1;
/** Online, a player who takes longer than this gets a pick made for them. */
const PICK_LIMIT = 30;

for (const o of document.querySelectorAll<HTMLImageElement>('img.logo')) o.src = logoUrl;
Object.assign(document.head.appendChild(document.createElement('link')), { rel: 'icon', href: logoUrl });

startLog(VERSION);
const log = logger('lobby');

const ui = new UI();
const garage = new Garage();
const levels = new Levels();
const courses = new Courses();
const sound = new Sound();
const music = new Music((id) => `music/${id}.mp3`);
type Saved = 'name' | 'bots' | 'play' | 'target' | 'players' | 'fill' | 'maps' | 'music' | 'songs' | 'quality';
const store = {
  get(key: Saved) {
    try { return localStorage.getItem(`tpc-ball-${key}`) ?? ''; } catch { return ''; }
  },
  set(key: Saved, v: string) {
    try { localStorage.setItem(`tpc-ball-${key}`, v); } catch { /* Private windows may refuse. */ }
  },
};

/** How good the picture looks. Everyone picks this for their own computer. */
const savedQuality = QUALITIES.find((q) => q === store.get('quality')) ?? 'auto';
const view = new View(document.getElementById('view') as HTMLCanvasElement, savedQuality);

let screen: Screen = 'title';
let difficulty: Difficulty = 'normal';
let play: Play = 'both';
/** Points that win the next match. */
let target: Target = USUAL_TARGET;
/** The names of the places to race in, or none for all of them. */
let maps: string[] = [];
/** How many race in the next match, bots included. */
let size: Size = USUAL_SIZE;
/** Whether bots take the empty seats of a lobby. */
let fill = true;
let match = new Match(size, 1);
let race: Race;
let bots: (Bot | BattleBot | MiniBot | null)[] = [];
let focus = 1;
/** The menu is open. Alone, that also stops the race. */
let paused = false;
/** What the latest race did to the record of its course. */
let record: RecordNews | null = null;
/** The environment of the latest round, which is what a course record belongs to. */
let course = '';
let pickT = 0;
/** Seconds since the wheel or the slot machine started. */
let spinT = 0;
let draftRng = new Rng(1);
/** Which seat is ours, and which are played by people. */
let me = 0;
const humans: number[] = [0];
/** What we picked in the garage, or null if we never have. */
let chosen = loadStyle();
const freshSeed = () => Math.floor(Math.random() * 1e9);

interface Guest {
  link: Link;
  seat: number;
  input: RemoteInput;
}
/** Set while in a lobby or an online match. The host runs the game and guests follow it. */
let online:
  | null
  | { role: 'host'; room: Room; guests: Guest[]; seats: Seat[]; phase: Phase; raceId: number }
  | { role: 'guest'; room: Room; link: Link; raceId: number; predictor: Predictor | null } = null;
let stopTicker = () => {};
/** Counts attempts to get online, so an abandoned one cannot finish later. */
let attempt = 0;

/** Our own settings, from last time or from before a host's took over. */
function loadSettings() {
  const bots = store.get('bots');
  difficulty = bots === 'chill' || bots === 'wild' ? bots : 'normal';
  play = PLAYS.find((p) => p === store.get('play')) ?? 'both';
  target = TARGETS.find((t) => String(t) === store.get('target')) ?? USUAL_TARGET;
  size = SIZES.find((n) => String(n) === store.get('players')) ?? USUAL_SIZE;
  fill = store.get('fill') !== 'off';
  maps = store.get('maps').split('|').filter(themeNamed);
  showRules();
}
/** In a lobby, the table can be larger than what the host picked. */
function showRules() {
  ui.rules({ play, maps, size: online ? cast.length : size, fill, difficulty, target }, online ? humans.length : 0);
}
/** Music settings are ours alone, whoever hosts. */
let songNames = store.get('songs') !== 'off';
function setMusic(percent: number) {
  music.setVolume(percent / 100);
  ui.music(percent, songNames);
}
const savedVolume = store.get('music');
setMusic(/^\d+$/.test(savedVolume) ? Math.min(100, Number(savedVolume)) : 60);
music.onSong = (id) => {
  if (inMenus() || screen === 'garage') menuSong = id;
  if (songNames) ui.song(SONGS[id as SongId]);
};

/** Screens with bots racing behind them. */
const inMenus = () => ['title', 'rules', 'courses', 'settings', 'help', 'levels', 'friends', 'lobby'].includes(screen);

function show(s: Screen) {
  // The results are about us again.
  if (s === 'results' && focus !== me && race.balls[me].state !== 'out') watch(me);
  screen = s;
  ui.show(s);
  score();
}

/** The song of the round that is on. */
const roundSong = (): SongId | undefined => (inMini() ? GAME_SONGS[match.mini!.id] : RACE_SONGS[placeNow().name]);
/** Which menu song was heard last. */
let menuSong = '';
/** Puts on the music for the screen we are on. */
function score() {
  if (inMenus() || screen === 'garage') music.play('menu', shuffled<string>(MENU_SONGS, menuSong));
  // Quiet for the drum roll. The name of the next song would give away what comes up.
  else if (screen === 'spin') music.rest(roundSong());
  else if (screen === 'hud') {
    const song = roundSong();
    if (song) music.play(`round ${++rounds}`, [song]);
    else music.rest();
  }
  dimMusic();
}
let rounds = 0;
/** Results, the draft and the podium keep the song of their round, but further back. */
const dimMusic = () => music.dim(paused ? 0.35 : screen === 'results' || screen === 'draft' || screen === 'champion' ? 0.6 : 1);

const botSeat = (i: number): Seat => ({ name: i ? RACERS[i].name : 'Host', human: false });
/** Who sits where, and what they picked. */
const alone = (): Seat[] => Array.from({ length: size }, (_, i) => (i ? botSeat(i) : { name: 'You', human: true, style: chosen }));
let cast: Seat[] = alone();
/** Puts everyone in what they picked. Not in the middle of a round, when people know each other by color. */
function dressUp() {
  dress(cast);
  sitIn(me);
  RACERS.forEach((r, i) => document.documentElement.style.setProperty(`--p${i}`, r.color));
}

const demoNames = RACERS.map((r, i) => (i ? r.name : 'Jellybean'));
/** `?place=house` in the address keeps every solo round in one environment. */
const fixedPlace = findTheme(new URLSearchParams(location.search).get('place') ?? '');
/** Bots race on their own behind the menus, up in the clouds of the logo. */
function startDemo() {
  dressUp();
  const seed = freshSeed();
  race = new Race(generateTrack(seed), cast.map(emptyLoadout), seed);
  race.time = -0.01; // No countdown.
  bots = cast.map((_, i) => new Bot(i, seed, difficulty));
  focus = 1 + (seed % (cast.length - 1));
  view.load(race, fixedPlace ?? CLOUDS, -1, demoNames);
}

/** A mini game is on, rather than a race. */
const inMini = () => !!match.mini && !match.mini.order;
const newBot = (seat: number) => !inMini() ? new Bot(seat, match.trackSeed(), difficulty, humans) : new (isBattle(race) ? BattleBot : MiniBot)(seat, match.trackSeed(), difficulty);

/** Where the round on now takes place. */
const placeNow = () => (match.level && 'place' in match.level && themeNamed(match.level.place)) || (!online && fixedPlace) || pickTheme(match.seed, match.round, match.maps);

/** Gets the next round ready behind the wheel or the slot machine, or goes straight to it. */
function startRace(spin = true) {
  dressUp();
  const seed = match.trackSeed();
  const mini = inMini() ? miniDef(match.mini!.id) : null;
  const free = isFree(match.level);
  race = mini ? mini.make(seed, match.loadouts) : free ? new FreeDrive(generateTrack(seed), match.loadouts[0], seed) : new Race(generateTrack(seed), match.loadouts, seed, twistFor(seed, match.round), match.sudden?.racers);
  bots = race.balls.map((_, i) => (online?.role === 'guest' || humans.includes(i) ? null : newBot(i)));
  // Whoever is not in the sudden death race watches it, a friend if possible.
  const final = match.sudden?.racers ?? [];
  focus = !final.length || final.includes(me) ? me : final.find((i) => humans.includes(i)) ?? final[0];
  const theme = placeNow();
  course = theme.name;
  view.load(race, theme, focus, ui.names);
  if (mini) ui.intro(mini, match, isBattle(race) ? race.arena.name : '', race instanceof TeamMini ? race : null, me);
  else ui.where(theme.name, race.twist, match.level ? 0 : match.round, match.trailing(me), match.sudden?.racers, free);
  ui.newRace();
  if (online?.role === 'host') {
    online.raceId++;
    for (const g of online.guests) g.input = new RemoteInput();
  }
  // There is nothing to pick when a player or the address already has.
  if (!spin || match.level || (!mini && (match.maps.length === 1 || (!online && fixedPlace)))) return beginRace();
  if (mini) ui.slots(match);
  else ui.wheel(match, theme, race.twist);
  // The first picture of a new place takes a moment, so get it over with now.
  view.frame(race, 0, 0, focus, false);
  spinT = 0;
  show('spin');
}

/** The round itself, once the wheel has stopped. */
function beginRace() {
  keys.clear();
  if (online?.role === 'guest') {
    online.predictor = new Predictor(race, me, online.raceId);
    view.offsets = online.predictor.offsets;
  }
  show('hud');
}

/** Starts the next round here, and for everyone who follows. */
function openRace() {
  startRace();
  syncAll(screen === 'spin' ? 'spin' : 'race');
}

function endSpin() {
  beginRace();
  syncAll('race');
}

/** Once to stop the wheel, and again to start the round. */
function skipSpin() {
  if (screen !== 'spin' || online?.role === 'guest') return;
  if (spinT >= ROLL) return endSpin();
  spinT = ROLL;
  syncAll('spin');
}

function startMatch() {
  seatPeople();
  match = new Match(cast.length, freshSeed(), play, target, maps);
  draftRng = new Rng(match.seed + 1);
  openRace();
}

const isFree = (l: Level | null) => !!l && 'place' in l && !!l.free;
/** One race or mini game on its own. The same seed gives the same road again. */
function playLevel(level: Level, seed = freshSeed()) {
  if (online?.role === 'guest') return;
  seatPeople();
  if (!online) cast = isFree(level) ? alone().slice(0, 1) : alone();
  match = Match.single(cast.length, seed, level);
  openRace();
}

/** The level select, from the title screen or the host's lobby. */
function openLevels() {
  show('levels');
  levels.open(!online);
}
function closeLevels() {
  if (screen === 'levels') show(online ? 'lobby' : 'title');
}

function toTitle() {
  leaveOnline();
  loadSettings();
  cast = alone();
  setPaused(false);
  startDemo();
  show('title');
}

function setPaused(on: boolean) {
  paused = on;
  keys.clear();
  ui.paused(on, online?.room.code);
  dimMusic();
}

const finishTimes = () => race.balls.map((b) => b.finishTime);

function endRace() {
  if (inMini()) match.finishMini(race.order(), isMini(race) && race.kind === 'score' ? race.tally : race.balls.map((b) => (b.finishTime < Infinity ? b.finishTime : -1)));
  else match.finishRace(race.order());
  // Alone, the name is whatever we last played under with friends.
  record = isMini(race) || isBattle(race) ? null : enter(course, humans.filter((i) => race.balls[i].state === 'finished').map((i) => ({ time: race.balls[i].finishTime, name: online ? ui.names[i] : store.get('name') })));
  showResults(finishTimes());
  if (online) setPaused(false);
  show('results');
  crown();
  syncAll('results');
}

const showResults = (times: number[]) => ui.results(times, match, me, record, course);

/** The winner's big moment on the results screen, unless it is still going from the round itself. */
function crown() {
  const { fresh, bonus } = ui.crown(match, me);
  if (fresh) {
    sound.win();
    if (bonus) sound.nutback();
  }
  // A broken record waits until the winner has been heard.
  const wait = !fresh ? 0.3 : bonus ? 3 : 1.6;
  const broken = ui.stamp(wait);
  if (broken) sound.record(wait);
  // Last place comes last here too.
  const nap = wait + (broken ? 1.4 : 0.3);
  ui.ratbed(match, me, nap);
  sound.ratbed(nap);
}

/** Everyone still in a mini game is a bot: work out how it ends. */
function skipMini() {
  while (!race.over) {
    race.step(race.balls.map((_, i) => bots[i]?.think(race, TICK) ?? noInput()));
    race.events = [];
  }
  endRace();
}

const pickTime = () => (humans.includes(match.picker()) ? PICK_LIMIT : BOT_PICK_DELAY);

function openDraft() {
  match.startDraft();
  pickT = pickTime();
  show('draft');
  ui.draft(match, me);
  syncAll('draft');
}

function pick(id: UpgradeId) {
  if (!match.pick(id)) return;
  sound.pick();
  pickT = pickTime();
  ui.draft(match, me);
  syncAll('draft');
}

/** Our own pick. Guests ask the host for it. */
function pickMine(id: UpgradeId) {
  if (match.picker() !== me) return;
  if (online?.role === 'guest') online.link.send({ t: 'pick', id } satisfies FromGuest);
  else pick(id);
}

/** Everyone steps onto the podium. */
function showChampion() {
  ui.champion(match, match.champion(), me);
  view.podium(match.standings(), ui.names);
}

function next() {
  if (online?.role === 'guest') return;
  if (screen === 'results' && match.level) {
    // A road is worth another try, but a mini game would be the very same puzzle.
    playLevel(match.level, 'place' in match.level ? match.seed : undefined);
  } else if (screen === 'results') {
    const champ = match.champion();
    if (match.suddenDue) {
      match.startSudden();
      openRace();
    } else if (match.miniDue) {
      match.startMini();
      openRace();
    } else if (champ < 0 && match.play === 'minis') {
      match.nextRound();
      openRace();
    } else if (champ < 0) openDraft();
    else {
      showChampion();
      show('champion');
      syncAll('champion');
    }
  } else if (screen === 'draft' && match.picker() < 0) {
    match.nextRound();
    openRace();
  } else if (screen === 'champion') {
    if (online) toLobby();
    else toTitle();
  }
}

/* ---- Online, both sides ---- */

function openFriends(message = '', code = '') {
  ui.status(message);
  ui.friends(store.get('name'), code);
  show('friends');
}

function leaveOnline() {
  attempt++;
  ui.status('');
  stopTicker();
  stopTicker = () => {};
  const was = online;
  if (was) log.info(`Leaving lobby ${was.room.code} as ${was.role}, on screen ${screen}`);
  online = null;
  me = 0;
  humans.splice(0, humans.length, 0);
  ui.names = RACERS.map((r) => r.name);
  cast = alone();
  ui.role = 'solo';
  if (was?.role === 'host') for (const g of was.guests) g.link.close();
  if (was?.role === 'guest') was.link.close();
  was?.room.close();
}

function goOnline(state: NonNullable<typeof online>) {
  online = state;
  ui.role = state.role;
  ui.status('');
  stopTicker = startTicker(() => {
    const now = performance.now();
    if (online?.role === 'host') for (const g of online.guests.slice()) g.link.poll(now);
    else online?.link.poll(now);
    if (document.hidden) tick(now, false);
  });
}

function applySeats(seats: Seat[]) {
  cast = seats;
  ui.names = seats.map((s) => s.name);
  humans.splice(0, humans.length, ...seats.flatMap((s, i) => (s.human ? [i] : [])));
}

/* ---- Hosting ---- */

async function host(name: string) {
  store.set('name', name);
  const mine = ++attempt;
  ui.status('Opening a lobby…', true);
  try {
    const room = await hostRoom(greet);
    if (mine !== attempt) return room.close();
    log.info(`Hosting ${room.code} as "${name}", version ${VERSION}`);
    goOnline({ role: 'host', room, guests: [], seats: [{ name, human: true, style: chosen }], phase: 'lobby', raceId: 0 });
    toLobby();
  } catch (e) {
    if (!(e instanceof RoomError)) log.error('Hosting failed', e);
    if (mine === attempt) ui.status((e as Error).message);
  }
}

/** People first, in the order they came, and then as many free seats as it takes to make `n`. */
function arrange(n: number) {
  if (online?.role !== 'host') return;
  const people = online.seats.flatMap((s, i) => (s.human ? [i] : []));
  const seats = people.map((i) => (online as { seats: Seat[] }).seats[i]);
  for (const g of online.guests) g.seat = people.indexOf(g.seat);
  while (seats.length < n) seats.push(botSeat(seats.length));
  online.seats = seats;
  applySeats(seats);
}
/** Just before a round from the lobby: without bots, the free seats go. */
function seatPeople() {
  if (online?.role === 'host' && online.phase === 'lobby') arrange(fill ? size : 0);
}
/** A lobby without bots takes two people. */
const enough = () => fill || humans.length > 1;

function toLobby() {
  if (online?.role !== 'host') return;
  arrange(size);
  startDemo();
  show('lobby');
  syncAll('lobby');
}

/** Fills in the lobby, which may be waiting behind the garage. */
function showLobby() {
  if (!online) return;
  dressUp();
  garage.reserve(reserved());
  showRules();
  ui.lobby(online.room.code, cast, me, fill);
}

/** Colors that the other people in the lobby wear. */
function reserved() {
  const worn = settle(cast);
  return new Map<ColorId, string>(cast.flatMap((s, i) => (s.human && i !== me ? [[worn[i].color, s.name] as const] : [])));
}

function syncAll(phase: Phase) {
  if (online?.role !== 'host') return;
  if (phase !== online.phase) log.info(`Everyone to ${phase}, round ${match.round}, ${humans.length} people`);
  online.phase = phase;
  if (phase === 'lobby') showLobby();
  for (const g of online.guests) syncTo(g);
}

function syncTo(g: Guest) {
  if (online?.role !== 'host') return;
  g.link.send({
    t: 'sync', phase: online.phase, you: g.seat, seats: online.seats, difficulty, play, target, maps, fill, raceId: online.raceId,
    match: match.save(), times: finishTimes().map((t) => (t < Infinity ? t : null)), pickLeft: pickT, spun: spinT, record,
  } satisfies Sync);
}

const tellAll = (m: FromHost) => online?.role === 'host' && online.guests.forEach((g) => g.link.send(m));

/** Someone connected. They get a seat once they say hello. */
function greet(link: Link) {
  let guest: Guest | null = null;
  const hear = (raw: unknown) => {
    const m = raw as FromGuest;
    if (online?.role !== 'host' || typeof m !== 'object' || !m) return log.warn(`${link.who}: message ignored`, online ? typeof m : 'as we are not hosting');
    if (m.t === 'hello' && !guest) {
      const refuse = (why: string) => {
        log.warn(`${link.who}: turned away "${cleanName(m.name)}", version ${m.version} (ours is ${VERSION}), on screen ${screen}: ${why}`);
        link.send({ t: 'refused', why } satisfies FromHost);
        link.closeSoon();
      };
      if (m.version !== VERSION) return refuse('You and the host have different versions of the game. Get the same one and try again.');
      const name = cleanName(m.name);
      const seat = online.seats.findIndex((s) => !s.human);
      if (seat < 0) return refuse(online.phase === 'lobby' ? 'That lobby is full. The host can make room for up to five.' : 'They are playing and have no free seat. Try again after the match.');
      link.who += ` "${name}"`;
      log.info(`${link.who}: takes seat ${seat} during ${online.phase}`);
      guest = { link, seat, input: new RemoteInput() };
      online.guests.push(guest);
      takeSeat(seat, { name, human: true, style: cleanStyle(m.style) }, `${name} joined`);
    } else if (m.t === 'style' && guest) {
      online.seats[guest.seat].style = cleanStyle(m.style);
      if (online.phase === 'lobby') syncAll('lobby');
    } else if (m.t === 'pick' && guest && screen === 'draft' && match.picker() === guest.seat) pick(m.id as UpgradeId);
    else log.warn(`${link.who}: "${m.t}" did not fit, on screen ${screen}`, m.t === 'pick' ? `with seat ${match.picker()} picking` : '');
  };
  link.onMessage = (raw) => {
    try {
      hear(raw);
    } catch (e) {
      log.error(`${link.who}: their message broke something`, e);
    }
  };
  link.onFast = (b) => {
    if (guest && online?.role === 'host') guest.input.receive(b, online.raceId, race.tick);
  };
  link.onClose = () => {
    if (!guest || online?.role !== 'host') return;
    online.guests = online.guests.filter((g) => g !== guest);
    const { name } = online.seats[guest.seat];
    takeSeat(guest.seat, botSeat(guest.seat), online.phase === 'lobby' && !fill ? `${name} left` : `${name} left, ${RACERS[guest.seat].name} takes over`);
  };
}

/** Swaps a person and a bot, even in the middle of a match. */
function takeSeat(seat: number, who: Seat, note: string) {
  if (online?.role !== 'host') return;
  online.seats[seat] = who;
  applySeats(online.seats);
  if (online.phase !== 'lobby') {
    bots[seat] = who.human ? null : newBot(seat);
    view.rename(seat, who.name);
    if (screen === 'draft') {
      if (match.picker() === seat) pickT = pickTime();
      ui.draft(match, me);
    }
    if (screen === 'results') showResults(finishTimes());
    if (screen === 'champion') ui.champion(match, match.champion(), me);
  }
  syncAll(online.phase);
  ui.note(note);
  tellAll({ t: 'note', text: note });
}

/* ---- Joining ---- */

async function join(name: string, code: string) {
  store.set('name', name);
  const mine = ++attempt;
  ui.status(`Joining ${code}…`, true);
  try {
    const { room, link } = await joinRoom(code);
    if (mine !== attempt) {
      link.close();
      return room.close();
    }
    log.info(`In ${code} as "${name}", version ${VERSION}, asking for a seat`);
    goOnline({ role: 'guest', room, link, raceId: -1, predictor: null });
    const drop = (why: string) => {
      if (online?.role !== 'guest' || online.link !== link) return;
      log.warn(`Out of lobby ${code}, on screen ${screen}: ${why}`);
      toTitle();
      openFriends(why, code);
    };
    link.onMessage = (m) => {
      try {
        fromHost(m as FromHost, drop);
      } catch (e) {
        log.error(`Could not follow the host's "${(m as FromHost | null)?.t}" message`, e);
        drop('Something went wrong talking to the host. Try joining again.');
      }
    };
    link.onFast = (b) => {
      if (online?.role === 'guest' && screen === 'hud') online.predictor?.receive(b);
    };
    link.onClose = () => drop('The connection to the host ended.');
    ui.status('Connected. Taking a seat…', true);
    link.send({ t: 'hello', version: VERSION, name, style: chosen } satisfies FromGuest);
  } catch (e) {
    if (!(e instanceof RoomError)) log.error('Joining failed', e);
    if (mine === attempt) ui.status((e as Error).message);
  }
}

function fromHost(m: FromHost, drop: (why: string) => void) {
  if (online?.role !== 'guest') return;
  if (m.t === 'refused') drop(String(m.why));
  else if (m.t === 'note') ui.note(String(m.text));
  else if (m.t === 'events') {
    if (m.raceId === online.raceId && screen === 'hud') m.events.filter((e) => !isLocal(e)).forEach(onEvent);
  } else if (m.t === 'sync') follow(checkSync(m));
}

/** Shows whatever the host is showing. */
function follow(s: Sync) {
  if (online?.role !== 'guest') return;
  if (online.raceId < 0 && me !== s.you) log.info(`Got seat ${s.you}`);
  const picked = match.draft?.picks.length ?? 0;
  me = s.you;
  difficulty = s.difficulty;
  play = s.play;
  target = s.target;
  maps = s.maps;
  fill = s.fill;
  applySeats(s.seats);
  if (online.raceId < 0) dressUp();
  match = Match.load(s.match);
  pickT = s.pickLeft;
  const times = s.times.map((t) => t ?? Infinity);
  if (s.phase === 'race' || s.phase === 'spin') {
    if (s.raceId !== online.raceId) {
      online.raceId = s.raceId;
      online.predictor = null;
      const from = performance.now();
      startRace(s.phase === 'spin');
      // Building the place took a while, and the host's wheel did not wait.
      spinT = s.spun + (performance.now() - from) / 1000;
    } else {
      s.seats.forEach((q, i) => view.rename(i, q.name));
      if (s.phase === 'spin') spinT = Math.max(spinT, s.spun);
      else if (screen === 'spin') beginRace();
    }
    return;
  }
  if (paused) setPaused(false);
  // The lobby can change behind our back while we are in the garage.
  const fresh = screen !== s.phase && !(s.phase === 'lobby' && screen === 'garage');
  if (s.phase === 'lobby') {
    if (fresh) startDemo();
    showLobby();
  } else {
    // Joining between races: there is no race to show behind the results yet.
    if (s.phase === 'results') {
      record = s.record;
      // We may not have been here for the race.
      course = placeNow().name;
      if (fresh && record?.fresh) enter(course, [record.best]);
      showResults(times);
    }
    if (s.phase === 'draft') {
      ui.draft(match, me);
      if (!fresh && match.draft!.picks.length > picked) sound.pick();
    }
    if (s.phase === 'champion') {
      if (fresh) showChampion();
      else ui.champion(match, match.champion(), me);
    }
  }
  if (fresh) show(s.phase);
  if (fresh && s.phase === 'results') crown();
}

/** Things a guest hears from their own copy at once, rather than from the host a moment later. */
const isLocal = (e: RaceEvent) =>
  e.type === 'count' || e.type === 'go' || e.type === 'over' ||
  ((e.type === 'jump' || e.type === 'land' || e.type === 'pad' || e.type === 'ride' || e.type === 'bonk' || e.type === 'checkpoint' || e.type === 'use' || e.type === 'respawn') && e.ball === me);

/* ---- Input ---- */

document.getElementById('ki')!.addEventListener('animationstart', (e) => e.animationName === 'ki' && sound.ki());
view.onLanding = (place) => (place ? sound.land() : sound.fanfare());

const keys = new Keys((code) => {
  sound.unlock();
  if (code === 'KeyM') {
    toggleMute();
    return true;
  }
  if (screen === 'levels') {
    if (code === 'Escape') closeLevels();
    else return levels.key(code);
    return true;
  }
  if (screen === 'courses') {
    if (code === 'Escape') courses.done();
    else return courses.key(code);
    return true;
  }
  if (code === 'Escape' && screen === 'rules') {
    closeRules();
    return true;
  }
  if (code === 'Escape' && screen === 'garage') {
    closeGarage();
    return true;
  }
  if (code === 'Escape' && (screen === 'settings' || screen === 'help')) {
    show('title');
    return true;
  }
  if ((code === 'Enter' || code === 'Space') && screen === 'spin' && !paused) {
    skipSpin();
    return true;
  }
  const inMatch = screen === 'hud' || screen === 'spin' || (online && (screen === 'results' || screen === 'draft' || screen === 'champion'));
  if ((code === 'Escape' || code === 'KeyP') && inMatch) {
    setPaused(!paused);
    return true;
  }
  if (code === 'Tab' && screen === 'hud' && !paused && !isMini(race)) {
    ui.compare(true);
    return true;
  }
  if (race instanceof FreeDrive && screen === 'hud' && !paused && (code === 'KeyR' || code === 'KeyN')) {
    if (code === 'KeyR') race.back();
    else race.skip();
    return true;
  }
  if (code === 'Enter' && screen === 'hud' && !paused && canSkip()) {
    if (inMini()) skipMini();
    else race.closing = 0;
    return true;
  }
  if (screen === 'hud' && focus !== me && !paused) {
    const step = /^(KeyA|ArrowLeft)$/.test(code) ? -1 : /^(KeyD|ArrowRight)$/.test(code) ? 1 : 0;
    const on = driving();
    if (step && on.length) {
      watch(on[(Math.max(0, on.indexOf(focus)) + step + on.length) % on.length]);
      return true;
    }
  }
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code);
  if (digit && screen === 'draft' && match.picker() === me) {
    pickMine(match.draft!.options[Number(digit[1]) - 1]);
    return true;
  }
  if (screen === 'draft' && match.picker() === me && !paused) {
    const step = /^(KeyA|KeyW|ArrowLeft|ArrowUp)$/.test(code) ? -1 : /^(KeyD|KeyS|ArrowRight|ArrowDown)$/.test(code) ? 1 : 0;
    if (step) {
      ui.moveCard(step);
      sound.tick();
      return true;
    }
    const id = /^(Space|Enter|NumpadEnter)$/.test(code) && ui.chosenCard();
    if (id) {
      pickMine(id);
      return true;
    }
  }
  return false;
});

addEventListener('keyup', (e) => e.code === 'Tab' && ui.compare(false));
addEventListener('blur', () => ui.compare(false));

function toggleMute() {
  sound.muted = !sound.muted;
  music.mute(sound.muted);
  ui.muted(sound.muted);
}

ui.onRules = () => online?.role !== 'guest' && show('rules');
/** Back to where the game settings were opened. */
const closeRules = () => show(online ? 'lobby' : 'title');
ui.onRulesBack = closeRules;
ui.onRulesDone = () => {
  sound.unlock();
  if (online) closeRules();
  else startMatch();
};
ui.onFriends = () => openFriends();
ui.onMenu = show;
ui.onHost = (name) => {
  sound.unlock();
  void host(name);
};
ui.onJoin = (name, code) => {
  sound.unlock();
  void join(name, code);
};
/** Our own rules are kept for next time. Those of a lobby end with it. */
function keep(key: Saved, value: string) {
  if (!online) store.set(key, value);
  showRules();
  syncAll('lobby');
}
ui.onDifficulty = (d) => {
  difficulty = d;
  keep('bots', d);
};
ui.onKind = (p) => {
  play = p;
  keep('play', p);
};
ui.onTarget = (t) => {
  target = t;
  keep('target', String(t));
};
ui.onSize = (n) => {
  size = n;
  // The race behind the menu shows the difference.
  if (online) arrange(n);
  else cast = alone();
  startDemo();
  keep('players', String(n));
};
ui.onFill = (on) => {
  fill = on;
  // Only lobbies have this one, so the next lobby starts with it.
  store.set('fill', on ? 'on' : 'off');
  keep('fill', on ? 'on' : 'off');
};
ui.onCourses = () => {
  show('courses');
  courses.open(maps);
};
courses.onDone = (names) => {
  maps = names;
  keep('maps', names.join('|'));
  show('rules');
};
ui.quality(savedQuality);
ui.onQuality = (q) => {
  store.set('quality', q);
  ui.quality(q);
  view.setQuality(q);
};
ui.onMusic = (percent) => {
  store.set('music', String(percent));
  setMusic(percent);
};
ui.onSongNames = (on) => {
  songNames = on;
  store.set('songs', on ? 'on' : 'off');
};
ui.onStart = () => online?.role === 'host' && enough() && startMatch();
/** What we would wear with nobody else around. */
const outfit = () => chosen ?? USUAL[me];
function openGarage() {
  view.garage(painted('', outfit()));
  garage.reserve(online ? reserved() : new Map());
  garage.open(outfit());
  show('garage');
}
function closeGarage() {
  if (screen !== 'garage') return;
  if (!online) cast = alone();
  startDemo();
  if (online) showLobby();
  show(online ? 'lobby' : 'title');
}
ui.onGarage = openGarage;
garage.onDone = closeGarage;
garage.onSpin = (by) => view.spin(by);
garage.onChange = (s: Style) => {
  chosen = s;
  saveStyle(s);
  sound.unlock();
  sound.pick();
  view.garage(painted('', s));
  if (online?.role === 'host') {
    online.seats[0].style = s;
    syncAll('lobby');
  } else if (online) online.link.send({ t: 'style', style: s } satisfies FromGuest);
};
ui.onLevels = () => {
  if (online?.role === 'guest') return;
  // From the results, everyone goes back to the menu behind it first.
  if (screen === 'results') online ? toLobby() : toTitle();
  openLevels();
};
levels.onBack = closeLevels;
levels.onPick = (level) => {
  sound.unlock();
  // The last friend may have left in the meantime.
  if (online && !enough()) return closeLevels();
  playLevel(level);
};
ui.onNext = next;
ui.onSkip = skipSpin;
ui.onLastSeconds = () => sound.tick();
ui.spinner.sounds = { tick: () => sound.tick(), lever: () => sound.lever(), reel: () => sound.reel(), land: (slots) => (slots ? sound.jackpot() : sound.landed()) };
ui.onPick = pickMine;
ui.onFree = (what) => {
  if (!(race instanceof FreeDrive) || !match.level) return;
  const { level } = match;
  setPaused(false);
  if (what === 'restart') race.restart();
  else if (what === 'new') playLevel(level);
  else {
    toTitle();
    openLevels();
  }
};
ui.onResume = () => setPaused(false);
ui.onQuit = toTitle;
ui.onMute = toggleMute;
const autoPause = () => {
  if ((screen === 'spin' || (screen === 'hud' && !race.over)) && !online) setPaused(true);
};
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autoPause();
  // With friends the game goes on, and so does the music.
  music.hold(document.hidden && !online);
});
// Tell the others at once instead of leaving them to work it out.
addEventListener('pagehide', leaveOnline);
addEventListener('pageshow', (e) => e.persisted && toTitle());
addEventListener('hashchange', () => openInvite());

/** Opens the friends screen when the page was reached through an invite link. */
function openInvite() {
  const code = /^#join=(\w+)/.exec(location.hash);
  if (code && !online && inMenus()) openFriends('', cleanCode(code[1]));
}

/** In a battle it is worth knowing when a hit of ours took a life. */
function credit(e: Extract<RaceEvent, { type: 'pop' | 'fall' }>) {
  if (isBattle(race) && e.by === me && e.ball !== me) ui.scored(e.ball, race.balls[e.ball].lives <= 0);
}

/** Some players have a sound bite of their own for when they are Squee'd. Only they hear it. Playing alone, our name is the one we use with friends. */
function cry(ball: number) {
  if (ball !== me) return;
  const bite = cryOf(online ? ui.names[me] : store.get('name'));
  if (bite) void sound.play(bite);
}

function onEvent(e: RaceEvent) {
  if (isMini(race) && race.secret(e, focus)) return;
  view.onEvent(e, race, focus);
  if (screen !== 'hud') return;
  switch (e.type) {
    case 'count': ui.big(String(e.n)); sound.count(); break;
    case 'go': ui.big('Go!', 0.8); sound.go(); break;
    case 'jump': if (e.ball === me) sound.jump(); break;
    case 'land': if (e.ball === me) sound.land(); break;
    case 'pad': if (e.ball === me) e.kind === 'boost' ? sound.boost() : sound.bounce(); break;
    case 'ride':
      if (e.ball !== me) break;
      if (e.kind === 'cannon') sound.cannon(); else if (e.kind === 'tube' || e.kind === 'hole') sound.pipe(); else sound.loop();
      if (e.mystery) ui.say(e.skip > 40 ? 'Lucky pipe!' : e.skip < 0 ? 'Wrong way!' : 'Dud pipe!');
      break;
    case 'checkpoint':
      if (e.ball !== me) break;
      sound.checkpoint();
      ui.checkpoint(e.n, race.track.checkpoints.length);
      break;
    case 'missed': if (e.ball === me) ui.missed(e.finish); break;
    case 'bonk': if (e.ball === me) sound.bonk(); break;
    case 'bump': if (e.a === me || e.b === me) sound.bump(e.power); break;
    case 'boom': if (e.target === me || e.owner === me) sound.boom(); break;
    case 'hit':
      ui.hit(e, me);
      if (e.target !== me && e.by !== me) break;
      if (e.blocked) sound.blocked();
      else if (e.with === 'freeze') sound.freeze();
      else if (e.with === 'goo') sound.goo();
      else if (e.with === 'swap') sound.swap();
      else if (e.with === 'reverse') sound.reverse();
      break;
    case 'pop':
      ui.out(e, me);
      credit(e);
      ui.kill(e, me);
      cry(e.ball);
      sound.boom();
      break;
    case 'fall':
      ui.out(e, me);
      credit(e);
      ui.kill(e, me);
      cry(e.ball);
      if (e.ball === me) sound.fall();
      break;
    case 'use': {
      const near = e.ball === me || e.target === me;
      if (!near && e.ability !== 'pulse' && e.ability !== 'pull') break;
      ({ boost: () => sound.boost(), superjump: () => sound.bounce(), wings: () => sound.bounce(), missile: () => sound.missile(), pull: () => sound.pull(), pulse: () => sound.pulse(), shield: () => sound.shield(), goo: () => sound.goo() } as Partial<Record<ActiveId, () => void>>)[e.ability]?.(); // The rest are heard when they land.
      break;
    }
    case 'finish':
      if (e.place === 1) {
        // Rivals can win a race while we are still driving. A mini game ends with its winner.
        const driving = e.ball !== me && !inMini();
        const bonus = ui.won(e.ball, match, me, driving, race instanceof TeamMini ? race.mates(e.ball).map((b) => b.id) : []);
        if (!driving) {
          sound.win();
          if (bonus) sound.nutback();
        }
      } else if (e.ball === me) {
        ui.big(['2nd!', '3rd', '4th', '5th'][e.place - 2], 2.5);
        sound.fanfare();
      }
      break;
    case 'lap':
      ui.big('Finish!', 2);
      sound.fanfare();
      break;
    case 'gain':
      if (e.ball === me) e.n > 0 ? sound.pick() : sound.reverse();
      break;
    case 'mini':
      ({ call: () => sound.checkpoint(), drop: () => sound.rumble(), flip: () => sound.reverse(), golden: () => sound.box(), splash: () => e.ball === me && sound.goo(), pass: () => sound.toss(), steal: () => e.ball === me && sound.swap(), throw: () => e.ball === me && sound.toss(), splat: () => e.ball >= 0 && sound.bonk(), burst: () => sound.boom(), fire: () => sound.punch(), tick: () => e.ball === me && sound.tick(), bell: () => sound.checkpoint(), foul: () => e.ball === me && sound.reverse(), wake: () => sound.hoot(), kick: () => sound.punch(), goal: () => sound.fanfare(), heave: () => e.ball === me && sound.pick(), drum: () => sound.drum(), sink: () => (e.ball === me ? sound.fanfare() : sound.pick()) })[e.what]();
      break;
    case 'box':
      if (e.ball !== me) break;
      ui.got(e.weapon);
      sound.box();
      break;
    case 'weapon': {
      if (e.ball === me) ui.fired();
      const { p } = race.balls[me];
      const q = race.balls[e.ball].p;
      if (e.ball !== me && Math.hypot(p.x - q.x, p.z - q.z) > 14) break;
      ({ rockets: () => sound.missile(), glove: () => sound.punch(), bomb: () => sound.toss(), mega: () => sound.mega(), turbo: () => sound.boost() })[e.weapon]();
      break;
    }
    case 'blast': sound.boom(); break;
    case 'crumble': sound.rumble(); break;
    case 'over': if (online?.role !== 'guest') endRace(); break;
  }
}

const readKeys = () => keys.read(TICK, isMini(race) && race.holds);
function stepRace() {
  if (online?.role === 'guest' && screen === 'hud' && online.predictor) {
    online.predictor.advance(readKeys());
    const events = race.events;
    race.events = [];
    events.filter(isLocal).forEach(onEvent);
    return;
  }
  const playing = screen === 'hud';
  const hosting = playing && online?.role === 'host' ? online : null;
  const inputs = race.balls.map((_, i) => bots[i]?.think(race, TICK) ?? (playing && i === me ? readKeys() : noInput()));
  if (hosting) for (const g of hosting.guests) inputs[g.seat] = g.input.take(race.tick);
  race.step(inputs);
  // With every person home, do not make them wait for the bots.
  if (hosting && humans.every((i) => home(race.balls[i].state)) && humans.some((i) => race.balls[i].state === 'finished')) race.closing = Math.min(race.closing, 3);
  const beaten = hosting && inMini() && humans.every((i) => race.balls[i].state === 'out');
  const events = race.events;
  race.events = [];
  if (hosting) {
    if (events.length) tellAll({ t: 'events', raceId: hosting.raceId, events });
    if (race.tick % SNAPSHOT_EVERY === 0)
      for (const g of hosting.guests) g.link.sendFast(snapshot(race, hosting.raceId, inputs, g.input.margin(race.tick)));
  }
  events.forEach(onEvent);
  if (beaten && !race.over) skipMini();
}

/** How long we see our own finish, and then the finish of whoever we were watching. */
const WATCH_AFTER = 2;
/** Done with this round, or never in it. */
const home = (s: BallState) => s === 'finished' || s === 'out';
/** Whether we may end the round early: alone once we are done, or as the host when only bots are in a sudden death race. */
const canSkip = () => !(race instanceof FreeDrive) && home(race.balls[me].state) && (!online || (online.role === 'host' && !inMini() && humans.every((i) => race.balls[i].state === 'out')));
/** Everyone who has not finished yet, by seat, so that they keep their order while we switch. */
const driving = () => race.balls.filter((b) => !home(b.state)).map((b) => b.id);
/** Moves the camera to another racer. */
function watch(seat: number) {
  focus = seat;
  view.cut();
}
/** Home already: follow someone who is still on the road, a friend if possible. */
function spectate() {
  if (isMini(race) || isBattle(race) || race.over || !home(race.balls[me].state)) return;
  const { state, finishTime } = race.balls[focus];
  if (state !== 'finished' || race.time - finishTime < WATCH_AFTER) return;
  const on = race.order().filter((i) => !home(race.balls[i].state));
  if (on.length) watch(on.find((i) => humans.includes(i)) ?? on[0]);
}

/** Rivals to mark on screen: those our charged abilities would reach, and those our missiles are after. */
function targets() {
  const b = race.balls[me];
  const aimedAt = new Set<number>(race.time > 0 ? race.aim(me, WEAPON_SLOT) : []);
  b.loadout.actives.forEach((_, slot) => {
    if (race.time > 0 && b.cooldowns[slot] <= 0) for (const t of race.aim(me, slot)) aimedAt.add(t);
  });
  return race.balls.flatMap((_, id) => {
    const missile = race.missiles.some((m) => m.owner === me && m.target === id);
    const at = aimedAt.has(id) || missile ? view.onScreen(id) : null;
    return at ? [{ ...at, missile }] : [];
  });
}

let last = performance.now();
let acc = 0;
/** Advances everything by `dt` seconds and draws once. */
function frame(dt: number, draw = true) {
  const frozen = paused && !online;
  if (!frozen) {
    acc += dt * (online?.role === 'guest' ? online.predictor?.rate ?? 1 : 1);
    const from = race;
    while (acc >= TICK) {
      acc -= TICK;
      if (screen !== 'garage' && screen !== 'spin') stepRace();
    }
    if (online?.role === 'guest' && screen === 'hud' && online.predictor && race === from && race.tick > 0) online.link.sendFast(online.predictor.packet());
    if (inMenus() && race.over) startDemo();
    if (screen === 'spin') {
      ui.spinner.at((spinT += dt));
      if (spinT >= SPIN_TIME && online?.role !== 'guest') endSpin();
    }
    if (screen === 'draft' && match.picker() >= 0) {
      const bot = !humans.includes(match.picker());
      if (online || bot) pickT -= dt;
      if (online) ui.draftClock(bot ? Infinity : pickT);
      if (pickT <= 0 && online?.role !== 'guest') pick(botDraft(match.available(), match.loadouts[match.picker()], draftRng));
    } else ui.draftClock(Infinity);
  }
  if (screen === 'hud') {
    spectate();
    ui.skips = canSkip();
    ui.hud(race, match, me, dt, focus);
  }
  // The draft and the wheel cover the whole window, so there is nothing to draw behind them.
  if (draw && screen !== 'draft' && screen !== 'spin') {
    const orbit = screen === 'hud' ? race.balls[focus].state === 'finished' : screen === 'results' || screen === 'champion';
    view.frame(race, acc / TICK, frozen ? 0 : dt, focus, orbit);
    if (screen === 'hud') ui.marks(focus === me ? targets() : []);
  }
}
function tick(now: number, draw = true) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frame(dt, draw);
}
const meter = new URLSearchParams(location.search).has('fps') ? new Meter(() => view.about()) : null;
function loop(now: number) {
  // Background ticks may already have run past this frame's timestamp.
  const at = Math.max(now, last);
  const gap = at - last;
  if (screen !== 'draft' && screen !== 'spin') view.keepUp(gap);
  const from = performance.now();
  tick(at);
  meter?.note(gap, performance.now() - from);
  requestAnimationFrame(loop);
}

// Name tags and banners are drawn to canvases, so the fonts have to be in first. So does the logo.
await logoReady;
await Promise.all(['400 40px Chango', '800 40px "Baloo 2"'].map((f) => document.fonts.load(f))).catch(() => {});
toTitle();
openInvite();
// `?manual` hands the clock to an automated playtest.
if (location.search.includes('manual')) Object.assign(window, { game: { frame, get race() { return race; }, get match() { return match; }, get screen() { return screen; } } });
else requestAnimationFrame(loop);
