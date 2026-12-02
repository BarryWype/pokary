import { innRenovations } from '@/content/village';

import { newProfile, startingOffer, type Profile } from '../profile';
import { renovateInn } from './renovate';

const offer = startingOffer('renovate');
const base = newProfile(offer, [offer[0].hero.id], 'renovate');
/** A guild with the workshop standing, so the inn's renovations are unlocked. */
const withWorkshop = (p: Profile): Profile => ({ ...p, buildings: { workshop: { state: 'built' } } });
/** A guild that can pay the whole cost of the inn's next stage. */
const canPay = (p: Profile, tier: number): Profile => {
  const cost = innRenovations.find((r) => r.toTier === tier)!.cost;
  return { ...p, gold: cost.gold, materials: { ...p.materials, stone: cost.stone ?? 0, timber: cost.timber ?? 0 } };
};

describe('renovating the inn', () => {
  it('pays the next stage’s whole cost — gold and materials — and bumps the tier', () => {
    let p: Profile = withWorkshop(canPay(base, 1));
    p = renovateInn(p);
    expect(p.innTier).toBe(1);
    expect(p.gold).toBe(0);
    expect(p.materials.stone).toBe(0);
    p = withWorkshop(canPay(p, 2));
    p = renovateInn(p);
    expect(p.innTier).toBe(2);
    expect(p.gold).toBe(0);
    expect(p.materials.stone).toBe(0);
    expect(p.materials.timber).toBe(0);
  });

  it('refuses when any part is short — gold, stone or timber — changing nothing', () => {
    const cost = innRenovations[0].cost;
    const shortGold = withWorkshop({ ...base, gold: cost.gold - 1, materials: { ...base.materials, stone: cost.stone ?? 0 } });
    expect(renovateInn(shortGold)).toBe(shortGold);
    const shortStone = withWorkshop({ ...base, gold: cost.gold, materials: { ...base.materials, stone: (cost.stone ?? 0) - 1 } });
    expect(renovateInn(shortStone)).toBe(shortStone);
    const second = innRenovations[1].cost;
    const shortTimber = withWorkshop({ ...base, gold: second.gold, materials: { ...base.materials, stone: second.stone ?? 0, timber: (second.timber ?? 0) - 1 }, innTier: 1 });
    expect(renovateInn(shortTimber)).toBe(shortTimber);
  });

  it('refuses at the top stage, and nothing is ever charged then', () => {
    const p = withWorkshop({ ...base, gold: 1000, materials: { ...base.materials, stone: 50, timber: 50 }, innTier: 2 as const });
    expect(renovateInn(p)).toBe(p);
    const short = renovateInn(withWorkshop({ ...base, gold: 0, innTier: 0 as const }));
    expect(short.gold).toBe(0);
    expect(short.innTier).toBe(0);
  });

  it('refuses before the workshop stands, and works once it does', () => {
    const gated = { ...base, gold: 1000, materials: { ...base.materials, stone: 50 }, innTier: 0 as const };
    expect(gated.buildings.workshop.state).toBe('none');
    expect(renovateInn(gated)).toBe(gated);
    const done = renovateInn(withWorkshop(gated));
    expect(done.innTier).toBe(1);
    expect(done.gold).toBe(1000 - innRenovations[0].cost.gold);
  });
});
