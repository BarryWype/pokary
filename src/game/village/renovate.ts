import { innRenovations } from '@/content/village';

import type { Profile } from '../profile';
import { hasWorkshop } from './build';
import { canAfford, pay } from './costs';

// The inn's renovations, bought from the tavern panel: each stage costs gold
// and materials (stone, timber) and swaps the frieze sprite in place (the box
// is identical, so nothing shifts). Locked until the workshop stands. Pure;
// the store action wraps it.

/** Bumps the inn to its next stage, paying its cost. Refuses (returns the profile unchanged) without the workshop, at the top stage or when any part of the cost is short. */
export function renovateInn(profile: Profile): Profile {
  if (!hasWorkshop(profile)) return profile;
  const next = innRenovations.find((r) => r.toTier === profile.innTier + 1);
  if (!next || !canAfford(profile, next.cost)) return profile;
  return { ...pay(profile, next.cost), innTier: next.toTier };
}
