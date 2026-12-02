import type { DungeonDef, EncounterDef, ObstacleKind } from '@/game/types';

import { bossById } from './enemies';

// PQ's dungeons, kept as enemy pools: a location draws its rooms' enemies
// from them. A PQ run is a series of encounters drawn from the pool, then its
// boss; `simulateRun` still plays that, as the regression harness for the fight.

type Trap = Extract<EncounterDef, { type: 'trap' }>;

/** The usual mix: three fights from the dungeon's enemies (weakest first), its trap, the shared events and any extras. */
function encounterPool(
  [weak, normal, tough]: string[],
  trap: Omit<Trap, 'type' | 'weight'>,
  extras: EncounterDef[] = [],
): EncounterDef[] {
  return [
    { type: 'fight', weight: 3, mobs: [{ mobId: weak, count: 3 }] },
    { type: 'fight', weight: 3, mobs: [{ mobId: weak, count: 1 }, { mobId: normal, count: 2 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: tough, count: 1 }, { mobId: normal, count: 1 }] },
    { type: 'trap', weight: 2, ...trap },
    { type: 'event', weight: 1, eventId: 'spring' },
    { type: 'event', weight: 1, eventId: 'cache' },
    { type: 'event', weight: 1, eventId: 'ambush' },
    ...extras,
  ];
}

/** A blocked way: a quiet step now, there for the look of the dungeon. */
const obstacle = (kind: ObstacleKind, name: string, weight = 2): EncounterDef => ({
  type: 'obstacle',
  weight,
  name,
  kind,
});

// Tier 1: wood
const ratCellar: DungeonDef = {
  id: 'ratCellar',
  name: 'Rat Cellar',
  emoji: '🐀',
  tier: 1,
  encounterCount: [4, 5],
  encounters: encounterPool(['giantRat', 'cellarSpider', 'ratSwarm'], {
    name: 'rusty snare',
  }),
  boss: bossById.ratKing,
  gold: [5, 12],
  xp: 30,
};
const goblinWarren: DungeonDef = {
  id: 'goblinWarren',
  name: 'Goblin Warren',
  emoji: '👺',
  tier: 1,
  encounterCount: [4, 5],
  encounters: encounterPool(
    ['goblinRunt', 'goblin', 'goblinSlinger'],
    { name: 'spike pit' },
    [obstacle('barricade', 'junk barricade', 3), obstacle('rubble', 'caved-in tunnel')],
  ),
  boss: bossById.goblinChief,
  gold: [7, 16],
  xp: 39,
};

// The new locations' pools (doc/design/new-dungeons-prompt.md). They are kept
// out of `dungeons` — the PQ list the tally cases (tallyCases.ts) and
// scripts/pace iterate — and merged into `dungeonById`, which the map's
// generation reads through a location's `pools`.
// The Old Cemetery's other pool: PQ's old graveyard (its mobs and boss already
// existed as enemies), kept out of `dungeons` like the pools below it.
const oldGraveyard: DungeonDef = {
  id: 'oldGraveyard',
  name: 'Old Graveyard',
  emoji: '🪦',
  tier: 1,
  encounterCount: [4, 5],
  encounters: encounterPool(['restlessBones', 'graveRobber', 'ghoul'], { name: 'disturbed grave' }),
  boss: bossById.graveLord,
  gold: [5, 12],
  xp: 30,
};
const chapelCrypt: DungeonDef = {
  id: 'chapelCrypt',
  name: 'Chapel Crypt',
  emoji: '⛪',
  tier: 1,
  encounterCount: [4, 5],
  encounters: encounterPool(['corpseCrow', 'mourningWisp', 'chapelWarden'], { name: 'open grave' }),
  boss: bossById.hollowSexton,
  gold: [6, 14],
  xp: 34,
};
const koboldDiggings: DungeonDef = {
  id: 'koboldDiggings',
  name: 'Kobold Diggings',
  emoji: '🧨',
  tier: 2,
  encounterCount: [4, 5],
  encounters: encounterPool(
    ['koboldDigger', 'koboldSapper', 'oreBeetle'],
    { name: 'tripwire charge' },
    [obstacle('rubble', 'fallen shoring', 3)],
  ),
  boss: bossById.koboldBlastmaster,
  gold: [10, 22],
  xp: 55,
};
const deepWorkings: DungeonDef = {
  id: 'deepWorkings',
  name: 'Deep Workings',
  emoji: '⚙️',
  tier: 2,
  encounterCount: [4, 5],
  encounters: encounterPool(
    ['shaftCrawler', 'oreGolem', 'rockGolem'],
    { name: 'loose ceiling' },
    [obstacle('rubble', 'collapsed gallery', 3)],
  ),
  boss: bossById.oldEngine,
  gold: [10, 22],
  xp: 55,
};

