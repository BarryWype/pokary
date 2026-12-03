import type { ImageSourcePropType } from 'react-native';

import type { MapTemplate, RoomType } from '@/game/dungeon/types';
import type { StoryState } from '@/game/story';
import type { Tag, ThreatId } from '@/game/types';
import type { BuildingId } from '@/game/village/build';

import { cemeteryTemplates } from './templates/cemetery';
import { caveTemplates } from './templates/cave';
import { mineTemplates } from './templates/mine';
import { cellarTemplates, trailTemplates } from './templates/trail';
import { woodsTemplates } from './templates/woods';
import { ravineTemplates } from './templates/ravine';
import type { FamilyId } from './families';
import type { MaterialId } from './materials';

/** A fight's mobs, by id and count. */
export type MobBand = { mobId: string; count: number }[];

/**
 * An endless location (the Hunting Woods, doc/design/endless-woods.md): stretch
 * after stretch of small maps and no boss. A stretch's far room (X on the
 * template) is the way deeper. Difficulty comes from how far a room lies from
 * the run's way in, counted through every stretch: every `bandRooms` rooms the
 * packs grow (more grown wolves than pups, boars and berserk boars instead of
 * piglets), never a flat multiplier.
 */
export type EndlessRules = {
  /** Rooms of distance per band: a room's band is floor(depth / bandRooms). */
  bandRooms: number;
  /** Each band's fights, by weight. Past the last band, its fights take `beyond` on top, once per band past it. */
  bands: { weight: number; mobs: MobBand }[][];
  beyond: MobBand;
  /** From this band on, a fight room is the elite instead with this chance: its enemies, its meat and a sure gear piece of its rarity. */
  elite: { fromBand: number; chance: number; enemies: string[]; meat: [number, number]; rarity: 'uncommon' };
  /** Meat a won fight and a loot room pay, by band (the last repeats). */
  meat: { fight: [number, number]; loot: [number, number] }[];
  /** Gear rarity weights: a won fight's, and a loot room's by band (the last repeats). Never above uncommon. */
  gearRarity: { fight: Record<'common' | 'uncommon', number>; loot: Record<'common' | 'uncommon', number>[] };
  /** This share of the gear is of a type carrying one of these families (first or second tag). */
  families: FamilyId[];
  familyShare: number;
  /** The campfire at each way deeper: the meat it costs, and the share of max HP it gives back to every standing hero. Free before the kitchen opens (`freeBeforeKitchen`). */
  campfire: { meat: number; heal: number; freeBeforeKitchen?: boolean };
  /** The first woods run (before the first woods run is banked): one room nearest the way in holds a sure piece of this family and rarity. */
  firstRunGift: { family: FamilyId; rarity: 'uncommon' };
};

/** The room types a dungeon's free cells are drawn from (felledTree is the woods' own, rockfall the ravine's). */
type FillableRoomType = Exclude<RoomType, 'start' | 'boss' | 'felledTree' | 'rockfall'>;

/** The restless dead (§2 of doc/design/new-dungeons-prompt.md): what rises, when, and what finishes it for good. */
export type RestlessRules = {
  /** Enemies with this tag rise, unless they also carry one of `except`. */
  tag: Tag;
  except: Tag[];
  /** Seconds a mound waits (clock mode); round mode waits one round. */
  delaySeconds: number;
  /** HP share it rises with. */
  hpShare: number;
  /** Times each enemy can rise. */
  times: number;
};

