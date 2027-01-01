import { Race } from '../sim/race';
import { Track } from '../sim/track';
import { Vec3 } from '../sim/vec';
import { attr, css } from './dom';

/** Room for the road, and what is left free around it for the dots. */
const W = 160;
const H = 300;
const EDGE = 12;
/** One point every few samples is plenty at this size. */
const EVERY = 5;

/** Steps of half a point are too small to see, and the dots then only move when it shows. */
const half = (n: number) => Math.round(n * 2) / 2;

type Spot = [x: number, y: number];
export interface Plan {
  /** Where a point of the course is on the map. */
  at: (p: Vec3) => Spot;
  road: Spot[];
  /** The other ways of every fork. */
  ways: Spot[][];
}

/** The course seen from above, turned so that it fills the map, with the start in the lower half. */
export function planOf(track: Track): Plan {
  const points = (i0: number, i1: number) => {
    const out: Vec3[] = [];
    for (let i = i0; i < i1 - 1; i += EVERY) out.push(track.samples[i].p);
    out.push(track.samples[i1 - 1].p);
    return out;
  };
  const road = points(track.startIdx, track.finishIdx + 1);
  // Shortcuts are left out: finding them is the fun of it.
  const ways = track.forks.flatMap((f) => f.ways.map((w) => points(track.strips[w].i0, track.strips[w].i1)));
  const all = [road, ...ways].flat();

  const fit = (turn: number): { scale: number; at: Plan['at'] } => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const xs = all.map((p) => p.x * c - p.z * s);
    const ys = all.map((p) => p.x * s + p.z * c);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = Math.min((W - 2 * EDGE) / (x1 - x0), (H - 2 * EDGE) / (y1 - y0));
    return { scale, at: (p) => [W / 2 + (p.x * c - p.z * s - (x0 + x1) / 2) * scale, H / 2 + (p.x * s + p.z * c - (y0 + y1) / 2) * scale] };
  };
  let turn = 0;
  let best = 0;
  for (let a = 0; a < Math.PI; a += Math.PI / 36) {
    const { scale } = fit(a);
    if (scale > best) [turn, best] = [a, scale];
  }
  if (fit(turn).at(road[0])[1] < H / 2) turn += Math.PI;
  const { at } = fit(turn);
  return { at, road: road.map(at), ways: ways.map((w) => w.map(at)) };
}

const path = (spots: Spot[]) => `M${spots.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;

/** A see-through map of the course at the side of the screen, with everyone on it. */
export class CourseMap {
  private track: Track | null = null;
  private plan!: Plan;

  private done: SVGPathElement | null = null;
  private dots: Element[] = [];

  constructor(private box: HTMLElement) {}

  draw(race: Race, me: number) {
    if (race.track !== this.track) this.lay(race, me);
    css(this.done!, 'stroke-dasharray', `${(race.progress(me) * 100).toFixed(1)} 200`);
    for (const b of race.balls) {
      if (!this.dots[b.id]) continue;
      const [x, y] = this.plan.at(b.p);
      attr(this.dots[b.id], 'transform', `translate(${half(x)} ${half(y)})`);
    }
  }

  private lay(race: Race, me: number) {
    this.track = race.track;
    this.plan = planOf(race.track);
    const { road, ways } = this.plan;
    const d = path(road);
    const [x, y] = road.at(-1)!;
    const lines = [...ways.map(path), d];
    // We go on top of everyone else.
    const dots = race.balls.map((b) => b.id).filter((i) => !race.sudden || race.sudden.includes(i)).sort((a, b) => Number(a === me) - Number(b === me));
    this.box.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
      ${lines.map((l) => `<path class="edge" d="${l}"/>`).join('')}${lines.map((l) => `<path d="${l}"/>`).join('')}
      <path class="done" pathLength="100" d="${d}"/>
      <g class="flag" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="-6" y="-6" width="12" height="12"/><path d="M-6-6h6v12h6v-6h-12z"/></g>
      ${dots.map((i) => `<circle id="map-${i}" r="${i === me ? 7.5 : 5}" class="${i === me ? 'me' : ''}" style="fill:var(--p${i})"/>`).join('')}</svg>`;
    this.done = this.box.querySelector<SVGPathElement>('.done');
    this.dots = race.balls.map((b) => this.box.querySelector(`#map-${b.id}`)!);
  }
}
