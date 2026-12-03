import { workshopRules } from '@/content/story';

import type { Profile } from '../profile';
import { hasWorkshop } from './build';
import { canAfford, pay } from './costs';

// The workshop's first use (doc/design/act-one-flow-fixes-prompt.md §8): a
// torch bundle, timber now for torches on the next woods or ravine run. Pure;
// the store action wraps this.

/**
 * Makes a torch bundle at the workshop: pays its timber and one bundle waits
 * (`profile.torchBundle`), spent by the next woods or ravine run. Refuses
 * (profile unchanged) without the workshop, when the timber is short, or when
 * a bundle is already waiting.
 */
export function makeTorchBundle(profile: Profile): Profile {
  if (!hasWorkshop(profile) || profile.torchBundle) return profile;
  if (!canAfford(profile, { gold: 0, timber: workshopRules.torchBundle.timber })) return profile;
  const paid = pay(profile, { gold: 0, timber: workshopRules.torchBundle.timber });
  return { ...paid, torchBundle: true };
}
