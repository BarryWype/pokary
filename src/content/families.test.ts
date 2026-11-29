import { classAffinities, gearProfiles } from '@/content/equipment';
import { families } from '@/content/families';
import { heroClasses } from '@/content/heroes';

import { familyEffects } from '@/game/expeditions/familyEffects';
import type { GearType, HeroClassId } from '@/game/types';

describe('no class anchors its own family alone', () => {
  test('one-handed weapons carry a second tag of another family; two-handed ones none', () => {
    for (const [type, profile] of Object.entries(gearProfiles)) {
      if (profile.slot !== 'weapon') expect([type, profile.secondFamily]).toEqual([type, undefined]);
      else if (profile.twoHanded) expect([type, profile.secondFamily]).toEqual([type, undefined]);
      else expect([type, profile.secondFamily !== undefined && profile.secondFamily !== profile.familyTag]).toEqual([type, true]);
    }
  });

  // A matching helmet takes some classes to 4 (doc/design/families/, Helmets); the balance pass may raise the thresholds.
  test('class tag plus gear tags of its own family is at most 4 in any gear it can use', () => {
    const types = Object.keys(gearProfiles) as GearType[];
    const offhands = types.filter((type) => gearProfiles[type].slot === 'offhand');
    const broken: string[] = [];
    for (const classId of Object.keys(heroClasses) as HeroClassId[]) {
      const own = heroClasses[classId].familyTag;
      const affinities = classAffinities[classId];
      const usable = (slot: 'weapon' | 'armor' | 'helmet') =>
        types.filter((type) => gearProfiles[type].slot === slot && affinities[type as keyof typeof affinities] !== 'unfit');
      for (const weapon of usable('weapon')) {
        for (const armour of usable('armor')) {
          for (const helmet of usable('helmet')) {
            const gear = gearProfiles[weapon].twoHanded ? [[weapon, armour, helmet]] : offhands.map((offhand) => [weapon, armour, helmet, offhand]);
            for (const set of gear) {
              const tags = (type: GearType) =>
                (gearProfiles[type].familyTag === own ? (gearProfiles[type].twoHanded ? 2 : 1) : 0) + (gearProfiles[type].secondFamily === own ? 1 : 0);
              const count = 1 + set.reduce((sum, type) => sum + tags(type), 0);
              if (count > 4) broken.push(`${classId} in ${set.join(', ')}: ${count} ${own}`);
            }
          }
        }
      }
    }
    expect(broken).toEqual([]);
  });

  test('every class can wear at least three helmet types', () => {
    const helmets = (Object.keys(gearProfiles) as GearType[]).filter((type) => gearProfiles[type].slot === 'helmet');
    for (const classId of Object.keys(heroClasses) as HeroClassId[]) {
      const affinities = classAffinities[classId] as Partial<Record<GearType, string>>;
      expect([classId, helmets.filter((type) => affinities[type] !== 'unfit').length >= 3]).toEqual([classId, true]);
    }
  });
});

describe('every family level is built', () => {
  // A threat family's levels also answer its threat, but each level still has an effect of its own.
  test.each(families.flatMap((family) => [1, 2, 3].map((level) => [family.id, level] as const)))('%s level %i has an effect', (id, level) => {
    expect(familyEffects.some((effect) => effect.family === id && effect.level === level)).toBe(true);
  });
});
