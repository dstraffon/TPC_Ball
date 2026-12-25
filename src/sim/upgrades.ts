export type ActiveId = 'boost' | 'superjump' | 'missile' | 'pull' | 'pulse' | 'reverse' | 'shield' | 'freeze' | 'goo' | 'swap';
export type PassiveId = 'speed' | 'size' | 'jump' | 'cooldown' | 'accel' | 'turn' | 'health' | 'armor' | 'spikes' | 'regen' | 'slipstream' | 'airjump';
export type UpgradeId = ActiveId | PassiveId;

export interface UpgradeDef {
  id: UpgradeId;
  type: 'active' | 'passive';
  name: string;
  blurb: string;
  /** Seconds, actives only. */
  cooldown: number;
}

const active = (id: ActiveId, name: string, cooldown: number, blurb: string): UpgradeDef => ({ id, type: 'active', name, blurb, cooldown });
const passive = (id: PassiveId, name: string, blurb: string): UpgradeDef => ({ id, type: 'passive', name, blurb, cooldown: 0 });

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  boost: active('boost', 'Speed Boost', 8, 'Two seconds of full send.'),
  superjump: active('superjump', 'Super Jump', 8, 'Leap about four times higher.'),
  missile: active('missile', 'Missile Launch', 10, 'Chases the next ball ahead. If you lead, it turns back.'),
  pull: active('pull', 'Gravity Pull', 12, 'Drags nearby rivals back and slings you past.'),
  pulse: active('pulse', 'Pulse', 9, 'Blasts away everyone around you.'),
  reverse: active('reverse', 'Reverse Controls', 14, 'Flips the nearest rival’s steering for three seconds.'),
  shield: active('shield', 'Bubble Shield', 12, 'Four seconds safe from every hit and ability.'),
  freeze: active('freeze', 'Freeze Ray', 12, 'Halves the nearest rival’s speed for two and a half seconds.'),
  goo: active('goo', 'Goo Puddle', 8, 'Drops a puddle behind you. The next rival through it gets stuck.'),
  swap: active('swap', 'Swap Places', 18, 'Trade places with the next ball ahead, if it is close enough.'),
  speed: passive('speed', 'Top Speed', '+8% top speed.'),
  size: passive('size', 'Ball Size', '+20% size, and a lot more weight.'),
  jump: passive('jump', 'Jump Height', '+25% jump height.'),
  cooldown: passive('cooldown', 'Quick Recharge', 'Abilities come back 15% sooner.'),
  accel: passive('accel', 'Acceleration', '+25% acceleration.'),
  turn: passive('turn', 'Turning', '+15% turning and grip.'),
  health: passive('health', 'Ball Health', '+35 health.'),
  armor: passive('armor', 'Tough Shell', 'Take 15% less damage.'),
  spikes: passive('spikes', 'Spikes', 'Rivals take 40% more damage when you bump them.'),
  regen: passive('regen', 'Self Repair', 'Win back 3 health every second.'),
  slipstream: passive('slipstream', 'Slipstream', '+12% top speed while close behind a rival.'),
  airjump: passive('airjump', 'Double Jump', 'One more jump in mid-air.'),
};
export const ACTIVE_IDS = ['boost', 'superjump', 'missile', 'pull', 'pulse', 'reverse', 'shield', 'freeze', 'goo', 'swap'] as const satisfies readonly ActiveId[];
export const PASSIVE_IDS = ['speed', 'size', 'jump', 'cooldown', 'accel', 'turn', 'health', 'armor', 'spikes', 'regen', 'slipstream', 'airjump'] as const satisfies readonly PassiveId[];
export const MAX_SLOTS = 5;

export interface ActiveSlot {
  id: ActiveId;
  level: number;
}
export interface Loadout {
  /** Position in this list is the number key that fires it. */
  actives: ActiveSlot[];
  passives: Record<PassiveId, number>;
}
export const emptyLoadout = (): Loadout => ({
  actives: [],
  passives: { speed: 0, size: 0, jump: 0, cooldown: 0, accel: 0, turn: 0, health: 0, armor: 0, spikes: 0, regen: 0, slipstream: 0, airjump: 0 },
});

export type DraftEffect =
  | { kind: 'passive'; level: number }
  | { kind: 'new'; slot: number }
  | { kind: 'levelup'; slot: number; level: number }
  | { kind: 'replace'; slot: number; old: ActiveId };

/** What drafting `id` would do to this loadout. */
export function draftEffect(l: Loadout, id: UpgradeId): DraftEffect {
  if (UPGRADES[id].type === 'passive') return { kind: 'passive', level: l.passives[id as PassiveId] + 1 };
  const have = l.actives.findIndex((a) => a.id === id);
  if (have >= 0) return { kind: 'levelup', slot: have, level: l.actives[have].level + 1 };
  if (l.actives.length < MAX_SLOTS) return { kind: 'new', slot: l.actives.length };
  // All five keys are taken: the lowest-level ability makes room.
  let slot = 0;
  l.actives.forEach((a, i) => {
    if (a.level < l.actives[slot].level) slot = i;
  });
  return { kind: 'replace', slot, old: l.actives[slot].id };
}

export function applyUpgrade(l: Loadout, id: UpgradeId): DraftEffect {
  const e = draftEffect(l, id);
  if (e.kind === 'passive') l.passives[id as PassiveId]++;
  else if (e.kind === 'levelup') l.actives[e.slot].level++;
  else l.actives[e.slot] = { id: id as ActiveId, level: 1 };
  return e;
}

export interface Stats {
  topSpeed: number;
  accel: number;
  turn: number;
  grip: number;
  jump: number;
  radius: number;
  mass: number;
  maxHealth: number;
  cooldown: number;
  /** Share of damage that gets through. */
  armor: number;
  /** Multiplies the damage rivals take from a bump. */
  spikes: number;
  /** Health per second. */
  regen: number;
  /** Extra top speed close behind a rival. */
  slipstream: number;
  airJumps: number;
}
export function statsFor(l: Loadout): Stats {
  const p = l.passives;
  const radius = Math.min(1 * 1.2 ** p.size, 2.2);
  return {
    topSpeed: 25 * (1 + 0.08 * p.speed),
    accel: 15 * (1 + 0.25 * p.accel),
    turn: 2.0 * (1 + 0.15 * p.turn),
    grip: 4.2 * (1 + 0.15 * p.turn),
    // Height goes with the square of launch speed.
    jump: 11.5 * Math.sqrt(1 + 0.25 * p.jump),
    radius,
    mass: radius ** 2.5,
    maxHealth: 100 + 35 * p.health,
    cooldown: 0.85 ** p.cooldown,
    armor: 0.85 ** p.armor,
    spikes: 1 + 0.4 * p.spikes,
    regen: 3 * p.regen,
    slipstream: 0.12 * p.slipstream,
    airJumps: p.airjump,
  };
}
/** Repeat picks of an ability recharge faster and hit harder. */
export const levelCooldown = (level: number) => 0.8 ** (level - 1);
export const levelPower = (level: number) => 1 + 0.25 * (level - 1);
