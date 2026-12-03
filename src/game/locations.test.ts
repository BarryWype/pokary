import { locations, locationById } from '@/content/locations';

import { dungeonsHintDue, innCellar, isStoryDone, isUnlocked, markUnlocksSeen, newlyUnlocked, setOutLocations, unlockedLocations } from './locations';
import { newStory, type StoryState } from './story';
import type { Profile } from './profile';

// Unlock conditions (doc/design/new-dungeons-prompt.md §4, act-one-part-1 §2):
// the cellar needs the escape, the trail the cellar cleared, and everything
// else Odda rescued on top of today's conditions.

const profile = (
  cleared: Record<string, number>,
  workshop: 'none' | 'built' = 'none',
  seenUnlocks: string[] = [],
  flags: Partial<StoryState['flags']> = {},
) =>
  ({
    cleared,
    buildings: { workshop: { state: workshop } },
    seenUnlocks,
    story: { ...newStory(), flags: { ...newStory().flags, ...flags } },
  }) as unknown as Profile;

describe('location unlocks', () => {
  it('before Odda only the story places open, each on its flag', () => {
    const p = profile({});
    expect(isUnlocked(p, locationById.tavernCellar)).toBe(false);
    expect(isUnlocked(p, locationById.goblinTrail)).toBe(false);
    expect(isUnlocked(p, locationById.cave)).toBe(false);
    expect(isUnlocked(profile({}, 'none', [], { escaped: true }), locationById.tavernCellar)).toBe(true);
    expect(isUnlocked(profile({}, 'none', [], { escaped: true }), locationById.goblinTrail)).toBe(false);
    expect(isUnlocked(profile({}, 'none', [], { escaped: true, cellarCleared: true }), locationById.goblinTrail)).toBe(true);
  });

  it('the caves wait for actTwo: nothing in Act I opens them, and the cemetery and the mine keep their own conditions on top', () => {
    const odda = (cleared: Record<string, number>, workshop: 'none' | 'built' = 'none', flags: Partial<StoryState['flags']> = {}) =>
      profile(cleared, workshop, [], { escaped: true, cellarCleared: true, oddaRescued: true, ...flags });
    // The caves need actTwo, whatever else is true in Act I.
    expect(isUnlocked(odda({}), locationById.cave)).toBe(false);
    expect(isUnlocked(odda({ cave: 1 }), locationById.cemetery)).toBe(false);
    expect(isUnlocked(odda({ cave: 1 }, 'built'), locationById.mine)).toBe(false);
    // actTwo opens the caves; the cemetery and the mine still need the caves' boss.
    expect(isUnlocked(odda({}, 'none', { actTwo: true }), locationById.cave)).toBe(true);
    expect(isUnlocked(odda({}, 'none', { actTwo: true }), locationById.cemetery)).toBe(false);
    expect(isUnlocked(odda({ cave: 1 }, 'none', { actTwo: true }), locationById.cemetery)).toBe(true);
    expect(isUnlocked(odda({ cave: 1 }, 'none', { actTwo: true }), locationById.mine)).toBe(false);
    expect(isUnlocked(odda({ cave: 1 }, 'built', { actTwo: true }), locationById.mine)).toBe(true);
    // Each condition alone is not enough for the mine.
    expect(isUnlocked(odda({}, 'built', { actTwo: true }), locationById.mine)).toBe(false);
    // Clearing another location doesn't count.
    expect(isUnlocked(odda({ cemetery: 3 }, 'built', { actTwo: true }), locationById.mine)).toBe(false);
    // The story flags alone don't open the caves, even all of Act I's.
    expect(isUnlocked(profile({}, 'none', [], { escaped: true, cellarCleared: true, oddaRescued: true, kitchenOpen: true, marrowRescued: true, ravineHeard: true }), locationById.cave)).toBe(false);
  });

  it('newlyUnlocked lists open locations not yet glinted, and markUnlocksSeen records them once', () => {
    // A fresh guild has nothing open.
    expect(newlyUnlocked(profile({}))).toEqual([]);
    const escaped = profile({}, 'none', [], { escaped: true });
    expect(newlyUnlocked(escaped)).toEqual(['tavernCellar']);
    const seen = markUnlocksSeen(escaped);
    expect(seen.seenUnlocks).toContain('tavernCellar');
    expect(newlyUnlocked(seen)).toEqual([]);
    // The trail unlocks at the cellar's clear; the caves at Odda's rescue.
    const cellar = profile({}, 'none', ['tavernCellar'], { escaped: true, cellarCleared: true });
    expect(newlyUnlocked(cellar)).toEqual(['goblinTrail']);
    const odda = profile({}, 'none', ['tavernCellar', 'goblinTrail'], { escaped: true, cellarCleared: true, oddaRescued: true });
    expect(newlyUnlocked(odda)).toEqual(['huntingWoods']);
    expect(newlyUnlocked(markUnlocksSeen(odda))).toEqual([]);
    // actTwo opens the caves; the cemetery and the mine still wait for their own conditions.
    const actTwo = profile({ cave: 1 }, 'built', ['tavernCellar', 'goblinTrail', 'huntingWoods'], { escaped: true, cellarCleared: true, oddaRescued: true, actTwo: true });
    expect(newlyUnlocked(actTwo)).toEqual(['cave', 'cemetery', 'mine']);
    expect(locations.every((l) => typeof l.unlock !== 'undefined')).toBe(true);
  });
});

