import { gearProfiles } from '@/content/equipment';
import { families, familyRules } from '@/content/families';
import { heroClasses } from '@/content/heroes';
import { itemById } from '@/content/lookup';

import type { FamilyId } from '@/content/families';
import type { GearDef, GearInstance, HeroState, Roster } from '../types';

// Pure family rules (doc/design/families/): counting a party's team tags and
// the levels they reach.

export type FamilyCounts = Partial<Record<FamilyId, number>>;

const add = (counts: FamilyCounts, family: FamilyId, tags: number): void => {
  if (tags > 0) counts[family] = (counts[family] ?? 0) + tags;
};

const gearDefOf = (gear: GearInstance): GearDef => itemById[gear.itemId] as GearDef;

/** One family tag with where it came from. */
export type HeroFamilyTag = {
  family: FamilyId;
  count: number;
  source: 'class' | 'gear';
};

/** The hero's family tags one by one, with their source (see heroFamilyTags for the sums). */
export function heroFamilyTagSources(save: Pick<Roster, 'gear'>, hero: HeroState): HeroFamilyTag[] {
  const heroClass = heroClasses[hero.classId];
  const tags: HeroFamilyTag[] = [{ family: heroClass.familyTag, count: 1, source: 'class' }];
  for (const slot of ['helmet', 'weapon', 'armor', 'offhand'] as const) {
    const uid = hero.equipment[slot];
    const gear = uid ? save.gear.find((g) => g.uid === uid) : undefined;
    if (!gear) continue;
    for (const tag of gearFamilyTags(gearDefOf(gear))) tags.push({ family: tag.family, count: tag.count, source: 'gear' });
  }
  return tags;
}

/** A piece's family tags: its type's (2 on a two-handed weapon, 1 + a second family's 1 on a one-handed one). */
export function gearFamilyTags(item: Pick<GearDef, 'gearType'>): { family: FamilyId; count: number }[] {
  const tags: { family: FamilyId; count: number }[] = [];
  if (item.gearType) {
    const profile = gearProfiles[item.gearType];
    tags.push({ family: profile.familyTag, count: profile.twoHanded ? 2 : 1 });
    if (profile.secondFamily) tags.push({ family: profile.secondFamily, count: 1 });
  }
  return tags;
}

/** The family counts of a list of tags. */
export function familyCountsOf(tags: HeroFamilyTag[]): FamilyCounts {
  const counts: FamilyCounts = {};
  for (const tag of tags) add(counts, tag.family, tag.count);
  return counts;
}

/** The family tags one hero contributes: their class's tag, and their gear's. */
export function heroFamilyTags(save: Pick<Roster, 'gear'>, hero: HeroState): FamilyCounts {
  return familyCountsOf(heroFamilyTagSources(save, hero));
}

/** The family tags a whole party contributes, summed over the heroes found in the roster. */
export function partyFamilies(save: Pick<Roster, 'heroes' | 'gear'>, heroIds: string[]): FamilyCounts {
  const counts: FamilyCounts = {};
  const byId = new Map(save.heroes.map((hero) => [hero.id, hero]));
  for (const id of heroIds) {
    const hero = byId.get(id);
    if (!hero) continue;
    for (const [family, tags] of Object.entries(heroFamilyTags(save, hero)) as [FamilyId, number][]) {
      add(counts, family, tags);
    }
  }
  return counts;
}

/** How many of the level thresholds (2, 4, 6) the count reaches: 0 to 3. */
export function familyLevel(count: number): number {
  return familyRules.levels.filter((threshold) => count >= threshold).length;
}

/** A party's family levels (1 to 3), for the families that reached level 1. */
export type FamilyLevels = Partial<Record<FamilyId, number>>;

export function familyLevels(counts: FamilyCounts): FamilyLevels {
  const levels: FamilyLevels = {};
  for (const [family, count] of Object.entries(counts) as [FamilyId, number][]) {
    const level = familyLevel(count);
    if (level > 0) levels[family] = level;
  }
  return levels;
}

