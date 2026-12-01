import { oddaTeaseLines, storyCards, type StoryCardDef } from '@/content/story';

import { createRng } from './generation/rng';
import type { RunState } from './dungeon/types';

// Act I's story state (doc/design/act-one-part-1-prompt.md §1): the beats
// reached, and the story cards already shown. Pure: every function takes the
// state (or the profile) and returns the next.

export type StoryState = {
  /** Beats reached; each set once. */
  flags: { escaped: boolean; cellarCleared: boolean; oddaRescued: boolean };
  /** Story cards already shown, so none plays twice after a restart: the id of a static card (content/story.ts), or the whole card for a generated one (the escape names the offer). */
  seenCards: string[];
};

/** A new guild's story: nothing reached, nothing seen. */
export const newStory = (): StoryState => ({ flags: { escaped: false, cellarCleared: false, oddaRescued: false }, seenCards: [] });

export type StoryBeat = 'escape' | 'cellar' | 'trail' | 'odda';

/** The furthest beat reached. */
export const storyBeat = (profile: { story: StoryState }): StoryBeat =>
  profile.story.flags.oddaRescued ? 'odda' : profile.story.flags.cellarCleared ? 'trail' : profile.story.flags.escaped ? 'cellar' : 'escape';

/**
 * The story after a banked run: a won run in a story location sets its flag
 * (the cellar's boss clears the cellar, the trail's camp rescues Odda);
 * left and wiped runs set nothing.
 */
export function storyAfterRun(story: StoryState, run: Pick<RunState, 'status' | 'map'>): StoryState {
  if (run.status !== 'won') return story;
  const flag = run.map.locationId === 'tavernCellar' ? ('cellarCleared' as const) : run.map.locationId === 'goblinTrail' ? ('oddaRescued' as const) : null;
  if (!flag || story.flags[flag]) return story;
  return { ...story, flags: { ...story.flags, [flag]: true } };
}

/** The seenCards entry for a card: its id when it is static in content, the card itself when generated. */
export const seenEntry = (card: StoryCardDef): string => (storyCards[card.id] ? card.id : JSON.stringify(card));

/** Resolves a seenCards entry back to its card, for "Replay the story so far". */
export const cardFromSeen = (entry: string): StoryCardDef | null => (entry.startsWith('{') ? (JSON.parse(entry) as StoryCardDef) : (storyCards[entry] ?? null));

/** Records a card as shown (once). */
export const markCardSeen = (story: StoryState, card: StoryCardDef): StoryState => {
  const entry = seenEntry(card);
  return story.seenCards.includes(entry) ? story : { ...story, seenCards: [...story.seenCards, entry] };
};

/** One of Odda's teasing lines when the guild can pay for healing, picked by seed. */
export const teaseLine = (seed: string): string => oddaTeaseLines[createRng(`${seed}|tease`).int(0, oddaTeaseLines.length - 1)];
