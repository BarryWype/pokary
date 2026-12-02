import { storyRules } from '@/content/story';

import { tavernOffer, type Profile } from '../profile';

// Odda's larder (doc/design/act-one-part-2-prompt.md §3): the guild hands over
// banked provisions at the tavern, an explicit tap, until the goal is met and
// her kitchen opens. Pure rules, tested beside this.

/** What the larder still needs, and what the guild can hand over right now (never more than needed). */
export function larderNeed(profile: Pick<Profile, 'materials' | 'story'>): { needed: number; give: number; done: boolean } {
  const { delivered, done } = profile.story.quests.larder;
  const needed = Math.max(0, storyRules.larderGoal - delivered);
  return { needed, give: done ? 0 : Math.min(needed, profile.materials.provisions ?? 0), done };
}

/**
 * Hands provisions over to Odda: everything banked, up to what's still
 * needed. At the goal the larder is done, the kitchen opens (once), the
 * wanderers at the door stop coming, and the hiring row rolls a fresh offer
 * so it isn't empty right after the kitchen opens. Refuses (profile
 * unchanged) when there's nothing to give or the larder is already full.
 */
export function deliverLarder(profile: Profile): Profile {
  const { give, done } = larderNeed(profile);
  if (give <= 0 || done) return profile;
  const delivered = profile.story.quests.larder.delivered + give;
  const larder = { delivered, done: delivered >= storyRules.larderGoal };
  const flags = larder.done ? { ...profile.story.flags, kitchenOpen: true } : profile.story.flags;
  const recruits = larder.done ? { ...profile.story.recruits, wanderer: null, wandererAt: null } : profile.story.recruits;
  const offer = larder.done ? tavernOffer(profile.seed, profile.runsPlayed) : profile.tavern.offer;
  const tavern = larder.done ? { offer, hired: offer.map(() => false) } : profile.tavern;
  return {
    ...profile,
    materials: { ...profile.materials, provisions: (profile.materials.provisions ?? 0) - give },
    story: { ...profile.story, flags, quests: { ...profile.story.quests, larder }, recruits },
    tavern,
  };
}
