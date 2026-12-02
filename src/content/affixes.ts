import type { Tag } from '@/game/types';
import { ELEMENTS, type Element } from '@/game/elements';

import { elementInfo } from '@/content/elements';

// The affix catalogue of doc/design/gear/affixes.csv: what a monster part, an
// elemental stone or lucky looting adds to a piece of gear.

export type AffixSlot = 'weapon' | 'armourOffhand' | 'helmet' | 'any';
export type AffixSource =
  | { kind: 'part'; partId: string }
  | { kind: 'element'; element: Element }
  | { kind: 'loot' };
export type AffixEffect =
  | { kind: 'damageVs'; tags: Tag[] }
  | { kind: 'damageFrom'; tags: Tag[] }
  | { kind: 'stat'; stat: 'speed' | 'evasion' | 'luck' }
  | { kind: 'poisonOnHit' } | { kind: 'dotDuration' } | { kind: 'fightShield' } | { kind: 'lastStand' }
  | { kind: 'magicDamageTaken' } | { kind: 'gold' } | { kind: 'xp' } | { kind: 'healOnKill' }
  | { kind: 'potionHealing' } | { kind: 'salvageValue' } | { kind: 'elementResistAll' } | { kind: 'firstRoundCrit' }
  | { kind: 'infused'; element: Element } | { kind: 'warding'; element: Element }
  | { kind: 'forage' } | { kind: 'gatherRadius' } | { kind: 'pocketYield' }
  // The helmet's "mind" affixes.
  | { kind: 'critVs'; tags: Tag[] } | { kind: 'firstRoundSpeed' } | { kind: 'critTaken' } | { kind: 'shopPrices' }
  | { kind: 'partyDamage' } | { kind: 'maxHp' } | { kind: 'specialPower' } | { kind: 'targetWeight' } | { kind: 'specialCooldown' };
export type AffixDef = {
  id: string;
  name: string;
  group: Tag | 'element' | 'walking';
  source: AffixSource;
  slot: AffixSlot;
  effect: AffixEffect;
  /** Rolled value range in display units (15 = 15%, 1 = +1 Speed, 3 = 3 m); absent when fixed. */
  range?: { min: number; max: number };
  unit?: 'pct' | 'flat' | 'm';
  /** Counts once per party (gold) or once per roster (walking), at its best value. */
  scope?: 'party' | 'roster';
  /** Relative chance on a random roll (loot, rerolls); 1 when absent. */
  weight?: number;
};

