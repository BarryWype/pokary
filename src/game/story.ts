import { escapeVoice, objectiveLines, oddaTeaseLines, storyCards, storyRules, type StoryCardDef } from '@/content/story';
import { buildings } from '@/content/village';

import { createRng } from './generation/rng';
import type { RunState } from './dungeon/types';
import type { Profile } from './profile';

// Act I's story state (doc/design/act-one-part-1-prompt.md §1, part 2 §8):
// the beats reached, the quests underway, the recruits offered, and the story
// cards already shown. Pure: every function takes the state (or the profile)
// and returns the next.

export type StoryState = {
  /** Beats reached; each set once. */
  flags: { escaped: boolean; cellarCleared: boolean; oddaRescued: boolean; kitchenOpen: boolean; tamsinHeard: boolean; tamsinRescued: boolean; ravineCalling: boolean; ravineHeard: boolean; ravineLockpick: boolean; marrowRescued: boolean; /** Act II's gate: nothing sets it yet but the dev menu's "Open Act II". */
  actTwo: boolean; /** Any woods run banked (won, left or wiped): the first one is one stretch only. */
  woodsFirstDone: boolean; /** Old one-eye has been beaten once; until then he is met for sure on run 2+. */
  oneEyeBeaten: boolean };
  /** The story quests underway: Odda's larder (meat delivered to her). */
  quests: { larder: { delivered: number; done: boolean } };
  /** The story recruits: the free one after the first woods run. */
  recruits: { firstOffered: boolean };
  /** Story cards already shown, so none plays twice after a restart: the id of a static card (content/story.ts), or the whole card for a generated one (the escape names the offer). */
  seenCards: string[];
};

/** A new guild's story: nothing reached, nothing seen. */
export const newStory = (): StoryState => ({
  flags: { escaped: false, cellarCleared: false, oddaRescued: false, kitchenOpen: false, tamsinHeard: false, tamsinRescued: false, ravineCalling: false, ravineHeard: false, ravineLockpick: false, marrowRescued: false, actTwo: false, woodsFirstDone: false, oneEyeBeaten: false },
  quests: { larder: { delivered: 0, done: false } },
  recruits: { firstOffered: false },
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
 * Tamsin is heard of once the meat brought home in total — delivered to
 * the larder or still banked — first reach `storyRules.tamsinAt`. Set once.
 */
export function markTamsinHeard(story: StoryState, bankedMeat: number): StoryState {
  if (story.flags.tamsinHeard || story.flags.tamsinRescued) return story;
  if (story.quests.larder.delivered + bankedMeat < storyRules.tamsinAt) return story;
  return { ...story, flags: { ...story.flags, tamsinHeard: true } };
}

/**
 * The hall's one objective line (doc/design/act-one-flow-fixes-prompt.md §10):
 * the current goal, the first matching rule winning. Derived from the story
 * state, so there is no save change; the wording lives in content/story.ts.
 */
export function currentObjective(profile: Pick<Profile, 'story' | 'buildings'> & { roomsExplored?: number }): string {
  const { flags, quests } = profile.story;
  if (!flags.cellarCleared) return objectiveLines.cellar;
  if (!flags.oddaRescued) return objectiveLines.trail;
  if (!flags.woodsFirstDone) return objectiveLines.woods;
  if (flags.tamsinHeard && !flags.tamsinRescued) return objectiveLines.tamsin;
  const workshop = profile.buildings.workshop;
  if (flags.tamsinRescued && workshop.state === 'none') return objectiveLines.workshopCost(buildings.workshop.cost.gold, buildings.workshop.cost.timber);
  if (workshop.state === 'building') {
    const done = Math.max(0, Math.min((profile.roomsExplored ?? 0) - workshop.startedAt, buildings.workshop.buildRooms));
    return objectiveLines.building(buildings.workshop.buildRooms - done);
  }
  if (flags.ravineHeard && !flags.marrowRescued) return objectiveLines.ravine;
  if (!quests.larder.done) return objectiveLines.larder(quests.larder.delivered, storyRules.larderGoal);
  return objectiveLines.kitchen;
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
