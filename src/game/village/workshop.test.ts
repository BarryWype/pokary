import { workshopRules } from '@/content/story';

import { startRun } from '../dungeon/run';
import { newProfile, startingOffer, type Profile } from '../profile';
import { makeTorchBundle } from './workshop';

const offer = startingOffer('workshop-test');
const base = (): Profile => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'workshop-test');
const built = (p: Profile): Profile => ({ ...p, buildings: { workshop: { state: 'built' } }, materials: { ore: 0, meat: 0, provisions: 0, timber: 10, stone: 0 } });
const withTimber = (n: number): Profile => ({ ...base(), materials: { ...base().materials, timber: n } });

// The workshop's torch bundles (doc/design/act-one-flow-fixes-prompt.md §8):
// timber now, +2 torches on the next woods or ravine run, one waiting at a time.

describe('torch bundles', () => {
  it('refuses without the workshop, when the timber is short, and when one is already waiting', () => {
    expect(makeTorchBundle(withTimber(10))).toEqual(withTimber(10));
    const short = makeTorchBundle({ ...built(base()), materials: { ...built(base()).materials, timber: workshopRules.torchBundle.timber - 1 } });
    expect(short.torchBundle).toBe(false);
    const one = makeTorchBundle(built(withTimber(10)));
    expect(one.torchBundle).toBe(true);
    expect(one.materials.timber).toBe(10 - workshopRules.torchBundle.timber);
    expect(makeTorchBundle(one)).toBe(one);
  });

  it('the next woods or ravine run starts with the bundle’s torches on top, and the bundle is consumed by it', () => {
    const p = makeTorchBundle(built(withTimber(10)));
    // The store spends the bundle on the next woods or ravine run: startRun gets its torches.
    const woods = startRun(p.roster, p.squad, 'huntingWoods', 'bundle-w', {}, undefined, workshopRules.torchBundle.torches);
    expect(woods.torches).toBe(6 + workshopRules.torchBundle.torches);
    const ravine = startRun(p.roster, p.squad, 'ravine', 'bundle-r', {}, undefined, workshopRules.torchBundle.torches);
    expect(ravine.torches).toBe(6 + workshopRules.torchBundle.torches);
    // Another location starts plain.
    const cave = startRun(p.roster, p.squad, 'cave', 'bundle-c');
    expect(cave.torches).toBe(12);
  });
});
