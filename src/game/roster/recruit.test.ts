import { baseClasses } from '@/content/roster';

import { heroOffer, recruit, threatFamiliesOf } from './recruit';

describe('the new player’s offer', () => {
  it('offers one hero of each base class, the same for a seed', () => {
    const offer = heroOffer('seed');
    expect(offer.map((r) => r.hero.classId)).toEqual(baseClasses);
    expect(heroOffer('seed')).toEqual(offer);
    expect(new Set(offer.map((r) => r.hero.id)).size).toBe(offer.length);
  });

  it('always covers at least 4 threat families', () => {
    for (let i = 0; i < 500; i++) expect(threatFamiliesOf(heroOffer(`seed${i}`)).length).toBeGreaterThanOrEqual(4);
  });

  it('kits each hero out: a weapon, armour and a healing potion they wear', () => {
    const { hero, gear } = recruit('h', 'warrior', 'seed');
    expect(hero.level).toBe(1);
    expect(gear.map((g) => g.uid)).toEqual([hero.equipment.weapon, hero.equipment.armor]);
    expect(hero.equipment.consumable).toBe('healingPotion');
    expect(hero.roll).toBeDefined();
  });
});
