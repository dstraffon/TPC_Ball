/** What comes out of the boxes in a battle. Each lasts a few shots and works for whoever drove into the box. */
export type WeaponId = 'rockets' | 'glove' | 'bomb' | 'mega';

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
];
