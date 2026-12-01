import { healRules } from '@/content/heal';

import { heroStats } from '../team/team';
import type { Profile } from '../profile';

// Healing at the inn (doc/design/act-one-part-1-prompt.md §5): wounds are the
// HP a hero is missing, carried between runs; Odda heals them for gold, at
// her lifelong discount once she is rescued. Pure rules, tested beside this.

/** A hero's wounds: HP missing (0 or missing means full health). */
export const woundsOf = (profile: Pick<Profile, 'wounds'>, heroId: string): number => profile.wounds[heroId] ?? 0;

/** A hero's max HP with their current gear and level. */
export const maxHpOf = (profile: Pick<Profile, 'roster'>, heroId: string): number => {
  const hero = profile.roster.heroes.find((h) => h.id === heroId);
  return hero ? heroStats(profile.roster, hero).hp : 0;
};

/** The HP a hero carries into the next run: max HP minus wounds, at least 0. */
export const carriedHp = (profile: Pick<Profile, 'roster' | 'wounds'>, heroId: string): number => Math.max(0, maxHpOf(profile, heroId) - woundsOf(profile, heroId));

/** A hero whose wounds reach their max HP is knocked out and can't join the squad. */
export const isKnockedOut = (profile: Pick<Profile, 'roster' | 'wounds'>, heroId: string): boolean => maxHpOf(profile, heroId) > 0 && woundsOf(profile, heroId) >= maxHpOf(profile, heroId);

/** How many of the guild's heroes are wounded / knocked out (the tavern row's state). */
export const woundCounts = (profile: Pick<Profile, 'roster' | 'wounds'>): { wounded: number; knockedOut: number } => {
  let wounded = 0;
  let knockedOut = 0;
  for (const hero of profile.roster.heroes) {
    if (woundsOf(profile, hero.id) > 0) wounded++;
    if (isKnockedOut(profile, hero.id)) knockedOut++;
  }
  return { wounded, knockedOut };
};

const priceOf = (full: number, profile: { story: Profile['story'] }): number => {
  if (full <= 0) return 0;
  // Odda's discount is for life once she's rescued: it doesn't follow the bridge, which later parts close.
  const discount = profile.story.flags.oddaRescued ? healRules.oddaDiscount : 0;
  return Math.max(healRules.minPerHero, Math.ceil(full * (1 - discount)));
};

/** Healing one hero: the full price and what Odda actually charges. */
export function healCost(profile: Pick<Profile, 'roster' | 'wounds' | 'story'>, heroId: string): { full: number; price: number } {
  const missing = woundsOf(profile, heroId);
  const full = missing <= 0 ? 0 : Math.max(healRules.minPerHero, Math.ceil(healRules.goldPerHp * missing));
  return { full, price: priceOf(full, profile) };
}

/** Healing the whole guild: the summed full price and the discounted price. */
export function healAllCost(profile: Pick<Profile, 'roster' | 'wounds' | 'story'>): { full: number; price: number } {
  let full = 0;
  for (const hero of profile.roster.heroes) full += healCost(profile, hero.id).full;
  return { full, price: priceOf(full, profile) };
}

/** Heals one hero for gold: refuses (profile unchanged) when gold is short or there is nothing to heal. */
export function healHero(profile: Profile, heroId: string): Profile {
  const { price } = healCost(profile, heroId);
  if (price <= 0 || profile.gold < price) return profile;
  return { ...profile, gold: profile.gold - price, wounds: { ...profile.wounds, [heroId]: 0 } };
}

/** Heals every wounded hero for gold: refuses (profile unchanged) when gold is short or nobody is wounded. */
export function healAll(profile: Profile): Profile {
  const { price } = healAllCost(profile);
  if (price <= 0 || profile.gold < price) return profile;
  const wounds = { ...profile.wounds };
  for (const hero of profile.roster.heroes) if (wounds[hero.id] > 0) wounds[hero.id] = 0;
  return { ...profile, gold: profile.gold - price, wounds };
}
