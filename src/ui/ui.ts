import { RACERS } from '../racers';
import { Difficulty } from '../sim/bot';
import { Match, WINS_NEEDED } from '../sim/match';
import { Race } from '../sim/race';
import { UPGRADES, UpgradeId, draftEffect, statsFor } from '../sim/upgrades';
import { icon } from './icons';

const ORD = ['1st', '2nd', '3rd', '4th'];
const $ = (id: string) => document.getElementById(id)!;
/** Safe because every string below comes from this repo, never from a player. */
const html = (id: string, s: string) => {
  const e = $(id);
  if (e.dataset.h !== s) {
    e.dataset.h = s;
    e.innerHTML = s;
  }
};
const ball = (i: number, cls = '') => `<i class="ball p${i} ${cls}"></i>`;
const pips = (n: number, i: number) =>
  `<span class="pips" aria-label="${n} of ${WINS_NEEDED} wins">${Array.from({ length: WINS_NEEDED }, (_, k) => `<i class="${k < n ? `won p${i}` : ''}"></i>`).join('')}</span>`;
const time = (t: number) => (t < Infinity ? `${t.toFixed(1)} s` : 'Did not finish');

export type Screen = 'title' | 'hud' | 'results' | 'draft' | 'champion';

export class UI {
  onPlay: (d: Difficulty) => void = () => {};
  onNext: () => void = () => {};
  onPick: (id: UpgradeId) => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onMute: () => void = () => {};
  private bigT = 0;
  private slotCount = -1;

  constructor() {
    for (const f of [$('play-form') as HTMLFormElement])
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        this.onPlay(new FormData(f).get('difficulty') as Difficulty);
      });
    $('results-next').addEventListener('click', () => this.onNext());
    $('draft-next').addEventListener('click', () => this.onNext());
    $('champ-next').addEventListener('click', () => this.onNext());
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
    const focus = { title: 'play', results: 'results-next', champion: 'champ-next', draft: '', hud: '' }[s];
    if (focus) $(focus).focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  }
  paused(on: boolean) {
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

  feed(parts: string) {
    const li = document.createElement('li');
    li.innerHTML = parts;
    const f = $('feed');
    f.append(li);
    while (f.children.length > 4) f.firstChild!.remove();
    setTimeout(() => li.remove(), 4000);
  }
  name = (i: number) => `${ball(i)}<b>${RACERS[i].name}</b>`;

  hud(race: Race, match: Match, me: number, dt: number) {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big('');
    const b = race.balls[me];
    const order = race.order();
    const place = order.indexOf(me);
    html('place', ORD[place]);
    html('round', `Race ${match.round}`);
    html('board', order.map((i) => `<li class="${i === me ? 'me' : ''}">${ball(i)}<span>${RACERS[i].name}</span>${pips(match.wins[i], i)}</li>`).join(''));
    for (const o of race.balls) {
      const dot = $('course').children[o.id + 1] as HTMLElement;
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
      : b.state === 'finished' && !race.over ? 'Press Enter to skip ahead'
      : match.round === 1 && race.time > 0 && race.time < 7 ? 'Steer with A and D. Jump the striped edges with Space.'
      : '';
    $('alert').textContent = alert;
    $('alert').classList.toggle('danger', b.reversedT > 0 && b.state === 'racing');
  }

  results(race: Race, match: Match, champion: number) {
    const order = match.lastOrder;
    $('results-title').textContent = order[0] === 0 ? 'You win the race!' : `${RACERS[order[0]].name} wins the race`;
    html('results-list', order.map((i, k) => `<li class="${i === 0 ? 'me' : ''}"><strong>${ORD[k]}</strong>${ball(i, 'lg')}<span>${RACERS[i].name}</span><small>${time(race.balls[i].finishTime)}</small>${pips(match.wins[i], i)}</li>`).join(''));
    $('results-next').textContent = champion >= 0 ? 'See the champion' : 'Go to the draft';
  }

  draft(match: Match, me: number) {
    const d = match.draft!;
    const who = match.picker();
    const mine = who === me;
    const done = who < 0;
    $('draft-title').textContent = done ? 'Draft complete' : mine ? 'Your pick' : `${RACERS[who].name} is choosing`;
    $('draft-sub').textContent = done
      ? 'Upgrades last for the rest of the match.'
      : mine ? 'Click a card or press 1 to 5. Once it is taken, nobody else can have it.'
      : 'Last place picks first. Taken upgrades are gone for this round.';
    html('draft-order', d.order.map((i, k) => `<li class="${k === d.picks.length ? 'now' : ''} ${k < d.picks.length ? 'done' : ''}">${ball(i, 'lg')}<span>${RACERS[i].name}</span><small>${d.picks[k] ? UPGRADES[d.picks[k]].name : k === d.picks.length ? 'Picking' : 'Waiting'}</small></li>`).join(''));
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
        <footer>${t >= 0 ? `${ball(d.order[t])}${d.order[t] === me ? 'Yours' : `Taken by ${RACERS[d.order[t]].name}`}` : note}</footer></button>`;
    }).join(''));
    const s = statsFor(l);
    html('build', `<b>Your ball</b> ${l.actives.map((a, i) => `<span><kbd>${i + 1}</kbd>${icon(a.id)}${UPGRADES[a.id].name}${a.level > 1 ? ` ${a.level}` : ''}</span>`).join('')}
      ${Object.entries(l.passives).filter(([, n]) => n).map(([id, n]) => `<span>${icon(id as UpgradeId)}${UPGRADES[id as UpgradeId].name} ${n}</span>`).join('')}<span>${s.maxHealth} health</span>`);
    ($('draft-next') as HTMLButtonElement).hidden = !done;
    if (done) $('draft-next').focus();
  }

  champion(match: Match, champ: number) {
    $('champ-title').textContent = champ === 0 ? 'You are the champion!' : `${RACERS[champ].name} takes the match`;
    $('champ-sub').textContent = `${WINS_NEEDED} wins in ${match.round} races`;
    const order = match.wins.map((_, i) => i).sort((a, b) => match.wins[b] - match.wins[a]);
    html('champ-list', order.map((i) => `<li class="${i === 0 ? 'me' : ''}">${ball(i, 'lg')}<span>${RACERS[i].name}</span>${pips(match.wins[i], i)}<small class="loot">${[...match.loadouts[i].actives.map((a) => a.id), ...Object.entries(match.loadouts[i].passives).filter(([, n]) => n).map(([id]) => id as UpgradeId)].map((id) => `<span title="${UPGRADES[id].name}">${icon(id)}</span>`).join('')}</small></li>`).join(''));
  }
}
