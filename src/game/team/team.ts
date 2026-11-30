import { heroClasses, xpRules, xpToNextLevel } from '@/content/heroes';
import { affinityRules, castingPenalty, classAffinities, type Affinity } from '@/content/equipment';
import { familyEffectRules } from '@/content/families';
import { gearName, itemById } from '@/content/lookup';
import { traitById } from '@/content/traits';

import type { GearKeywordEntry, PartyMember } from '../expeditions/simulate';
import { heroFamilyTagSources } from '../families/families';
import { affixEffects, infusedElement } from '../gear/affixes';
import { gearStats, SCALING_KEYS } from '../gear/stats';
import { classDamageStat, pieceDamageStat } from '../equipment/damageStat';
import type { Ability, ArmourType, ConsumableDef, DamageStat, GearDef, GearType, HelmetType, HeroState, Keyword, Roster, Stats, WeaponType } from '../types';
import { baseHeroStats, STAT_KEYS } from './stats';

const GEAR_SLOTS = ['helmet', 'weapon', 'armor', 'offhand'] as const;

export function equippedGear(roster: Pick<Roster, 'gear'>, hero: HeroState) {
  return GEAR_SLOTS.map((slot) => roster.gear.find((g) => g.uid === hero.equipment[slot])).filter((g) => g !== undefined);
}

/**
 * The keywords of the hero's helmet, weapon, armour and off-hand; magic pieces
 * marked. An affix's keyword doubles the piece's own (strong).
 */
export function gearKeywordsOf(roster: Pick<Roster, 'gear'>, hero: HeroState): GearKeywordEntry[] {
  return GEAR_SLOTS.flatMap((slot) => {
    const gear = roster.gear.find((g) => g.uid === hero.equipment[slot]);
    if (!gear) return [];
    const item = itemById[gear.itemId] as GearDef;
    const magic = pieceDamageStat(item, hero.classId, hero.roll) === 'magic';
    return item.keywords.map((keyword: Keyword) => ({ keyword, magic }));
  });
}

/** The hero's class abilities and the effects of their personal trait. */
export const heroAbilities = (hero: HeroState): Ability[] => [
  ...heroClasses[hero.classId].abilities,
  ...(traitById[hero.trait]?.effects ?? []),
];

/** A healing consumable by id, or null: only these go in the Alchemist's second slot. */
export function healingPotion(itemId: string): ConsumableDef | null {
  const item = itemById[itemId];
  return item?.slot === 'consumable' && item.when === 'lowHp' && item.heal !== undefined ? item : null;
}

/** Whether the hero's class has the second, potion-only slot (the Alchemist). */
export const hasPotionSlot = (hero: HeroState) => heroClasses[hero.classId].abilities.some((a) => a.kind === 'potionSlot');

/** Favoured, usable or unfit: weapons, armour and helmets by class, off-hands always usable. */
export function affinityOf(classId: HeroState['classId'], gearType: GearType | undefined): Affinity {
  if (!gearType) return 'usable';
  const table = classAffinities[classId] as Partial<Record<WeaponType | ArmourType | HelmetType, Affinity>>;
  return table[gearType as WeaponType | ArmourType | HelmetType] ?? 'usable';
}

/**
 * Base stats (class, level, roll) + gear: the dice factor and affinity
 * multiply the scaling stats only, the extras stay flat; mail and plate cast a
 * penalty on Magic unless favoured. Then affix stats and traits.
 */
export function heroStats(roster: Pick<Roster, 'gear'>, hero: HeroState): Stats {
  const stats = baseHeroStats(hero.classId, hero.level, hero.roll);
  let penalty = 0;
  const worn = equippedGear(roster, hero);
  for (const gear of worn) {
    const item = itemById[gear.itemId] as GearDef;
    const affinity = affinityOf(hero.classId, item.gearType);
    const values = gearStats(gear);
    // A flask's Power counts as the wielder's class damage stat.
    const wielderStat = item.damageStat === 'wielder' ? classDamageStat(hero.classId, hero.roll) : null;
    for (const key of STAT_KEYS) {
      const value = values[key];
      if (!value) continue;
      const target = wielderStat && key === 'power' ? wielderStat : key;
      stats[target] += SCALING_KEYS.includes(key) ? value * affinityRules[affinity] : value;
    }
    if (values.luck) stats.luck += values.luck;
    if ((item.slot === 'armor' || item.slot === 'helmet') && affinity !== 'favoured') {
      penalty = Math.max(penalty, castingPenalty[item.gearType as ArmourType | HelmetType] ?? 0);
    }
  }
  stats.magic *= 1 - penalty;
  // Affix stats: Speed and Evasion from their affixes, Luck counts per point.
  const sums = affixEffects(worn);
  stats.speed += (sums.swift ?? 0) + (sums.fleet ?? 0);
  stats.evasion += (sums.light ?? 0) + (sums.silken ?? 0);
  stats.luck += sums.lucky ?? 0;
  // A Thick skull raises max HP by its share.
  stats.hp *= 1 + (sums.thickSkull ?? 0) / 100;
  for (const effect of heroAbilities(hero)) {
    if (effect.kind === 'statMultiplier') stats[effect.stat] *= effect.multiplier;
    else if (effect.kind === 'statAdd') stats[effect.stat] += effect.add;
    else if (effect.kind === 'patient') stats.speed += effect.speedAdd;
  }
  for (const key of [...STAT_KEYS, 'luck'] as const) stats[key] = Math.round(stats[key]);
  return stats;
}