export const affixes: AffixDef[] = [
  // Monster parts, enemy tag by enemy tag (id, effect and value from affixes.csv).
  {
    id: 'hunter',
    name: 'Hunter',
    group: 'beast',
    source: { kind: 'part', partId: 'fangOrHorn' },
    slot: 'weapon',
    effect: { kind: 'damageVs', tags: ['beast'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'thickHide',
    name: 'Thick hide',
    group: 'beast',
    source: { kind: 'part', partId: 'fangOrHorn' },
    slot: 'armourOffhand',
    effect: { kind: 'damageFrom', tags: ['beast'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'swift',
    name: 'Swift',
    group: 'bird',
    source: { kind: 'part', partId: 'feather' },
    slot: 'weapon',
    effect: { kind: 'stat', stat: 'speed' },
    // Speed points are stronger on the clock, so the affix rolls lower.
    range: { min: 1, max: 2 },
    unit: 'flat',
  },
  {
    id: 'light',
    name: 'Light',
    group: 'bird',
    source: { kind: 'part', partId: 'feather' },
    slot: 'armourOffhand',
    effect: { kind: 'stat', stat: 'evasion' },
    range: { min: 2, max: 6 },
    unit: 'pct',
  },
  {
    id: 'venomous',
    name: 'Venomous',
    group: 'vermin',
    source: { kind: 'part', partId: 'venomSac' },
    slot: 'weapon',
    effect: { kind: 'poisonOnHit' },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'antivenom',
    name: 'Antivenom',
    group: 'vermin',
    source: { kind: 'part', partId: 'venomSac' },
    slot: 'armourOffhand',
    effect: { kind: 'dotDuration' },
    range: { min: 30, max: 60 },
    unit: 'pct',
  },
  {
    id: 'sundering',
    name: 'Sundering',
    group: 'carapace',
    source: { kind: 'part', partId: 'chitin' },
    slot: 'weapon',
    effect: { kind: 'damageVs', tags: ['carapace', 'construct'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'bulwark',
    name: 'Bulwark',
    group: 'carapace',
    source: { kind: 'part', partId: 'chitin' },
    slot: 'armourOffhand',
    effect: { kind: 'fightShield' },
    range: { min: 3, max: 8 },
    unit: 'pct',
  },
  {
    id: 'hallowed',
    name: 'Hallowed',
    group: 'undead',
    source: { kind: 'part', partId: 'graveDust' },
    slot: 'weapon',
    effect: { kind: 'damageVs', tags: ['undead'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'unyielding',
    name: 'Unyielding',
    group: 'undead',
    source: { kind: 'part', partId: 'graveDust' },
    slot: 'armourOffhand',
    effect: { kind: 'lastStand' },
    range: { min: 50, max: 100 },
    unit: 'pct',
  },
  {
    id: 'spectral',
    name: 'Spectral',
    group: 'spirit',
    source: { kind: 'part', partId: 'ectoplasm' },
    slot: 'weapon',
    effect: { kind: 'damageVs', tags: ['spirit'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'spiritWard',
    name: 'Spirit ward',
    group: 'spirit',
    source: { kind: 'part', partId: 'ectoplasm' },
    slot: 'armourOffhand',
    effect: { kind: 'magicDamageTaken' },
    range: { min: 8, max: 20 },
    unit: 'pct',
  },
  {
    id: 'plunderer',
    name: 'Plunderer',
    group: 'goblinoid',
    source: { kind: 'part', partId: 'goblinEar' },
    slot: 'weapon',
    effect: { kind: 'gold' },
    range: { min: 5, max: 15 },
    unit: 'pct',
    scope: 'party',
  },
  {
    id: 'lucky',
    name: 'Lucky',
    group: 'goblinoid',
    source: { kind: 'part', partId: 'goblinEar' },
    slot: 'armourOffhand',
    effect: { kind: 'stat', stat: 'luck' },
    range: { min: 1, max: 4 },
    unit: 'flat',
  },
  {
    id: 'veteran',
    name: 'Veteran',
    group: 'humanoid',
    source: { kind: 'part', partId: 'tatteredInsignia' },
    slot: 'weapon',
    effect: { kind: 'xp' },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'soldiers',
    name: "Soldier's",
    group: 'humanoid',
    source: { kind: 'part', partId: 'tatteredInsignia' },
    slot: 'armourOffhand',
    effect: { kind: 'damageFrom', tags: ['humanoid'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'bloodthirsty',
    name: 'Bloodthirsty',
    group: 'brute',
    source: { kind: 'part', partId: 'bruteBlood' },
    slot: 'weapon',
    effect: { kind: 'healOnKill' },
    range: { min: 2, max: 5 },
    unit: 'pct',
  },
  {
    id: 'potionAffinity',
    name: 'Potion affinity',
    group: 'brute',
    source: { kind: 'part', partId: 'bruteBlood' },
    slot: 'armourOffhand',
    effect: { kind: 'potionHealing' },
    range: { min: 15, max: 35 },
    unit: 'pct',
  },
  {
    id: 'tinkered',
    name: 'Tinkered',
    group: 'construct',
    source: { kind: 'part', partId: 'cog' },
    slot: 'weapon',
    effect: { kind: 'salvageValue' },
    range: { min: 20, max: 50 },
    unit: 'pct',
  },
  {
    id: 'reinforced',
    name: 'Reinforced',
    group: 'construct',
    source: { kind: 'part', partId: 'cog' },
    slot: 'armourOffhand',
    effect: { kind: 'damageFrom', tags: ['construct', 'brute'] },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'dragonSlayer',
    name: 'Dragon-slayer',
    group: 'dragon',
    source: { kind: 'part', partId: 'scale' },
    slot: 'weapon',
    effect: { kind: 'damageVs', tags: ['dragon'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'dragonhide',
    name: 'Dragonhide',
    group: 'dragon',
    source: { kind: 'part', partId: 'scale' },
    slot: 'armourOffhand',
    effect: { kind: 'elementResistAll' },
    range: { min: 5, max: 12 },
    unit: 'pct',
  },
  {
    id: 'opener',
    name: 'Opener',
    group: 'caster',
    source: { kind: 'part', partId: 'ritualCandle' },
    slot: 'weapon',
    effect: { kind: 'firstRoundCrit' },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'nullAffix',
    name: 'Null',
    group: 'caster',
    source: { kind: 'part', partId: 'ritualCandle' },
    slot: 'armourOffhand',
    effect: { kind: 'damageFrom', tags: ['caster'] },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },

  // Helmets, the "mind" slot: each monster part's third affix (doc/design/families/, Helmets).
  {
    id: 'predatorsEye',
    name: "Predator's eye",
    group: 'beast',
    source: { kind: 'part', partId: 'fangOrHorn' },
    slot: 'helmet',
    effect: { kind: 'critVs', tags: ['beast'] },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'farSight',
    name: 'Far sight',
    group: 'bird',
    source: { kind: 'part', partId: 'feather' },
    slot: 'helmet',
    effect: { kind: 'firstRoundSpeed' },
    range: { min: 2, max: 5 },
    unit: 'flat',
  },
  {
    id: 'purifying',
    name: 'Purifying',
    group: 'vermin',
    source: { kind: 'part', partId: 'venomSac' },
    slot: 'helmet',
    effect: { kind: 'dotDuration' },
    range: { min: 20, max: 40 },
    unit: 'pct',
  },
  {
    id: 'coolHead',
    name: 'Steady head',
    group: 'carapace',
    source: { kind: 'part', partId: 'chitin' },
    slot: 'helmet',
    effect: { kind: 'critTaken' },
    range: { min: 30, max: 60 },
    unit: 'pct',
  },
  {
    id: 'unafraid',
    name: 'Unafraid',
    group: 'undead',
    source: { kind: 'part', partId: 'graveDust' },
    slot: 'helmet',
    effect: { kind: 'damageFrom', tags: ['undead'] },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'clearMind',
    name: 'Clear mind',
    group: 'spirit',
    source: { kind: 'part', partId: 'ectoplasm' },
    slot: 'helmet',
    effect: { kind: 'magicDamageTaken' },
    range: { min: 5, max: 15 },
    unit: 'pct',
  },
  {
    id: 'haggler',
    name: 'Haggler',
    group: 'goblinoid',
    source: { kind: 'part', partId: 'goblinEar' },
    slot: 'helmet',
    effect: { kind: 'shopPrices' },
    range: { min: 5, max: 12 },
    unit: 'pct',
    scope: 'roster',
  },
  {
    id: 'commander',
    name: 'Commander',
    group: 'humanoid',
    source: { kind: 'part', partId: 'tatteredInsignia' },
    slot: 'helmet',
    effect: { kind: 'partyDamage' },
    range: { min: 3, max: 8 },
    unit: 'pct',
    scope: 'party',
  },
  {
    id: 'thickSkull',
    name: 'Thick skull',
    group: 'brute',
    source: { kind: 'part', partId: 'bruteBlood' },
    slot: 'helmet',
    effect: { kind: 'maxHp' },
    range: { min: 4, max: 10 },
    unit: 'pct',
  },
  {
    id: 'focusLens',
    name: 'Focus lens',
    group: 'construct',
    source: { kind: 'part', partId: 'cog' },
    slot: 'helmet',
    effect: { kind: 'specialPower' },
    range: { min: 10, max: 25 },
    unit: 'pct',
  },
  {
    id: 'dragonsGaze',
    name: "Dragon's gaze",
    group: 'dragon',
    source: { kind: 'part', partId: 'scale' },
    slot: 'helmet',
    effect: { kind: 'targetWeight' },
    range: { min: 15, max: 30 },
    unit: 'pct',
  },
  {
    id: 'arcane',
    name: 'Arcane',
    group: 'caster',
    source: { kind: 'part', partId: 'ritualCandle' },
    slot: 'helmet',
    effect: { kind: 'specialCooldown' },
    range: { min: 15, max: 15 },
    unit: 'pct',
    weight: 0.25,
  },

  // Elemental stones: Infused on offensive pieces, Warding on defensive ones.
  ...ELEMENTS.map((element): AffixDef => ({
    id: `infused${element[0].toUpperCase()}${element.slice(1)}`,
    name: `${elementInfo[element].name}-infused`,
    group: 'element',
    source: { kind: 'element', element },
    slot: 'weapon',
    effect: { kind: 'infused', element },
  })),
  ...ELEMENTS.map((element): AffixDef => ({
    id: `warding${element[0].toUpperCase()}${element.slice(1)}`,
    name: `${elementInfo[element].name} warding`,
    group: 'element',
    source: { kind: 'element', element },
    slot: 'armourOffhand',
    effect: { kind: 'warding', element },
    range: { min: 15, max: 30 },
    unit: 'pct',
  })),

  // Loot-only walking affixes, counted once per roster at their best value.
  {
    id: 'foragers',
    name: "Forager's",
    group: 'walking',
    source: { kind: 'loot' },
    slot: 'any',
    effect: { kind: 'forage' },
    range: { min: 5, max: 15 },
    unit: 'pct',
    scope: 'roster',
  },
  {
    id: 'wanderers',
    name: "Wanderer's",
    group: 'walking',
    source: { kind: 'loot' },
    slot: 'any',
    effect: { kind: 'gatherRadius' },
    range: { min: 3, max: 8 },
    unit: 'm',
    scope: 'roster',
  },
  {
    id: 'pocket',
    name: 'Pocket',
    group: 'walking',
    source: { kind: 'loot' },
    slot: 'any',
    effect: { kind: 'pocketYield' },
    range: { min: 5, max: 15 },
    unit: 'pct',
    scope: 'roster',
  },
];

export const affixById: Record<string, AffixDef> = Object.fromEntries(
  affixes.map((affix) => [affix.id, affix]),
);
