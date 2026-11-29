import type { ThreatId } from '@/game/types';
import type { MapTemplate } from '@/game/dungeon/types';

import { caveTemplates } from './templates/cave';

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
  /** The outer rooms besides the way in and the side room: these once each, fights for the rest. */
  outerRooms: ['camp', 'pedlar', 'trap', 'event', 'elite'] as const,
  /** Each wing's rooms before its end: a shrine or a cache first, then fights, an elite or a trap. The antechamber is a camp. */
  wingExtras: ['fight', 'elite', 'trap'] as const,
  /** The outer rooms show a threat this often; every wing room, the gatekeeper and the boss show some. */
  outerThreatChance: 0.5,
  threats: { wing: 1, gate: 1, boss: 2 },
  /** Threat levels drawn, by weight. */
  threatLevels: { 1: 3, 2: 1 },
  /** A trap room's Traps level. */
  trapLevels: { 1: 2, 2: 1 },
  /** Enemy HP and damage multipliers, on top of the fight rules (bosses get the boss scales there). */
  scales: { elite: 1.5, miniBoss: 0.75, gatekeeper: 0.85 },
};

/** The run's rules (see game/dungeon/run.ts). */
export const runRules = {
  torches: 12,
  /** With no torch left, every new room raises the Darkness threat by this much. */
  darknessPerRoom: 1,
  keysForBoss: 2,
  /** A camp heals this share of max HP and gets the fallen up at `reviveHp`. */
  campHeal: 0.5,
  campReviveHp: 0.25,
  /** Heroes back from a wipe sit out this many runs. */
  injuredRuns: 1,
  /** The danger band: the share of `samples` simulated fights the party wins. */
  danger: { samples: 12, safe: 0.9, risky: 0.6 },
};

/** What rooms pay (see game/dungeon/loot.ts). */
export const lootRules = {
  gold: { fight: [3, 8], elite: [8, 15], miniBoss: [12, 20], gatekeeper: [12, 20], boss: [30, 50], cache: [10, 25] } as Record<string, [number, number]>,
  xp: { fight: 12, elite: 25, miniBoss: 40, gatekeeper: 40, boss: 80 } as Record<string, number>,
  /** An elite, a mini-boss and the gatekeeper offer this many rewards to pick from. */
  rewardChoices: 3,
  /** Rarity weights of gear rewards, by room type. */
  rarity: {
    elite: { common: 3, uncommon: 2, rare: 0 },
    miniBoss: { common: 1, uncommon: 3, rare: 1 },
    gatekeeper: { common: 1, uncommon: 3, rare: 1 },
    boss: { common: 0, uncommon: 2, rare: 2 },
    cache: { common: 3, uncommon: 1, rare: 0 },
  } as Record<string, Record<'common' | 'uncommon' | 'rare', number>>,
  /** A cache also holds a gear piece this often. */
  cacheGearChance: 0.5,
  /** Consumables a reward can be. */
  consumables: ['healingPotion', 'standardHealingPotion', 'firebomb', 'smokeBomb', 'strengthDraught', 'arcaneTonic', 'revivalDraught'],
  pedlar: { potion: 15, lockpick: 10 },
};
