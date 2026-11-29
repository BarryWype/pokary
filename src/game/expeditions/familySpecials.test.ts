import { familyEffectRules as R, type FamilyId } from '@/content/families';
import type { SpecialId } from '@/game/types';

import type { EncounterResult, PlayerAction } from './simulate';
import { autoPlaySpecial, driveFight, logged, steady, type FightSetup } from './familyTestHelpers';

const fired = (fight: EncounterResult, id: SpecialId) =>
  fight.effects.filter((x) => x.key === 'special' && x.specialId === id).length;
/** Three rats a hero fells fast, with the hero's Summon (once per run). */
const summoner: FightSetup = { mobs: [{ mobId: 'giantRat', count: 3 }], party: { a: { power: 1000, special: 'summon' } } };
/** An unkillable undead boss: Smite (once per fight) can be played every round it has a use. */
const smiter: FightSetup = { boss: { tags: ['undead'], damage: 0 }, party: { a: { special: 'smite' } }, options: { rules: { ...steady, maxRounds: 4 } } };
/** A hurt hero with Patch-up, through a rat fight. */
const patcher: FightSetup = { mobs: [{ mobId: 'giantRat', count: 1 }], boss: { hp: 1 }, party: { a: { hp: 50, power: 1000, special: 'patchUp' } } };

describe('family specials', () => {
  test('Rally 3: a once-per-run special fires once more in the run', () => {
    const play = (family: FamilyId | null, level: number) => {
      const first = driveFight(family, level, summoner, autoPlaySpecial);
      const second = driveFight(family, level, summoner, autoPlaySpecial, first.world.carried());
      return [first, second] as const;
    };
    const [off1, off2] = play(null, 0);
    expect(fired(off1.result, 'summon') + fired(off2.result, 'summon')).toBe(1);
    const [on1, on2] = play('rally', 3);
    // The rallied hero's bonus use fires too, wherever it is played.
    expect(fired(on1.result, 'summon') + fired(on2.result, 'summon')).toBe(1 + R.rally.extraSpecialUses);
    expect(logged(on1.result, 'rally3') + logged(on2.result, 'rally3')).toBe(1);
    // Same seed, same inputs: same fight.
    expect(driveFight('rally', 3, summoner, autoPlaySpecial).result).toEqual(on1.result);
  });

  test('Rally 3: a once-per-fight special fires once more, once in the run', () => {
    const off = driveFight(null, 0, smiter, autoPlaySpecial);
    expect(fired(off.result, 'smite')).toBe(1);
    const on = driveFight('rally', 3, smiter, autoPlaySpecial);
    expect(fired(on.result, 'smite')).toBe(1 + R.rally.extraSpecialUses);
    expect(logged(on.result, 'rally3')).toBe(1);
  });

  test('Rally 3: a between-fights special is unchanged', () => {
    const play = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const off = driveFight(null, 0, patcher, play);
    const on = driveFight('rally', 3, patcher, play);
    expect(fired(off.result, 'patchUp')).toBeGreaterThan(0);
    expect(fired(on.result, 'patchUp')).toBe(fired(off.result, 'patchUp'));
    // Level 3 still runs Rally 2: the hero heals between fights.
    expect(logged(on.result, 'rally2')).toBe(1);
  });

  test('Rally 2: no extra special use below level 3', () => {
    const on = driveFight('rally', 2, smiter, autoPlaySpecial);
    expect(fired(on.result, 'smite')).toBe(1);
    expect(logged(on.result, 'rally3')).toBe(0);
  });
});