/** The stat the hero's hits roll with: the weapon's, or the class's when unarmed. */
export function heroDamageStat(roster: Pick<Roster, 'gear'>, hero: HeroState): DamageStat {
  const weapon = roster.gear.find((g) => g.uid === hero.equipment.weapon);
  const item = weapon ? (itemById[weapon.itemId] as GearDef) : null;
  return (item ? pieceDamageStat(item, hero.classId, hero.roll) : undefined) ?? classDamageStat(hero.classId, hero.roll);
}

/** The hero as a fighter, with `hp` (full when left out). */
export function partyMember(roster: Pick<Roster, 'gear'>, hero: HeroState, hp?: number): PartyMember {
  const heroClass = heroClasses[hero.classId];
  const stats = heroStats(roster, hero);
  const piece = (slot: (typeof GEAR_SLOTS)[number]) => roster.gear.find((g) => g.uid === hero.equipment[slot]);
  const weapon = piece('weapon');
  const offhand = piece('offhand');
  const itemOf = (gear: typeof weapon) => (gear ? (itemById[gear.itemId] as GearDef) : null);
  const weaponItem = itemOf(weapon);
  const offhandItem = itemOf(offhand);
  const pieces = GEAR_SLOTS.map((slot) => itemOf(piece(slot))).flatMap((item) => (item ? [item] : []));
  const item = hero.equipment.consumable ? itemById[hero.equipment.consumable] : null;
  // A Monk's fists (no weapon, or knuckles) pierce armour.
  const fists = heroClass.abilities.some((a) => a.kind === 'fistsPierce') && (!weaponItem || weaponItem.gearType === 'knuckles');
  return {
    heroId: hero.id,
    name: hero.name,
    classId: hero.classId,
    traitId: hero.trait,
    special: hero.special,
    weaponName: weapon ? gearName(weapon) : null,
    ranged: !!weaponItem?.gearType && familyEffectRules.volley.gearTypes.includes(weaponItem.gearType),
    gearKeywords: gearKeywordsOf(roster, hero),
    affixes: affixEffects(equippedGear(roster, hero)),
    heavy: pieces.some((p) => p.heavy),
    concealed: [weaponItem, offhandItem].every((p) => !p || p.concealed),
    maxHp: stats.hp,
    hp: hp ?? stats.hp,
    power: stats.power,
    magic: stats.magic,
    damageStat: heroDamageStat(roster, hero),
    armour: stats.armour,
    resistance: stats.resistance,
    evasion: stats.evasion,
    speed: stats.speed,
    crit: stats.crit,
    luck: stats.luck,
    threat: heroClass.threat,
    resists: heroClass.resists ?? [],
    familyTags: heroFamilyTagSources(roster, hero),
    abilities: heroAbilities(hero),
    weaponElement: infusedElement(weapon) ?? infusedElement(offhand) ?? heroClass.element,
    consumable: item?.slot === 'consumable' ? item : null,
    classKeywords: fists ? [...new Set([...heroClass.keywords, 'pierce' as const])] : heroClass.keywords,
    potion: hasPotionSlot(hero) && hero.equipment.potion ? healingPotion(hero.equipment.potion) : null,
  };
}

export function addXp(hero: HeroState, amount: number): HeroState {
  // At the cap no XP is gained at all.
  if (hero.level >= xpRules.maxLevel) return hero;
  let { level, xp } = hero;
  xp += Math.round(amount);
  while (level < xpRules.maxLevel) {
    const need = xpToNextLevel(level);
    if (xp < need) break;
    xp -= need;
    level += 1;
  }
  if (level >= xpRules.maxLevel) xp = 0;
  return { ...hero, level, xp };
}