describe('the Set Out list per story stage', () => {
  it('before Odda shows only the open story places — locked locations not at all; done story places never', () => {
    expect(setOutLocations(profile({}))).toEqual([]);
    expect(setOutLocations(profile({}, 'none', [], { escaped: true })).map((l) => l.id)).toEqual(['tavernCellar']);
    expect(setOutLocations(profile({}, 'none', [], { escaped: true, cellarCleared: true })).map((l) => l.id)).toEqual(['goblinTrail']);
    // The cellar disappears once cleared.
    expect(isStoryDone(profile({}, 'none', [], { cellarCleared: true }), locationById.tavernCellar)).toBe(true);
    expect(isStoryDone(profile({}, 'none', [], { cellarCleared: true }), locationById.goblinTrail)).toBe(false);
    expect(isStoryDone(profile({}, 'none', [], { oddaRescued: true }), locationById.goblinTrail)).toBe(true);
  });

  it('before actTwo shows only the open locations — no caves anywhere in Act I, no padlocked cards; after actTwo the locked ones show dimmed', () => {
    const odda = profile({}, 'none', [], { escaped: true, cellarCleared: true, oddaRescued: true });
    // Only the woods: the ravine waits for the cries, the caves for Act II — and neither shows as a padlock.
    expect(setOutLocations(odda).map((l) => l.id)).toEqual(['huntingWoods']);
    expect(unlockedLocations(odda).map((l) => l.id)).toEqual(['tavernCellar', 'goblinTrail', 'huntingWoods']);
    // The ravine joins the list once its cries are heard, never done.
    const heard = profile({}, 'none', [], { escaped: true, cellarCleared: true, oddaRescued: true, ravineHeard: true });
    expect(setOutLocations(heard).map((l) => l.id)).toEqual(['huntingWoods', 'ravine']);
    expect(isUnlocked(heard, locationById.ravine)).toBe(true);
    expect(isStoryDone(heard, locationById.ravine)).toBe(false);
    // With actTwo the list is every location but the done story ones, locked ones included for their padlocks.
    const actTwo = profile({ cave: 1 }, 'built', [], { escaped: true, cellarCleared: true, oddaRescued: true, ravineHeard: true, actTwo: true });
    expect(setOutLocations(actTwo).map((l) => l.id)).toEqual(['huntingWoods', 'ravine', 'cave', 'cemetery', 'mine']);
  });
});

describe('the first run from the inn, and the Dungeons pointer after it', () => {
  it('the inn offers its cellar only between the escape and the cellar cleared', () => {
    expect(innCellar(profile({}))).toBeNull();
    expect(innCellar(profile({}, 'none', [], { escaped: true }))?.id).toBe('tavernCellar');
    expect(innCellar(profile({}, 'none', [], { escaped: true, cellarCleared: true }))).toBeNull();
  });

  it('the Dungeons pointer is due once the cellar cards are seen, until dismissed or the trail is done', () => {
    const withSeen = (flags: Partial<StoryState['flags']>, seenCards: string[]) => {
      const p = profile({}, 'none', [], flags);
      return { ...p, story: { ...p.story, seenCards } } as Profile;
    };
    const cleared = { escaped: true, cellarCleared: true };
    expect(dungeonsHintDue(withSeen({ escaped: true }, []))).toBe(false);
    // The cellar's cards play first.
    expect(dungeonsHintDue(withSeen(cleared, []))).toBe(false);
    expect(dungeonsHintDue(withSeen(cleared, ['intro-4', 'cellar-1']))).toBe(true);
    expect(dungeonsHintDue(withSeen(cleared, ['cellar-1', 'hint-dungeons']))).toBe(false);
    expect(dungeonsHintDue(withSeen({ ...cleared, oddaRescued: true }, ['cellar-1']))).toBe(false);
  });
});
