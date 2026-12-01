import { bridgeOpen, oddaTeaseLines, storyCards } from '@/content/story';

import { startRun } from './dungeon/run';
import type { RunState } from './dungeon/types';
import { bankRun, newProfile, startingOffer } from './profile';
import { cardFromSeen, markCardSeen, newStory, storyAfterRun, storyBeat, teaseLine } from './story';

const offer = startingOffer('story-test');
const picked = [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id];
const profile = () => newProfile(offer, picked, 'story-test');
const finished = (status: RunState['status'], locationId = 'cave'): RunState => {
  const p = profile();
  const run = startRun(p.roster, p.squad, locationId, 'r');
  return { ...run, status, loot: { gold: 10, xp: 5, gear: [], consumables: {}, materials: {} } };
};

describe('the story flags follow the runs', () => {
  it('a won run in the cellar sets cellarCleared, a won run on the trail sets oddaRescued; nothing else does', () => {
    expect(storyAfterRun(newStory(), finished('won', 'tavernCellar')).flags.cellarCleared).toBe(true);
    expect(storyAfterRun(newStory(), finished('won', 'goblinTrail')).flags.oddaRescued).toBe(true);
    expect(storyAfterRun(newStory(), finished('left', 'tavernCellar')).flags.cellarCleared).toBe(false);
    expect(storyAfterRun(newStory(), finished('wiped', 'goblinTrail')).flags.oddaRescued).toBe(false);
    expect(storyAfterRun(newStory(), finished('won', 'cave')).flags).toEqual({ escaped: false, cellarCleared: false, oddaRescued: false, kitchenOpen: false, tamsinHeard: false, tamsinRescued: false });
    // Setting a flag twice changes nothing.
    const once = storyAfterRun(newStory(), finished('won', 'goblinTrail'));
    expect(storyAfterRun(once, finished('won', 'goblinTrail'))).toBe(once);
  });

  it('bankRun sets the flags from the run’s location and status', () => {
    expect(bankRun(profile(), finished('won', 'tavernCellar')).story.flags.cellarCleared).toBe(true);
    expect(bankRun(profile(), finished('wiped', 'tavernCellar')).story.flags.cellarCleared).toBe(false);
    expect(bankRun(profile(), finished('won', 'goblinTrail')).story.flags.oddaRescued).toBe(true);
    expect(bankRun(profile(), finished('left', 'goblinTrail')).story.flags.oddaRescued).toBe(false);
  });
});

describe('storyBeat', () => {
  it('is the furthest beat reached', () => {
    expect(storyBeat({ story: newStory() })).toBe('escape');
    const escaped = { story: { ...newStory(), flags: { ...newStory().flags, escaped: true } } };
    expect(storyBeat(escaped)).toBe('cellar');
    const cellar = { story: { ...newStory(), flags: { ...newStory().flags, escaped: true, cellarCleared: true, oddaRescued: false } } };
    expect(storyBeat(cellar)).toBe('trail');
    const odda = { story: { ...newStory(), flags: { escaped: true, cellarCleared: true, oddaRescued: true, kitchenOpen: false, tamsinHeard: false, tamsinRescued: false } } };
    // After Odda the beat is the woods until the kitchen opens.
    expect(storyBeat(odda)).toBe('woods');
    const kitchen = { story: { ...newStory(), flags: { ...odda.story.flags, kitchenOpen: true }, quests: { larder: { delivered: 40, done: true } } } };
    expect(storyBeat(kitchen)).toBe('kitchen');
  });
});

describe('the bridge', () => {
  it('is closed before Odda and open after, while storyBridge.afterOdda is on', () => {
    expect(bridgeOpen({ story: newStory() })).toBe(false);
    expect(bridgeOpen({ story: { ...newStory(), flags: { ...newStory().flags, escaped: true, cellarCleared: true } } })).toBe(false);
    expect(bridgeOpen({ story: { ...newStory(), flags: { ...newStory().flags, oddaRescued: true } } })).toBe(true);
  });
});

describe('seen cards', () => {
  it('records a static card by id and a generated one whole, and resolves both back', () => {
    const story = markCardSeen(newStory(), storyCards['cellar-1']);
    expect(story.seenCards).toEqual(['cellar-1']);
    expect(cardFromSeen(story.seenCards[0])).toEqual(storyCards['cellar-1']);
    // Recording twice changes nothing.
    expect(markCardSeen(story, storyCards['cellar-1'])).toBe(story);
    const generated = { id: 'escape-3', speaker: null, portrait: null, lines: ['Hilde, Krag and Mercy turn back toward the gap. You don’t look back.'] };
    const withGenerated = markCardSeen(story, generated);
    expect(cardFromSeen(withGenerated.seenCards[1])).toEqual(generated);
  });
});

describe('Odda’s tease line', () => {
  it('is one of the content’s lines, picked by seed', () => {
    const line = teaseLine('guild-seed');
    expect(oddaTeaseLines).toContain(line);
    expect(teaseLine('guild-seed')).toBe(line);
  });
});