export type LocationDef = {
  id: string;
  name: string;
  emoji: string;
  tier: number;
  /** 'story' places are one-time (done, they vanish from Set Out); 'dungeon' is the repeatable kind; 'repeatable' is a story-era zone that never vanishes. */
  kind: 'story' | 'dungeon' | 'repeatable';
  templates: MapTemplate[];
  /** The PQ dungeons whose fights and bosses fill the rooms. */
  pools: string[];
  /** The threats a room can show, by weight; Beasts only where a beast stands. */
  threatWeights: Partial<Record<ThreatId, number>>;
  /** One line for the Set Out card on what to bring. */
  advice: string;
  /** What opens it (§4 of the brief); null when it is open from the start. */
  unlock: { clearedLocation?: string; building?: BuildingId; /** A story flag that must be set (profile.story.flags). */
  flag?: keyof StoryState['flags'] } | null;
  /** Daylight: no torch burns and the dark never rises (the torch chip is hidden). */
  daylight?: true;
  /** Multiplies every room's enemy HP and damage, on top of the usual scales. PLACEHOLDER, tune. */
  enemyScale?: number;
  /** The X room's enemies and scale, by mob or boss id, instead of the pools' boss; `also` rides along with a chance. */
  endRoom?: { enemies: string[]; scale?: number; also?: { mob: string; chance: number } };
  /** Endless: stretch after stretch, no boss (the Hunting Woods). */
  endless?: EndlessRules;
  /** A small map's free rooms drawn by weight instead of fixed types (the woods' own). */
  roomWeights?: Partial<Record<RoomType, number>>;
  /** A fixed hoard for the X room, instead of the usual boss loot. */
  endLoot?: { gold: number; items: string[]; gear?: { slot: 'weapon' | 'armor' | 'helmet' | 'offhand'; rarity: 'common' } };
  /** Torches the run starts with; runRules.torches when absent. */
  torches?: number;
  /** The threat that rises with each room entered after the last torch; 'darkness' when absent. */
  exhaustThreat?: ThreatId;
  /** Undead that rise again (src/game/expeditions/simulate.ts). */
  restless?: RestlessRules;
  /** Rubble doors and cave-in traps (the Collapsed Mine). */
  caveIns?: { rubbleTorches: number; rubbleTorchesBreaker: number; trapTorches: number };
  /** Gold and XP by room type, when they differ from lootRules (§5). */
  rewards?: { gold?: Partial<Record<string, [number, number]>>; xp?: Partial<Record<string, number>> };
  /** Consumables only this location drops, added to lootRules.consumables. */
  extraConsumables?: { itemId: string; weight: number }[];
  /** The materials banked from this location's rooms, per room slot (§5; the mine keeps exactly its ore numbers). */
  materials?: Partial<Record<MaterialId, { fight?: [number, number]; loot?: [number, number]; boss?: [number, number]; felledTree?: [number, number]; rockfall?: [number, number]; sideRoom?: [number, number] }>>;
  /** The location's own pixel art: the map panel's floor tile, the Set Out card's emblem and vignette. */
  art: { floor: ImageSourcePropType; emblem: ImageSourcePropType; vignette: ImageSourcePropType };
};

/** How rooms are filled from a template (see game/dungeon/generate.ts). */
export const mapRules = {
  /** The outer rooms besides the way in, the gatekeeper, the wing ends and the side room, by weight. */
  outerWeights: { fight: 4, loot: 2, trap: 1, nothing: 2 } as Record<FillableRoomType, number>,
  /** Each wing's rooms before its end, by weight. */
  wingWeights: { fight: 3, loot: 1, trap: 1, nothing: 1 } as Record<FillableRoomType, number>,
  /** The outer rooms show a threat this often; every wing room, the gatekeeper and the boss show some. */
  outerThreatChance: 0.5,
  threats: { wing: 1, gate: 1, boss: 2 },
  /** Threat levels drawn, by weight. */
  threatLevels: { 1: 3, 2: 1 },
  /** A trap room's Traps level. */
  trapLevels: { 1: 2, 2: 1 },
  /** Enemy HP and damage multipliers, on top of the fight rules (bosses get the boss scales there). */
  // Wing ends 0.75 → 0.65 (difficulty pass, scripts/pace/act-one.ts): the caves' and the mine's lost 1 fight in 3 to 2.
  scales: { miniBoss: 0.65, gatekeeper: 0.85 },
};

