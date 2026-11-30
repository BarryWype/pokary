import { innRenovations } from '@/content/village';

import { newProfile, startingOffer, type Profile } from '../profile';
import { renovateInn } from './renovate';

const offer = startingOffer('renovate');
const base = newProfile(offer, [offer[0].hero.id], 'renovate');

describe('renovating the inn', () => {
  it('pays the next stage’s cost and bumps the tier', () => {
    const gold = innRenovations[0].cost + innRenovations[1].cost;
    let p: Profile = { ...base, gold, innTier: 0 };
    p = renovateInn(p);
    expect(p.innTier).toBe(1);
    expect(p.gold).toBe(gold - innRenovations[0].cost);
    p = renovateInn(p);
    expect(p.innTier).toBe(2);
    expect(p.gold).toBe(gold - innRenovations[0].cost - innRenovations[1].cost);
  });

  it('refuses when gold is short, changing nothing', () => {
    const p = { ...base, gold: innRenovations[0].cost - 1, innTier: 0 as const };
    expect(renovateInn(p)).toBe(p);
  });

  it('refuses at the top stage, and gold never goes negative', () => {
    const p = { ...base, gold: 1000, innTier: 2 as const };
    expect(renovateInn(p)).toBe(p);
    const short = renovateInn({ ...base, gold: 0, innTier: 0 as const });
    expect(short.gold).toBe(0);
    expect(short.innTier).toBe(0);
  });
});