// The Hunting Woods' pool (act-one-part-2 §2): tier 1 beasts at the forest edge's own strength.
const forestEdge: DungeonDef = {
  id: 'forestEdge',
  name: 'Forest Edge',
  emoji: '🌲',
  tier: 1,
  encounterCount: [4, 5],
  encounters: [
    { type: 'fight', weight: 3, mobs: [{ mobId: 'forestWolfPup', count: 2 }, { mobId: 'forestGiantRat', count: 1 }] },
    { type: 'fight', weight: 3, mobs: [{ mobId: 'forestWolfPup', count: 1 }, { mobId: 'forestGreyWolf', count: 1 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: 'forestGreyWolf', count: 2 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: 'forestWildBoar', count: 1 }, { mobId: 'forestThornPiglet', count: 2 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: 'forestGiantRat', count: 3 }] },
    { type: 'trap', weight: 1, name: 'mantrap' },
  ],
  boss: bossById.alphaWolf,
  gold: [2, 5],
  xp: 30,
};

// The Ravine's pool (act-one-part-3 §3): spiders and wreckers, most rooms one or the other.
const ravineDepths: DungeonDef = {
  id: 'ravineDepths',
  name: 'Ravine Depths',
  emoji: '🕸️',
  tier: 1,
  encounterCount: [4, 5],
  encounters: [
    // Spiders: the burrow's own, at the ravine's strength.
    { type: 'fight', weight: 2, mobs: [{ mobId: 'ravineWebling', count: 2 }, { mobId: 'ravineBurrowSpider', count: 1 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: 'ravineBurrowSpider', count: 2 }] },
    { type: 'fight', weight: 1, mobs: [{ mobId: 'ravineBroodGuard', count: 1 }, { mobId: 'ravineWebling', count: 1 }] },
    // Wreckers: the cove's smugglers down in the ravine.
    { type: 'fight', weight: 2, mobs: [{ mobId: 'ravineCutpurse', count: 2 }] },
    { type: 'fight', weight: 2, mobs: [{ mobId: 'ravineCutpurse', count: 1 }, { mobId: 'ravineSmuggler', count: 1 }] },
    { type: 'fight', weight: 1, mobs: [{ mobId: 'ravineSmuggler', count: 2 }] },
    // And the odd mixed room.
    { type: 'fight', weight: 1, mobs: [{ mobId: 'ravineBroodGuard', count: 1 }, { mobId: 'ravineCutpurse', count: 1 }] },
  ],
  // Never drawn (the ravine's X room is its own endRoom); the brood mother stands in for the pool.
  boss: bossById.broodMother,
  gold: [3, 6],
  xp: 30,
};

export const dungeons: DungeonDef[] = [ratCellar, goblinWarren];
/** Pools the new locations draw from, on top of PQ's `dungeons`. */
export const locationPools: DungeonDef[] = [oldGraveyard, chapelCrypt, koboldDiggings, deepWorkings, forestEdge, ravineDepths];
export const dungeonById: Record<string, DungeonDef> = Object.fromEntries([...dungeons, ...locationPools].map((d) => [d.id, d]));

export const expeditionRules = {
  /** Defense divisor: damage taken = incoming × 100 / (100 + defenseFactor × defense). */
  defenseFactor: 4,
  /** Every hit varies by up to ±this share. */
  damageVariance: 0.2,
  /**
   * Per-run luck: the party deals up to ±this share more or less damage and
   * takes the inverse. Keeps odds gradual between weak and strong teams.
   */
  fortune: 0.25,
  critMultiplier: 1.5,
  /** Enemies' flat crit chance; heroes use their Crit stat instead. */
  enemyCritChance: 0.1,
  /** Enemy hits are avoided with chance min(Evasion, cap) %. */
  evasionCap: 40,
  /** An armoured threat's penalty on Magic hits: that share of the Power penalty. */
  magicArmourShare: 0.5,
  /** A hero faster than their target may strike twice: this chance per Speed point of the gap, capped. */
  speed: { secondAttackPerPoint: 0.1, max: 0.5 },
  /** Party Luck (sum of the heroes'): rewards per point of it. */
  luck: { goldPerPoint: 0.05, rollPerPoint: 0.1 },
  /** Enraged bosses hit this much harder below half HP. */
  enrageMultiplier: 1.5,
  /** A sweeping boss hits every hero for this share of its damage. */
  sweepShare: 0.6,
  /** Chance per run of a mishap that ends it early, whatever the team's strength. */
  mishapChance: 0.03,
  mishaps: ['cave-in', 'flash flood', 'lost trail', 'rockfall'],
  /** A fight still going after this many rounds counts as lost. */
  maxRounds: 40,
  /**
   * The run's tally as a report keeps it (see expeditions/tally.ts): the largest
   * contributions only, ranked in HP, an enemy turn denied, a fight skipped and a
   * knockout saved each worth this share of the party's mean max HP.
   */
  tally: { contributionsKept: 10, worth: { turn: 0.1, fight: 0.5, save: 0.5 } },
};
