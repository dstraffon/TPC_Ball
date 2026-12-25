import { RACERS } from '../racers';
import { Seat, cleanName } from '../net/protocol';
import { CODE_LENGTH, cleanCode } from '../net/room';
import { Difficulty } from '../sim/bot';
import { Match, POINTS, POINTS_TO_WIN } from '../sim/match';
import { Ball, HITS, HitWith, Race, RaceEvent } from '../sim/race';
import { TWISTS, Twist } from '../sim/twist';
import { PASSIVE_IDS, Stats, UPGRADES, UpgradeId, draftEffect, emptyLoadout, statsFor } from '../sim/upgrades';
import { figure, icon, tint } from './icons';
import { racer } from './racer';

const ORD = ['1st', '2nd', '3rd', '4th'];
const $ = (id: string) => document.getElementById(id)!;
/** Strings here come from this repo, except player names, which go through `esc`. */
const html = (id: string, s: string) => {
  const e = $(id);
  if (e.dataset.h !== s) {
    e.dataset.h = s;
    e.innerHTML = s;
  }
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ball = (i: number, cls = '') => `<i class="ball p${i | 0} ${cls}"></i>`;
/** Points so far, with a bar that fills up towards the target. */
const score = (n: number, i: number) =>
  `<span class="score" aria-label="${n} of ${POINTS_TO_WIN} points"><b>${n}</b><u><i class="p${i}" style="width:${Math.min(100, (n / POINTS_TO_WIN) * 100)}%"></i></u></span>`;
const time = (t: number) => (t < Infinity ? `${t.toFixed(1)} s` : 'Did not finish');

/** Race speeds are in metres a second. */
const kmh = (v: number) => Math.round(v * 3.6);
/** Where the speedometer's needle runs out of dial. */
const DIAL = 360;
const dialTurn = (k: number) => -135 + 270 * Math.min(1, k / DIAL);

const BASE = statsFor(emptyLoadout());
/** Rows of the stats panel. Each is a number where more is better. */
const STAT_ROWS: [string, (s: Stats) => number][] = [
  ['Top speed', (s) => s.topSpeed],
  ['Acceleration', (s) => s.accel],
  ['Turning', (s) => s.turn],
  ['Jump height', (s) => s.jump ** 2],
  ['Weight', (s) => s.mass],
  ['Health', (s) => s.maxHealth],
  ['Recharge', (s) => 1 / s.cooldown],
];
/** What happened, told to the ball it happened to, and by the ball that did it. `$` is the other one. */
const TOLD: Record<HitWith, [toMe: string, byMe: string, thing: string]> = {
  bump: ['$ rammed you', 'You rammed $', 'bump'],
  missile: ['$ hit you with a missile', 'Your missile hit $', 'missile'],
  pull: ['$ caught you in Gravity Pull', 'Your Gravity Pull caught $', 'Gravity Pull'],
  pulse: ['$ blasted you with Pulse', 'Your Pulse blasted $', 'Pulse'],
  reverse: ['$ reversed your controls', 'You reversed $’s controls', 'Reverse Controls'],
  freeze: ['$ froze you with Freeze Ray', 'You froze $', 'Freeze Ray'],
  goo: ['You rolled into $’s goo', '$ rolled into your goo', 'goo'],
  swap: ['$ swapped places with you', 'You swapped places with $', 'Swap Places'],
};
const hitIcon = (w: HitWith) => (w === 'bump' ? '' : icon(w));

export type Screen = 'title' | 'friends' | 'lobby' | 'hud' | 'results' | 'draft' | 'champion';

export class UI {
  onPlay: (d: Difficulty) => void = () => {};
  onNext: () => void = () => {};
  onPick: (id: UpgradeId) => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onFriends: () => void = () => {};
  onHost: (name: string) => void = () => {};
  onJoin: (name: string, code: string) => void = () => {};
  onStart: () => void = () => {};
  onDifficulty: (d: Difficulty) => void = () => {};
  /** By seat. */
  names: string[] = RACERS.map((r) => r.name);
  /** Guests watch the host move things along. */
  role: 'solo' | 'host' | 'guest' = 'solo';
  onMute: () => void = () => {};
  private bigT = 0;
  private slotCount = -1;
  /** Whose numbers the stats panel shows. */
  private watched = 0;

  constructor() {
    for (const f of [$('play-form') as HTMLFormElement])
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        this.onPlay(new FormData(f).get('difficulty') as Difficulty);
      });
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
    $('lobby-bots').addEventListener('change', (e) => this.onDifficulty((e.target as HTMLInputElement).value as Difficulty));
    $('copy').addEventListener('click', () => this.copyInvite());
    $('results-next').addEventListener('click', () => this.onNext());
    $('draft-next').addEventListener('click', () => this.onNext());
    $('champ-next').addEventListener('click', () => this.onNext());
    // The scores wait for the podium, and so does the button.
    $('champ-panel').addEventListener('animationend', () => document.body.dataset.screen === 'champion' && $('champ-next').focus({ preventScroll: true }));
    $('resume').addEventListener('click', () => this.onResume());
    $('quit').addEventListener('click', () => this.onQuit());
    $('mute').addEventListener('click', () => this.onMute());
    $('cards').addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]');
      if (card && !card.disabled) this.onPick(card.dataset.id as UpgradeId);
    });
  }

  show(s: Screen) {
    document.body.dataset.screen = s;
    if (s !== 'hud') this.big('');
    const focus = { title: 'play', friends: ($('name') as HTMLInputElement).value ? 'code' : 'name', lobby: '', results: 'results-next', champion: 'champ-next', draft: '', hud: '' }[s];
    if (focus) $(focus).focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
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
  lobby(code: string, seats: Seat[], me: number, difficulty: Difficulty) {
    const guest = this.role === 'guest';
    const n = seats.filter((s) => s.human).length;
    $('lobby-code').textContent = code;
    $('copy').textContent = this.invite(code) ? 'Copy invite link' : 'Copy code';
    html('seats', seats.map((s, i) => `<li class="${i === me ? 'me' : s.human ? '' : 'bot'}">${ball(i, 'lg')}<span>${esc(s.name)}</span><small>${i === 0 ? 'Host' : i === me ? 'You' : s.human ? 'Ready' : 'Bot'}</small></li>`).join(''));
    document.querySelectorAll<HTMLInputElement>('#lobby-bots input').forEach((r) => {
      r.checked = r.value === difficulty;
      r.disabled = guest;
    });
    $('start').hidden = guest;
    $('lobby-status').textContent = guest ? 'Waiting for the host to start.' : n === 1 ? 'Share the code. Friends show up here when they join.' : '';
  }
  /** A link that opens the game with the code filled in. A file on disk has no such link. */
  private invite(code: string) {
    return /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}#join=${code}` : '';
  }
  private copyInvite() {
    const code = $('lobby-code').textContent!;
    const text = this.invite(code) || code;
    navigator.clipboard?.writeText(text).then(
      () => ($('copy').textContent = 'Copied'),
      () => ($('copy').textContent = text),
    ) ?? ($('copy').textContent = text);
  }

  paused(on: boolean) {
    $('pause-title').textContent = this.role === 'solo' ? 'Paused' : 'The race goes on!';
    $('quit').textContent = this.role === 'solo' ? 'Quit to title' : 'Leave the match';
    $('pause').hidden = !on;
    if (on) $('resume').focus();
  }
  muted(on: boolean) {
    $('mute').textContent = on ? 'Sound is off' : 'Sound is on';
  }

  /** The large word in the middle: countdown, finishing place and so on. */
  big(text: string, seconds = 0) {
    const e = $('big');
    e.textContent = text;
    e.classList.remove('hit');
    void e.offsetWidth;
    if (text) e.classList.add('hit');
    this.bigT = seconds;
  }

  /** Names the environment and this race's twist while the countdown runs. */
  where(place: string, twist: Twist) {
    this.shout(place, twist === 'none' ? '' : `${TWISTS[twist].name}: ${TWISTS[twist].blurb}`);
  }
  /** A line across the top of the race for a few seconds. */
  shout(text: string, small = '') {
    const e = $('where').cloneNode() as HTMLElement;
    e.textContent = text;
    if (small) e.append(Object.assign(document.createElement('small'), { textContent: small }));
    // A fresh element starts its animation again.
    $('where').replaceWith(e);
  }

  /** Plain text for the feed. */
  note = (text: string) => this.feed(esc(text));
  feed(parts: string) {
    const li = document.createElement('li');
    li.innerHTML = parts;
    const f = $('feed');
    f.append(li);
    while (f.children.length > 4) f.firstChild!.remove();
    setTimeout(() => li.remove(), 4000);
  }
  /** What a hit was made with, for the end of a sentence. */
  using = (w: HitWith) => (w === 'bump' ? '' : ` with ${TOLD[w][2]}`);

  /** Tells the player about something they did or had done to them. */
  private tell(cls: string, w: HitWith, text: string, damage = 0) {
    const li = document.createElement('li');
    li.className = cls;
    li.innerHTML = `${hitIcon(w)}<span>${text}</span>${damage >= 1 ? `<b>−${Math.round(damage)}</b>` : ''}`;
    const list = $('hits');
    list.append(li);
    while (list.children.length > 3) list.firstChild!.remove();
    setTimeout(() => li.remove(), 3200);
  }
  hit(e: Extract<RaceEvent, { type: 'hit' }>, me: number) {
    const told = TOLD[e.with];
    if (e.target !== me && e.by !== me) {
      if (e.with !== 'bump') this.feed(`${this.name(e.by)}${hitIcon(e.with)}${this.name(e.target)}${e.blocked ? ' blocked' : ''}`);
      return;
    }
    // Rubbing shoulders happens all the time; only report a real knock.
    if (e.with === 'bump' && (e.blocked || e.damage < 5)) return;
    const mine = e.target === me;
    const other = this.name(mine ? e.by : e.target);
    if (e.blocked) this.tell('block', e.with, mine ? `Your bubble blocked ${other}’s ${told[2]}` : `${other}’s bubble blocked your ${told[2]}`);
    else this.tell(mine ? 'ouch' : 'nice', e.with, told[mine ? 0 : 1].replace('$', () => other), e.damage);
  }
  missed() {
    this.tell('miss', 'missile', 'Your missile missed');
  }

  /** Clears messages from the last race and goes back to our own stats. */
  newRace(me: number) {
    this.needle = this.peak = 0;
    this.dialMarks();
    this.watched = me;
    $('hits').textContent = '';
    $('feed').textContent = '';
    this.marks([]);
  }
  watchNext() {
    this.watched = (this.watched + 1) % this.names.length;
  }
  private dialMarks() {
    $('speedo-ticks').innerHTML = Array.from({ length: 10 }, (_, i) => `<path d="M100 8V${i % 3 ? 16 : 24}" transform="rotate(${dialTurn(i * 40)} 100 100)"/>`).join('');
  }
  private needle = 0;
  private peak = 0;
  private speedo(b: Ball, dt: number) {
    const v = b.state === 'racing' || b.state === 'finished' ? Math.hypot(b.v.x, b.v.y, b.v.z) * 3.6 : 0;
    this.needle += (v - this.needle) * Math.min(1, dt * 12);
    this.peak = Math.max(this.peak, this.needle);
    $('speedo-num').textContent = String(Math.round(this.needle));
    $('speedo-needle').setAttribute('transform', `rotate(${dialTurn(this.needle).toFixed(1)} 100 100)`);
    $('speedo-peak').setAttribute('transform', `rotate(${dialTurn(this.peak).toFixed(1)} 100 100) translate(0 5)`);
    $('speedo-fill').style.strokeDasharray = `${Math.min(100, (this.needle / DIAL) * 100).toFixed(1)} 200`;
    const box = $('speedo');
    box.classList.toggle('fast', this.needle > 170);
    box.classList.toggle('mad', this.needle > 230);
  }

  private stats(race: Race, me: number) {
    const b = race.balls[this.watched];
    const l = b.loadout;
    const s = b.stats;
    const speed = b.state === 'racing' || b.state === 'finished' ? Math.hypot(b.v.x, b.v.y, b.v.z) : 0;
    const left = (t: number) => ` ${Math.ceil(t)} s`;
    const now: [string, string][] = [];
    if (b.state === 'racing') {
      if (b.bubbleT > 0) now.push(['good', 'Shielded' + left(b.bubbleT)]);
      if (b.boostT > 0) now.push(['good', 'Boosted' + left(b.boostT)]);
      if (race.inSlipstream(b)) now.push(['good', 'Slipstream']);
      if (b.slowT > 0) now.push(['bad', 'Slowed' + left(b.slowT)]);
      if (b.reversedT > 0) now.push(['bad', 'Reversed' + left(b.reversedT)]);
    }
    const extras = PASSIVE_IDS.filter((id) => l.passives[id] && ['armor', 'spikes', 'regen', 'slipstream', 'airjump'].includes(id));
    // Our own abilities are already along the bottom.
    const chips = [...(this.watched === me ? [] : l.actives.map((a) => [a.id, a.level] as const)), ...extras.map((id) => [id, l.passives[id]] as const)];
    html('stats', `<header>${ball(b.id, 'lg')}<b>${this.watched === me ? 'Your ball' : esc(this.names[b.id])}</b><kbd>Tab</kbd></header>
      <p class="speed"><strong>${kmh(speed)}</strong> km/h<small>top ${kmh(race.topSpeedOf(b))}</small></p>
      <div class="now">${now.map(([c, t]) => `<span class="${c}">${t}</span>`).join('')}</div>
      <dl>${STAT_ROWS.map(([label, of]) => {
        const k = of(s) / of(BASE);
        const pct = Math.round((k - 1) * 100);
        return `<div class="${pct ? 'up' : ''}"><dt>${label}</dt><dd>${pct ? `+${pct}%` : 'Base'}</dd><i style="--v:${Math.min(1, k / 2.5).toFixed(3)}"></i></div>`;
      }).join('')}</dl>
      ${chips.length ? `<ul>${chips.map(([id, n]) => `<li>${icon(id)}${UPGRADES[id].name}${n > 1 ? ` ${n}` : ''}</li>`).join('')}</ul>` : ''}`);
  }

  /** Markers over the rivals our ready abilities are aimed at. */
  marks(list: { id: number; x: number; y: number; r: number; keys: number[]; missile: boolean }[]) {
    const box = $('marks');
    while (box.children.length < list.length) box.append(document.createElement('div'));
    [...box.children].forEach((e, i) => {
      const el = e as HTMLElement;
      const m = list[i];
      el.hidden = !m;
      if (!m) return;
      const size = Math.max(34, m.r * 2.7);
      el.className = m.missile ? 'locked' : '';
      el.style.cssText = `transform:translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px);--size:${size.toFixed(0)}px`;
      const inner = `<i></i><span>${m.missile ? icon('missile') : ''}${m.keys.map((k) => `<kbd>${k}</kbd>`).join('')}</span>`;
      if (el.dataset.h !== inner) {
        el.dataset.h = inner;
        el.innerHTML = inner;
      }
    });
  }

  /** The line above an ability saying who it would reach. */
  private aimLine(race: Race, b: Ball, slot: number): string {
    const id = b.loadout.actives[slot].id;
    if (!['missile', 'reverse', 'freeze', 'swap', 'pulse', 'pull'].includes(id)) return '';
    const at = race.aim(b.id, slot);
    if (!at.length) return '<span class="none">No target</span>';
    if (id === 'pulse' || id === 'pull') return `<span>${at.map((i) => ball(i)).join('')}${at.length === 1 ? esc(this.names[at[0]]) : ` ${at.length} balls`}</span>`;
    const back = race.balls[at[0]].s < b.s;
    return `<span>${ball(at[0])}<b>${esc(this.names[at[0]])}</b>${back ? '<u title="Behind you"></u>' : ''}</span>`;
  }

  name = (i: number) => `${ball(i)}<b>${esc(this.names[i] ?? '')}</b>`;

  hud(race: Race, match: Match, me: number, dt: number) {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big('');
    const b = race.balls[me];
    const order = race.order();
    const place = order.indexOf(me);
    html('place', ORD[place]);
    html('round', `Race ${match.round}${race.twist === 'none' ? '' : `<span>${TWISTS[race.twist].name}</span>`}`);
    const scores = match.scores();
    html('board', order.map((i) => `<li class="${i === me ? 'me' : ''}">${ball(i)}<span>${esc(this.names[i])}</span>${score(scores[i], i)}</li>`).join(''));
    for (const o of race.balls) {
      const dot = $('course').children[o.id + 1] as HTMLElement;
      dot.classList.toggle('me', o.id === me);
      dot.style.left = `${race.progress(o.id) * 100}%`;
      dot.style.zIndex = o.id === me ? '2' : '1';
    }
    const frac = Math.max(0, b.health / b.stats.maxHealth);
    const bar = $('health-fill');
    bar.style.width = `${frac * 100}%`;
    bar.classList.toggle('low', frac < 0.35);
    $('health-num').textContent = String(Math.ceil(b.health));

    const acts = b.loadout.actives;
    const key = acts.map((a) => a.id + a.level).join();
    if ($('slots').dataset.k !== key || this.slotCount !== acts.length) {
      $('slots').dataset.k = key;
      this.slotCount = acts.length;
      $('slots').innerHTML = acts
        .map((a, i) => `<li><div class="aim" id="aim-${i}"></div><div class="key"><kbd>${i + 1}</kbd>${icon(a.id)}<span>${UPGRADES[a.id].name}${a.level > 1 ? ` ${a.level}` : ''}</span><em></em><u></u></div></li>`)
        .join('');
    }
    acts.forEach((_, i) => {
      const li = $('slots').children[i] as HTMLElement;
      const left = b.cooldowns[i];
      li.classList.toggle('ready', left <= 0);
      li.style.setProperty('--left', String(left / race.cooldownOf(b, i)));
      html(`aim-${i}`, this.aimLine(race, b, i));
      li.querySelector('.key u')!.textContent = left > 0 ? String(Math.ceil(left)) : '';
    });

    this.stats(race, me);
    this.speedo(b, dt);

    const chasing = race.missiles.find((m) => m.target === me && m.owner !== me);
    const by = race.time - b.lastHitT < 5 && b.lastHitBy >= 0 && b.lastHitBy !== me ? this.names[b.lastHitBy] : '';
    const alert =
      b.state === 'racing' && b.reversedT > 0 ? 'Controls reversed!'
      : b.state === 'racing' && b.slowT > 0 ? (b.lastHitWith === HITS.indexOf('goo') ? 'Stuck in goo!' : 'Frozen!')
      : b.state === 'racing' && chasing ? `${this.names[chasing.owner]}’s missile is chasing you!`
      : b.state === 'falling' ? (by ? `Knocked off by ${by}!` : 'Overboard!')
      : b.state === 'popped' ? (by ? `Popped by ${by}!` : 'Popped!')
      : race.closing < Infinity && !race.over && b.state !== 'finished' ? `Finish within ${Math.ceil(race.closing)} s`
      : b.state === 'finished' && !race.over ? (this.role === 'solo' ? 'Press Enter to skip ahead' : 'Waiting for the others')
      : match.round === 1 && race.time > 0 && race.time < 7 ? 'Steer with A and D. Jump the striped edges with Space.'
      : '';
    $('alert').textContent = alert;
    $('alert').classList.toggle('danger', b.state === 'racing' && (b.reversedT > 0 || b.slowT > 0 || !!chasing));
  }

  /** A button that moves everyone on. Only the host can press it. */
  private nextButton(id: string, label: string) {
    const b = $(id) as HTMLButtonElement;
    b.disabled = this.role === 'guest';
    b.textContent = b.disabled ? 'Waiting for the host' : label;
  }

  results(times: readonly number[], match: Match, me: number) {
    const order = match.lastOrder;
    const scores = match.scores();
    $('results-title').textContent = order[0] === me ? 'You win the race!' : `${this.names[order[0]]} wins the race`;
    const lead = match.standings()[0];
    const champ = match.champion();
    $('results-sub').textContent = champ >= 0 ? `${lead === me ? 'You have' : `${this.names[lead]} has`} ${scores[lead]} points. That decides the match!`
      : `${lead === me ? 'You lead' : `${this.names[lead]} leads`} with ${scores[lead]} points. First to ${POINTS_TO_WIN} wins the match.`;
    html('results-list', order.map((i, k) => `<li class="${i === me ? 'me' : ''}"><strong>${ORD[k]}</strong>${ball(i, 'lg')}<span>${esc(this.names[i])}</span><small>${time(times[i])}</small><em>+${POINTS[k]}</em>${score(scores[i], i)}</li>`).join(''));
    this.nextButton('results-next', champ >= 0 ? 'See the champion' : 'Go to the draft');
  }

  draft(match: Match, me: number) {
    const d = match.draft!;
    const who = match.picker();
    const mine = who === me;
    const done = who < 0;
    const latest = d.picks.length - 1;
    $('draft-title').textContent = done ? 'All picked!' : mine ? 'Your pick!' : `${this.names[who]} is choosing`;
    $('draft-sub').textContent = done ? 'Upgrades last for the rest of the match.' : mine ? 'Click a capsule or press its number.' : 'Last place picks first.';
    $('draft').classList.toggle('mine', mine);
    html('draft-order', d.order.map((i, k) => {
      const got = d.picks[k];
      return `<li class="${k === d.picks.length ? 'now' : got ? 'done' : ''}${k === latest ? ' fresh' : ''}">
        <span class="held" ${got ? `title="${UPGRADES[got].name}"` : ''}>${got ? icon(got) : ''}</span>${racer(i, got ? 'happy' : 'calm')}<b>${esc(this.names[i])}</b><small>${got ? UPGRADES[got].name : ''}</small></li>`;
    }).join(''));
    const l = match.loadouts[me];
    html('cards', d.options.map((id, k) => {
      const u = UPGRADES[id];
      const t = d.picks.indexOf(id);
      const taken = t >= 0;
      const e = draftEffect(l, id);
      const note =
        e.kind === 'passive' ? (e.level > 1 ? `Stacks with your ${e.level - 1}` : '')
        : e.kind === 'new' ? `Goes on key ${e.slot + 1}`
        : e.kind === 'levelup' ? `Makes key ${e.slot + 1} level ${e.level}`
        : `Replaces ${UPGRADES[e.old].name} on key ${e.slot + 1}`;
      return `<button type="button" class="card ${u.type}${taken ? ' taken' : latest < 0 ? ' deal' : ''}${taken && t === latest ? ' fresh' : ''}" style="--tint:${tint(id)};--k:${k}" data-id="${id}" ${mine && !taken ? '' : 'disabled'}>
        <span class="capsule"><span class="dome">${taken ? '' : figure(id)}</span>${taken ? racer(d.order[t], 'happy') : ''}<span class="base"></span><kbd>${k + 1}</kbd></span>
        <span class="tag"><strong>${u.name}</strong><small>${u.type === 'active' ? `Ability, ${u.cooldown} s recharge` : 'Passive, always on'}</small>
        <span>${u.blurb}</span><em>${taken ? (d.order[t] === me ? 'Yours!' : `${esc(this.names[d.order[t]])} got it`) : note}</em></span></button>`;
    }).join(''));
    const tile = (id: UpgradeId, n: number, key = 0) =>
      `<li title="${UPGRADES[id].name}${n > 1 ? `, level ${n}` : ''}">${icon(id)}${key ? `<kbd>${key}</kbd>` : ''}${n > 1 ? `<b>×${n}</b>` : ''}</li>`;
    const have = [...l.actives.map((a, i) => tile(a.id, a.level, i + 1)), ...PASSIVE_IDS.filter((id) => l.passives[id]).map((id) => tile(id, l.passives[id]))];
    html('build', have.length ? `<b>Your upgrades</b><ul>${have.join('')}</ul>` : '');
    this.nextButton('draft-next', 'Next race');
    $('draft-next').hidden = !done;
    if (done) $('draft-next').focus();
    this.hand(d.picks[latest]);
  }

  private handed = '';
  /** Throws the latest pick from its capsule to the ball that took it. */
  private hand(id: UpgradeId | undefined) {
    const key = id ? `${id}${$('draft-order').dataset.h}` : '';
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
    e.hidden = seconds > 10;
  }

  champion(match: Match, champ: number, me: number) {
    this.nextButton('champ-next', this.role === 'solo' ? 'Play again' : 'Back to the lobby');
    $('champ-title').textContent = champ === me ? 'You are the champion!' : `${this.names[champ]} takes the match`;
    const scores = match.scores();
    const races = match.history.length;
    $('champ-sub').textContent = `${scores[champ]} points in ${races} races. Here is how every race paid out.`;
    const loot = (i: number) => {
      const l = match.loadouts[i];
      const ids = [...l.actives.map((a) => a.id), ...Object.entries(l.passives).filter(([, n]) => n).map(([id]) => id as UpgradeId)];
      return ids.map((id) => `<span title="${UPGRADES[id].name}">${icon(id)}</span>`).join('');
    };
    html('champ-table', `<thead><tr><th scope="col" colspan="2">Player</th>${match.history.map((_, r) => `<th scope="col"><abbr title="Race ${r + 1}">${r + 1}</abbr></th>`).join('')}<th scope="col">Total</th></tr></thead>
      <tbody>${match.standings().map((i, k) => `<tr class="${i === me ? 'me' : ''}"><td>${ORD[k]}</td><th scope="row"><div>${ball(i, 'lg')}<span>${esc(this.names[i])}<small class="loot">${loot(i)}</small></span></div></th>${match.history.map((o) => {
        const place = o.indexOf(i);
        return `<td class="${place ? '' : 'won'}" title="${ORD[place]}">${POINTS[place]}</td>`;
      }).join('')}<td class="total">${scores[i]}</td></tr>`).join('')}</tbody>`);
  }
}