export const locations: LocationDef[] = [
  {
    id: 'tavernCellar',
    name: 'The Ransacked Cellar',
    emoji: '🍺',
    tier: 1,
    kind: 'story',
    templates: cellarTemplates,
    pools: ['goblinWarren'],
    threatWeights: {},
    advice: 'A short fight under the inn: the first fight plays its help.',
    unlock: { flag: 'escaped' },
    daylight: true,
    // The first fight: two runts, won every time (difficulty pass: Act I's story maps are never lost).
    enemyScale: 0.6,
    endRoom: { enemies: ['goblinRunt', 'goblinRunt'] },
    // PLACEHOLDER, tune.
    endLoot: { gold: 5, items: [] },
    art: {
      floor: require('../../assets/images/map/stone.png'),
      emblem: require('../../assets/images/locations/cellar_emblem.png'),
      vignette: require('../../assets/images/locations/cave_vignette.png'),
    },
  },
  {
    id: 'goblinTrail',
    name: 'The Goblin Trail',
    emoji: '🌲',
    tier: 1,
    kind: 'story',
    templates: trailTemplates,
    pools: ['goblinWarren'],
    threatWeights: {},
    advice: 'Daylight, no keys: pick your fights.',
    unlock: { flag: 'cellarCleared' },
    daylight: true,
    // Odda's rescue is never lost (difficulty pass, scripts/pace/act-one.ts): every trio of the base classes wins
    // every room, the camp included, about a tenth of the squad's HP a fight. The ramp starts in the woods.
    enemyScale: 0.55,
    // The camp at 0.6 of the trail's strength: the raid leader is tougher on his own stats, not a scaled-down boss.
    endRoom: { enemies: ['goblinRaidLeader', 'goblinRunt', 'goblinRunt'], scale: 0.6 },
    // PLACEHOLDER, tune.
    endLoot: { gold: 25, items: ['healingPotion'], gear: { slot: 'weapon', rarity: 'common' } },
    art: {
      floor: require('../../assets/images/map/forest_floor.png'),
      emblem: require('../../assets/images/locations/trail_emblem.png'),
      vignette: require('../../assets/images/locations/trail_vignette.png'),
    },
  },
  {
    id: 'huntingWoods',
    name: 'The Hunting Woods',
    emoji: '🌲',
    tier: 1,
    kind: 'repeatable',
    templates: woodsTemplates,
    pools: ['forestEdge'],
    threatWeights: { beasts: 5, darkness: 2 },
    advice: 'No end to the trees: go deeper for more meat, and get out before the dark gets you.',
    unlock: { flag: 'oddaRescued' },
    // Not daylight: six torches for the whole run, every stretch, then the dark.
    torches: 6,
    // The woods' own room weights for a small map. PLACEHOLDER, tune.
    roomWeights: { fight: 4, loot: 2, felledTree: 1, nothing: 1 },
    // Endless (doc/design/endless-woods.md): no boss; the packs grow every 3 rooms from the way in.
    // Tuned with scripts/pace/act-one.ts (level 1, every base-class trio pushing on until it falls).
    endless: {
      bandRooms: 3,
      bands: [
        // 0: pups, rats and piglets.
        [
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 2 }] },
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 2 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGreyWolf', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestGiantRat', count: 3 }] },
          { weight: 2, mobs: [{ mobId: 'forestWildBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 1 }] },
        ],
        // 1: bigger litters, the first grown wolf and boar.
        [
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 3 }] },
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGreyWolf', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestWildBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestWolfPup', count: 2 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 1 }, { mobId: 'forestGiantRat', count: 1 }] },
        ],
        // 2: grown wolves and boars lead.
        [
          { weight: 2, mobs: [{ mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGreyWolf', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 1 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestWildBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestWolfPup', count: 3 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestGreyWolf', count: 1 }, { mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGiantRat', count: 1 }] },
        ],
        // 3: pairs of grown wolves.
        [
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 2 }] },
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 1 }, { mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestWildBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 2 }] },
          { weight: 1, mobs: [{ mobId: 'forestGreyWolf', count: 1 }, { mobId: 'forestWolfPup', count: 2 }] },
        ],
        // 4: packs, and the first berserk boar.
        [
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 2 }, { mobId: 'forestWolfPup', count: 1 }] },
          { weight: 2, mobs: [{ mobId: 'forestBerserkBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestWildBoar', count: 2 }] },
          { weight: 1, mobs: [{ mobId: 'forestGreyWolf', count: 2 }] },
        ],
        // 5: the deep woods.
        [
          { weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 3 }] },
          { weight: 2, mobs: [{ mobId: 'forestBerserkBoar', count: 1 }, { mobId: 'forestWildBoar', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestGreyWolf', count: 2 }, { mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGiantRat', count: 1 }] },
          { weight: 1, mobs: [{ mobId: 'forestBerserkBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 2 }] },
        ],
      ],
      // Past band 4, one more grown wolf joins every fight per band.
      beyond: [{ mobId: 'forestGreyWolf', count: 1 }],
      // Old one-eye roams the deep woods: rare, hard, and worth it. From the second woods run he is met for sure once, in the first band 2 fight room (flow fixes §9).
      elite: { fromBand: 3, chance: 0.12, enemies: ['oldOneEye', 'forestWolfPup'], meat: [4, 5], rarity: 'uncommon' },
      // About 6 to 8 meat a stretch at first, more deeper in.
      meat: [
        { fight: [1, 1], loot: [2, 3] },
        { fight: [1, 2], loot: [2, 3] },
        { fight: [1, 2], loot: [2, 3] },
        { fight: [2, 2], loot: [3, 3] },
      ],
      gearRarity: {
        fight: { common: 7, uncommon: 3 },
        loot: [{ common: 3, uncommon: 1 }, { common: 3, uncommon: 1 }, { common: 2, uncommon: 1 }, { common: 1, uncommon: 1 }],
      },
      families: ['wild', 'watch'],
      familyShare: 0.6,
      // Free before Odda's kitchen opens (flow fixes §7).
      campfire: { meat: 3, heal: 0.3, freeBeforeKitchen: true },
      firstRunGift: { family: 'wild', rarity: 'uncommon' },
    },
    // Lower than the caves. PLACEHOLDER, tune.
    rewards: { gold: { fight: [2, 5], loot: [5, 12] } },
    // Meat comes from endless.meat by depth; timber from loot rooms and felled trees.
    materials: {
      timber: { loot: [1, 2], felledTree: [3, 3] },
    },
    art: {
      floor: require('../../assets/images/map/forest_floor.png'),
      emblem: require('../../assets/images/locations/woods_emblem.png'),
      vignette: require('../../assets/images/locations/woods_vignette.png'),
    },
  },
  {
    id: 'ravine',
    name: 'The Ravine',
    emoji: '⛰️',
    tier: 1,
    kind: 'repeatable',
    templates: ravineTemplates,
    pools: ['ravineDepths'],
    threatWeights: { traps: 4, beasts: 3, darkness: 2 },
    advice: 'Torches for the dark, and a pick or a cunning hand for the side door.',
    unlock: { flag: 'ravineHeard' },
    // Six torches, then the dark. PLACEHOLDER, tune.
    torches: 6,
    // The ravine's own room weights for a small map (act-one-part-3 §3). PLACEHOLDER, tune.
    roomWeights: { fight: 4, loot: 2, rockfall: 2, nothing: 1 },
    // The brood mother at the bottom, alone or with a burrow spider: base × ravineDepths × this scale, nothing else.
    // 1.0 → 0.7 with the pool's factor 5.0 → 7.5 (difficulty pass, scripts/pace/act-one.ts, level 2): she's won about
    // 3 times in 4 after the rooms, a full clear about 2 in 3.
    endRoom: { enemies: ['ravineBroodMother'], scale: 0.7, also: { mob: 'ravineBurrowSpider', chance: 0.5 } },
    // A bit above the woods: a full clear pays about 30 to 40 gold, the side room its own purse. PLACEHOLDER, tune.
    rewards: { gold: { fight: [3, 6], loot: [6, 14], boss: [14, 20], sideRoom: [8, 15] } },
    // Stone: every won fight 0–1 (the wreckers carry it, the spiders don't — the range keeps the average), more from the rest. A full clear with the side room gives about 8 to 11. PLACEHOLDER, tune.
    materials: {
      stone: { fight: [0, 1], loot: [2, 3], rockfall: [3, 3], sideRoom: [3, 4], boss: [3, 3] },
    },
    art: {
      floor: require('../../assets/images/map/ravine_rock.png'),
      emblem: require('../../assets/images/locations/ravine_emblem.png'),
      vignette: require('../../assets/images/locations/ravine_vignette.png'),
    },
  },
  {
    id: 'cave',
    name: 'The Gnawing Caves',
    emoji: '🕳️',
    tier: 1,
    kind: 'dungeon',
    templates: caveTemplates,
    pools: ['ratCellar', 'goblinWarren'],
    threatWeights: { beasts: 5, darkness: 4, traps: 3, poison: 2 },
    advice: 'Bring torches and a lockpick or two.',
    // The caves wait for Act II (flow fixes §1): nothing in Act I opens them.
    unlock: { flag: 'actTwo' },
    art: {
      floor: require('../../assets/images/map/stone.png'),
      emblem: require('../../assets/images/locations/cave_emblem.png'),
      vignette: require('../../assets/images/locations/cave_vignette.png'),
    },
  },
  {
    id: 'cemetery',
    name: 'The Old Cemetery',
    emoji: '🪦',
    tier: 1,
    kind: 'dungeon',
    templates: cemeteryTemplates,
    pools: ['oldGraveyard', 'chapelCrypt'],
    threatWeights: { holy: 6, darkness: 3, traps: 2, beasts: 1 },
    advice: 'Bring fire or faith: the dead get back up.',
    unlock: { clearedLocation: 'cave', flag: 'actTwo' },
    exhaustThreat: 'holy',
    restless: { tag: 'undead', except: ['spirit'], delaySeconds: 3, hpShare: 0.7, times: 1 },
    extraConsumables: [{ itemId: 'holyWater', weight: 2 }],
    art: {
      floor: require('../../assets/images/map/grave_soil.png'),
      emblem: require('../../assets/images/locations/cemetery_emblem.png'),
      vignette: require('../../assets/images/locations/cemetery_vignette.png'),
    },
  },
  {
    id: 'mine',
    name: 'The Collapsed Mine',
    emoji: '⛏️',
    tier: 2,
    kind: 'dungeon',
    templates: mineTemplates,
    pools: ['koboldDiggings', 'deepWorkings'],
    threatWeights: { armoured: 5, darkness: 4, traps: 4, beasts: 1 },
    advice: 'Bring hammers and keep the torches: the tunnels give way.',
    unlock: { clearedLocation: 'cave', building: 'workshop', flag: 'actTwo' },
    torches: 10,
    caveIns: { rubbleTorches: 2, rubbleTorchesBreaker: 1, trapTorches: 1 },
    rewards: { gold: { fight: [5, 12], loot: [12, 28], boss: [45, 70] }, xp: { fight: 18, boss: 120 } },
    materials: { ore: { fight: [0, 1], loot: [1, 3], boss: [3, 5] } },
    art: {
      floor: require('../../assets/images/map/mine_rock.png'),
      emblem: require('../../assets/images/locations/mine_emblem.png'),
      vignette: require('../../assets/images/locations/mine_vignette.png'),
    },
  },
];

