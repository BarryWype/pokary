import { dishesRules } from '@/content/dishes';
import { newProfile, startingOffer } from '@/game/profile';

import { canWashUp, cleanliness, dealPlates, healInjured, isClean, wipe, type Plate } from './dishes';

/** Scrubs `passes` zig-zag strokes down the plate, one row per pass, and returns the plate. */
function scrub(plate: Plate, passes: number): Plate {
  const g = dishesRules.grid;
  let p = plate;
  for (let k = 0; k < passes; k++) {
    const y = k % g;
    p = k % 2 === 0 ? wipe(p, { x: 0, y }, { x: g - 1, y }) : wipe(p, { x: g - 1, y }, { x: 0, y });
  }
  return p;
}

describe('dealPlates', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = dealPlates('guild|3');
    const b = dealPlates('guild|3');
    const c = dealPlates('guild|4');
    expect(a).toEqual(b);
    expect(a.map((p) => p.dirt)).not.toEqual(c.map((p) => p.dirt));
  });

  it('deals the configured number of plates, each starting below the clean target and with grime', () => {
    const plates = dealPlates('guild|0');
    expect(plates).toHaveLength(dishesRules.plates);
    for (const plate of plates) {
      expect(plate.initial).toBeGreaterThan(0);
      expect(isClean(plate)).toBe(false);
    }
  });
});

describe('wipe', () => {
  it('removes nothing on a zero-length segment', () => {
    const plate = dealPlates('guild|1')[0];
    expect(wipe(plate, { x: 5, y: 5 }, { x: 5, y: 5 })).toBe(plate);
  });

  it('lowers dirt only near the stroke', () => {
    const plate = dealPlates('guild|2')[0];
    const g = dishesRules.grid;
    // Stroke across a dirty cell.
    const dirty = plate.dirt.findIndex((d) => d > 0);
    const cy = Math.floor(dirty / g);
    const cx = dirty % g;
    const wiped = wipe(plate, { x: Math.max(0, cx - 3), y: cy }, { x: Math.min(g - 1, cx + 3), y: cy });
    for (let y = 0; y < g; y++) {
      for (let x = 0; x < g; x++) {
        const i = y * g + x;
        if (Math.abs(y - cy) <= dishesRules.brush + 1 && x >= Math.max(0, cx - 4) && x <= Math.min(g - 1, cx + 4)) continue;
        expect(wiped.dirt[i]).toBe(plate.dirt[i]);
      }
    }
    expect(wiped.dirt.reduce((s, d) => s + d, 0)).toBeLessThan(plate.initial);
  });

  it('reaches the target after enough zig-zag passes, but not a third of them', () => {
    const plate = dealPlates('guild|5')[0];
    const passes = 20;
    expect(isClean(scrub(plate, passes))).toBe(true);
    expect(isClean(scrub(plate, Math.floor(passes / 3)))).toBe(false);
  });

  it('never cleans past fully clean', () => {
    const plate = dealPlates('guild|6')[0];
    expect(cleanliness(scrub(plate, 30))).toBeLessThanOrEqual(1);
  });
});

describe('healInjured', () => {
  const profile = () => {
    const offer = startingOffer('dishes-test');
    return newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'dishes-test');
  };

  it('clears every injury and refills an empty squad, first hero in front', () => {
    const p = { ...profile(), injured: Object.fromEntries(profile().roster.heroes.map((h) => [h.id, 1])), squad: [] };
    const healed = healInjured(p);
    expect(healed.injured).toEqual({});
    expect(healed.squad).toHaveLength(3);
    expect(healed.squad[0].row).toBe('front');
    expect(healed.squad.slice(1).every((s) => s.row === 'back')).toBe(true);
  });

  it('leaves a non-empty squad alone', () => {
    const p = { ...profile(), injured: { [profile().roster.heroes[0].id]: 1 } };
    const healed = healInjured(p);
    expect(healed.injured).toEqual({});
    expect(healed.squad).toEqual(p.squad);
  });
});

describe('canWashUp', () => {
  it('is true only while a hero is injured', () => {
    const p = newProfile(startingOffer('gate'), [startingOffer('gate')[0].hero.id], 'gate');
    expect(canWashUp(p)).toBe(false);
    expect(canWashUp({ ...p, injured: { [p.roster.heroes[0].id]: 1 } })).toBe(true);
  });
});
