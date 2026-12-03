import { kitchenRules } from '@/content/story';

import type { Profile } from '../profile';

// Odda's kitchen (doc/design/act-one-flow-fixes-prompt.md §3): once the larder
// is done and the kitchen opens, she cooks the guild's banked meat into
// provisions — the only source of provisions — on an explicit tap. Pure
// rules, tested beside this.

/** What a cook-up would turn the banked meat into: the meat it spends and the provisions it yields (never more than banked). */
export function cookNeed(profile: Pick<Profile, 'materials' | 'story'>): { meat: number; provisions: number } {
  if (!profile.story.flags.kitchenOpen) return { meat: 0, provisions: 0 };
  const meat = profile.materials.meat ?? 0;
  return { meat, provisions: Math.floor(meat / kitchenRules.meatPerProvision) };
}

/**
 * Cooks everything banked: all the guild's meat becomes provisions at the
 * kitchen's ratio. Refuses (profile unchanged) before the kitchen is open or
 * with no meat banked.
 */
export function cookProvisions(profile: Profile): Profile {
  if (!profile.story.flags.kitchenOpen) return profile;
  const { meat, provisions } = cookNeed(profile);
  if (meat <= 0 || provisions <= 0) return profile;
  return {
    ...profile,
    materials: { ...profile.materials, meat: meat - provisions * kitchenRules.meatPerProvision, provisions: (profile.materials.provisions ?? 0) + provisions },
  };
}
