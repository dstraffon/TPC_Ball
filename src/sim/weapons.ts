/** What comes out of the yellow boxes. Each lasts a few shots and works for whoever drove into the box. */
export type WeaponId = 'rockets' | 'glove' | 'bomb' | 'mega' | 'turbo';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  ammo: number;
}
export const WEAPONS: readonly WeaponDef[] = [
  { id: 'rockets', name: 'Triple Rockets', ammo: 3 },
  { id: 'glove', name: 'Boxing Glove', ammo: 2 },
  { id: 'bomb', name: 'Cherry Bombs', ammo: 2 },
  { id: 'mega', name: 'Mega', ammo: 1 },
  { id: 'turbo', name: 'Turbo', ammo: 1 },
];
export const weaponIndex = (id: WeaponId) => WEAPONS.findIndex((w) => w.id === id);

/** What a battle box can hold. Nobody needs a turbo that close to the edge. */
export const IN_BATTLE_BOX: readonly WeaponId[] = ['rockets', 'glove', 'bomb', 'mega'];
/** What a box in a race can hold, by place. The further back, the more it helps you catch up. */
export const IN_RACE_BOX: readonly (readonly WeaponId[])[] = [
  ['bomb', 'bomb', 'rockets', 'glove'],
  ['rockets', 'glove', 'bomb', 'turbo'],
  ['rockets', 'glove', 'turbo', 'mega'],
  ['rockets', 'turbo', 'turbo', 'mega'],
];

export const GLOVE_REACH = 11;
export const GLOVE_WIDTH = 2.4;
export const BLAST = 8.5;
export const BOMB_RADIUS = 0.75;
export const MEGA_TIME = 6;
export const MEGA_SIZE = 1.9;
/** How close a ball has to get to a box to open it, on top of its own radius. */
export const BOX_REACH = 1.2;
