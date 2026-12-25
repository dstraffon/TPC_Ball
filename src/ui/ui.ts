import { RACERS } from '../racers';
import { Seat, cleanName } from '../net/protocol';
import { CODE_LENGTH, cleanCode } from '../net/room';
import { Difficulty } from '../sim/bot';
import { Match, POINTS, POINTS_TO_WIN } from '../sim/match';
import { Race } from '../sim/race';
import { UPGRADES, UpgradeId, draftEffect, statsFor } from '../sim/upgrades';
import { icon } from './icons';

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

  /** Names the environment while the countdown runs. */
  where(text: string) {
    const e = $('where').cloneNode() as HTMLElement;
    e.textContent = text;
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
  name = (i: number) => `${ball(i)}<b>${esc(this.names[i] ?? '')}</b>`;

  hud(race: Race, match: Match, me: number, dt: number) {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big('');
    const b = race.balls[me];
    const order = race.order();
    const place = order.indexOf(me);
    html('place', ORD[place]);
    html('round', `Race ${match.round}`);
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
        .map((a, i) => `<li><kbd>${i + 1}</kbd>${icon(a.id)}<span>${UPGRADES[a.id].name}${a.level > 1 ? ` ${a.level}` : ''}</span><em></em><u></u></li>`)
        .join('');
    }
    acts.forEach((_, i) => {
      const li = $('slots').children[i] as HTMLElement;
      const left = b.cooldowns[i];
      li.classList.toggle('ready', left <= 0);
      li.style.setProperty('--left', String(left / race.cooldownOf(b, i)));
      li.querySelector('u')!.textContent = left > 0 ? String(Math.ceil(left)) : '';
    });

    const alert =
      b.state === 'racing' && b.reversedT > 0 ? 'Controls reversed!'
      : b.state === 'falling' ? 'Overboard!'
      : b.state === 'popped' ? 'Popped!'
      : race.closing < Infinity && !race.over && b.state !== 'finished' ? `Finish within ${Math.ceil(race.closing)} s`
      : b.state === 'finished' && !race.over ? (this.role === 'solo' ? 'Press Enter to skip ahead' : 'Waiting for the others')
      : match.round === 1 && race.time > 0 && race.time < 7 ? 'Steer with A and D. Jump the striped edges with Space.'
      : '';
    $('alert').textContent = alert;
    $('alert').classList.toggle('danger', b.reversedT > 0 && b.state === 'racing');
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
    $('draft-title').textContent = done ? 'Draft complete' : mine ? 'Your pick' : `${this.names[who]} is choosing`;
    $('draft-sub').textContent = done
      ? 'Upgrades last for the rest of the match.'
      : mine ? 'Click a card or press 1 to 5. Once it is taken, nobody else can have it.'
      : 'Last place picks first. Taken upgrades are gone for this round.';
    html('draft-order', d.order.map((i, k) => `<li class="${k === d.picks.length ? 'now' : ''} ${k < d.picks.length ? 'done' : ''}">${ball(i, 'lg')}<span>${esc(this.names[i])}</span><small>${d.picks[k] ? UPGRADES[d.picks[k]].name : k === d.picks.length ? 'Picking' : 'Waiting'}</small></li>`).join(''));
    const l = match.loadouts[me];
    html('cards', d.options.map((id, k) => {
      const u = UPGRADES[id];
      const t = d.picks.indexOf(id);
      const e = draftEffect(l, id);
      const note =
        e.kind === 'passive' ? `Always on. Your level: ${e.level - 1}`
        : e.kind === 'new' ? `Goes on key ${e.slot + 1}`
        : e.kind === 'levelup' ? `Upgrades key ${e.slot + 1} to level ${e.level}`
        : `Replaces ${UPGRADES[e.old].name} on key ${e.slot + 1}`;
      return `<button type="button" class="card ${u.type}${t >= 0 ? ' taken' : ''}" data-id="${id}" ${mine && t < 0 ? '' : 'disabled'}>
        <kbd>${k + 1}</kbd><span class="art">${icon(id)}</span><small>${u.type === 'active' ? `Ability, ${u.cooldown} s recharge` : 'Passive'}</small>
        <strong>${u.name}</strong><p>${u.blurb}</p>
        <footer>${t >= 0 ? `${ball(d.order[t])}${d.order[t] === me ? 'Yours' : `Taken by ${esc(this.names[d.order[t]])}`}` : note}</footer></button>`;
    }).join(''));
    const s = statsFor(l);
    html('build', `<b>Your ball</b> ${l.actives.map((a, i) => `<span><kbd>${i + 1}</kbd>${icon(a.id)}${UPGRADES[a.id].name}${a.level > 1 ? ` ${a.level}` : ''}</span>`).join('')}
      ${Object.entries(l.passives).filter(([, n]) => n).map(([id, n]) => `<span>${icon(id as UpgradeId)}${UPGRADES[id as UpgradeId].name} ${n}</span>`).join('')}<span>${s.maxHealth} health</span>`);
    this.nextButton('draft-next', 'Next race');
    $('draft-next').hidden = !done;
    if (done) $('draft-next').focus();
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
