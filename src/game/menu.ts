import type { RunState } from './dungeon/types';
import type { Profile } from './profile';
import type { Recruit } from './roster/recruit';
import { cardFromSeen } from './story';
import type { StoryCardDef } from '@/content/story';

/** What the save holds, for the menu. */
type Save = { profile: Profile | null; run: RunState | null; offer: Recruit[] | null };

/** Whether there is anything to lose: a guild, or a new player's offer already drawn. */
export const hasProgress = (save: Save) => !!save.profile || !!save.offer;

/**
 * The menu's first button: Resume when it was opened mid-game (it closes the
 * menu), Continue when a save has progress, nothing when there is none.
 */
export function menuLead(save: Save, fromGame: boolean): 'resume' | 'continue' | null {
  if (fromGame) return 'resume';
  return hasProgress(save) ? 'continue' : null;
}

/** The story cards already shown, in order, for "Replay the story so far" (no state changes). */
export const storyReplay = (save: Save): StoryCardDef[] =>
  save.profile ? save.profile.story.seenCards.map(cardFromSeen).filter((c): c is StoryCardDef => !!c) : [];

