import logoUrl from '../assets/tpc-logo.webp';
import { RACERS } from '../racers';
import { Seat, cleanName } from '../net/protocol';
import { CODE_LENGTH, cleanCode } from '../net/room';
import { Difficulty } from '../sim/bot';
import { DROPS, WARNING } from '../sim/arena';
import { Battle, LIVES, isBattle } from '../sim/battle';
import { Match, NUTBACK, POINTS, Play, Size, Target } from '../sim/match';
import { Mini, MiniDef, isMini, miniDef, minisLeft } from '../sim/mini';
import type { Quality } from '../render/quality';
import { coursesNamed } from './courses';
import { Theme, themesLeft } from '../render/theme';
import { Crown } from '../sim/minis/crown';
import { Trivia } from '../sim/minis/trivia';
import { TeamMini } from '../sim/minis/team';
import { TEAMS } from '../teams';
import { Panic } from '../sim/minis/panic';
import { Potato } from '../sim/minis/potato';
import { Ball, FINISH_WINDOW, HitWith, Race, RaceEvent, WEAPON_SLOT } from '../sim/race';
import { FreeDrive } from '../sim/free';
import { TWISTS, Twist, twisted } from '../sim/twist';
import { PASSIVE_IDS, Stats, UPGRADES, UpgradeId, draftEffect, emptyLoadout, statsFor } from '../sim/upgrades';
import { WEAPONS, WeaponId } from '../sim/weapons';
import { CALLS } from '../calls';
import { RecordNews } from '../records';
import { attr, css, hide, markup, markupOf, text } from './dom';
import { figure, icon, tint } from './icons';
import { worded } from '../style';
import { CourseMap } from './map';
import { Radar } from './radar';
import { racer } from './racer';
import { recordMarkup } from './record';
import { Spinner } from './spin';
import { ratbed } from './ratbed';
import { NUT, WinnerBanner, listed } from './winner';

