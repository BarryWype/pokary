import { innRenovations } from '@/content/village';

import { newProfile, startingOffer, type Profile } from '../profile';
import { renovateInn } from './renovate';

const offer = startingOffer('renovate');
const base = newProfile(offer, [offer[0].hero.id], 'renovate');
/** A guild with the workshop standing, so the inn's renovations are unlocked. */
const withWorkshop = (p: Profile): Profile => ({ ...p, buildings: { workshop: { state: 'built' } } });

describe('renovating the inn', () => {
  it('pays the next stage’s cost and bumps the tier', () => {
    const gold = innRenovations[0].cost + innRenovations[1].cost;
    let p: Profile = withWorkshop({ ...base, gold, innTier: 0 });
    p = renovateInn(p);
    expect(p.innTier).toBe(1);
    expect(p.gold).toBe(gold - innRenovations[0].cost);
    p = renovateInn(p);
    expect(p.innTier).toBe(2);
    expect(p.gold).toBe(gold - innRenovations[0].cost - innRenovations[1].cost);
  });

  it('refuses when gold is short, changing nothing', () => {
    const p = withWorkshop({ ...base, gold: innRenovations[0].cost - 1, innTier: 0 as const });
    expect(renovateInn(p)).toBe(p);
  });

  it('refuses at the top stage, and gold never goes negative', () => {
    const p = withWorkshop({ ...base, gold: 1000, innTier: 2 as const });
    expect(renovateInn(p)).toBe(p);
    const short = renovateInn(withWorkshop({ ...base, gold: 0, innTier: 0 as const }));
    expect(short.gold).toBe(0);
    expect(short.innTier).toBe(0);
  });

  it('refuses before the workshop stands, and works once it does', () => {
    const gated = { ...base, gold: 1000, innTier: 0 as const };
    expect(gated.buildings.workshop.state).toBe('none');
    expect(renovateInn(gated)).toBe(gated);
    const built = { ...gated, buildings: { workshop: { state: 'built' as const } } };
    const done = renovateInn(built);
    expect(done.innTier).toBe(1);
    expect(done.gold).toBe(1000 - innRenovations[0].cost);
  });
});
