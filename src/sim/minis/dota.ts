import { Rng } from '../rng';

/**
 * The questions of Ancient Trivia, for people who know Dota 2 well. Checked on
 * 2027-01-01 against the game's own files for patch 7.42 and published tournament
 * results. Prices and numbers are left out, since every patch changes them. A big
 * patch can still move an ability or change what an item is built from.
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
type Facts = Record<string, string>;

/** Abilities that do not make the highlight reels. */
export const ABILITIES: Facts = {
  'Static Link': 'Razor', 'Kinetic Field': 'Disruptor', 'Bramble Maze': 'Dark Willow', 'Spiked Carapace': 'Nyx Assassin', 'Ink Swell': 'Grimstroke',
  'Nether Ward': 'Pugna', 'Adaptive Strike': 'Morphling', 'Geminate Attack': 'Weaver', "Nature's Grasp": 'Treant Protector', 'Pit of Malice': 'Underlord',
  'Timber Chain': 'Timbersaw', 'Aphotic Shield': 'Abaddon', Bulwark: 'Mars', "Fate's Edict": 'Oracle', 'Soul Assumption': 'Visage',
  'Ion Shell': 'Dark Seer', 'Reality Rift': 'Chaos Knight', Swashbuckle: 'Pangolier', Dissimilate: 'Void Spirit', Scatterblast: 'Snapfire',
  'Waning Rift': 'Puck', Malefice: 'Enigma', Starbreaker: 'Dawnbreaker', 'Cinder Brew': 'Brewmaster', Bushwhack: 'Hoodwink',
  'Spark Wraith': 'Arc Warden', 'Geomagnetic Grip': 'Earth Spirit', 'Diabolic Edict': 'Leshrac', 'Spirit Siphon': 'Death Prophet', 'Splinter Blast': 'Winter Wyvern',
};
/** What a hero has from the first minute. */
export const INNATES: Facts = {
  Persecutor: 'Anti-Mage', 'Ichor of Nyctasha': 'Bane', Slugger: 'Earthshaker', Insurmountable: 'Tiny', Tailwind: 'Windranger', Eelskin: 'Naga Siren',
  Sadist: 'Necrophos', 'Quick Wit': 'Dark Seer', 'Rabble-Rouser': 'Enchantress', 'Gris-Gris': 'Witch Doctor', 'To Hell and Back': 'Lion', Curiosity: 'Rubick',
  Equilibrium: 'Io', 'Solid Core': 'Magnus', 'Exposure Therapy': 'Timbersaw', Momentum: 'Elder Titan', Prognosticate: 'Oracle', 'Bright Speed': 'Keeper of the Light',
  Dauntless: 'Mars', Boomstick: 'Snapfire', 'Special Delivery': 'Marci', 'Ceaseless Dirge': 'Undying', Menace: 'Shadow Demon', Defilement: 'Leshrac',
  'Fowl Play': 'Shadow Shaman', Zealot: 'Chen', 'Dumb Luck': 'Ogre Magi', Witchcraft: 'Death Prophet',
};
/** Whole new abilities from Aghanim's Scepter, and from the Shard. */
export const SCEPTERS: Facts = {
  'Tree Volley': 'Tiny', Nimbus: 'Zeus', 'Flame Cloak': 'Lina', 'Fan of Knives': 'Phantom Assassin', Nosedive: 'Viper',
  Overclocking: 'Clockwerk', Nihilism: 'Leshrac', 'Normal Punch': 'Dark Seer', 'Side Gunner': 'Gyrocopter', 'Will-O-Wisp': 'Keeper of the Light',
  'Horn Toss': 'Magnus', 'Terror Wave': 'Terrorblade', 'Dark Portrait': 'Grimstroke', 'Wolf Bite': 'Lycan',
};
export const SHARDS: Facts = {
  'Gale Force': 'Windranger', 'Tidal Wave': 'Kunkka', Urnaconda: 'Shadow Shaman', 'Dead in the Water': 'Tidehunter', 'Ice Spire': 'Lich', 'Warp Flare': 'Tinker',
  'Concussive Grenade': 'Sniper', 'Burning Barrage': 'Clinkz', Sproink: 'Enchantress', 'Planar Pocket': 'Spirit Breaker', 'Berserk Potion': 'Alchemist',
  Fling: 'Meepo', 'Depth Shroud': 'Slark', Hairball: 'Bristleback', 'Drinking Buddies': 'Tusk', 'Rain of Destiny': 'Oracle', 'Rock Throw': 'Primal Beast',
};
/** The names heroes go by in their own stories. */
export const REAL_NAMES: Facts = {
  'Demnok Lannik': 'Warlock', "Ish'Kafel": 'Dark Seer', Atropos: 'Bane', Krobelus: 'Death Prophet', Mortred: 'Phantom Assassin', Lanaya: 'Templar Assassin',
  Traxex: 'Drow Ranger', Barathrum: 'Spirit Breaker', Rhasta: 'Shadow Shaman', Boush: 'Tinker', Kardel: 'Sniper', Azwraith: 'Phantom Lancer', Ulfsaar: 'Ursa',
  Nortrom: 'Silencer', "Rotund'jere": 'Necrophos', "N'aix": 'Lifestealer', Banehallow: 'Lycan', Balanar: 'Night Stalker', Karroch: 'Beastmaster',
  "Jah'rakal": 'Troll Warlord', Gondar: 'Bounty Hunter', Kaldr: 'Ancient Apparition', Ezalor: 'Keeper of the Light', Rizzrack: 'Timbersaw', Bradwarden: 'Centaur Warrunner',
  Harbinger: 'Outworld Devourer', Valora: 'Dawnbreaker', Inai: 'Void Spirit', Auroth: 'Winter Wyvern', Aiushtha: 'Enchantress', Lyralei: 'Windranger', Tresdin: 'Legion Commander',
  Mercurial: 'Spectre', Kaolin: 'Earth Spirit', Crixalis: 'Sand King', Mireska: 'Dark Willow', Lesale: 'Venomancer', Akasha: 'Queen of Pain', Sylla: 'Lone Druid', Vrogros: 'Underlord',
  Skitskurr: 'Weaver', Raigor: 'Earthshaker', Strygwyr: 'Bloodseeker', Rigwarl: 'Bristleback', Mangix: 'Brewmaster', Razzil: 'Alchemist',
};
/** Names that only come up in the story of one hero. */
export const STORIES: Facts = {
  'the Claddish Navy': 'Kunkka', 'the Sunken Isles': 'Tidehunter', 'the monks of Turstarkuri': 'Anti-Mage', 'the Desert of Misrul': 'Lina', 'the Fields of Endless Carnage': 'Pudge',
  'the Isle of Masks': 'Juggernaut', "Dredger's Bight": 'Techies', 'the Army of Red Mist': 'Axe', 'the Flayed Twins': 'Bloodseeker', 'the Order of the Oyo': 'Brewmaster', 'Wolfsden Tavern': 'Tusk',
  'the Riftshadow Ruins': 'Meepo', 'the Vigil Knights': 'Sven', 'the Dark Reef prison': 'Slark', Foulfell: 'Terrorblade', 'the Blueheart Glacier': 'Crystal Maiden', Claszureme: 'Faceless Void',
  Omexe: 'Centaur Warrunner', Emauracus: 'Omniknight', 'Aeol Drias': 'Silencer', Revtel: 'Dark Willow',
};
/** From the description at the bottom of an item. */
export const LORE: Facts = {
  'devised by a wizard who made one too many enemies': 'Pavise',
  'originally built to protect against the dreaded Year Beast': 'Crimson Guard',
  'used in torturing political criminals': 'Desolator',
  'found beneath a fat halfling\'s corpse': 'Ring of Health',
  'the gift of a dying mage to his sickly son': 'Aether Lens',
  'made from the milk of a long lost Furbolg vendor': 'Cheese',
  'said to be a tear from the lunar goddess Selemene': 'Moon Shard',
  'extremely rare and guarded by the azure dragons': 'Eye of Skadi',
  'once used to slay an unjust king, which started a civil war': 'Silver Edge',
  'the stolen cape of a master illusionist': 'Glimmer Cape',
  'haunted with the malice of a fallen vampire': "Vladmir's Offering",
  'the powerful headpiece of a dead necromancer': 'Helm of the Dominator',
  'constructed from the essence of a fire demon': 'Orchid Malevolence',
  'so powerful, it cannot have a single owner': 'Divine Rapier',
  'forged for the gods themselves': 'Maelstrom',
  'once held as royal sigil of the ancient wyvern riders': 'Hurricane Pike',
  'immense power at the cost of your soul': 'Satanic',
  'the preserved heart of an extinct monster': 'Heart of Tarrasque',
  'an eagle\'s call captured in a mystical horn': 'Eaglesong',
  'what raised a hopeless urchin from pauper to king': 'Falcon Blade',
  'forged to fell the False King': 'Mage Slayer',
  'the lost blade of the Commander of the Abyss': 'Abyssal Blade',
};
/** What two or three items make together, in patch 7.42. */
export const RECIPES: Facts = {
  'Mystic Staff and Tiara of Selemene': 'Scythe of Vyse', 'Ring of Tarrasque and Tiara of Selemene': 'Refresher Orb', 'Echo Sabre and Dragon Lance': 'Harpoon', 'Witch Blade and Mystic Staff': 'Parasma',
  'Veil of Discord and Soul Booster': 'Bloodstone', 'Skull Basher and Dragon Lance': 'Abyssal Blade', 'Yasha and Diadem': 'Manta Style', 'Ultimate Orb and Ghost Scepter': 'Ethereal Blade',
  'Ogre Axe and Helm of Iron Will': "Heaven's Halberd", 'Staff of Wizardry and Vitality Booster': 'Rod of Atos', 'Morbid Mask and Quarterstaff': 'Mask of Madness', 'Oblivion Staff and Chainmail': 'Witch Blade',
  'Diffusal Blade and Eaglesong': 'Disperser', 'Reaver, Claymore and Morbid Mask': 'Satanic', 'Rod of Atos, Point Booster and Chasm Stone': 'Gleipnir', 'Perseverance and Diadem': 'Phylactery',
  'Magic Wand and Crown': 'Holy Locket', 'Energy Booster and Void Stone': 'Aether Lens', 'Helm of Iron Will and Crown': 'Helm of the Dominator', 'Sacred Relic and Talisman of Evasion': 'Radiance',
};
/** The International: who won, who lost the final, and where it was. There was none in 2020. */
export const FINALS: Record<number, [won: string, lost: string, city: string]> = {
  2011: ['Natus Vincere', 'EHOME', 'Cologne'],
  2012: ['Invictus Gaming', 'Natus Vincere', 'Seattle'],
  2013: ['Alliance', 'Natus Vincere', 'Seattle'],
  2014: ['Newbee', 'Vici Gaming', 'Seattle'],
  2015: ['Evil Geniuses', 'CDEC', 'Seattle'],
  2016: ['Wings Gaming', 'Digital Chaos', 'Seattle'],
  2017: ['Team Liquid', 'Newbee', 'Seattle'],
  2018: ['OG', 'PSG.LGD', 'Vancouver'],
  2019: ['OG', 'Team Liquid', 'Shanghai'],
  2021: ['Team Spirit', 'PSG.LGD', 'Bucharest'],
  2022: ['Tundra Esports', 'Team Secret', 'Singapore'],
  2023: ['Team Spirit', 'Gaimin Gladiators', 'Seattle'],
  2024: ['Team Liquid', 'Gaimin Gladiators', 'Copenhagen'],
  2025: ['Team Falcons', 'Xtreme Gaming', 'Hamburg'],
};