export const locationById: Record<string, LocationDef> = Object.fromEntries(locations.map((l) => [l.id, l]));

/** The run's rules (see game/dungeon/run.ts). */
export const runRules = {
  torches: 12,
  /** With no torch left, every new room raises the Darkness threat by this much. */
  darknessPerRoom: 1,
  keysForBoss: 2,
};

/** What rooms pay (see game/dungeon/loot.ts). */
export const lootRules = {
  gold: { fight: [3, 8], boss: [30, 50], loot: [8, 20] } as Record<string, [number, number]>,
  xp: { fight: 12, boss: 80 } as Record<string, number>,
  /** Rarity weights of the gear a won fight, a loot room or the boss's hoard can hold. Fights follow PQ's basic ladder: 70% Common, 30% Uncommon. */
  rarity: {
    fight: { common: 7, uncommon: 3, rare: 0 },
    loot: { common: 3, uncommon: 1, rare: 0 },
    boss: { common: 0, uncommon: 2, rare: 2 },
  } as Record<string, Record<'common' | 'uncommon' | 'rare', number>>,
  /** A loot room also holds a gear piece / a consumable this often. */
  lootGearChance: 0.5,
  lootConsumableChance: 0.35,
  /** A won fight also drops a gear piece / a consumable this often: PQ's "S" mark for a dungeon run. */
  fightGearChance: 0.25,
  fightConsumableChance: 0.25,
  /** Consumables a fight or a loot room can drop, weighted, each within its location tiers: PQ's consumable pool, cut to this game's items. */
  consumables: [
    { itemId: 'healingPotion', weight: 3, tiers: [1, 2] },
    { itemId: 'standardHealingPotion', weight: 3, tiers: [3, 4] },
    { itemId: 'greaterHealingPotion', weight: 3, tiers: [5, 5] },
    { itemId: 'strengthDraught', weight: 1, tiers: [1, 5] },
    { itemId: 'arcaneTonic', weight: 1, tiers: [1, 5] },
    { itemId: 'ironskinBrew', weight: 1, tiers: [1, 5] },
    { itemId: 'nullrootTincture', weight: 1, tiers: [1, 5] },
    { itemId: 'quicksilver', weight: 1, tiers: [1, 5] },
    { itemId: 'firebomb', weight: 1, tiers: [1, 5] },
    { itemId: 'smokeBomb', weight: 1, tiers: [1, 5] },
    { itemId: 'revivalDraught', weight: 0.5, tiers: [1, 5] },
  ] as { itemId: string; weight: number; tiers: [number, number] }[],
};