const ORD = ['1st', '2nd', '3rd', '4th', '5th'];
const $ = (id: string) => document.getElementById(id)!;
/** Strings here come from this repo, except player names, which go through `esc`. */
const html = (id: string, s: string) => markup($(id), s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ball = (i: number, cls = '') => `<i class="ball p${i | 0} ${cls}"></i>`;
/** Points so far, with a bar that fills up towards the target. */
const score = (n: number, i: number, target: number) =>
  `<span class="score" aria-label="${n} of ${target} points"><b>${n}</b><u><i class="p${i}" style="width:${Math.min(100, (n / target) * 100)}%"></i></u></span>`;
const time = (t: number) => (t < Infinity ? `${t.toFixed(2)} s` : 'Did not finish');

/** Race speeds are in metres a second. */
const kmh = (v: number) => Math.round(v * 3.6);
/** The speed that fills the speedometer. */
const DIAL = 360;

const BASE = statsFor(emptyLoadout());
/** Columns of the stats table. Each is a number where more is better. */
const STAT_COLS: [string, (s: Stats) => number][] = [
  ['Top speed', (s) => s.topSpeed],
  ['Acceleration', (s) => s.accel],
  ['Turning', (s) => s.turn],
  ['Jump', (s) => s.jump ** 2],
  ['Weight', (s) => s.mass],
  ['Health', (s) => s.maxHealth],
  ['Recharge', (s) => 1 / s.cooldown],
];
/** What a rival did to you. The icon beside it says with what. */
const DID: Record<HitWith, string> = {
  bump: 'bumped you',
  missile: 'hit you',
  pull: 'pulled you in',
  pulse: 'blasted you',
  reverse: 'reversed your controls',
  freeze: 'froze you',
  goo: 'gooed you',
  swap: 'swapped places with you',
  rockets: 'hit you with a rocket',
  glove: 'punched you',
  bomb: 'blew you up',
};
const hitIcon = (w: HitWith) => (w === 'bump' ? '' : icon(w));

const HEART = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21C4 14 1 11 1 6.500C1 3 4 1 6.500 1C9 1 11 2.500 12 5C13 2.500 15 1 17.500 1C20 1 23 3 23 6.500C23 11 20 14 12 21Z"/></svg>';
const hearts = (n: number, of = LIVES) => `<span class="hearts" aria-label="${n} of ${of} lives">${Array.from({ length: of }, (_, i) => (i < n ? HEART : HEART.replace('<svg', '<svg class="gone"'))).join('')}</span>`;

/** What a match is played by. */
export interface Rules {
  play: Play;
  /** The names of the places to race in, or none for all of them. */
  maps: string[];
  size: number;
  /** Whether bots take the empty seats of a lobby. */
  fill: boolean;
  difficulty: Difficulty;
  target: Target;
}

export type Screen = 'title' | 'rules' | 'courses' | 'settings' | 'help' | 'levels' | 'garage' | 'friends' | 'lobby' | 'spin' | 'hud' | 'results' | 'draft' | 'champion';

export class UI {
  /** Opens the game settings: from the title before a match, or in the lobby. */
  onRules: () => void = () => {};
  /** They are settled, so the match can start or the lobby come back. */
  onRulesDone: () => void = () => {};
  onRulesBack: () => void = () => {};
  onCourses: () => void = () => {};
  onNext: () => void = () => {};
  onPick: (id: UpgradeId) => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onFriends: () => void = () => {};
  /** Moves between the title and its settings and help panels. */
  onMenu: (s: 'title' | 'settings' | 'help') => void = () => {};
  onHost: (name: string) => void = () => {};
  onJoin: (name: string, code: string) => void = () => {};
  onStart: () => void = () => {};
  onDifficulty: (d: Difficulty) => void = () => {};
  /** What the match is made of was picked. */
  onKind: (p: Play) => void = () => {};
  onTarget: (t: Target) => void = () => {};
  /** How many race was picked, bots included. */
  onSize: (n: Size) => void = () => {};
  /** Whether bots take empty seats was picked. */
  onFill: (on: boolean) => void = () => {};
  /** By seat. */
  names: string[] = RACERS.map((r) => r.name);
  /** Guests watch the host move things along. */
  role: 'solo' | 'host' | 'guest' = 'solo';
  onGarage: () => void = () => {};
  onLevels: () => void = () => {};
  /** What the pause menu offers in a free drive: the start, a new road or another course. */
  onFree: (what: 'restart' | 'new' | 'pick') => void = () => {};
  onMute: () => void = () => {};
  onSkip: () => void = () => {};
  /** One of our last seconds to finish has gone by. */
  onLastSeconds: () => void = () => {};
  /** The music volume, from 0 to 100. */
  onMusic: (percent: number) => void = () => {};
  onSongNames: (on: boolean) => void = () => {};
  onQuality: (q: Quality) => void = () => {};
  readonly spinner = new Spinner($('spin'), $('spin-stage'), $('spin-title'), $('spin-detail'));
  private bigT = 0;
  private winner = new WinnerBanner($('win'));
  private map = new CourseMap($('map'));
  private radar = new Radar($('radar'));
  private slotCount = -1;
  /** The one line of text during a race, and how long it has left. */
  private said = '';
  private saidT = 0;
  /** The stats table is held open. */
  private comparing = false;

  constructor() {
    for (const id of ['play', 'to-rules']) $(id).addEventListener('click', () => this.onRules());
    $('rules-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.onRulesDone();
    });
    $('rules-back').addEventListener('click', () => this.onRulesBack());
    $('to-courses').addEventListener('click', () => this.onCourses());
    for (const id of ['to-garage', 'lobby-garage']) $(id).addEventListener('click', () => this.onGarage());
    for (const id of ['to-levels', 'lobby-levels', 'results-pick']) $(id).addEventListener('click', () => this.onLevels());
    const nameBox = $('name') as HTMLInputElement;
    const codeBox = $('code') as HTMLInputElement;
    codeBox.addEventListener('input', () => {
      const code = cleanCode(codeBox.value);
      if (code !== codeBox.value) codeBox.value = code;
    });
    const named = () => {
      if (nameBox.value.trim()) return cleanName(nameBox.value);
      this.status('Type your name first.');
      nameBox.focus();
      return '';
    };
    $('to-friends').addEventListener('click', () => this.onFriends());
    $('to-settings').addEventListener('click', () => this.onMenu('settings'));
    $('to-help').addEventListener('click', () => this.onMenu('help'));
    $('help-done').addEventListener('click', () => this.onMenu('title'));
    $('settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.onMenu('title');
    });
    $('friends-back').addEventListener('click', () => this.onQuit());
    $('leave').addEventListener('click', () => this.onQuit());
    $('host').addEventListener('click', () => {
      const name = named();
      if (name) this.onHost(name);
    });
    $('friends-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = named();
      if (!name) return;
      if (codeBox.value.length === CODE_LENGTH) this.onJoin(name, codeBox.value);
      else {
        this.status(`Type the ${CODE_LENGTH} letter code from the host.`);
        codeBox.focus();
      }
    });
    $('lobby-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.onStart();
    });
    $('bots').addEventListener('change', (e) => this.onDifficulty((e.target as HTMLInputElement).value as Difficulty));
    $('kind').addEventListener('change', (e) => this.onKind((e.target as HTMLInputElement).value as Play));
    $('target').addEventListener('change', (e) => this.onTarget(Number((e.target as HTMLInputElement).value) as Target));
    $('size').addEventListener('change', (e) => this.onSize(Number((e.target as HTMLInputElement).value) as Size));
    $('fill').addEventListener('change', (e) => this.onFill((e.target as HTMLInputElement).value === 'bots'));
    for (const id of ['music', 'pause-music']) $(id).addEventListener('input', (e) => this.onMusic(Number((e.target as HTMLInputElement).value)));
    for (const what of ['restart', 'new', 'pick'] as const) $(`free-${what}`).addEventListener('click', () => this.onFree(what));
    $('sound').addEventListener('change', () => this.onMute());
    for (const id of ['quality', 'pause-quality']) $(id).addEventListener('change', (e) => this.onQuality((e.target as HTMLInputElement).value as Quality));
    $('song-names').addEventListener('change', (e) => this.onSongNames((e.target as HTMLInputElement).value === 'on'));
    for (const [button, code] of [['copy', 'lobby-code'], ['pause-copy', 'pause-code']]) $(button).addEventListener('click', () => this.copyInvite(button, $(code).textContent!));
    $('results-next').addEventListener('click', () => this.onNext());
    $('draft-next').addEventListener('click', () => this.onNext());
    $('champ-next').addEventListener('click', () => this.onNext());
    // The scores wait for the podium, and so does the button.
    $('champ-panel').addEventListener('animationend', () => document.body.dataset.screen === 'champion' && $('champ-next').focus({ preventScroll: true }));
    $('resume').addEventListener('click', () => this.onResume());
    $('quit').addEventListener('click', () => this.onQuit());
    $('spin-skip').addEventListener('click', () => this.onSkip());
    $('mute').addEventListener('click', () => this.onMute());
    $('cards').addEventListener('focusin', (e) => (this.lastCard = (e.target as HTMLElement).dataset.id ?? ''));
    // One highlight for mouse and keyboard.
    $('cards').addEventListener('pointermove', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]');
      if (card && !card.disabled && card !== document.activeElement) card.focus({ preventScroll: true });
    });
    $('cards').addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]');
      if (card && !card.disabled) this.onPick(card.dataset.id as UpgradeId);
    });
  }

  show(s: Screen) {
    const from = document.body.dataset.screen;
    document.body.dataset.screen = s;
    if (s !== 'hud') this.big('');
    if (s !== 'spin') this.spinner.clear();
    if (s !== 'hud' && s !== 'results') this.winner.clear();
    const focus = { title: from === 'settings' || from === 'help' || from === 'friends' || from === 'garage' || from === 'levels' ? `to-${from}` : 'play', rules: from === 'courses' ? 'to-courses' : 'rules-go', courses: '', settings: 'settings-done', help: 'help-done', friends: ($('name') as HTMLInputElement).value ? 'code' : 'name', garage: 'garage-done', levels: '', lobby: from === 'garage' || from === 'levels' ? `lobby-${from}` : from === 'rules' ? 'to-rules' : '', results: 'results-next', champion: 'champ-next', draft: '', spin: '', hud: '' }[s];
    if (focus) $(focus).focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
    if (s === 'draft') this.focusCard();
  }
  /** Fills in the friends screen without wiping what is already typed. */
  friends(name: string, code: string) {
    if (name) ($('name') as HTMLInputElement).value = name;
    if (code) ($('code') as HTMLInputElement).value = code;
  }
  /** Messages on the friends screen. `busy` locks it while connecting. */
  status(text: string, busy = false) {
    $('friends-status').textContent = text;
    for (const id of ['host', 'join', 'name', 'code']) ($(id) as HTMLInputElement).disabled = busy;
  }
  /** Shows the rules in the game settings. Online, `people` is how many are in the lobby. */
  rules(r: Rules, people: number) {
    const pick = (row: string, value: string | number) => document.querySelectorAll<HTMLInputElement>(`#${row} input`).forEach((i) => (i.checked = i.value === String(value)));
    pick('kind', r.play);
    pick('size', r.size);
    pick('fill', r.fill ? 'bots' : 'open');
    pick('bots', r.difficulty);
    pick('target', r.target);
    // Nobody gets thrown out by making the table smaller.
    document.querySelectorAll<HTMLInputElement>('#size input').forEach((i) => (i.disabled = Number(i.value) < people));
    $('fill').hidden = !people;
    $('bots').hidden = !!people && !r.fill;
    $('maps').hidden = r.play === 'minis';
    $('to-courses').textContent = coursesNamed(r.maps);
    $('rules-note').textContent = people ? 'These count for this lobby only.' : '';
    $('rules-go').textContent = people ? 'Done' : 'Start';
    $('rules-back').hidden = !!people;
    $('help-target').textContent = String(r.target);
    const lines = [
      ['Play', { both: 'Races and mini games', races: 'Just races', minis: 'Just mini games' }[r.play]],
      ...(r.play === 'minis' ? [] : [['Courses', coursesNamed(r.maps)]]),
      ['Players', r.fill ? `${r.size}` : `Up to ${r.size}`],
      ['Bots', r.fill ? { chill: 'Chill', normal: 'Normal', wild: 'Wild' }[r.difficulty] : 'None'],
      ['Points to win', String(r.target)],
    ];
    html('lobby-rules', lines.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''));
  }
  /** Shows how good the picture is set to look, in the same two places as the music. */
  quality(q: Quality) {
    document.querySelectorAll<HTMLInputElement>('#quality input, #pause-quality input').forEach((i) => (i.checked = i.value === q));
  }
  /** Shows the music settings, on the main menu and in the pause menu. */
  music(percent: number, names: boolean) {
    document.querySelectorAll<HTMLElement>('.volume').forEach((row) => {
      const slider = row.querySelector('input')!;
      slider.value = String(percent);
      slider.style.setProperty('--at', `${percent}%`);
      row.querySelector('output')!.textContent = percent ? `${percent}%` : 'Off';
    });
    document.querySelectorAll<HTMLInputElement>('#song-names input').forEach((i) => (i.checked = (i.value === 'on') === names));
  }
  private songT = 0;
  /** Names the song that just came on, in the corner of the window for a few seconds. */
  song(title: string) {
    const e = $('song');
    text(e.lastElementChild!, title);
    e.classList.add('up');
    clearTimeout(this.songT);
    this.songT = window.setTimeout(() => e.classList.remove('up'), 5000);
  }
  lobby(code: string, seats: Seat[], me: number, fill: boolean) {
    const guest = this.role === 'guest';
    const n = seats.filter((s) => s.human).length;
    $('lobby-code').textContent = code;
    this.copies('copy', code);
    html('seats', seats.map((s, i) => `<li class="${i === me ? 'me' : s.human ? '' : fill ? 'bot' : 'open'}">${s.human || fill ? `${racer(i)}<span>${esc(s.name)}</span><small>${i === 0 ? 'Host' : i === me ? 'You' : s.human ? 'Ready' : 'Bot'}</small>` : '<span>Open seat</span>'}</li>`).join(''));
    $('start').hidden = $('lobby-levels').hidden = $('to-rules').hidden = guest;
    const alone = n === 1 && !fill;
    for (const id of ['start', 'lobby-levels']) ($(id) as HTMLButtonElement).disabled = alone;
    $('lobby-status').textContent = guest ? 'Waiting for the host to start.'  : alone ? 'Share the code. Without bots, you need at least one friend to start.' : n === 1 ? 'Share the code. Friends show up here when they join.' : '';
  }
  /** A link that opens the game with the code filled in. A file on disk has no such link. */
  private invite(code: string) {
    return /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}#join=${code}` : '';
  }
  /** Names a button after what it copies. */
  private copies(button: string, code: string) {
    $(button).textContent = this.invite(code) ? 'Copy invite link' : 'Copy code';
  }
  private copyInvite(button: string, code: string) {
    const text = this.invite(code) || code;
    navigator.clipboard?.writeText(text).then(
      () => ($(button).textContent = 'Copied'),
      () => ($(button).textContent = text),
    ) ?? ($(button).textContent = text);
  }

  /** `code` is that of the lobby we are in, if any. */
  paused(on: boolean, code = '') {
    this.compare(false);
    $('pause-lobby').hidden = !code;
    $('pause-code').textContent = code;
    this.copies('pause-copy', code);
    $('pause-title').textContent = this.role === 'solo' ? 'Paused' : 'The game goes on!';
    $('quit').textContent = this.role === 'solo' ? 'Quit to title' : 'Leave the match';
    $('pause').hidden = !on;
    if (on) $('resume').focus();
    else if (document.body.dataset.screen === 'draft') this.focusCard();
  }
  muted(on: boolean) {
    document.querySelectorAll<HTMLInputElement>('#sound input').forEach((i) => (i.checked = (i.value === 'off') === on));
    $('mute').textContent = on ? 'Sound is off' : 'Sound is on';
  }

  /** The large word in the middle: countdown, finishing place and so on. `who` is a racer whose name follows in their own color. */
  big(text: string, seconds = 0, who = -1) {
    const e = $('big');
    e.textContent = text;
    if (who >= 0) {
      const name = document.createElement('b');
      name.textContent = `${this.names[who]}!`;
      name.style.color = RACERS[who].color;
      e.append(name);
    }
    e.classList.remove('hit');
    void e.offsetWidth;
    e.classList.toggle('long', text.length > 6);
    if (text) e.classList.add('hit');
    this.bigT = seconds;
  }

  /** What the winner of the round on now has won. */
  private prize(match: Match) {
    return match.mini ? miniDef(match.mini.id).name : 'the race';
  }
  /** The winner for the banner, and their team in a team game. We come first if we are one of them. */
  private who(seats: number[], me: number) {
    const [a, ...mates] = [...seats].sort((p, q) => +(q === me) - +(p === me));
    return { seat: a, name: this.names[a], mine: a === me, mates: mates.map((i) => ({ seat: i, name: this.names[i] })) };
  }
  /** Someone just won. `driving` means we are still on the road, so it keeps out of the way. Returns whether they got the Nutback Bonus. */
  won(seat: number, match: Match, me: number, driving: boolean, mates: number[] = []): boolean {
    this.big('');
    // Mini games come after their round, so the bonus is not at stake in them.
    const bonus = !match.mini && match.trailing(seat);
    this.winner.show({ ...this.who([seat, ...mates], me), prize: this.prize(match), nutback: bonus ? NUTBACK.points : 0 }, (driving ? 2.4 : 3) + (bonus ? 2 : 0), driving);
    return bonus;
  }
  /** Puts the winner beside the results. Returns whether that set off a new explosion, and with the Nutback Bonus in it. */
  crown(match: Match, me: number): { fresh: boolean; bonus: boolean } {
    const fresh = !this.winner.up;
    const { winners } = match;
    const bonus = !match.mini?.order && !match.sudden && match.nutbacks().at(-1) === winners[0];
    if (fresh) this.winner.show({ ...this.who(winners, me), prize: this.prize(match), nutback: bonus ? NUTBACK.points : 0 }, 0);
    this.winner.hold();
    return { fresh, bonus };
  }

  /** Hangs the Ratbed Alert under the winner after `wait` seconds, for whoever came last. A losing team shares it. */
  ratbed(match: Match, me: number, wait: number) {
    const seats = match.losers.sort((a, b) => +(b === me) - +(a === me));
    this.winner.below(ratbed({ seats, names: seats.map((i) => (i === me ? 'You' : this.names[i])), mine: seats.includes(me) }, wait));
  }

  /** Slams the plaque onto the results after `wait` seconds, if a course record was broken. Returns whether it was. */
  stamp(wait: number): boolean {
    const plaque = document.querySelector<HTMLElement>('#record .broken');
    plaque?.style.setProperty('--wait', `${wait}s`);
    return !!plaque;
  }

  /** Says which round this is on every screen, and whether we are racing for points or playing for the draft. */
  private round(match: Match) {
    if (match.level && 'place' in match.level && match.level.free) return document.querySelectorAll<HTMLElement>('.round').forEach((e) => markup(e, '<i class="race">Free drive</i>'));
    const kind = match.sudden ? 'Race' : match.play === 'minis' ? 'Mini game' : match.mini || match.draft ? 'Draft' : 'Race';
    const s = `${match.level ? '' : `<b>${match.sudden ? 'Sudden death' : `Round ${match.round}`}</b>`}<i class="${kind === 'Race' ? 'race' : 'draft'}">${kind}</i>`;
    document.querySelectorAll<HTMLElement>('.round').forEach((e) => markup(e, s));
  }

  /** Sets up the wheel for a race. */
  wheel(match: Match, theme: Theme, twist: Twist) {
    this.spinText(match);
    this.spinner.wheel(themesLeft(match.seed, match.round, match.maps), theme, match.trackSeed(), match.sudden ? 'Where is the sudden death race?' : 'Where do we race?', this.rule(twist));
  }
  /** Sets up the slot machine for a mini game. */
  slots(match: Match) {
    this.spinText(match);
    const { id } = match.mini!;
    this.spinner.machine(minisLeft(match.seed, match.round), id, match.trackSeed(), 'What do we play?', worded(miniDef(id).how));
  }
  private spinText(match: Match) {
    this.round(match);
    // Online, it goes at the host's pace.
    $('spin-skip').hidden = this.role === 'guest';
  }
  private rule = (twist: Twist) => (twist === 'none' ? '' : worded(`${TWISTS[twist].name}: ${TWISTS[twist].blurb}`));

  /** Names the environment and this race's twist while the countdown runs. */
  where(place: string, twist: Twist, round: number, trailing = false, sudden: readonly number[] = [], free = false) {
    document.body.classList.remove('mini', 'battle');
    document.body.classList.toggle('free', free);
    const rule = this.rule(twist);
    const e = $('where').cloneNode() as HTMLElement;
    e.textContent = place;
    if (rule) e.append(Object.assign(document.createElement('small'), { textContent: rule }));
    if (trailing) e.append(Object.assign(document.createElement('small'), { className: 'chance', textContent: `Win this for a Nutback Bonus! +${NUTBACK.points}` }));
    const final = sudden.length ? `${listed(sudden.map((i) => this.names[i]), 'and')}: first to finish wins the match!` : '';
    if (final) e.append(Object.assign(document.createElement('small'), { className: 'chance', textContent: final }));
    // A fresh element starts its animation again.
    $('where').replaceWith(e);
    $('pause-race').textContent = [final ? 'Sudden death' : round && `Round ${round}`, place, rule, final].filter(Boolean).join(' · ');
  }

  /** A mini game's name and rules, up until it starts. `place` is the name of a battle's platform. */
  intro(def: MiniDef, match: Match, place = '', team: TeamMini | null = null, me = 0) {
    const side = (mine: boolean) => team!.balls.filter((b) => b.id !== me && (team!.sides[b.id] === team!.sides[me]) === mine).map((b) => this.name(b.id));
    const paid = (points: number[]) => listed(points.slice(0, match.players).filter(Boolean).map(String), 'and');
    const sides = team ? `<p class="sides">${listed(['You', ...side(true)], 'and')} play ${listed(side(false), 'and')}</p>` : '';
    document.body.classList.toggle('battle', !!def.drive);
    document.body.classList.toggle('mini', !def.drive);
    document.body.classList.remove('free');
    html('call', '');
    $('where').textContent = '';
    html('intro', `<img class="logo" src="${logoUrl}" alt=""><h2>${def.name}</h2><p>${place ? `${place}: ` : ''}${worded(def.how)}</p>${sides}<ul class="keys">${def.still ? '' : `<li>${[...(def.keys ?? 'WASD')].map((k) => `<kbd>${k}</kbd>`).join('')} ${def.move ?? 'or arrow keys'}</li>`}${def.space === '' ? '' : `<li><kbd>Space</kbd> ${def.space ?? 'Jump'}</li>`}${def.drive ? `${match.play === 'minis' ? '' : '<li><kbd>1</kbd>to<kbd>5</kbd> Abilities</li>'}<li><kbd>E</kbd> Weapon</li>` : ''}</ul><small>${match.level ? '' : match.play === 'minis' ? `The places score ${paid(POINTS)} points.` : `${team ? 'The winning team drafts first.' : 'The better you do, the sooner you draft.'} The best also score ${paid(match.miniPoints)} points.`}</small>`);
    $('pause-race').textContent = [def.name, place, worded(def.how)].filter(Boolean).join(' · ');
  }

  /** People joining and leaving. */
  note(text: string) {
    this.feed(esc(text));
  }
  /** The killfeed: one player popped another or knocked them off. Falls that are nobody's doing stay out of it. */
  kill(e: Extract<RaceEvent, { type: 'pop' | 'fall' }>, me: number) {
    if (e.by < 0 || e.by === e.ball) return;
    const who = (i: number) => (i === me ? `${ball(i)}<b>${i === e.by ? 'You' : 'you'}</b>` : this.name(i));
    this.feed(`${who(e.by)}${hitIcon(e.with)}<span>Squee’d</span>${who(e.ball)}`, e.by === me || e.ball === me ? 'kill mine' : 'kill');
  }
  /** Adds a line to the corner of the screen for a few seconds. There are never more than three. */
  private feed(markup: string, cls = '') {
    const li = document.createElement('li');
    li.className = cls;
    li.innerHTML = markup;
    const f = $('feed');
    f.append(li);
    while (f.children.length > 3) f.firstChild!.remove();
    setTimeout(() => li.remove(), 4500);
  }

  /** Shows a line above the abilities. There is only ever one: a newer one takes its place. */
  say(markup: string, seconds = 2) {
    this.said = markup;
    this.saidT = seconds;
  }
  /** A small word on passing a checkpoint, unless something that matters more is showing. */
  checkpoint(n: number, of: number) {
    if (this.saidT <= 0) this.say(`<b class="reached">Checkpoint</b> ${n}/${of}`, 1.3);
  }
  /** Went round a hoop instead of through it. */
  missed(finish: boolean) {
    if (finish) this.say('Missed the finish! Go back through it', 3);
    else if (this.saidT <= 0) this.say('Missed the checkpoint', 1.6);
  }
  /** Tells the player who just hit them, and with what. What they did to others shows on the road. */
  hit(e: Extract<RaceEvent, { type: 'hit' }>, me: number) {
    // Balls rub shoulders all the time, and you can see and hear it.
    if (e.target !== me || e.by === me || e.blocked || e.with === 'bump') return;
    this.say(`${hitIcon(e.with)}${this.name(e.by)} ${DID[e.with]}`);
  }
  /** We fell off or popped. If a rival did it, their name goes up in lights and the line below says how. */
  out(e: Extract<RaceEvent, { type: 'pop' | 'fall' }>, me: number) {
    if (e.ball !== me) return;
    if (e.by < 0 || e.by === me) return this.big('You got Squee’d!', 1.6);
    this.big('You got Squee’d\nby ', 2.2, e.by);
    this.say(`${hitIcon(e.with)}${this.name(e.by)} ${e.type === 'pop' ? 'popped you' : 'knocked you off'}`, 2.5);
  }

  /** Clears messages from the last race. */
  newRace() {
    this.winner.clear();
    this.needle = 0;
    this.saidT = 0;
    this.flipFor = 0;
    $('flipped').hidden = true;
    $('ending').hidden = true;
    this.lastSecond = 0;
    this.compare(false);
    $('feed').textContent = '';
    this.marks([]);
  }

  private needle = 0;
  private speedo(b: Ball, dt: number) {
    const v = b.state === 'racing' || b.state === 'finished' ? kmh(Math.hypot(b.v.x, b.v.y, b.v.z)) : 0;
    this.needle += (v - this.needle) * Math.min(1, dt * 12);
    text($('speedo-num'), String(Math.round(this.needle)));
    css($('speedo-fill'), 'stroke-dasharray', `${Math.min(100, (this.needle / DIAL) * 100).toFixed(1)} 200`);
  }

  /** Opens or closes the table of everyone's stats and upgrades. */
  compare(open: boolean) {
    this.comparing = open;
    $('compare').hidden = !open;
  }
  private table(race: Race, me: number) {
    const base = twisted(BASE, race.twist);
    html('compare', `<table><thead><tr><th></th>${STAT_COLS.map(([label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      ${this.taking(race).map((i) => {
        const { stats, loadout } = race.balls[i];
        const cells = STAT_COLS.map(([, of]) => {
          const pct = Math.round((of(stats) / of(base) - 1) * 100);
          return pct ? `<td class="up">${pct > 0 ? '+' : ''}${pct}%</td>` : '<td>·</td>';
        });
        const has = [...loadout.actives.map((a) => [a.id, a.level] as const), ...PASSIVE_IDS.filter((id) => loadout.passives[id]).map((id) => [id, loadout.passives[id]] as const)];
        return `<tbody class="${i === me ? 'me' : ''}"><tr><th scope="row">${this.name(i)}</th>${cells.join('')}</tr>
          <tr><td colspan="${STAT_COLS.length + 1}">${has.map(([id, n]) => `<span title="${worded(UPGRADES[id].name)}">${icon(id)}${n > 1 ? n : ''}</span>`).join('') || 'No upgrades yet'}</td></tr></tbody>`;
      }).join('')}</table>`);
  }

  /** Rings around the rivals our ready abilities are aimed at. Red means our missile is on its way there. */
  marks(list: { x: number; y: number; r: number; missile: boolean }[]) {
    const box = $('marks');
    while (box.children.length < list.length) box.append(document.createElement('i'));
    [...box.children].forEach((e, i) => {
      const el = e as HTMLElement;
      const m = list[i];
      hide(el, !m);
      if (!m) return;
      el.classList.toggle('locked', m.missile);
      css(el, 'transform', `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px) translate(-50%,-50%)`);
      css(el, 'width', `${Math.max(30, m.r * 2.7).toFixed(0)}px`);
    });
  }

  /** Who an ability would reach, as dots in their colours. An arrow means they are behind. */
  private aimDots(race: Race, b: Ball, slot: number): string {
    const at = race.aim(b.id, slot);
    const back = at.length === 1 && race.balls[at[0]].s < b.s;
    return at.map((i) => ball(i)).join('') + (back ? '<u></u>' : '');
  }

  /** Whether Enter ends the round now. */
  skips = false;
  /** Everyone in a race from first to last, without those who sit out sudden death. */
  private taking = (race: Race) => race.order().filter((i) => !race.sudden || race.sudden.includes(i));

  name = (i: number) => `${ball(i)}<b>${esc(this.names[i] ?? '')}</b>`;

  /** `watching` is whoever the camera follows, which is someone else once we have finished. */
  hud(race: Race, match: Match, me: number, dt: number, watching = me) {
    document.body.classList.toggle('watching', watching !== me);
    this.winner.tick(dt);
    this.round(match);
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big('');
    if (isMini(race)) return this.miniHud(race, match, me, dt);
    const b = race.balls[me];
    const order = race.order();
    const place = order.indexOf(me);
    const battle = isBattle(race) ? race : null;
    if (battle) hide($('intro'), race.time >= -1.6);
    html('place', battle ? (b.lives > 0 ? hearts(b.lives) : ORD[place]) : b.state === 'out' ? '' : ORD[place]);
    const scores = match.scores();
    // In a battle the list keeps still, and lives matter more than points.
    html('board', (battle ? race.balls.map((o) => o.id) : this.taking(race)).map((i) => `<li class="${i === me ? 'me' : ''}${battle && race.balls[i].lives <= 0 ? ' gone' : ''}">${ball(i)}<span>${esc(this.names[i])}</span>${battle ? hearts(race.balls[i].lives) : match.level ? '' : `<b>${scores[i]}</b>`}</li>`).join(''));
    if (!battle) this.map.draw(race, me);
    const frac = Math.max(0, b.health / b.stats.maxHealth);
    // The bar's first 12 pixels are behind the cross.
    const width = `calc((100% - 12px) * ${frac.toFixed(3)})`;
    css($('health-fill'), 'width', width);
    css($('health-lost'), 'width', width);
    text($('health-num'), String(Math.ceil(b.health)));
    $('health').classList.toggle('low', frac < 0.35);
    attr($('health'), 'aria-label', `Health ${Math.ceil(b.health)} of ${b.stats.maxHealth}`);

    const acts = b.loadout.actives;
    const weapon = WEAPONS[b.weapon];
    const key = acts.map((a) => a.id + a.level).join() + (weapon ? weapon.id : '');
    if ($('slots').dataset.k !== key || this.slotCount !== acts.length) {
      $('slots').dataset.k = key;
      this.slotCount = acts.length;
      $('slots').innerHTML = acts
        .map((a, i) => `<li><div class="aim" id="aim-${i}"></div><span>${worded(UPGRADES[a.id].name)}</span><div class="key">${icon(a.id)}<em></em></div><kbd>${i + 1}</kbd></li>`)
        .join('') + (weapon ? `<li class="ready weapon"><div class="aim" id="aim-${WEAPON_SLOT}"></div><span>${weapon.name}</span><div class="key">${icon(weapon.id)}<strong id="ammo"></strong></div><kbd>E</kbd></li>` : '');
    }
    if (weapon) {
      html(`aim-${WEAPON_SLOT}`, this.aimDots(race, b, WEAPON_SLOT));
      html('ammo', b.ammo > 1 ? `×${b.ammo}` : '');
    }
    acts.forEach((_, i) => {
      const li = $('slots').children[i] as HTMLElement;
      const left = b.cooldowns[i];
      li.classList.toggle('ready', left <= 0);
      html(`aim-${i}`, this.aimDots(race, b, i));
      text(li.querySelector('em')!, left > 0 ? String(Math.ceil(left)) : '');
    });

    // Which key is which, until the race starts.
    $('slots').classList.toggle('named', race.time < 0);
    this.speedo(race.balls[watching], dt);
    if (this.comparing) this.table(race, me);

    this.flipped(b);
    // Nobody needs to hurry home in sudden death: it is over once someone is.
    this.ending(battle || race.sudden ? Infinity : race.over ? 0 : race.closing, b.state === 'finished');
    this.saidT -= dt;
    const chasing = b.state === 'racing' && race.missiles.find((m) => m.target === me && m.owner !== me);
    const helpless = b.state === 'racing' && (b.reversedT > 0 || b.slowT > 0);
    html('line',
      chasing ? `${icon('missile')}${this.name(chasing.owner)} incoming!`
      : this.said && (this.saidT > 0 || helpless) ? this.said
      : watching !== me && !race.over ? `Watching ${this.name(watching)}<span>A and D switch${this.skips ? ', Enter skips ahead' : ''}</span>`
      : race instanceof FreeDrive && b.state === 'finished' ? 'Back to the start for another go'
      : b.state === 'finished' && !race.over ? (this.role === 'solo' ? 'Press Enter to skip ahead' : 'Waiting for the others')
      : b.state === 'racing' && b.wingT > 3 ? 'Flap with Space'
      : battle ? this.battleLine(battle, b)
      : b.weapon >= 0 && !this.armed ? 'Fire it with E'
      : race instanceof FreeDrive && race.time > 6 && race.time < 14 ? '<kbd>R</kbd> Last checkpoint <kbd>N</kbd> Next checkpoint'
      : match.round === 1 && race.time > 0 && race.time < 6 ? 'Jump the striped edges with Space'
      : '');
    if (this.saidT <= 0 && !helpless) this.said = '';
  }

  private lastSecond = 0;
  /** Someone has won, and everyone still driving has this long to get home. */
  private ending(left: number, home: boolean) {
    const e = $('ending');
    const on = left > 0 && left < Infinity;
    hide(e, !on);
    if (!on) return;
    const second = Math.ceil(left);
    const late = second <= 10 && !home;
    e.classList.toggle('late', late);
    text(e.querySelector('span')!, home ? 'Race ends in' : 'Time to finish');
    text(e.querySelector('b')!, String(second));
    css(e.querySelector('i')!, 'width', `${Math.min(100, (left / FINISH_WINDOW) * 100).toFixed(1)}%`);
    if (late && second !== this.lastSecond) this.onLastSeconds();
    this.lastSecond = second;
  }

  /** How long the controls were flipped for when it began, to know how much of that is left. */
  private flipFor = 0;
  /** Nobody should have to guess why their keys do the opposite, or for how long. */
  private flipped(b: Ball) {
    const left = b.state === 'racing' ? b.reversedT : 0;
    this.flipFor = left > 0 ? Math.max(this.flipFor, left) : 0;
    const e = $('flipped');
    hide(e, left <= 0);
    if (left <= 0) return;
    text(e.querySelector('b')!, left.toFixed(1));
    css(e.querySelector('i')!, 'width', `${((left / this.flipFor) * 100).toFixed(1)}%`);
  }

  private miniHud(race: Mini, match: Match, me: number, dt: number) {
    const b = race.balls[me];
    const def = miniDef(match.mini!.id);
    const scoring = race.kind === 'score';
    const tries = race.tries;
    hide($('intro'), race.time >= -1.6);
    const tally = (i: number) => (scoring ? `<b>${race.tally[i]}</b>` : tries > 1 ? hearts(race.balls[i].lives, tries) : '<b></b>');
    hide($('radar'), !race.behind || race.time < -2);
    if (race.behind) this.radar.draw(race, me);
    const team = race instanceof TeamMini ? race : null;
    if (team) html('board', team.sides.map((_, i) => i).sort((i, k) => team.sides[i] - team.sides[k]).map((i) => `<li class="side ${i === me ? 'me' : ''}" style="--side:${TEAMS[team.sides[i]].color}">${ball(i)}<span>${esc(this.names[i])}</span><b></b></li>`).join(''));
    else html('board', (scoring ? race.order() : race.balls.map((o) => o.id)).map((i) => `<li class="${i === me ? 'me' : ''}${race.balls[i].lives <= 0 ? ' gone' : ''}">${ball(i)}<span>${esc(this.names[i])}</span>${tally(i)}</li>`).join(''));
    const mine = team ? team.goals[team.sides[me]] : 0;
    html('place', team ? `${mine}<small>${team.word[mine === 1 ? 0 : 1]}</small>` : scoring ? `${race.tally[me]}<small>${def.unit![race.tally[me] === 1 ? 0 : 1]}</small>` : tries > 1 && b.lives > 0 ? hearts(b.lives, tries) : '');

    // Some games count down each round, and the others the whole game.
    const { clock, cue } = race;
    // What everyone needs to look at: the color that is called, or the clock.
    const call = race instanceof Panic && race.time > 0 && race.closing === Infinity ? race.now : null;
    if (call && race.time >= call.call) {
      const c = CALLS[call.color];
      html('call', `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="${c.color}"/><path d="${c.shape}" fill="${c.mark}"/></svg><b>${c.name}!</b><u><i></i></u>`);
      const left = Math.max(0, (call.drop - race.time) / (call.drop - call.call));
      css($('call').querySelector('i')!, 'width', `${(left * 100).toFixed(1)}%`);
    } else if (race instanceof Trivia) {
      html('call', race.time > 0 && race.closing === Infinity ? this.quiz(race, me) : '');
      const bar = $('call').querySelector<HTMLElement>('u i');
      if (bar) css(bar, 'width', `${(race.rest * 100).toFixed(1)}%`);
    } else if (team && race.time > 0 && race.closing === Infinity) {
      const goals = team.goals.map((n, s) => `<b style="--side:${TEAMS[s].color}">${n}</b>`);
      html('call', `<div class="versus">${goals[0]}<b class="now ${clock !== null && clock <= 10 ? 'late' : ''}">${clock !== null ? Math.ceil(clock) : cue ?? ''}</b>${goals[1]}</div>`);
    } else html('call', !scoring || race.time <= 0 || race.closing < Infinity ? '' : clock !== null ? `<b class="${clock <= (clock === race.left ? 10 : 2) ? 'late' : ''}">${Math.ceil(clock)}</b>` : cue ? `<b>${cue}</b>` : '');

    this.saidT -= dt;
    html('line',
      race.closing < Infinity || race.over ? ''
      : b.state === 'out' ? (this.role === 'solo' ? 'Press Enter to skip ahead' : 'You are out')
      : race instanceof Potato && race.holder >= 0 ? (race.holder === me ? `You have the bomb! ${race.safe >= 0 ? `${this.name(race.safe)} is safe for a moment` : 'Touch someone!'}` : `${this.name(race.holder)} has the bomb`)
      : race instanceof Crown && race.holder >= 0 ? (race.holder === me ? 'You have the crown! Run!' : `${this.name(race.holder)} has the crown`)
      : race.note(me) ? race.note(me)
      : this.saidT > 0 ? this.said : '');
  }

  /** The question, with each answer where its key is. Who picked what shows once it is settled. */
  private quiz(race: Trivia, me: number): string {
    const { now, open, picks } = race;
    const answers = now.answers.map((a, i) => {
      const mine = picks[me] === i + 1;
      const who = open ? '' : picks.map((p, id) => (p === i + 1 ? ball(id) : '')).join('');
      return `<li class="${mine ? 'mine ' : ''}${open ? '' : i === now.right ? 'right' : 'wrong'}"><kbd>${'WDSA'[i]}</kbd><span>${esc(a)}</span>${who}</li>`;
    });
    return `<div class="quiz"><small>Question ${race.round + 1} of ${race.questions.length}</small><strong>${esc(now.ask)}</strong><u><i></i></u><ol>${answers.join('')}</ol></div>`;
  }

  /** What there is to say in a battle when nobody has just hit you. */
  private battleLine(race: Battle, b: Ball): string {
    if (race.closing < Infinity || race.over) return '';
    if (b.state === 'out') return this.role === 'solo' ? 'Press Enter to skip ahead' : '';
    const drop = DROPS.find((t) => t > race.time);
    if (drop && drop - race.time < WARNING) return 'The rim is about to fall. Get to the middle!';
    if (b.weapon >= 0 && !this.armed) return 'Fire it with E';
    return race.time > 0 && race.time < 5 && !this.armed ? 'Grab a yellow box for a weapon' : '';
  }
  /** Whether this player has fired a box weapon yet. Once is enough to know how. */
  private armed = false;
  fired() {
    this.armed = true;
  }
  /** What came out of a box. */
  got(w: WeaponId) {
    this.say(`${icon(w)}<b>${WEAPONS.find((d) => d.id === w)!.name}</b>${this.armed ? '' : ' Press E'}`, 1.8);
  }
  /** We sent someone off the platform. */
  scored(victim: number, last: boolean) {
    this.say(`You ${last ? 'finished off' : 'got'} ${this.name(victim)}!`, 1.8);
  }

  /** A button that moves everyone on. Only the host can press it. */
  private nextButton(id: string, label: string) {
    const b = $(id) as HTMLButtonElement;
    b.disabled = this.role === 'guest';
    b.textContent = b.disabled ? 'Waiting for the host' : label;
  }

  private miniResults(match: Match, me: number) {
    const { id, order, tally } = match.mini!;
    const def = miniDef(id);
    const did = (i: number) => def.unit ? `${tally[i]} ${def.unit[tally[i] === 1 ? 0 : 1]}` : tally[i] < 0 ? 'Still standing' : `Out after ${Math.round(tally[i])} s`;
    $('results-title').textContent = def.name;
    const over = match.champion() >= 0;
    const only = match.play === 'minis';
    $('results-sub').textContent = over || only ? this.lead(match, me) : `That settles who drafts first. ${this.lead(match, me)}`;
    html('results-list', order!.map((i, k) => `<li class="${i === me ? 'me' : ''}"><strong>${ORD[k]}</strong>${ball(i, 'lg')}<span>${esc(this.names[i])}</span><small>${def.team ? (match.winners.includes(i) ? 'Winning team' : 'Other team') : did(i)}</small>${this.earned(match, i, match.miniPoints[k])}</li>`).join(''));
    this.nextButton('results-next', match.level ? 'Play again' : over ? 'See the champion' : match.suddenDue ? 'Start sudden death' : only ? 'Next mini game' : 'Go to the draft');
  }

  /** What a place earned and the total it makes. A round on its own has no points. */
  private earned(match: Match, i: number, points: number) {
    return match.level || match.sudden ? '' : `<em>+${points}</em>${score(match.scores()[i], i, match.target)}`;
  }

  /** Who is in front, and what that means. */
  private lead(match: Match, me: number) {
    if (match.level) return '';
    const [first] = match.standings();
    if (match.sudden) return `${first === me ? 'You win' : `${this.names[first]} wins`} sudden death. That decides the match!`;
    const scores = match.scores();
    const points = `${scores[first]} points`;
    const there = match.standings().filter((i) => scores[i] >= match.target);
    if (match.suddenDue) return `${listed([...there].sort((a, b) => +(b === me) - +(a === me)).map((i) => (i === me ? 'You' : this.names[i])), 'and')} ${there.length > 2 ? 'all' : 'both'} made it to ${match.target}. A sudden death race decides the match!`;
    if (match.champion() < 0 && there.length) return `${first === me ? 'You have' : `${this.names[first]} has`} ${points}, but a match can only be won on a race.`;
    return match.champion() >= 0 ? `${first === me ? 'You have' : `${this.names[first]} has`} ${points}. That decides the match!`
      : `${first === me ? 'You lead' : `${this.names[first]} leads`} with ${points}. First to ${match.target} wins the match.`;
  }

  /** `record` is what the race did to the record of `course`. */
  results(times: readonly number[], match: Match, me: number, record: RecordNews | null, course: string) {
    html('record', recordMarkup(match.mini?.order ? null : record, course, esc, this.role === 'guest' ? 'the host' : 'you'));
    this.round(match);
    $('results-pick').hidden = !match.level || this.role === 'guest';
    if (match.mini?.order) return this.miniResults(match, me);
    const order = match.sudden?.order ?? match.lastOrder;
    $('results-title').textContent = match.sudden ? 'Sudden death' : 'Race results';
    const champ = match.champion();
    const nutback = match.sudden ? -1 : match.nutbacks().at(-1);
    $('results-sub').textContent = this.lead(match, me);
    html('results-list', order.map((i, k) => `<li class="${i === me ? 'me' : ''}"><strong>${ORD[k]}</strong>${ball(i, 'lg')}<span>${esc(this.names[i])}</span><small>${time(times[i])}</small>${i === nutback ? `<span class="extra" title="Nutback Bonus">${NUT}+${NUTBACK.points}</span>` : ''}${this.earned(match, i, POINTS[k])}</li>`).join(''));
    this.nextButton('results-next', match.level ? 'Same road again' : champ >= 0 ? 'See the champion' : match.suddenDue ? 'Start sudden death' : match.miniDue ? 'Play for draft order' : 'Go to the draft');
  }

  draft(match: Match, me: number) {
    this.round(match);
    const d = match.draft!;
    const who = match.picker();
    const mine = who === me;
    const done = who < 0;
    const latest = d.picks.length - 1;
    $('draft-title').textContent = done ? 'All picked!' : mine ? (d.options.length - d.picks.length > 1 ? 'Your pick!' : 'Last one is yours!') : `${this.names[who]} is choosing`;
    $('draft-sub').textContent = done ? 'Upgrades last for the rest of the match.' : mine && d.options.length - d.picks.length === 1 ? 'You pick last, so you get what is left. Press Space to take it.' : mine ? 'Choose with A and D or the arrow keys, then press Space. Clicking or pressing its number works too.' : match.mini ? `The winner of ${miniDef(match.mini.id).name} picks first.` : 'Last place picks first.';
    $('draft').classList.toggle('mine', mine);
    html('draft-order', d.order.map((i, k) => {
      const got = d.picks[k];
      return `<li class="${k === d.picks.length ? 'now' : got ? 'done' : ''}${k === latest ? ' fresh' : ''}">
        <span class="held" ${got ? `title="${worded(UPGRADES[got].name)}"` : ''}>${got ? icon(got) : ''}</span>${racer(i)}<b>${esc(this.names[i])}</b><small>${got ? worded(UPGRADES[got].name) : ''}</small></li>`;
    }).join(''));
    const l = match.loadouts[me];
    $('cards').style.setProperty('--n', String(d.options.length));
    html('cards', d.options.map((id, k) => {
      const u = UPGRADES[id];
      const t = d.picks.indexOf(id);
      const taken = t >= 0;
      const e = draftEffect(l, id);
      const note =
        e.kind === 'passive' ? (e.level > 1 ? `Stacks with your ${e.level - 1}` : '')
        : e.kind === 'new' ? `Goes on key ${e.slot + 1}`
        : e.kind === 'levelup' ? `Makes key ${e.slot + 1} level ${e.level}`
        : `Replaces ${worded(UPGRADES[e.old].name)} on key ${e.slot + 1}`;
      return `<button type="button" class="card ${u.type}${taken ? ' taken' : latest < 0 ? ' deal' : ''}${taken && t === latest ? ' fresh' : ''}" style="--tint:${tint(id)};--k:${k}" data-id="${id}" ${mine && !taken ? '' : 'disabled'}>
        <span class="capsule"><span class="dome">${taken ? '' : figure(id)}</span>${taken ? racer(d.order[t]) : ''}<span class="base"></span><kbd>${k + 1}</kbd></span>
        <span class="tag"><strong>${worded(u.name)}</strong><small>${u.type === 'active' ? `Ability, ${u.cooldown} s recharge` : 'Passive, always on'}</small>
        <span>${worded(u.blurb)}</span><em>${taken ? (d.order[t] === me ? 'Yours!' : `${esc(this.names[d.order[t]])} got it`) : note}</em></span></button>`;
    }).join(''));
    const tile = (id: UpgradeId, n: number, key = 0) =>
      `<li title="${worded(UPGRADES[id].name)}${n > 1 ? `, level ${n}` : ''}">${icon(id)}${key ? `<kbd>${key}</kbd>` : ''}${n > 1 ? `<b>×${n}</b>` : ''}</li>`;
    const have = [...l.actives.map((a, i) => tile(a.id, a.level, i + 1)), ...PASSIVE_IDS.filter((id) => l.passives[id]).map((id) => tile(id, l.passives[id]))];
    html('build', have.length ? `<b>Your upgrades</b><ul>${have.join('')}</ul>` : '');
    this.nextButton('draft-next', 'Next: a race');
    $('draft-next').hidden = !done;
    if (done) $('draft-next').focus();
    this.focusCard();
    this.hand(d.picks[latest]);
  }

  /** The capsules we could take right now. */
  private openCards = () => [...document.querySelectorAll<HTMLButtonElement>('#cards .card:not(:disabled)')];
  private lastCard = '';
  /** Highlights a capsule when it is our turn: the one we were on, or else the first. */
  private focusCard() {
    const open = this.openCards();
    if (!open.length || !$('pause').hidden) return;
    (open.find((c) => c.dataset.id === this.lastCard) ?? open[0]).focus({ preventScroll: true });
  }
  /** Moves the highlight along the shelf, round to the other end if need be. */
  moveCard(step: number) {
    const open = this.openCards();
    if (!open.length) return;
    const at = open.findIndex((c) => c.dataset.id === this.lastCard);
    open[at < 0 ? 0 : (at + step + open.length) % open.length].focus();
  }
  /** The highlighted capsule, if there is one. */
  chosenCard(): UpgradeId | undefined {
    return this.openCards().find((c) => c === document.activeElement)?.dataset.id as UpgradeId | undefined;
  }

  private handed = '';
  /** Throws the latest pick from its capsule to the ball that took it. */
  private hand(id: UpgradeId | undefined) {
    const key = id ? `${id}${markupOf($('draft-order'))}` : '';
    if (key === this.handed) return;
    this.handed = key;
    const to = document.querySelector('#draft-order .fresh .icon');
    const from = document.querySelector('#cards .fresh .capsule');
    if (!to || !from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const x = a.x + a.width / 2 - b.x - b.width / 2;
    const y = a.y + a.height * 0.4 - b.y - b.height / 2;
    const s = (a.width * 0.6) / b.width;
    to.animate([
      { transform: `translate(${x}px, ${y}px) scale(${s})`, easing: 'cubic-bezier(.2, .7, .4, 1)' },
      { transform: `translate(${x * 0.6}px, ${y - 110}px) scale(${s * 0.9}) rotate(200deg)`, offset: 0.45, easing: 'cubic-bezier(.5, 0, .9, .6)' },
      { transform: 'rotate(360deg)', offset: 0.88 },
      { transform: 'translateY(-14px) rotate(360deg) scale(1.15)', offset: 0.94 },
      { transform: 'rotate(360deg)' },
    ], { duration: 750 });
  }

  /** Seconds left to pick, shown online once it is getting close. */
  draftClock(seconds: number) {
    const s = String(Math.max(0, Math.ceil(seconds)));
    const e = $('draft-clock');
    if (e.textContent !== s) e.textContent = s;
    hide(e, seconds > 10);
  }

  champion(match: Match, champ: number, me: number) {
    this.nextButton('champ-next', this.role === 'solo' ? 'Play again' : 'Back to the lobby');
    $('champ-title').textContent = champ === me ? 'You are the champion!' : `${this.names[champ]} takes the match`;
    const scores = match.scores();
    const { rounds } = match;
    const only = match.play === 'minis';
    $('champ-sub').textContent = `${scores[champ]} points in ${rounds.length} rounds${match.sudden ? ', then a sudden death win' : ''}. Here is how every round paid out.${match.minis.length && !only ? ' Small numbers are from mini games.' : ''}`;
    const nutbacks = match.nutbacks();
    const loot = (i: number) => {
      const l = match.loadouts[i];
      const ids = [...l.actives.map((a) => a.id), ...Object.entries(l.passives).filter(([, n]) => n).map(([id]) => id as UpgradeId)];
      return ids.map((id) => `<span title="${worded(UPGRADES[id].name)}">${icon(id)}</span>`).join('');
    };
    html('champ-table', `<thead><tr><th scope="col" colspan="2">Player</th>${rounds.map((_, r) => `<th scope="col"><abbr title="${only ? 'Mini game' : 'Race'}, round ${r + 1}">${r + 1}</abbr></th>`).join('')}<th scope="col">Total</th></tr></thead>
      <tbody>${match.standings().map((i, k) => `<tr class="${i === me ? 'me' : ''}"><td>${ORD[k]}</td><th scope="row"><div>${ball(i, 'lg')}<span>${esc(this.names[i])}<small class="loot">${loot(i)}</small></span></div></th>${rounds.map((o, r) => {
        const place = o.indexOf(i);
        const extra = only ? 0 : match.miniPoints[match.minis[r]?.indexOf(i) ?? -1] ?? 0;
        const nut = nutbacks[r] === i;
        return `<td class="${place ? '' : 'won'}" title="${ORD[place]}${nut ? `, with the Nutback Bonus of ${NUTBACK.points}` : ''}"><b>${POINTS[place] + (nut ? NUTBACK.points : 0)}</b>${nut ? NUT : ''}${extra ? `<small title="Mini game">+${extra}</small>` : ''}</td>`;
      }).join('')}<td class="total">${scores[i]}</td></tr>`).join('')}</tbody>`);
  }
}