const HEROES = [ABILITIES, INNATES, SCEPTERS, SHARDS, REAL_NAMES, STORIES].flatMap((f) => Object.values(f));
const ITEMS = [LORE, RECIPES].flatMap((f) => Object.values(f));
const TEAMS = Object.values(FINALS).flatMap(([won, lost]) => [won, lost]);

/** Three different wrong picks from a list. */
const others = (rng: Rng, from: string[], right: string) => rng.shuffle([...new Set(from)].filter((x) => x !== right)).slice(0, 3) as [string, string, string];
const about = (rng: Rng, facts: Facts, pool: string[], ask: (key: string) => string): Entry[] => Object.entries(facts).map(([key, right]) => [ask(key), right, ...others(rng, pool, right)]);

/** Everything that could be asked: three steps from hard to harder, each with a few kinds of question. */
export function bank(rng: Rng): Entry[][][] {
  const years = Object.entries(FINALS);
  // Seattle hosted most of them, which makes it too good a guess.
  const abroad = years.filter(([, f]) => f[2] !== 'Seattle');
  return [
    [
      about(rng, ABILITIES, HEROES, (k) => `Which hero has ${k}?`),
      about(rng, REAL_NAMES, HEROES, (k) => `Which hero is really called ${k}?`),
      about(rng, RECIPES, ITEMS, (k) => `What do you build from ${k}?`),
    ],
    [
      about(rng, SCEPTERS, HEROES, (k) => `Who gets ${k} from Aghanim's Scepter?`),
      about(rng, SHARDS, HEROES, (k) => `Who gets ${k} from Aghanim's Shard?`),
      about(rng, LORE, ITEMS, (k) => `Which item is ${k}?`),
      years.map(([year, [won]]): Entry => [`Who won The International ${year}?`, won, ...others(rng, TEAMS, won)]),
    ],
    [
      about(rng, INNATES, HEROES, (k) => `Whose innate ability is ${k}?`),
      about(rng, STORIES, HEROES, (k) => `Whose story mentions ${k}?`),
      [
        ...years.map(([year, [, lost]]): Entry => [`Who lost the final of The International ${year}?`, lost, ...others(rng, TEAMS, lost)]),
        ...abroad.map(([year, [, , city]]): Entry => [`Which city hosted The International ${year}?`, city, ...others(rng, [...abroad.map(([, f]) => f[2]), 'Seattle', 'Stockholm'], city)]),
      ],
    ],
  ];
}

/** A quiz of `n` questions that get harder, of as many kinds as there are, where none gives away another. */
export function quiz(seed: number, n: number): Question[] {
  const rng = new Rng(seed ^ 0xd07a);
  const steps = bank(rng).map((kinds) => rng.shuffle(kinds.map((k) => rng.shuffle(k))));
  const told: string[] = [];
  const fresh = ([ask, right]: Entry) => !told.some((t) => t === right || ask.includes(t) || t.includes(right));
  const size = n / steps.length;
  return Array.from({ length: n }, (_, i) => {
    const kinds = steps[Math.floor(i / size)];
    const [ask, right, ...wrong] = kinds[Math.floor(i % size) % kinds.length].find(fresh)!;
    told.push(ask, right);
    const answers = rng.shuffle([right, ...wrong]);
    return { ask, answers, right: answers.indexOf(right) };
  });
}
