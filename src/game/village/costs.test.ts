import { innRenovations } from '@/content/village';
import { shopTiers } from '@/content/shop';

import { newProfile, startingOffer, type Profile } from '../profile';
import { canAfford, costLine, costParts, pay, type Cost } from './costs';

const offer = startingOffer('costs-test');
const base = newProfile(offer, [offer[0].hero.id], 'costs-test');
const withMaterials = (gold: number, materials: Partial<Profile['materials']>): Profile => ({ ...base, gold, materials: { ...base.materials, ...materials } });

describe('a cost in gold and materials', () => {
  it('canAfford checks every part, and is short when any one of them is', () => {
    const cost: Cost = { gold: 80, timber: 20, stone: 30 };
    expect(canAfford(withMaterials(80, { timber: 20, stone: 30 }), cost)).toBe(true);
    expect(canAfford(withMaterials(79, { timber: 20, stone: 30 }), cost)).toBe(false);
    expect(canAfford(withMaterials(80, { timber: 19, stone: 30 }), cost)).toBe(false);
    expect(canAfford(withMaterials(80, { timber: 20, stone: 29 }), cost)).toBe(false);
    // A part the cost doesn't name is never short.
    expect(canAfford(withMaterials(80, { timber: 20, stone: 30 }), { gold: 80 })).toBe(true);
  });

  it('pay charges every part — or refuses, changing nothing', () => {
    const cost: Cost = { gold: 80, timber: 20, stone: 30 };
    const paid = pay(withMaterials(100, { timber: 25, stone: 40 }), cost);
    expect(paid.gold).toBe(20);
    expect(paid.materials.timber).toBe(5);
    expect(paid.materials.stone).toBe(10);
    const short = withMaterials(100, { timber: 25, stone: 29 });
    expect(pay(short, cost)).toBe(short);
  });

  it('costLine lists every non-zero part: one, two and three', () => {
    expect(costLine({ gold: 80 })).toBe('80g');
    expect(costLine({ gold: 80, stone: 10 })).toBe('80g · 10 stone');
    expect(costLine({ gold: 250, timber: 20, stone: 30 })).toBe('250g · 20 timber · 30 stone');
    // Zero parts never show.
    expect(costLine({ gold: 60, timber: 10 })).toBe('60g · 10 timber');
  });

  it('costParts marks each part short against the profile', () => {
    const p = withMaterials(80, { stone: 5 });
    expect(costParts(p, { gold: 80, stone: 10 })).toEqual([
      { label: '80g', short: false },
      { label: '10 stone', short: true },
    ]);
    expect(costParts(withMaterials(250, { timber: 20, stone: 30 }), innRenovations[1].cost).every((part) => !part.short)).toBe(true);
  });

  it('the game’s costs are the design’s part-3 table (PLACEHOLDER, tune)', () => {
    expect(innRenovations[0].cost).toEqual({ gold: 80, stone: 10 });
    expect(innRenovations[1].cost).toEqual({ gold: 250, timber: 20, stone: 30 });
    expect(shopTiers[1].cost).toEqual({ gold: 100, timber: 10 });
    expect(shopTiers[2].cost).toEqual({ gold: 200, stone: 15 });
  });
});
