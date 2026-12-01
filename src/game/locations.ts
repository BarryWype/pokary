import { locations, type LocationDef } from '@/content/locations';

import type { Profile } from './profile';

// Which locations the guild can set out to (doc/design/new-dungeons-prompt.md
// §4): each location's `unlock` conditions, checked against the profile.

/** Whether the location is open to this guild: no unlock, or every condition set met. */
export function isUnlocked(profile: Pick<Profile, 'cleared' | 'buildings'>, location: LocationDef): boolean {
  const { unlock } = location;
  if (!unlock) return true;
  if (unlock.clearedLocation && !(profile.cleared[unlock.clearedLocation] > 0)) return false;
  if (unlock.building && profile.buildings[unlock.building]?.state !== 'built') return false;
  return true;
}

/** Every location this guild has open. */
export const unlockedLocations = (profile: Pick<Profile, 'cleared' | 'buildings'>) => locations.filter((l) => isUnlocked(profile, l));

/** Newly unlocked locations whose glint has not been shown yet (played once, then recorded in `seenUnlocks`). Open-from-the-start locations (no unlock) never glint. */
export function newlyUnlocked(profile: Profile): string[] {
  return unlockedLocations(profile).filter((l) => l.unlock !== null && !profile.seenUnlocks.includes(l.id)).map((l) => l.id);
}

/** Records every open location as glinted. */
export function markUnlocksSeen(profile: Profile): Profile {
  const open = new Set(unlockedLocations(profile).map((l) => l.id));
  return { ...profile, seenUnlocks: [...new Set([...profile.seenUnlocks, ...open])] };
}
