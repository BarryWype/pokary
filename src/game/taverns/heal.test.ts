import { healRules } from '@/content/heal';

import { newProfile, startingOffer, type Profile } from '../profile';
import { carriedHp, healAll, healAllCost, healAllProvisions, healAllProvisionsCost, healCost, healHero, healHeroProvisions, healHeroProvisionsCost, isKnockedOut, maxHpOf, woundCounts, woundsOf } from './heal';

const base = () => {
  const offer = startingOffer('heal-test');
  return newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'heal-test');
};

/** A profile with the given wounds, gold and Odda flag. */
const withState = (wounds: Record<string, number>, gold: number, oddaRescued = true): Profile => {
  const p = base();
  return { ...p, wounds, gold, story: { ...p.story, flags: { ...p.story.flags, oddaRescued } } };
};

describe('wounds and carried HP', () => {
  it('missing or 0 wounds means full health; wounds at max HP means knocked out', () => {
    const p = base();
    const id = p.roster.heroes[0].id;
    const maxHp = maxHpOf(p, id);
    expect(woundsOf(p, id)).toBe(0);
    expect(carriedHp(p, id)).toBe(maxHp);
    expect(isKnockedOut(p, id)).toBe(false);
    const hurt = { ...p, wounds: { [id]: 4 } };
    expect(carriedHp(hurt, id)).toBe(maxHp - 4);
    expect(isKnockedOut(hurt, id)).toBe(false);
    const down = { ...p, wounds: { [id]: maxHp } };
    expect(carriedHp(down, id)).toBe(0);
    expect(isKnockedOut(down, id)).toBe(true);
  });

  it('counts the guild’s wounded and knocked out', () => {
    const p = base();
    const [a, b, c] = p.roster.heroes.map((h) => h.id);
    const maxA = maxHpOf(p, a);
    expect(woundCounts(p)).toEqual({ wounded: 0, knockedOut: 0 });
    expect(woundCounts({ ...p, wounds: { [a]: 3, [b]: maxHpOf(p, b) } })).toEqual({ wounded: 2, knockedOut: 1 });
    expect(woundCounts({ ...p, wounds: { [a]: maxA, [c]: 1 } })).toEqual({ wounded: 2, knockedOut: 1 });
  });
});

describe('heal prices', () => {
  it('charges per HP missing with a minimum per hero, full price before Odda', () => {
    const p = base();
    const id = p.roster.heroes[0].id;
    const hurt = withState({ [id]: 10 }, 0, false);
    const { full, price } = healCost(hurt, id);
    expect(full).toBe(Math.max(healRules.minPerHero, Math.ceil(healRules.goldPerHp * 10)));
    expect(price).toBe(full); // no discount before Odda
    // A scratch still costs the minimum.
    expect(healCost(withState({ [id]: 1 }, 0, false), id)).toEqual({ full: healRules.minPerHero, price: healRules.minPerHero });
    // Nothing to heal is free.
    expect(healCost(withState({}, 0), id)).toEqual({ full: 0, price: 0 });
  });

  it('charges Odda’s discount after she is rescued: half price, never free', () => {
    const p = base();
    const id = p.roster.heroes[0].id;
    const hurt = withState({ [id]: 10 }, 0, true);
    const { full, price } = healCost(hurt, id);
    expect(price).toBe(Math.max(healRules.minPerHero, Math.ceil(full * (1 - healRules.oddaDiscount))));
    expect(price).toBeLessThan(full);
    // The minimum holds even at half price.
    expect(healCost(withState({ [id]: 1 }, 0, true), id).price).toBe(healRules.minPerHero);
  });

  it('a level 1 squad brought home empty costs about a trail run full, half with the discount', () => {
    const p = base();
    const empty = Object.fromEntries(p.roster.heroes.map((h) => [h.id, maxHpOf(p, h.id)]));
    const before = withState(empty, 0, false);
    const full = healAllCost(before).full;
    // The full price is the sum of the per-hero prices, each per HP missing with the minimum.
    const sum = p.roster.heroes.reduce((s, h) => s + healCost(before, h.id).full, 0);
    expect(full).toBe(sum);
    expect(full).toBeGreaterThan(10);
    const discounted = healAllCost(withState(empty, 0, true));
    expect(discounted.full).toBe(full);
    expect(discounted.price).toBe(Math.ceil(full * (1 - healRules.oddaDiscount)));
  });

  it('healAllCost sums the whole guild', () => {
    const p = base();
    const [a, b] = p.roster.heroes.map((h) => h.id);
    const both = withState({ [a]: 5, [b]: 20 }, 0, true);
    const all = healAllCost(both);
    expect(all.full).toBe(healCost(both, a).full + healCost(both, b).full + healCost(both, p.roster.heroes[2].id).full);
    expect(all.price).toBe(Math.max(healRules.minPerHero, Math.ceil(all.full * (1 - healRules.oddaDiscount))));
  });
});

