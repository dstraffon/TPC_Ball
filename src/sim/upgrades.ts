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
  boost: active('boost', 'Speed Boost', 7, 'Blast off, then three seconds of full send.'),
  superjump: active('superjump', 'Super Jump', 7, 'Leap about six times higher.'),
  missile: active('missile', 'Missile Launch', 8, 'Flattens the next ball ahead. If you lead, it turns back.'),
  pull: active('pull', 'Gravity Pull', 10, 'Hauls back every rival up ahead and slings you past.'),
  pulse: active('pulse', 'Pulse', 7, 'Blasts everyone around you sky high.'),
  reverse: active('reverse', 'Reverse Controls', 11, 'Flips the nearest rival’s steering for four and a half seconds.'),
  shield: active('shield', 'Bubble Shield', 12, 'Six seconds safe from everything, and rivals bounce off you.'),
  freeze: active('freeze', 'Freeze Ray', 10, 'Cuts the nearest rival to a third of their speed for three seconds.'),
  goo: active('goo', 'Goo Puddle', 6, 'Drops a huge puddle behind you. The next rival through it gets stuck.'),
  swap: active('swap', 'Swap Places', 14, 'Trade places with the next ball ahead, even a long way off.'),
  speed: passive('speed', 'Top Speed', '+15% top speed.'),
  size: passive('size', 'Ball Size', '+35% size, and more than twice the weight.'),
  jump: passive('jump', 'Jump Height', '+60% jump height.'),
  cooldown: passive('cooldown', 'Quick Recharge', 'Abilities come back 25% sooner.'),
  accel: passive('accel', 'Acceleration', '+60% acceleration.'),
  turn: passive('turn', 'Turning', '+30% turning and grip.'),
  health: passive('health', 'Ball Health', '+80 health.'),
  armor: passive('armor', 'Tough Shell', 'Take 35% less damage.'),
  spikes: passive('spikes', 'Spikes', 'Rivals take double damage when you bump them.'),
  regen: passive('regen', 'Self Repair', 'Win back 8 health every second.'),
  slipstream: passive('slipstream', 'Slipstream', '+25% top speed while close behind a rival.'),
  airjump: passive('airjump', 'Double Jump', 'One more jump in mid-air, higher than the first.'),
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
  const radius = Math.min(1.35 ** p.size, 2.4);
  return {
    topSpeed: 42 * (1 + 0.15 * p.speed),
    accel: 30 * (1 + 0.6 * p.accel),
    turn: 2.6 * (1 + 0.3 * p.turn),
    grip: 6 * (1 + 0.3 * p.turn),
    // Height goes with the square of launch speed.
    jump: 11.5 * Math.sqrt(1 + 0.6 * p.jump),
    radius,
    mass: radius ** 2.5,
    maxHealth: 100 + 80 * p.health,
    cooldown: 0.75 ** p.cooldown,
    armor: 0.65 ** p.armor,
    spikes: 1 + p.spikes,
    regen: 8 * p.regen,
    slipstream: 0.25 * p.slipstream,
    airJumps: p.airjump,
  };
}
/** Repeat picks of an ability recharge faster and hit harder. */
export const levelCooldown = (level: number) => 0.75 ** (level - 1);
export const levelPower = (level: number) => 1 + 0.4 * (level - 1);
