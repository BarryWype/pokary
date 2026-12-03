import { dishesRules } from '@/content/dishes';
import { newProfile, startingOffer, type Profile } from '@/game/profile';

import { larderTeaseLine } from '@/content/story';

import { anyWounded, canWashUp, cleanliness, dealPlates, isClean, sinkTeaseLine, washUpHeal, wipe, type Plate } from './dishes';
import { healAllCost, healAllProvisionsCost } from './heal';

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

describe('washUpHeal', () => {
  const profile = () => {
    const offer = startingOffer('dishes-test');
    return newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'dishes-test');
  };

  it('clears every hero’s wounds and refills an empty squad, first hero in front', () => {
    const base = profile();
    const p = { ...base, wounds: Object.fromEntries(base.roster.heroes.map((h) => [h.id, 5])), squad: [] as typeof base.squad };
    const healed = washUpHeal(p);
    expect(healed.wounds).toEqual({});
    expect(healed.squad).toHaveLength(3);
    expect(healed.squad[0].row).toBe('front');
    expect(healed.squad.slice(1).every((s) => s.row === 'back')).toBe(true);
  });

  it('leaves a non-empty squad alone', () => {
    const base = profile();
    const p = { ...base, wounds: { [base.roster.heroes[0].id]: 3 } };
    const healed = washUpHeal(p);
    expect(healed.wounds).toEqual({});
    expect(healed.squad).toEqual(p.squad);
  });
});

describe('canWashUp', () => {
  const profile = () => {
    const offer = startingOffer('gate');
    return newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'gate');
  };

  it('is true only while a hero is wounded and the guild cannot afford Odda’s healing', () => {
    const base = profile();
    const wounded = { ...base, wounds: { [base.roster.heroes[0].id]: 3 } };
    expect(canWashUp(base)).toBe(false);
    expect(anyWounded(base)).toBe(false);
    // Wounded and broke: the kitchen is the way out.
    expect(canWashUp(wounded)).toBe(true);
    expect(anyWounded(wounded)).toBe(true);
    // Wounded but able to pay the heal row: no washing up.
    const rich = { ...wounded, gold: healAllCost(wounded).price + 10 };
    expect(canWashUp(rich)).toBe(false);
    expect(anyWounded(rich)).toBe(true);
    // Exactly enough gold still counts as able to pay.
    const exact = { ...wounded, gold: healAllCost(wounded).price };
    expect(canWashUp(exact)).toBe(false);
  });

  it('counts provisions too once the kitchen is open: the dishes open only when the guild can afford neither gold nor a hot meal', () => {
    const base = profile();
    const open = { ...base, story: { ...base.story, flags: { ...base.story.flags, kitchenOpen: true } } };
    const wounded = { ...open, wounds: { [base.roster.heroes[0].id]: 30 } };
    const mealPrice = healAllProvisionsCost(wounded);
    expect(mealPrice).toBeGreaterThan(0);
    // Gold only: no dishes. Provisions only: no dishes. Both: no. Neither: yes.
    const goldOnly = { ...wounded, gold: healAllCost(wounded).price + 5, materials: { ore: 0, meat: 0, provisions: 0, timber: 0, stone: 0 } };
    expect(canWashUp(goldOnly)).toBe(false);
    const provisionsOnly = { ...wounded, gold: 0, materials: { ore: 0, meat: 0, provisions: mealPrice + 5, timber: 0, stone: 0 } };
    expect(canWashUp(provisionsOnly)).toBe(false);
    const both = { ...wounded, gold: healAllCost(wounded).price, materials: { ore: 0, meat: 0, provisions: mealPrice, timber: 0, stone: 0 } };
    expect(canWashUp(both)).toBe(false);
    const neither = { ...wounded, gold: 0, materials: { ore: 0, meat: 0, provisions: mealPrice - 1, timber: 0, stone: 0 } };
    expect(canWashUp(neither)).toBe(true);
  });

  it('ignores provisions before the kitchen opens: no gold but enough larder provisions still lets a broke guild wash up', () => {
    const base = profile();
    const wounded = { ...base, wounds: { [base.roster.heroes[0].id]: 30 } };
    const mealPrice = healAllProvisionsCost(wounded);
    const brokeWithProvisions: Profile = { ...wounded, gold: 0, materials: { ore: 0, meat: 0, provisions: mealPrice + 5, timber: 0, stone: 0 } };
    // Before the kitchen there are no hot meals, so the provisions cannot pay: dishes open.
    expect(canWashUp(brokeWithProvisions)).toBe(true);
    // The same profile once the kitchen is open: the provisions could buy a hot meal, so no dishes.
    const opened = { ...brokeWithProvisions, story: { ...base.story, flags: { ...base.story.flags, kitchenOpen: true } } };
    expect(canWashUp(opened)).toBe(false);
  });

  it('teases with the larder line only once the kitchen is open and it is the provisions that could pay', () => {
    const base = profile();
    const wounded = { ...base, wounds: { [base.roster.heroes[0].id]: 30 } };
    const mealPrice = healAllProvisionsCost(wounded);
    const provisionsCouldPay: Profile = { ...wounded, gold: 0, materials: { ore: 0, meat: 0, provisions: mealPrice, timber: 0, stone: 0 } };
    // Before the kitchen the larder line makes no sense (no hot meals to pay for).
    expect(sinkTeaseLine(provisionsCouldPay)).not.toBe(larderTeaseLine);
    const opened = { ...provisionsCouldPay, story: { ...base.story, flags: { ...base.story.flags, kitchenOpen: true } } };
    expect(sinkTeaseLine(opened)).toBe(larderTeaseLine);
    // Gold can pay: one of the usual lines, not the larder one.
    const goldCanPay = { ...opened, gold: healAllCost(wounded).price + 5, materials: { ore: 0, meat: 0, provisions: 0, timber: 0, stone: 0 } };
    expect(sinkTeaseLine(goldCanPay)).not.toBe(larderTeaseLine);
  });
});