describe('healing', () => {
  it('healHero charges the price and clears the wounds; refused when broke or nothing to heal', () => {
    const p = base();
    const id = p.roster.heroes[0].id;
    const hurt = withState({ [id]: 10 }, 100, true);
    const { price } = healCost(hurt, id);
    const healed = healHero(hurt, id);
    expect(healed.gold).toBe(100 - price);
    expect(healed.wounds[id]).toBe(0);
    // Short of gold, or full health: the profile is unchanged.
    expect(healHero(withState({ [id]: 10 }, price - 1, true), id)).toEqual(withState({ [id]: 10 }, price - 1, true));
    expect(healHero(withState({}, 100, true), id)).toBeDefined();
    const healthy = withState({}, 100, true);
    expect(healHero(healthy, id)).toBe(healthy);
  });

  it('healAll charges once and clears every wound; refused when broke or nobody is wounded', () => {
    const p = base();
    const wounds = Object.fromEntries(p.roster.heroes.map((h) => [h.id, 7]));
    const hurt = withState(wounds, 100, true);
    const { price } = healAllCost(hurt);
    const healed = healAll(hurt);
    expect(healed.gold).toBe(100 - price);
    expect(Object.values(healed.wounds).every((w) => w === 0)).toBe(true);
    // Short of gold: unchanged.
    const broke = withState(wounds, price - 1, true);
    expect(healAll(broke)).toBe(broke);
    // Nobody wounded: unchanged.
    const healthy = withState({}, 100, true);
    expect(healAll(healthy)).toBe(healthy);
  });
});

describe('hot meals (provisions)', () => {
  const withProvisions = (wounds: Record<string, number>, provisions: number): Profile => {
    const p = withState(wounds, 0, true);
    return { ...p, materials: { ore: 0, meat: 0, provisions, timber: 0, stone: 0 }, story: { ...p.story, flags: { ...p.story.flags, kitchenOpen: true } } };
  };

  it('prices by HP missing, at least 1, rounded up, no discount', () => {
    const p = base();
    const id = p.roster.heroes[0].id;
    expect(healHeroProvisionsCost(withState({ [id]: 10 }, 0, true), id)).toBe(Math.max(healRules.minPerHero, Math.ceil(healRules.provisionsPerHp * 10)));
    expect(healHeroProvisionsCost(withState({ [id]: 1 }, 0, true), id)).toBe(healRules.minPerHero);
    expect(healHeroProvisionsCost(withState({}, 0, true), id)).toBe(0);
    // Heal all: the whole guild's missing HP at once (the example: ~80 HP missing ≈ 4 provisions).
    const empty = Object.fromEntries(p.roster.heroes.map((h) => [h.id, maxHpOf(p, h.id)]));
    const cost = healAllProvisionsCost(withState(empty, 0, true));
    expect(cost).toBe(Math.max(healRules.minPerHero, Math.ceil(healRules.provisionsPerHp * p.roster.heroes.reduce((sum, h) => sum + maxHpOf(p, h.id), 0))));
    expect(cost).toBeGreaterThanOrEqual(1);
  });

  it('heals one hero or the whole guild with provisions, spending them', () => {
    const p = base();
    const [a, b] = p.roster.heroes.map((h) => h.id);
    const hurt = withProvisions({ [a]: 10, [b]: 20 }, 50);
    const one = healHeroProvisions(hurt, a);
    expect(one.wounds[a]).toBe(0);
    expect(one.wounds[b]).toBe(20);
    expect(one.materials.provisions).toBe(50 - healHeroProvisionsCost(hurt, a));
    const all = healAllProvisions(hurt);
    expect(Object.values(all.wounds).every((w) => w === 0)).toBe(true);
    expect(all.materials.provisions).toBe(50 - healAllProvisionsCost(hurt));
    // Refused when provisions are short, or nothing to heal.
    const poor = withProvisions({ [a]: 10 }, 0);
    expect(healHeroProvisions(poor, a)).toBe(poor);
    expect(healAllProvisions(poor)).toBe(poor);
    expect(healAllProvisions(withProvisions({}, 50))).toEqual(withProvisions({}, 50));
  });

  it('refuses hot meals before the kitchen is open, even with provisions to spare', () => {
    const p = base();
    const [a] = p.roster.heroes.map((h) => h.id);
    // Same wounds and provisions, but the kitchen flag is still closed.
    const closed: Profile = { ...withState({ [a]: 10 }, 0, true), materials: { ore: 0, meat: 0, provisions: 50, timber: 0, stone: 0 } };
    expect(closed.story.flags.kitchenOpen).toBe(false);
    expect(healHeroProvisions(closed, a)).toBe(closed);
    expect(healAllProvisions(closed)).toBe(closed);
  });
});
