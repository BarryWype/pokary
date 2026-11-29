import { runRules } from '@/content/locations';

import { startRun } from './dungeon/run';
import type { RunState } from './dungeon/types';
import { bankRun, claimRecruit, equipConsumable, newProfile, setSquad, startingOffer } from './profile';

const offer = startingOffer('profile');
const picked = [offer[0].hero.id, offer[3].hero.id, offer[4].hero.id];
const profile = () => newProfile(offer, picked, 'p');
const finished = (status: RunState['status'], gold = 30, xp = 100): RunState => {
  const run = startRun(profile().roster, profile().squad, 'cave', 'r');
  return { ...run, status, loot: { gold, xp, gear: [offer[1].gear[0]], consumables: { firebomb: 1 } } };
};

describe('the guild', () => {
  it('starts with the 3 picked heroes in the squad, the first in front', () => {
    const p = profile();
    expect(p.roster.heroes.map((h) => h.id)).toEqual(picked);
    expect(p.squad.map((s) => s.row)).toEqual(['front', 'back', 'back']);
  });

  it('banks a won or left run: gold, gear, consumables and XP', () => {
    const p = bankRun(profile(), finished('left'));
    expect(p.gold).toBe(30);
    expect(p.roster.gear).toContainEqual(offer[1].gear[0]);
    expect(p.consumables.firebomb).toBe(1);
    expect(p.roster.heroes.every((h) => h.level > 1 || h.xp > 0)).toBe(true);
    expect(p.runsPlayed).toBe(1);
  });

  it('loses a wipe’s loot and sits the squad out for a run; levels and gear stay', () => {
    const p = bankRun(profile(), finished('wiped'));
    expect(p.gold).toBe(0);
    expect(p.roster.gear).toEqual(profile().roster.gear);
    expect(Object.values(p.injured)).toEqual(picked.map(() => runRules.injuredRuns));
    expect(p.squad).toEqual([]);
    expect(setSquad(p, picked[0], true).squad).toEqual([]);
    // They sit out one run, then heal.
    const after = bankRun({ ...p, squad: [] }, { ...finished('left'), heroes: [] });
    expect(after.injured).toEqual({});
  });

  it('offers a free recruit after the first run, of a family the squad lacked, once', () => {
    const p = bankRun(profile(), finished('left'));
    const families = p.freeRecruit!.offer.map((r) => r.hero.classId);
    expect(families.length).toBeGreaterThan(0);
    for (const classId of families) expect(p.roster.heroes.map((h) => h.classId)).not.toContain(classId);
    const claimed = claimRecruit(p, 0);
    expect(claimed.roster.heroes).toHaveLength(4);
    expect(claimRecruit(claimed, 1).roster.heroes).toHaveLength(4);
    expect(bankRun(claimed, finished('left')).freeRecruit!.claimed).toBe(true);
  });

  it('swaps consumables between the stock and a hero’s slot', () => {
    const p = { ...profile(), consumables: { firebomb: 1 } };
    const swapped = equipConsumable(p, picked[0], 'firebomb');
    expect(swapped.roster.heroes[0].equipment.consumable).toBe('firebomb');
    expect(swapped.consumables).toEqual({ firebomb: 0, healingPotion: 1 });
    expect(equipConsumable(swapped, picked[1], 'firebomb')).toBe(swapped);
  });
});
