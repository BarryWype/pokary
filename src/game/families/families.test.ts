import { gearProfiles } from '@/content/equipment';
import { heroClasses, newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { itemById } from '@/content/lookup';

import type { GearDef, GearInstance, HeroClassId, HeroState } from '@/game/types';


import { activeFamilies, bestPartyCounts, familyLevel, familyProgress, gearFamilyTags, heroFamilyTags, partyFamilies } from './families';

const piece = (uid: string, itemId: string, extra: Partial<GearInstance> = {}): GearInstance => ({
  uid,
  itemId,
  rarity: 'common',
  roll: 8,
  affixes: [],
  ...extra,
});

/** A save with one hero wearing the given pieces, each in its own slot. */
function saveWith(hero: HeroState, gear: GearInstance[]) {
  for (const g of gear) {
    const slot = itemById[g.itemId].slot;
    if (slot === 'weapon' || slot === 'armor' || slot === 'helmet' || slot === 'offhand') {
      hero.equipment[slot] = g.uid;
    }
  }
  return { heroes: [hero], gear };
}

const itemIdOfGearType = (gearType: string) =>
  items.find((item): item is GearDef => 'gearType' in item && item.gearType === gearType)!.id;

describe('heroFamilyTags', () => {
  test('each class contributes its own tag and nothing else without gear', () => {
    for (const classId of Object.keys(heroClasses) as HeroClassId[]) {
      const save = saveWith(newHero('h', 'H', classId, 'resilient'), []);
      expect(heroFamilyTags(save, save.heroes[0])).toEqual({ [heroClasses[classId].familyTag]: 1 });
    }
  });

  test('each gear type contributes its profile tag, two-handed counting 2, one-handed adding its second tag', () => {
    for (const [type, profile] of Object.entries(gearProfiles)) {
      const save = saveWith(newHero('h', 'H', 'warrior', 'resilient'), [piece('g1', itemIdOfGearType(type))]);
      // The warrior's own class tag lands in the same counts.
      const expected: Record<string, number> = { [heroClasses.warrior.familyTag]: 1 };
      expected[profile.familyTag] = (expected[profile.familyTag] ?? 0) + (profile.twoHanded ? 2 : 1);
      if (profile.secondFamily) expected[profile.secondFamily] = (expected[profile.secondFamily] ?? 0) + 1;
      expect(heroFamilyTags(save, save.heroes[0])).toEqual(expected);
    }
  });

  test('an equipped helmet counts its tag, for the hero and the party', () => {
    const hero = newHero('h', 'H', 'warrior', 'resilient');
    const save = saveWith({ ...hero, equipment: { ...hero.equipment } }, [piece('g1', 'sallet1')]);
    expect(heroFamilyTags(save, save.heroes[0])).toEqual({ bulwark: 1, watch: 1 });
    expect(partyFamilies(save, ['h'])).toEqual({ bulwark: 1, watch: 1 });
    expect(heroFamilyTags({ gear: [] }, hero)).toEqual({ bulwark: 1 });
  });

});

describe('familyLevel', () => {
  test.each([
    [0, 0],
    [1, 0],
    [2, 1],
    [3, 1],
    [4, 2],
    [5, 2],
    [6, 3],
    [7, 3],
  ])('%i tags reaches level %i', (count, level) => {
    expect(familyLevel(count)).toBe(level);
  });
});

describe('partyFamilies', () => {
  test('sums the heroes found in the roster and skips missing ids', () => {
    const warrior = newHero('w', 'W', 'warrior', 'resilient');
    const save = saveWith(warrior, [
      piece('g1', itemIdOfGearType('sword')),
      piece('g2', itemIdOfGearType('plate')),
      piece('g3', itemIdOfGearType('shield')),
    ]);
    expect(partyFamilies(save, ['w', 'nobody'])).toEqual({ bulwark: 3, rally: 1, shadow: 1 });
    expect(activeFamilies(partyFamilies(save, ['w']))).toEqual([{ family: 'bulwark', count: 3, level: 1 }]);
  });
});

describe('gearFamilyTags', () => {
  test('a piece carries its type’s tag, 2 on a two-handed weapon, and a one-handed weapon’s second tag', () => {
    expect(gearFamilyTags({ gearType: 'sword' })).toEqual([
      { family: 'rally', count: 1 },
      { family: 'shadow', count: 1 },
    ]);
    expect(gearFamilyTags({ gearType: 'warhammer' })).toEqual([{ family: 'breaker', count: 2 }]);
    expect(gearFamilyTags({ gearType: 'plate' })).toEqual([{ family: 'bulwark', count: 1 }]);
  });

});

describe('bestPartyCounts', () => {
  test('per family, the tags of the best heroes for it, at most a party of them', () => {
    const save = {
      gear: [],
      heroes: [
        newHero('a', 'A', 'cleric', 'resilient'),
        newHero('b', 'B', 'exorcist', 'resilient'),
        newHero('c', 'C', 'warrior', 'resilient'),
        newHero('d', 'D', 'paladin', 'resilient'),
        newHero('e', 'E', 'porter', 'resilient'),
        newHero('f', 'F', 'cleric', 'resilient'),
      ],
    };
    expect(bestPartyCounts(save, 3)).toEqual({ faith: 3, bulwark: 3 });
    expect(bestPartyCounts(save, 2)).toEqual({ faith: 2, bulwark: 2 });
    expect(bestPartyCounts({ ...save, heroes: [] }, 3)).toEqual({});
  });
});

describe('familyProgress', () => {
  test('lists every family carried, with its level and the tags missing for the next one', () => {
    expect(familyProgress({ wild: 1, faith: 3, bulwark: 6, watch: 4 })).toEqual([
      { family: 'bulwark', count: 6, level: 3, toNext: 0 },
      { family: 'watch', count: 4, level: 2, toNext: 2 },
      { family: 'faith', count: 3, level: 1, toNext: 1 },
      { family: 'wild', count: 1, level: 0, toNext: 1 },
    ]);
  });

  test('ties keep the families order, and an empty party carries nothing', () => {
    expect(familyProgress({ wild: 2, faith: 2 }).map((entry) => entry.family)).toEqual(['faith', 'wild']);
    expect(familyProgress({})).toEqual([]);
  });
});
