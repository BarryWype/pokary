import type { ThreatId } from '@/game/types';
import type { MapTemplate, RoomType } from '@/game/dungeon/types';

import { caveTemplates } from './templates/cave';

/** The room types a zone's free cells are drawn from. */
type FillableRoomType = Exclude<RoomType, 'start' | 'boss'>;

export type LocationDef = {
  id: string;
  name: string;
  emoji: string;
  tier: number;
  templates: MapTemplate[];
  /** The PQ dungeons whose fights and bosses fill the rooms. */
  pools: string[];
  /** The threats a room can show, by weight; Beasts only where a beast stands. */
  threatWeights: Partial<Record<ThreatId, number>>;
};

export const locations: LocationDef[] = [
  {
    id: 'cave',
    name: 'The Gnawing Caves',
    emoji: '🕳️',
    tier: 1,
    templates: caveTemplates,
    pools: ['ratCellar', 'goblinWarren'],
    threatWeights: { beasts: 5, darkness: 4, traps: 3, poison: 2 },
  },
];

export const locationById: Record<string, LocationDef> = Object.fromEntries(locations.map((l) => [l.id, l]));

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
  scales: { miniBoss: 0.75, gatekeeper: 0.85 },
};

/** The run's rules (see game/dungeon/run.ts). */
export const runRules = {
  torches: 12,
  /** With no torch left, every new room raises the Darkness threat by this much. */
  darknessPerRoom: 1,
  keysForBoss: 2,
  /** Heroes back from a wipe sit out this many runs. */
  injuredRuns: 1,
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
