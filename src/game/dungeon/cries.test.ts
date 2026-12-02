import { storyRules } from '@/content/story';

import { newProfile, startingOffer, bankRun } from '../profile';
import { newStory, type StoryState } from '../story';
import { criesOnEnter, leave, startRun } from './run';
import type { RunState } from './types';

// The cries for help on a woods run (doc/design/act-one-part-3-prompt.md §2):
// once the ravine is calling, the next woods run hears them after
// `storyRules.criesAfterRooms` explored rooms (the way in doesn't count). The
// flag is set when the line appears, so a wipe or a normal finish afterwards
// can't miss the ravine, and the marker ends the run as left, banking the loot.

const offer = startingOffer('cries-test');
const profile = () => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'cries-test');
const calling = (flags: Partial<StoryState['flags']> = {}): StoryState => ({
  ...newStory(),
  flags: { ...newStory().flags, oddaRescued: true, ravineCalling: true, ...flags },
});

/** The run with `explored` rooms explored past the way in. */
const explored = (run: RunState, n: number): RunState => ({ ...run, visited: [...run.visited, ...Array.from({ length: n }, (_, i) => `extra${i}`)] });

describe('the cries on a woods run', () => {
  it('sound after 2 explored rooms (the way in doesn’t count), and never before', () => {
    const story = calling();
    const run = startRun(profile().roster, profile().squad, 'huntingWoods', 'cries-1', {}, story);
    expect(criesOnEnter(run, story)).toBe(false);
    expect(criesOnEnter(explored(run, 1), story)).toBe(false);
    expect(criesOnEnter(explored(run, storyRules.criesAfterRooms), story)).toBe(true);
    expect(criesOnEnter(explored(run, storyRules.criesAfterRooms + 1), story)).toBe(true);
  });

  it('sound once per run: the run’s own marker silences the check', () => {
    const story = calling();
    const run = { ...startRun(profile().roster, profile().squad, 'huntingWoods', 'cries-2', {}, story), cries: true } as RunState;
    expect(criesOnEnter(run, story)).toBe(false);
  });

  it('never sound once the ravine is heard, or anywhere but the woods', () => {
    const heard = calling({ ravineHeard: true });
    const run = startRun(profile().roster, profile().squad, 'huntingWoods', 'cries-3', {}, heard);
    expect(criesOnEnter(explored(run, storyRules.criesAfterRooms), heard)).toBe(false);
    const cave = startRun(profile().roster, profile().squad, 'cave', 'cries-4', {}, calling());
    expect(criesOnEnter(explored(cave, storyRules.criesAfterRooms), calling())).toBe(false);
    // Without the ravine calling, a woods run stays quiet.
    const quiet = { ...newStory(), flags: { ...newStory().flags, oddaRescued: true } };
    const woods = startRun(profile().roster, profile().squad, 'huntingWoods', 'cries-5', {}, quiet);
    expect(criesOnEnter(explored(woods, storyRules.criesAfterRooms), quiet)).toBe(false);
  });

  it('the flag set when the line appears survives a wipe or a normal finish afterwards', () => {
    for (const status of ['wiped', 'won', 'left'] as const) {
      const story = calling();
      const run = startRun(profile().roster, profile().squad, 'huntingWoods', `cries-${status}`, {}, story);
      // The store sets the flag as the line appears.
      expect(criesOnEnter(explored(run, storyRules.criesAfterRooms), story)).toBe(true);
      const heard: StoryState = { ...story, flags: { ...story.flags, ravineHeard: true } };
      // Whatever the run ends in, the ravine stays open.
      const ended = { ...explored(run, storyRules.criesAfterRooms), status, loot: { gold: 7, xp: 0, gear: [], consumables: {}, materials: {} } };
      expect(bankRun({ ...profile(), story: heard }, ended).story.flags.ravineHeard).toBe(true);
    }
  });

  it('taking the marker ends the run as left and banks the loot', () => {
    const story = calling();
    const run = startRun(profile().roster, profile().squad, 'huntingWoods', 'cries-left', {}, story);
    const withLoot = { ...explored(run, storyRules.criesAfterRooms), cries: true, loot: { gold: 12, xp: 3, gear: [], consumables: {}, materials: { provisions: 2 } } } as RunState;
    const left = leave(withLoot);
    expect(left.status).toBe('left');
    const heard: StoryState = { ...story, flags: { ...story.flags, ravineHeard: true } };
    const banked = bankRun({ ...profile(), story: heard }, left);
    expect(banked.gold).toBe(12);
    expect(banked.materials.provisions).toBe(2);
    expect(banked.story.flags.ravineHeard).toBe(true);
  });
});
