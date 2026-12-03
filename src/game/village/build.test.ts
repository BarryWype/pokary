import { buildings } from '@/content/village';

import { startRun } from '../dungeon/run';
import type { RunState } from '../dungeon/types';
import { bankRun, newProfile, startingOffer, type Profile } from '../profile';
import { buildProgress, hasWorkshop, settleBuildings, startBuilding } from './build';

const offer = startingOffer('build');
const base = newProfile(offer, [offer[0].hero.id], 'build');
const withGold = (gold: number, timber = 0): Profile => ({ ...base, gold, materials: { ore: 0, meat: 0, provisions: 0, timber, stone: 0 } });
/** A guild that has rescued Tamsin (the build row's gate). */
const tamsin = (p: Profile): Profile => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, tamsinRescued: true } } });

/** A finished run that explored `rooms` rooms past the start room. */
const runWith = (rooms: number, status: RunState['status'] = 'won'): RunState => {
  const run = startRun(base.roster, base.squad, 'cave', 'r');
  return { ...run, visited: Array.from({ length: rooms + 1 }, (_, i) => `r${i}`), status };
};

describe('the workshop', () => {
  it('starts with enough gold and timber: pays both and begins at the current roomsExplored', () => {
    const p = startBuilding(tamsin(withGold(buildings.workshop.cost.gold, buildings.workshop.cost.timber)), 'workshop');
    expect(p.gold).toBe(0);
    expect(p.materials.timber).toBe(0);
    expect(p.buildings.workshop).toEqual({ state: 'building', startedAt: 0 });
    expect(hasWorkshop(p)).toBe(false);
  });

  it('refuses without Tamsin, when gold or timber is short, and can’t start twice', () => {
    // The bridge is off for the workshop: the build row waits for Tamsin, not for gold.
    const noTamsin = withGold(1000, 100);
    expect(startBuilding(noTamsin, 'workshop')).toBe(noTamsin);
    const shortGold = tamsin(withGold(buildings.workshop.cost.gold - 1, buildings.workshop.cost.timber));
    expect(startBuilding(shortGold, 'workshop')).toBe(shortGold);
    const shortTimber = tamsin(withGold(buildings.workshop.cost.gold, buildings.workshop.cost.timber - 1));
    expect(startBuilding(shortTimber, 'workshop')).toBe(shortTimber);
    const started = startBuilding(tamsin(withGold(1000, 100)), 'workshop');
    expect(startBuilding(started, 'workshop')).toBe(started);
    expect(started.gold).toBe(1000 - buildings.workshop.cost.gold);
    expect(started.materials.timber).toBe(100 - buildings.workshop.cost.timber);
  });

  it('counts a won, a left and a wiped run’s explored rooms alike (the start room doesn’t count)', () => {
    for (const status of ['won', 'left', 'wiped'] as const) {
      const p = bankRun(base, runWith(7, status));
      expect(p.roomsExplored).toBe(7);
    }
  });

  it('reports progress after a run, and becomes built at exactly buildRooms, not one room before', () => {
    let p = startBuilding(tamsin(withGold(buildings.workshop.cost.gold, buildings.workshop.cost.timber)), 'workshop');
    p = bankRun(p, runWith(buildings.workshop.buildRooms - 1));
    expect(p.buildings.workshop.state).toBe('building');
    expect(buildProgress(p, 'workshop')).toEqual({ done: buildings.workshop.buildRooms - 1, needed: buildings.workshop.buildRooms });
    p = bankRun(p, runWith(1));
    expect(p.buildings.workshop.state).toBe('built');
    expect(hasWorkshop(p)).toBe(true);
    expect(buildProgress(p, 'workshop')).toEqual({ done: buildings.workshop.buildRooms, needed: buildings.workshop.buildRooms });
  });

  it('extra rooms past buildRooms don’t matter, and settling twice changes nothing', () => {
    const started = startBuilding(tamsin(withGold(buildings.workshop.cost.gold, buildings.workshop.cost.timber)), 'workshop');
    const p = { ...started, roomsExplored: buildings.workshop.buildRooms + 10 };
    const settled = settleBuildings(p);
    expect(settled.buildings.workshop.state).toBe('built');
    expect(settleBuildings(settled)).toEqual(settled);
    // A building started mid-life counts from its own startedAt.
    const late = settleBuildings({ ...startBuilding(tamsin({ ...withGold(500, 50), roomsExplored: 40 }), 'workshop') });
    expect(late.buildings.workshop.state).toBe('building');
    expect(buildProgress(late, 'workshop')).toEqual({ done: 0, needed: buildings.workshop.buildRooms });
  });

  it('buildProgress is null while the site is empty', () => {
    expect(buildProgress(base, 'workshop')).toBeNull();
  });

  it('starting the workshop no longer makes the ravine call — finishing it does (flow fixes §8)', () => {
    const started = startBuilding(tamsin(withGold(1000, 100)), 'workshop');
    expect(started.story.flags.ravineCalling).toBe(false);
    // Twelve rooms later it stands, and the ravine calls.
    const p = settleBuildings({ ...started, roomsExplored: buildings.workshop.buildRooms });
    expect(p.buildings.workshop.state).toBe('built');
    expect(p.story.flags.ravineCalling).toBe(true);
    // A guild that never builds hears nothing, whatever the meat.
    expect(base.story.flags.ravineCalling).toBe(false);
  });
});
