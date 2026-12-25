export interface Racer {
  name: string;
  color: string;
  accent: string;
  pattern: 'star' | 'stripes' | 'dots' | 'zigzag';
  /** Which little car they drive when cars are on. */
  car: 'racer' | 'van' | 'bubble' | 'truck';
  hat: 'party' | 'top' | 'propeller' | 'crown';
}
/** Looks by seat. A human in a seat brings their own name; the names here are for bots. */
export const RACERS: Racer[] = [
  { name: 'You', color: '#ff3b2f', accent: '#ffffff', pattern: 'star', car: 'racer', hat: 'party' },
  { name: 'Biscuit', color: '#ffb300', accent: '#7a2e00', pattern: 'stripes', car: 'van', hat: 'top' },
  { name: 'Gumdrop', color: '#7b2ff2', accent: '#ffc6f4', pattern: 'dots', car: 'bubble', hat: 'propeller' },
  { name: 'Wobbles', color: '#00b89c', accent: '#063f52', pattern: 'zigzag', car: 'truck', hat: 'crown' },
];
