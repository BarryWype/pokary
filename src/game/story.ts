import { escapeVoice, oddaTeaseLines, storyCards, storyRules, type StoryCardDef } from '@/content/story';

import { createRng } from './generation/rng';
import type { RunState } from './dungeon/types';
import type { Recruit } from './roster/recruit';

// Act I's story state (doc/design/act-one-part-1-prompt.md §1, part 2 §8):
// the beats reached, the quests underway, the recruits offered, and the story
// cards already shown. Pure: every function takes the state (or the profile)
// and returns the next.

export type StoryState = {
  /** Beats reached; each set once. */
  flags: { escaped: boolean; cellarCleared: boolean; oddaRescued: boolean; kitchenOpen: boolean; tamsinHeard: boolean; tamsinRescued: boolean; ravineCalling: boolean; ravineHeard: boolean; ravineLockpick: boolean; marrowRescued: boolean };
  /** The story quests underway: Odda's larder (provisions delivered to her). */
  quests: { larder: { delivered: number; done: boolean } };
  /** The story recruits: the free one after the first woods run, and the wanderers at the inn's door. */
  recruits: { firstOffered: boolean; /** roomsExplored at which the next wanderer appears (null when none is due). */
    wandererAt: number | null; /** The wanderer waiting at the door, until hired or replaced. */
    wanderer: Recruit | null };
  /** Story cards already shown, so none plays twice after a restart: the id of a static card (content/story.ts), or the whole card for a generated one (the escape names the offer). */
  seenCards: string[];
};

/** A new guild's story: nothing reached, nothing seen. */
export const newStory = (): StoryState => ({
  flags: { escaped: false, cellarCleared: false, oddaRescued: false, kitchenOpen: false, tamsinHeard: false, tamsinRescued: false, ravineCalling: false, ravineHeard: false, ravineLockpick: false, marrowRescued: false },
  quests: { larder: { delivered: 0, done: false } },
  recruits: { firstOffered: false, wandererAt: null, wanderer: null },
  seenCards: [],
});

export type StoryBeat = 'escape' | 'cellar' | 'trail' | 'odda' | 'woods' | 'kitchen' | 'ravine';

/**
 * The earliest unfinished step. The ravine and the kitchen can open in either
 * order (the cries may sound before the larder fills, or after), so the two
 * overlap: the ravine is the earlier step of the design's list (§3.4 before
 * §3.6), so it wins while Marrow waits, even if the kitchen is open too.
 */
export const storyBeat = (profile: { story: StoryState }): StoryBeat => {
  const { flags, quests } = profile.story;
  if (!flags.escaped) return 'escape';
  if (!flags.cellarCleared) return 'cellar';
  if (!flags.oddaRescued) return 'trail';
  if (flags.ravineHeard && !flags.marrowRescued) return 'ravine';
  return flags.kitchenOpen || quests.larder.done ? 'kitchen' : 'woods';
};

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

/**
 * Tamsin is heard of once the provisions brought home in total — delivered to
 * the larder or still banked — first reach `storyRules.tamsinAt`. Set once.
 */
export function markTamsinHeard(story: StoryState, bankedProvisions: number): StoryState {
  if (story.flags.tamsinHeard || story.flags.tamsinRescued) return story;
  if (story.quests.larder.delivered + bankedProvisions < storyRules.tamsinAt) return story;
  return { ...story, flags: { ...story.flags, tamsinHeard: true } };
}

/**
 * The ravine starts calling once the provisions brought home in total —
 * delivered or banked — first reach `storyRules.criesAt` (act-one-part-3 §2;
 * starting the workshop is the other trigger, set in startBuilding). Set once.
 */
export function markRavineCalling(story: StoryState, bankedProvisions: number): StoryState {
  if (story.flags.ravineCalling || story.flags.ravineHeard) return story;
  if (story.quests.larder.delivered + bankedProvisions < storyRules.criesAt) return story;
  return { ...story, flags: { ...story.flags, ravineCalling: true } };
}

/**
 * The seenCards entry for a card: its id when it is static in content, the card itself when generated.
 * A generated card is saved without its voice (a require() id changes between builds); cardFromSeen
 * re-attaches it from the card's id and speaker.
 */
export const seenEntry = (card: StoryCardDef): string =>
  storyCards[card.id] ? card.id : JSON.stringify(card, (key, value: unknown) => (key === 'voice' ? undefined : value));

/** Resolves a seenCards entry back to its card, for "Replay the story so far". */
export function cardFromSeen(entry: string): StoryCardDef | null {
  if (!entry.startsWith('{')) return storyCards[entry] ?? null;
  const card = JSON.parse(entry) as StoryCardDef;
  const voice = escapeVoice(card);
  return voice ? { ...card, voice } : card;
}

/** Records a raw seenCards entry (once) — e.g. a card shown before the profile exists. */
export const markEntrySeen = (story: StoryState, entry: string): StoryState =>
  story.seenCards.includes(entry) ? story : { ...story, seenCards: [...story.seenCards, entry] };

/** Records a card as shown (once). */
export const markCardSeen = (story: StoryState, card: StoryCardDef): StoryState => markEntrySeen(story, seenEntry(card));

/** One of Odda's teasing lines when the guild can pay for healing, picked by seed. */
export const teaseLine = (seed: string): string => oddaTeaseLines[createRng(`${seed}|tease`).int(0, oddaTeaseLines.length - 1)];
