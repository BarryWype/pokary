import { menuLead, hasProgress, storyReplay } from './menu';
import { newProfile, startingOffer } from './profile';
import { markCardSeen, newStory } from './story';
import { storyCards } from '@/content/story';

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

  it('replays the story so far: every seen card, in order, and nothing when none was seen', () => {
    expect(storyReplay({ profile: null, run: null, offer: null })).toEqual([]);
    expect(storyReplay({ profile, run: null, offer: null })).toEqual([]);
    const seen = { ...profile, story: markCardSeen(markCardSeen(newStory(), storyCards['cellar-1']), storyCards['odda-1']) };
    expect(storyReplay({ profile: seen, run: null, offer: null })).toEqual([storyCards['cellar-1'], storyCards['odda-1']]);
  });
});
