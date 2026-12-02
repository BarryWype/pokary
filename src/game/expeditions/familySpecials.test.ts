import type { FamilyId } from '@/content/families';
import type { SpecialId } from '@/game/types';

import type { EncounterResult } from './simulate';
import { autoPlaySpecial, driveFight, logged, steady, type FightSetup } from './familyTestHelpers';

const fired = (fight: EncounterResult, id: SpecialId) =>
  fight.effects.filter((x) => x.key === 'special' && x.specialId === id).length;
/** An unkillable boss and a five-round fight: Flurry (cooldown 20 s = 5 rounds) comes back at round 6 without a cut, at round 5 with Rally 3's 20% cut (16 s). */
const flurrier: FightSetup = { boss: { damage: 0 }, party: { a: { special: 'flurry' } }, options: { rules: { ...steady, maxRounds: 5 } } };
/** A hurt hero with Patch-up, through a rat fight. */
const patcher: FightSetup = { mobs: [{ mobId: 'giantRat', count: 1 }], boss: { hp: 1 }, party: { a: { hp: 50, power: 1000, special: 'patchUp' } } };

describe('family specials', () => {
  test('Rally 3: a cooldown special comes back sooner, and the rally3 log fires with it', () => {
    const off = driveFight(null, 0, flurrier, autoPlaySpecial);
    expect(fired(off.result, 'flurry')).toBe(1);
    const on = driveFight('rally', 3, flurrier, autoPlaySpecial);
    // 20 s cut 20% is 16 s: the special fires again by round 5, once in the five rounds without the cut.
    expect(fired(on.result, 'flurry')).toBe(2);
    expect(logged(on.result, 'rally3')).toBe(1);
    // Same seed, same inputs: same fight.
    expect(driveFight('rally', 3, flurrier, autoPlaySpecial).result).toEqual(on.result);
  });

  test('Rally 3: a once-per-run special is unchanged by the cooldown cut', () => {
    const feaster: FightSetup = { boss: { damage: 0 }, party: { a: { special: 'feast', maxHp: 100, hp: 50 } }, options: { rules: { ...steady, maxRounds: 4 } } };
    const play = (family: FamilyId | null, level: number) => {
      const first = driveFight(family, level, feaster, autoPlaySpecial);
      const second = driveFight(family, level, feaster, autoPlaySpecial, first.world.carried());
      return [first, second] as const;
    };
    const [off1, off2] = play(null, 0);
    expect(fired(off1.result, 'feast') + fired(off2.result, 'feast')).toBe(1);
    const [on1, on2] = play('rally', 3);
    expect(fired(on1.result, 'feast') + fired(on2.result, 'feast')).toBe(1);
    expect(logged(on1.result, 'rally3') + logged(on2.result, 'rally3')).toBe(0);
  });

  test('Rally 3: an after-fight special is unchanged', () => {
    const off = driveFight(null, 0, patcher);
    const on = driveFight('rally', 3, patcher);
    expect(fired(off.result, 'patchUp')).toBeGreaterThan(0);
    expect(fired(on.result, 'patchUp')).toBe(fired(off.result, 'patchUp'));
    // Level 3 still runs Rally 2: the hero heals between fights.
    expect(logged(on.result, 'rally2')).toBe(1);
  });

  test('Rally 2: no cooldown cut below level 3', () => {
    const on = driveFight('rally', 2, flurrier, autoPlaySpecial);
    expect(fired(on.result, 'flurry')).toBe(1);
    expect(logged(on.result, 'rally3')).toBe(0);
  });
});
