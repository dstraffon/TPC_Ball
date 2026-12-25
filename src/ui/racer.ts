import { RACERS } from '../racers';
import { portrait } from '../render/portrait';

/** A picture of whoever is in a seat, in what they are wearing now. */
export const racer = (i: number) => `<img class="racer" src="${portrait(RACERS[i])}" alt="">`;
