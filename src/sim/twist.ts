import { Rng } from './rng';
import { Stats } from './upgrades';

/** From the second race on, every race has a rule of its own. */
export const TWISTS = {
  none: { name: '', blurb: '' },
  turbo: { name: 'Turbo race', blurb: 'Everyone is 25% faster' },
  giant: { name: 'Giant balls', blurb: 'Big, heavy and hard to miss' },
  tiny: { name: 'Tiny balls', blurb: 'Small, nippy and easy to shove' },
  ice: { name: 'Slippery roads', blurb: 'Brake early, drift everywhere' },
  bouncy: { name: 'Bouncy balls', blurb: 'What goes down comes back up' },
  bumper: { name: 'Bumper balls', blurb: 'Every bump sends you flying' },
  moon: { name: 'Moon jumps', blurb: 'Jump more than twice as high' },
} as const;
export type Twist = keyof typeof TWISTS;

export function twistFor(seed: number, round: number): Twist {
  if (round < 2) return 'none';
  return new Rng(seed ^ 0x7e57).pick((Object.keys(TWISTS) as Twist[]).filter((t) => t !== 'none'));
}

export function twisted(s: Stats, t: Twist): Stats {
  const size = (k: number) => {
    const radius = Math.min(s.radius * k, 2.4);
    return { ...s, radius, mass: s.mass * k ** 2.5 };
  };
  switch (t) {
    case 'turbo': return { ...s, topSpeed: s.topSpeed * 1.25, accel: s.accel * 1.3, turn: s.turn * 1.1 };
    case 'giant': return size(1.6);
    case 'tiny': return { ...size(0.6), accel: s.accel * 1.25, turn: s.turn * 1.15 };
    case 'ice': return { ...s, grip: s.grip * 0.58 };
    case 'moon': return { ...s, jump: s.jump * 1.55 };
    default: return s;
  }
}
