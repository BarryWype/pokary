import { dungeonById } from '@/content/dungeons';
import type { FamilyId } from '@/content/families';
import { dungeonsHint, storyLocationDone } from '@/content/story';
import { locations, type LocationDef } from '@/content/locations';

import { answersMemberOf } from './expeditions/simulate';
import type { Profile } from './profile';
import { partyMember } from './team/team';
import { heroAnswers } from './threats/answers';
import { familyCount } from './threats/score';

// Which locations the guild can set out to (doc/design/new-dungeons-prompt.md
// §4, and act-one-part-1 §2): each location's `unlock` conditions, checked
// against the profile, and the Set Out list per story stage.

/** Whether the location is open to this guild: no unlock, or every condition set met. */
export function isUnlocked(profile: Pick<Profile, 'cleared' | 'buildings' | 'story'>, location: LocationDef): boolean {
  const { unlock } = location;
  if (!unlock) return true;
  if (unlock.clearedLocation && !(profile.cleared[unlock.clearedLocation] > 0)) return false;
  if (unlock.building && profile.buildings[unlock.building]?.state !== 'built') return false;
  if (unlock.flag && !profile.story.flags[unlock.flag]) return false;
  return true;
}

/** Every location this guild has open. */
export const unlockedLocations = (profile: Pick<Profile, 'cleared' | 'buildings' | 'story'>) => locations.filter((l) => isUnlocked(profile, l));

/** A one-time story location that is done (its flag is set): it disappears from Set Out. */
export const isStoryDone = (profile: Pick<Profile, 'story'>, location: LocationDef): boolean => {
  const flag = storyLocationDone[location.id];
  return location.kind === 'story' && !!flag && profile.story.flags[flag];
};

/**
 * The Set Out list per story stage. Before Act II (`actTwo` unset) only open
 * locations show — locked ones aren't shown at all, so no padlocked cards sit
 * in Act I (flow fixes §1): the cellar, the trail, the woods and the ravine.
 * Once Act II opens, the list is every location, the locked ones dimmed behind
 * their padlocks. Done story locations never show.
 */
export function setOutLocations(profile: Profile): LocationDef[] {
  if (!profile.story.flags.actTwo) return unlockedLocations(profile).filter((l) => !isStoryDone(profile, l));
  return locations.filter((l) => !isStoryDone(profile, l));
}

/** Newly unlocked locations whose glint has not been shown yet (played once, then recorded in `seenUnlocks`). Open-from-the-start locations (no unlock) never glint. */
export function newlyUnlocked(profile: Profile): string[] {
  return unlockedLocations(profile).filter((l) => l.unlock !== null && !profile.seenUnlocks.includes(l.id)).map((l) => l.id);
}

/** Records every open location as glinted. */
export function markUnlocksSeen(profile: Profile): Profile {
  const open = new Set(unlockedLocations(profile).map((l) => l.id));
  return { ...profile, seenUnlocks: [...new Set([...profile.seenUnlocks, ...open])] };
}

/** The inn's cellar, while it can be explored from the tavern (open and not yet cleared); else null. */
export function innCellar(profile: Pick<Profile, 'cleared' | 'buildings' | 'story'>): LocationDef | null {
  const cellar = locations.find((l) => l.id === 'tavernCellar');
  return cellar && isUnlocked(profile, cellar) && !isStoryDone(profile, cellar) ? cellar : null;
}

/** The one-off Dungeons pointer is due: the cellar is cleared and its cards seen, the trail not yet done, the hint not dismissed. */
export const dungeonsHintDue = (profile: Pick<Profile, 'story'>): boolean => {
  const { flags, seenCards } = profile.story;
  return flags.cellarCleared && !flags.oddaRescued && seenCards.includes('cellar-1') && !seenCards.includes(dungeonsHint.id);
};

/**
 * The foes a location can field, by id, for its Set Out card: its pools' fights
 * and bosses, a story map's camp guard instead, or an endless location's bands
 * and elite (no pool boss, there is none).
 */
export function locationFoes(location: LocationDef): string[] {
  if (location.endless) {
    const { bands, beyond, elite } = location.endless;
    return [...new Set([...bands.flatMap((band) => band.flatMap((e) => e.mobs.map((m) => m.mobId))), ...beyond.map((m) => m.mobId), ...elite.enemies])];
  }
  const foes = location.pools.flatMap((id) => {
    const d = dungeonById[id];
    return [...d.encounters.flatMap((e) => (e.type === 'fight' ? e.mobs.map((m) => m.mobId) : [])), d.boss.id];
  });
  // A story map's camp shows its own guard, not the pool's boss.
  if (location.endRoom) foes.push(...location.endRoom.enemies);
  return [...new Set(foes)];
}

/** How many tags of a family the guild's current squad brings (class, gear and bonuses), as a level 1 threat counts them. */
export function squadFamilyTags(profile: Pick<Profile, 'roster' | 'squad'>, family: FamilyId): number {
  const answers = profile.squad.flatMap((slot) => {
    const hero = profile.roster.heroes.find((h) => h.id === slot.heroId);
    return hero ? [heroAnswers(answersMemberOf(partyMember(profile.roster, hero)))] : [];
  });
  return familyCount(answers, family, 1);
}
