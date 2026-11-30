import { roomMarks } from '@/content/ui';

import { startRun } from './run';
import { roomMark } from './marks';
import { newProfile, startingOffer } from '../profile';

describe('room marks', () => {
  it('marks a room by its type', () => {
    for (const type of ['start', 'fight', 'loot', 'trap', 'nothing', 'boss'] as const) expect(roomMark({ type, zone: 'outer' })).toBe(type);
  });

  it('gives the gatekeeper and the wing ends their own marks', () => {
    expect(roomMark({ type: 'fight', zone: 'gate' })).toBe('gate');
    expect(roomMark({ type: 'fight', zone: 'wingA', keyFor: 'A' })).toBe('keyRoom');
    // A loot room in the gate zone is just a loot room.
    expect(roomMark({ type: 'loot', zone: 'gate' })).toBe('loot');
  });

  it('has a look for every room of a real map', () => {
    const offer = startingOffer('marks');
    const profile = newProfile(offer, offer.slice(0, 3).map((r) => r.hero.id), 'marks');
    const run = startRun(profile.roster, profile.squad, 'cave', 'marks-run');
    const marks = new Set(Object.values(run.map.rooms).map(roomMark));
    for (const mark of marks) expect(roomMarks[mark]).toBeDefined();
    expect(marks.has('gate')).toBe(true);
    expect(marks.has('keyRoom')).toBe(true);
    expect(marks.has('boss')).toBe(true);
  });
});
