import { locations, locationById } from '@/content/locations';

import { isUnlocked, markUnlocksSeen, newlyUnlocked } from './locations';
import type { Profile } from './profile';

// Unlock conditions (doc/design/new-dungeons-prompt.md §4): the cemetery needs
// the Gnawing Caves' boss beaten once; the mine needs that and the workshop.

const profile = (cleared: Record<string, number>, workshop: 'none' | 'built' = 'none', seenUnlocks: string[] = []) =>
  ({ cleared, buildings: { workshop: { state: workshop } }, seenUnlocks }) as unknown as Profile;

describe('location unlocks', () => {
  it('the caves are open from the start; the cemetery needs the caves’ boss; the mine needs it and the workshop', () => {
    expect(isUnlocked(profile({}), locationById.cave)).toBe(true);
    expect(isUnlocked(profile({}), locationById.cemetery)).toBe(false);
    expect(isUnlocked(profile({ cave: 1 }), locationById.cemetery)).toBe(true);
    expect(isUnlocked(profile({ cave: 1 }), locationById.mine)).toBe(false);
    expect(isUnlocked(profile({ cave: 1 }, 'built'), locationById.mine)).toBe(true);
    // Each condition alone is not enough for the mine.
    expect(isUnlocked(profile({}, 'built'), locationById.mine)).toBe(false);
    // Clearing another location doesn't count.
    expect(isUnlocked(profile({ cemetery: 3 }), locationById.mine)).toBe(false);
  });

  it('newlyUnlocked lists open locations not yet glinted, and markUnlocksSeen records them once', () => {
    // A fresh guild has only the caves open, and they never glint (no unlock condition).
    expect(newlyUnlocked(profile({}))).toEqual([]);
    const p = profile({ cave: 1 });
    expect(newlyUnlocked(p)).toEqual(['cemetery']);
    const seen = markUnlocksSeen(p);
    expect(seen.seenUnlocks).toContain('cemetery');
    expect(newlyUnlocked(seen)).toEqual([]);
    // The mine unlocks later: it glints then, not before (its earlier glints are recorded).
    const withWorkshop = profile({ cave: 1 }, 'built', ['cave', 'cemetery']);
    expect(newlyUnlocked(withWorkshop)).toEqual(['mine']);
    expect(newlyUnlocked(markUnlocksSeen(withWorkshop))).toEqual([]);
    expect(locations.every((l) => typeof l.unlock !== 'undefined')).toBe(true);
  });
});
