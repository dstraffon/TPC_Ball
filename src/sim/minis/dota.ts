import { Rng } from '../rng';

/**
 * The questions of Ancient Trivia. Checked on 2027-01-01 against the game's own
 * files for patch 7.42 and published tournament results. What patches keep
 * changing, such as prices, numbers and attributes, is left out on purpose.
 */
export interface Question {
  ask: string;
  /** In the order they are shown: up, right, down, left. */
  answers: string[];
  /** Which of those is right. */
  right: number;
}

/** What to ask, the right answer, then three wrong ones. */
type Entry = [ask: string, right: string, ...wrong: [string, string, string]];

/** Abilities only one hero has. The first two lists are the ones most people know. */
export const FAMOUS: Record<string, string> = {
  'Meat Hook': 'Pudge',
  'Black Hole': 'Enigma',
  Chronosphere: 'Faceless Void',
  Ravage: 'Tidehunter',
  'Echo Slam': 'Earthshaker',
  Omnislash: 'Juggernaut',
  'Mana Void': 'Anti-Mage',
  'Culling Blade': 'Axe',
  'Laguna Blade': 'Lina',
  'Finger of Death': 'Lion',
  'Sacred Arrow': 'Mirana',
  'Sun Strike': 'Invoker',
  'Spell Steal': 'Rubick',
  Assassinate: 'Sniper',
  'Walrus PUNCH!': 'Tusk',
  Reincarnation: 'Wraith King',
  'Requiem of Souls': 'Shadow Fiend',
  'Proximity Mines': 'Techies',
};
export const KNOWN: Record<string, string> = {
  'Reverse Polarity': 'Magnus',
  'Freezing Field': 'Crystal Maiden',
  'Dream Coil': 'Puck',
  'Ball Lightning': 'Storm Spirit',
  'Coup de Grace': 'Phantom Assassin',
  Duel: 'Legion Commander',
  'Spin Web': 'Broodmother',
  'Divided We Stand': 'Meepo',
  Hookshot: 'Clockwerk',
  'Chain Frost': 'Lich',
  'Charge of Darkness': 'Spirit Breaker',
  'Chemical Rage': 'Alchemist',
  'Shallow Grave': 'Dazzle',
  "Thundergod's Wrath": 'Zeus',
  Ghostship: 'Kunkka',
  'Flaming Lasso': 'Batrider',
  'Shadow Dance': 'Slark',
  'Stone Gaze': 'Medusa',
  Rearm: 'Tinker',
  Multicast: 'Ogre Magi',
};
export const OBSCURE: Record<string, string> = {
  Sunder: 'Terrorblade',
  'False Promise': 'Oracle',
  Relocate: 'Io',
  Supernova: 'Phoenix',
  'Mortimer Kisses': 'Snapfire',
  'Song of the Siren': 'Naga Siren',
  Epicenter: 'Sand King',
  'Nether Swap': 'Vengeful Spirit',
  'Sonic Wave': 'Queen of Pain',
  'Primal Split': 'Brewmaster',
  "Winter's Curse": 'Winter Wyvern',
  'Borrowed Time': 'Abaddon',
  'Time Lapse': 'Weaver',
  Macropyre: 'Jakiro',
  'Whirling Death': 'Timbersaw',
  'Tempest Double': 'Arc Warden',
  'Static Storm': 'Disruptor',
  'Acorn Shot': 'Hoodwink',
  'Wall of Replica': 'Dark Seer',
  Tombstone: 'Undying',
};
/** The names heroes go by in their own stories. */
export const REAL_NAMES: Record<string, string> = {
  Rylai: 'Crystal Maiden',
  Yurnero: 'Juggernaut',
  'Mogul Khan': 'Axe',
  Strygwyr: 'Bloodseeker',
  Rigwarl: 'Bristleback',
  Mangix: 'Brewmaster',
  Slithice: 'Naga Siren',
  Ymir: 'Tusk',
  Razzil: 'Alchemist',
  Ostarion: 'Wraith King',
  Nevermore: 'Shadow Fiend',
  Leviathan: 'Tidehunter',
};
/** Who won The International. There was none in 2020. */
export const CHAMPIONS: Record<number, string> = {
  2011: 'Natus Vincere', 2012: 'Invictus Gaming', 2013: 'Alliance', 2014: 'Newbee', 2015: 'Evil Geniuses', 2016: 'Wings Gaming', 2017: 'Team Liquid', 2018: 'OG',
  2019: 'OG', 2021: 'Team Spirit', 2022: 'Tundra Esports', 2023: 'Team Spirit', 2024: 'Team Liquid', 2025: 'Team Falcons', 2026: 'Team Spirit',
};

