import { buildings } from '@/content/village';

import { startRun } from '../dungeon/run';
import type { RunState } from '../dungeon/types';
import { bankRun, newProfile, startingOffer, type Profile } from '../profile';
import { buildProgress, hasWorkshop, settleBuildings, startBuilding } from './build';

const offer = startingOffer('build');
const base = newProfile(offer, [offer[0].hero.id], 'build');
const withGold = (gold: number): Profile => ({ ...base, gold });

/** A finished run that explored `rooms` rooms past the start room. */
const runWith = (rooms: number, status: RunState['status'] = 'won'): RunState => {
  const run = startRun(base.roster, base.squad, 'cave', 'r');
  return { ...run, visited: Array.from({ length: rooms + 1 }, (_, i) => `r${i}`), status };
};

describe('the workshop', () => {
  it('starts with enough gold: pays the cost and begins at the current roomsExplored', () => {
    const p = startBuilding(withGold(buildings.workshop.cost), 'workshop');
    expect(p.gold).toBe(0);
    expect(p.buildings.workshop).toEqual({ state: 'building', startedAt: 0 });
    expect(hasWorkshop(p)).toBe(false);
  });

  it('refuses when gold is short, and can’t start twice', () => {
    const short = withGold(buildings.workshop.cost - 1);
    expect(startBuilding(short, 'workshop')).toBe(short);
    const started = startBuilding(withGold(1000), 'workshop');
    expect(startBuilding(started, 'workshop')).toBe(started);
    expect(started.gold).toBe(1000 - buildings.workshop.cost);
  });

  it('counts a won, a left and a wiped run’s explored rooms alike (the start room doesn’t count)', () => {
    for (const status of ['won', 'left', 'wiped'] as const) {
      const p = bankRun(base, runWith(7, status));
      expect(p.roomsExplored).toBe(7);
    }
  });

  it('reports progress after a run, and becomes built at exactly buildRooms, not one room before', () => {
    let p = startBuilding(withGold(buildings.workshop.cost), 'workshop');
    p = bankRun(p, runWith(buildings.workshop.buildRooms - 1));
    expect(p.buildings.workshop.state).toBe('building');
    expect(buildProgress(p, 'workshop')).toEqual({ done: buildings.workshop.buildRooms - 1, needed: buildings.workshop.buildRooms });
    p = bankRun(p, runWith(1));
    expect(p.buildings.workshop.state).toBe('built');
    expect(hasWorkshop(p)).toBe(true);
    expect(buildProgress(p, 'workshop')).toEqual({ done: buildings.workshop.buildRooms, needed: buildings.workshop.buildRooms });
  });

  it('extra rooms past buildRooms don’t matter, and settling twice changes nothing', () => {
    const started = startBuilding(withGold(buildings.workshop.cost), 'workshop');
    const p = { ...started, roomsExplored: buildings.workshop.buildRooms + 10 };
    const settled = settleBuildings(p);
    expect(settled.buildings.workshop.state).toBe('built');
    expect(settleBuildings(settled)).toEqual(settled);
    // A building started mid-life counts from its own startedAt.
    const late = settleBuildings({ ...startBuilding({ ...base, gold: 500, roomsExplored: 40 }, 'workshop') });
    expect(late.buildings.workshop.state).toBe('building');
    expect(buildProgress(late, 'workshop')).toEqual({ done: 0, needed: buildings.workshop.buildRooms });
  });

  it('buildProgress is null while the site is empty', () => {
    expect(buildProgress(base, 'workshop')).toBeNull();
  });
});
