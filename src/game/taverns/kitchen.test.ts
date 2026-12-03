import { healRules } from '@/content/heal';
import { kitchenRules } from '@/content/story';

import { newProfile, startingOffer, type Profile } from '../profile';
import { cookNeed, cookProvisions } from './kitchen';
import { healAllProvisions, healHeroProvisions, healHeroProvisionsCost } from './heal';

const offer = startingOffer('kitchen-test');
const profile = (): Profile => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'kitchen-test');
const withMeat = (meat: number, kitchenOpen = true): Profile => ({
  ...profile(),
  materials: { ore: 0, meat, provisions: 0, timber: 0, stone: 0 },
  story: { ...profile().story, flags: { ...profile().story.flags, kitchenOpen } },
});

describe("Odda's kitchen", () => {
  it('refuses to cook before the kitchen opens, and converts at the ratio after', () => {
    expect(cookNeed(withMeat(6, false))).toEqual({ meat: 0, provisions: 0 });
    expect(cookProvisions(withMeat(6, false))).toEqual(withMeat(6, false));
    expect(cookNeed(withMeat(6))).toEqual({ meat: 6, provisions: 6 });
    const cooked = cookProvisions(withMeat(6));
    expect(cooked.materials.meat).toBe(6 - 6 * kitchenRules.meatPerProvision);
    expect(cooked.materials.provisions).toBe(6);
    // Cooks everything banked, an explicit tap; nothing banked changes nothing.
    expect(cookProvisions(withMeat(0))).toEqual(withMeat(0));
    expect(kitchenRules.meatPerProvision).toBe(1);
  });

  it('hot meals spend provisions and not meat', () => {
    const hurt: Profile = { ...cookProvisions(withMeat(6)), wounds: { [offer[0].hero.id]: 10 } };
    const before = hurt.materials;
    const healed = healHeroProvisions(hurt, offer[0].hero.id);
    expect(healed.materials.provisions).toBe(before.provisions - healHeroProvisionsCost(hurt, offer[0].hero.id));
    expect(healHeroProvisionsCost(hurt, offer[0].hero.id)).toBe(Math.max(healRules.minPerHero, Math.ceil(healRules.provisionsPerHp * 10)));
    expect(healed.materials.meat).toBe(before.meat);
    expect(healed.wounds[offer[0].hero.id]).toBe(0);
    const all = healAllProvisions({ ...hurt, wounds: { [offer[0].hero.id]: 10, [offer[1].hero.id]: 5 } });
    expect(all.materials.meat).toBe(before.meat);
    expect(all.materials.provisions).toBeLessThan(before.provisions);
  });
});