export const EASY: Entry[] = [
  ['What do you have to destroy to win?', 'The enemy Ancient', 'Every tower', 'The Roshan pit', 'The enemy fountain'],
  ['What are the two sides called?', 'Radiant and Dire', 'Light and Shadow', 'Order and Chaos', 'Alliance and Horde'],
  ['How many players are on a team?', 'Five', 'Four', 'Six', 'Three'],
  ['How many lanes does the map have?', 'Three', 'Two', 'Four', 'Five'],
  ['Who makes Dota 2?', 'Valve', 'Blizzard', 'Riot Games', 'Epic Games'],
  ['The first DotA was a custom map for which game?', 'Warcraft III', 'StarCraft', 'Age of Empires II', 'Half-Life'],
  ['What does Roshan drop that brings you back to life?', 'Aegis of the Immortal', 'Divine Rapier', 'Linken\'s Sphere', 'Aeon Disk'],
  ['What is it called when you kill your own creep?', 'A deny', 'A gank', 'A pull', 'A stack'],
  ['What does a Tango eat?', 'A tree', 'A creep', 'A ward', 'A rune'],
  ['Which item teleports you to a spot nearby in an instant?', 'Blink Dagger', 'Force Staff', 'Boots of Speed', 'Shadow Blade'],
  ['What is the yearly world championship called?', 'The International', 'The Invitational', 'The Ancient Cup', 'Worlds'],
  ['Which of these is a Dota 2 hero?', 'Pudge', 'Teemo', 'Garen', 'Reinhardt'],
  ['Which item drops when you die with it, for anyone to take?', 'Divine Rapier', 'Butterfly', 'Daedalus', 'Radiance'],
];
export const MEDIUM: Entry[] = [
  ['Which items build Black King Bar?', 'Mithril Hammer, Ogre Axe', 'Claymore, Broadsword', 'Mystic Staff, Ogre Axe', 'Reaver, Mithril Hammer'],
  ['Which item turns an enemy into a harmless critter?', 'Scythe of Vyse', 'Orchid Malevolence', 'Rod of Atos', 'Ethereal Blade'],
  ['Which item resets all your cooldowns?', 'Refresher Orb', 'Octarine Core', 'Bloodstone', 'Lotus Orb'],
  ['Which item sweeps its target up into a cyclone?', "Eul's Scepter of Divinity", "Shiva's Guard", 'Rod of Atos', 'Force Staff'],
  ['Which item makes your whole group invisible?', 'Smoke of Deceit', 'Dust of Appearance', 'Shadow Amulet', 'Glimmer Cape'],
  ['Which item blocks a targeted spell every few seconds?', "Linken's Sphere", 'Pipe of Insight', 'Aeon Disk', 'Ghost Scepter'],
  ['What does Hand of Midas turn a creep into?', 'Gold', 'A pig', 'A ward', 'Mana'],
  ['Which item can store a rune for later?', 'Bottle', 'Magic Wand', 'Urn of Shadows', 'Soul Ring'],
  ['What can you plant with an Iron Branch?', 'A tree', 'A ward', 'A mine', 'A flower'],
  ['Which item scorches everyone who stands near you?', 'Radiance', 'Desolator', 'Skull Basher', 'Maelstrom'],
  ["Whose sister is Lina?", 'Crystal Maiden', 'Queen of Pain', 'Windranger', 'Mirana'],
  ['How long can you hold the Aegis before it runs out?', '5 minutes', '3 minutes', '8 minutes', '10 minutes'],
  ['Which hero can steal the last spell an enemy cast?', 'Rubick', 'Invoker', 'Silencer', 'Nyx Assassin'],
  ['Which hero hurts himself with Rot?', 'Pudge', 'Undying', 'Necrophos', 'Venomancer'],
  ["Who is the hero of the Netflix series Dota: Dragon's Blood?", 'Davion', 'Kaden', 'Geralt', 'Jace'],
  ['What is the trophy of The International called?', 'Aegis of Champions', 'Cup of the Ancients', 'Roshan\'s Crown', 'Shield of Dire'],
  ['Under what name is the lead designer of Dota 2 known?', 'IceFrog', 'FireToad', 'Guinsoo', 'SnowOwl'],
  ['Which hero has a bear that carries its own items?', 'Lone Druid', 'Beastmaster', 'Ursa', 'Lycan'],
];
export const HARD: Entry[] = [
  ['Which team was the first to win three Internationals?', 'Team Spirit', 'OG', 'Team Liquid', 'Natus Vincere'],
  ['In which year was there no International?', '2020', '2014', '2017', '2022'],
  ['Which city hosted the first International, in 2011?', 'Cologne', 'Seattle', 'Stockholm', 'Shanghai'],
  ['Which city hosted The International 2018?', 'Vancouver', 'Seattle', 'Shanghai', 'Toronto'],
  ['Which city hosted The International 2021?', 'Bucharest', 'Stockholm', 'Singapore', 'Berlin'],
  ['Which city hosted The International 2022?', 'Singapore', 'Kuala Lumpur', 'Manila', 'Bangkok'],
  ['Which city hosted The International 2025?', 'Hamburg', 'Copenhagen', 'Cologne', 'Paris'],
  ['Who did OG beat in the final of The International 2018?', 'PSG.LGD', 'Team Liquid', 'Evil Geniuses', 'Virtus.pro'],
  ['In which year did Dota 2 officially come out?', '2013', '2010', '2011', '2015'],
  ['What is the Dota card game called?', 'Artifact', 'Underlords', 'Relic', 'Outpost'],
  ['Which documentary followed three Dota 2 pros?', 'Free to Play', 'Good Game', 'True Sight', 'Game Over'],
  ['Squee, Spleen and Spoon are better known as?', 'Techies', 'Meepo', 'Snapfire', 'Tinker'],
  ['Which items build Divine Rapier?', 'Sacred Relic, Demon Edge', 'Sacred Relic, Claymore', 'Demon Edge, Eaglesong', 'Reaver, Demon Edge'],
  ['Which item cannot be finished without a Skull Basher?', 'Abyssal Blade', 'Battle Fury', 'Monkey King Bar', 'Satanic'],
  ['Which item heals allies around you with one press?', 'Mekansm', 'Pipe of Insight', 'Solar Crest', 'Blade Mail'],
  ['Which of these heroes came out last?', 'Kez', 'Muerta', 'Marci', 'Primal Beast'],
  ['Which of these heroes came out first?', 'Dawnbreaker', 'Ringmaster', 'Muerta', 'Kez'],
  ['Which prison did Slark escape from?', 'Dark Reef', 'Icewrack', 'Nightsilver', 'Foulfell'],
];

