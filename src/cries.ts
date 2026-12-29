import cow from './assets/cow.mp3?inline';

/** Sound bites that everyone hears when a player with one of these names is Squee'd. Names in small letters. */
const CRIES: Record<string, string> = { cow };

/** The sound bite of a player, if they have one. Capital letters do not matter. */
export const cryOf = (name: string): string | undefined => {
  const key = name.trim().toLowerCase();
  return Object.hasOwn(CRIES, key) ? CRIES[key] : undefined;
};
