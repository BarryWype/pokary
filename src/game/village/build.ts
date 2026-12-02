import { buildings as buildingDefs } from '@/content/village';

import type { Profile } from '../profile';
import { canAfford, pay } from './costs';

// The buildings that rise on rubble sites. The workshop is the key to the
// rest of the village: until it stands, the inn renovations are locked and the
// shop can't be upgraded. Builders' time is counted in dungeon rooms explored
// (profile.roomsExplored), so nothing ticks mid-run: progress shows when the
// party gets home. Pure; the store actions wrap these.

export type BuildingId = keyof typeof buildingDefs;

export type BuildingState =
  | { state: 'none' }
  | { state: 'building'; /** roomsExplored when the work began. */
    startedAt: number }
  | { state: 'built'; /** Set once the frieze has glided to it and played its reveal. */
    revealed?: boolean; /** Set once the panels have glinted the rows it unlocked. */
    unlocksShown?: boolean };

/**
 * Starts a building's work, paying its cost (gold and materials, both
 * charged). Refuses (returns the profile unchanged) when any part is short,
 * the story hasn't reached the builder (tamsinRescued), or it isn't `none`.
 * Starting the workshop is one of the cries' triggers (act-one-part-3 §2):
 * the ravine starts calling.
 */
export function startBuilding(profile: Profile, id: BuildingId): Profile {
  const def = buildingDefs[id];
  const current = profile.buildings[id];
  if (!def || current.state !== 'none') return profile;
  if (id === 'workshop' && !profile.story.flags.tamsinRescued) return profile;
  if (!canAfford(profile, def.cost)) return profile;
  const paid = pay(profile, def.cost);
  return {
    ...paid,
    // The cries: the first time the workshop's work starts, the ravine starts calling.
    story: paid.story.flags.ravineCalling ? paid.story : { ...paid.story, flags: { ...paid.story.flags, ravineCalling: true } },
    buildings: { ...paid.buildings, [id]: { state: 'building', startedAt: profile.roomsExplored } },
  };
}

/** The work's progress in explored rooms, or null while the site is still empty. Clamped at `needed`. */
export function buildProgress(profile: Profile, id: BuildingId): { done: number; needed: number } | null {
  const def = buildingDefs[id];
  const b = profile.buildings[id];
  if (!def || b.state === 'none') return null;
  if (b.state === 'built') return { done: def.buildRooms, needed: def.buildRooms };
  return { done: Math.max(0, Math.min(profile.roomsExplored - b.startedAt, def.buildRooms)), needed: def.buildRooms };
}

/** Any `building` whose time has come becomes `built`. Called at the end of `bankRun`; idempotent. */
export function settleBuildings(profile: Profile): Profile {
  let next = profile;
  for (const id of Object.keys(buildingDefs) as BuildingId[]) {
    const b = profile.buildings[id];
    if (b?.state !== 'building') continue;
    if (profile.roomsExplored - b.startedAt >= buildingDefs[id].buildRooms) {
      next = { ...next, buildings: { ...next.buildings, [id]: { state: 'built' } } };
    }
  }
  return next;
}

/** The one gate everything else reads: the workshop stands. */
export const hasWorkshop = (profile: Pick<Profile, 'buildings'>): boolean => profile.buildings.workshop?.state === 'built';

/** Marks the workshop's reveal as shown (the frieze glides to it once). */
export function markWorkshopRevealed(profile: Profile): Profile {
  const b = profile.buildings.workshop;
  if (b.state !== 'built' || b.revealed) return profile;
  return { ...profile, buildings: { ...profile.buildings, workshop: { ...b, revealed: true } } };
}

/** Marks the rows the workshop unlocked as glinted (once, on the panels). */
export function markWorkshopUnlocksShown(profile: Profile): Profile {
  const b = profile.buildings.workshop;
  if (b.state !== 'built' || b.unlocksShown) return profile;
  return { ...profile, buildings: { ...profile.buildings, workshop: { ...b, unlocksShown: true } } };
}