/** Three different wrong picks from a list. */
const others = (rng: Rng, from: string[], right: string) => rng.shuffle([...new Set(from)].filter((x) => x !== right)).slice(0, 3) as [string, string, string];
const whose = (rng: Rng, list: Record<string, string>): Entry[] =>
  Object.entries(list).map(([ability, hero]) => [`Which hero has ${ability}?`, hero, ...others(rng, Object.values({ ...FAMOUS, ...KNOWN, ...OBSCURE }), hero)]);
const which = (rng: Rng, list: Record<string, string>): Entry[] =>
  Object.entries(list).map(([ability, hero]) => [`Which of these belongs to ${hero}?`, ability, ...others(rng, Object.keys({ ...FAMOUS, ...KNOWN, ...OBSCURE }), ability)]);

/** Everything that could be asked, from easy to hard. */
export const bank = (rng: Rng): Entry[][] => [
  [...EASY, ...whose(rng, FAMOUS)],
  [...MEDIUM, ...whose(rng, KNOWN), ...which(rng, FAMOUS).slice(0, 8)],
  [
    ...HARD, ...whose(rng, OBSCURE),
    ...Object.entries(REAL_NAMES).map(([name, hero]): Entry => [`Which hero is also known as ${name}?`, hero, ...others(rng, Object.values(REAL_NAMES), hero)]),
    ...Object.entries(CHAMPIONS).map(([year, team]): Entry => [`Who won The International ${year}?`, team, ...others(rng, Object.values(CHAMPIONS), team)]),
  ],
];

/** A quiz of `n` questions that get harder, where none gives away another. */
export function quiz(seed: number, n: number): Question[] {
  const rng = new Rng(seed ^ 0xd07a);
  const levels = bank(rng).map((l) => rng.shuffle(l));
  const told: string[] = [];
  return Array.from({ length: n }, (_, i) => {
    const fresh = ([ask, right]: Entry) => !told.some((t) => t === right || ask.includes(t) || t.includes(right));
    const [ask, right, ...wrong] = levels[Math.floor((i * levels.length) / n)].find(fresh)!;
    told.push(ask, right);
    const answers = rng.shuffle([right, ...wrong]);
    return { ask, answers, right: answers.indexOf(right) };
  });
}
