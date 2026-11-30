import { menuLead, hasProgress } from './menu';
import { newProfile, startingOffer } from './profile';

const offer = startingOffer('menu');
const profile = newProfile(offer, offer.slice(0, 3).map((r) => r.hero.id), 'menu');

describe('the main menu', () => {
  it('offers Continue only when the save has progress', () => {
    expect(menuLead({ profile: null, run: null, offer: null }, false)).toBeNull();
    expect(menuLead({ profile, run: null, offer: null }, false)).toBe('continue');
    // A new player's drawn offer counts: starting over would redraw it.
    expect(menuLead({ profile: null, run: null, offer }, false)).toBe('continue');
  });

  it('offers Resume when opened from a game', () => {
    expect(menuLead({ profile, run: null, offer: null }, true)).toBe('resume');
  });

  it('knows when a new game would erase something', () => {
    expect(hasProgress({ profile: null, run: null, offer: null })).toBe(false);
    expect(hasProgress({ profile, run: null, offer: null })).toBe(true);
  });
});