/** The party's families that reached level 1, strongest first, then in `families` order. */
export function activeFamilies(counts: FamilyCounts): { family: FamilyId; count: number; level: number }[] {
  const order = new Map(families.map((family, i) => [family.id, i]));
  return (Object.entries(counts) as [FamilyId, number][])
    .map(([family, count]) => ({ family, count, level: familyLevel(count) }))
    .filter((entry) => entry.level >= 1)
    .sort((a, b) => b.count - a.count || order.get(a.family)! - order.get(b.family)!);
}

/** A family the party carries: its tags, the level they reach (0 to 3) and the tags still missing for the next level (0 at level 3). */
export type FamilyProgress = { family: FamilyId; count: number; level: number; toNext: number };

/** Every family the party carries, most tags first, then in `families` order. */
export function familyProgress(counts: FamilyCounts): FamilyProgress[] {
  const order = new Map(families.map((family, i) => [family.id, i]));
  return (Object.entries(counts) as [FamilyId, number][])
    .map(([family, count]) => {
      const level = familyLevel(count);
      const next = familyRules.levels[level];
      return { family, count, level, toNext: next === undefined ? 0 : next - count };
    })
    .sort((a, b) => b.count - a.count || order.get(a.family)! - order.get(b.family)!);
}

/** Per family, the most tags any party of `size` heroes from the roster carries, as they are equipped now. */
export function bestPartyCounts(save: Pick<Roster, 'heroes' | 'gear'>, size: number): FamilyCounts {
  const perHero = save.heroes.map((hero) => heroFamilyTags(save, hero));
  const best: FamilyCounts = {};
  for (const { id } of families) {
    const top = perHero.map((counts) => counts[id] ?? 0).sort((a, b) => b - a).slice(0, size);
    add(best, id, top.reduce((sum, tags) => sum + tags, 0));
  }
  return best;
}

/** A family's meter: the tags carried against the next level's threshold ("2/4"), or the top one once maxed; `fill` is the share of that target reached. */
export type FamilyMeter = { count: number; level: number; target: number; fill: number };

export function familyMeter(count: number): FamilyMeter {
  const level = familyLevel(count);
  const levels = familyRules.levels;
  const target = levels[level] ?? levels[levels.length - 1];
  return { count, level, target, fill: Math.min(1, count / target) };
}

/** How one family's tags move when the gear changes, and the levels on either side. */
export type FamilyChange = { family: FamilyId; before: number; after: number; levelBefore: number; levelAfter: number };

/** A change reaches a level (`unlock`), drops one (`break`), or only moves the tag count (`count`). */
export function familyChangeKind(change: FamilyChange): 'unlock' | 'break' | 'count' {
  if (change.levelAfter > change.levelBefore) return 'unlock';
  if (change.levelAfter < change.levelBefore) return 'break';
  return 'count';
}

/** The families whose tags differ between two counts: level gains first, then level losses, then the rest, each in `families` order. */
export function familyChanges(before: FamilyCounts, after: FamilyCounts): FamilyChange[] {
  const rank = { unlock: 0, break: 1, count: 2 };
  return families
    .map(({ id }) => {
      const b = before[id] ?? 0;
      const a = after[id] ?? 0;
      return { family: id, before: b, after: a, levelBefore: familyLevel(b), levelAfter: familyLevel(a) };
    })
    .filter((change) => change.before !== change.after)
    .sort((x, y) => rank[familyChangeKind(x)] - rank[familyChangeKind(y)]);
}

/** Whose tags an equip preview sums: the squad when the hero is in it, else the hero alone. */
export function previewHeroIds(squad: { heroId: string }[], heroId: string): { heroIds: string[]; inSquad: boolean } {
  const inSquad = squad.some((slot) => slot.heroId === heroId);
  return inSquad ? { heroIds: squad.map((slot) => slot.heroId), inSquad } : { heroIds: [heroId], inSquad };
}

/** The family changes from one roster to another (an equip tried out), over the given heroes. */
export function equipFamilyChanges(before: Pick<Roster, 'heroes' | 'gear'>, after: Pick<Roster, 'heroes' | 'gear'>, heroIds: string[]): FamilyChange[] {
  return familyChanges(partyFamilies(before, heroIds), partyFamilies(after, heroIds));
}
