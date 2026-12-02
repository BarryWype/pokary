import { afterPickCards, bridgeOpen, escapeCards, escapeVoice, introCards, introColdOpen, larderTeaseLine, oddaTeaseLines, portraits, storyCards, storyRules, storySequences, teaseCard } from '@/content/story';

import { startRun } from './dungeon/run';
import type { RunState } from './dungeon/types';
import { bankRun, newProfile, startingOffer } from './profile';
import { cardFromSeen, markCardSeen, markEntrySeen, markRavineCalling, newStory, seenEntry, storyAfterRun, storyBeat, teaseLine } from './story';

// Asset requires all resolve to the same stub here; tell the two escape-2 voices apart.
jest.mock('../../assets/audio/narration/escape_2_f.m4a', () => 'escape_2_f');
jest.mock('../../assets/audio/narration/escape_2_m.m4a', () => 'escape_2_m');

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
    expect(storyAfterRun(newStory(), finished('won', 'cave')).flags).toEqual({ ...newStory().flags });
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
    const odda = { story: { ...newStory(), flags: { ...newStory().flags, escaped: true, cellarCleared: true, oddaRescued: true } } };
    // After Odda the beat is the woods until the cries are heard and the kitchen opens.
    expect(storyBeat(odda)).toBe('woods');
    const kitchen = { story: { ...newStory(), flags: { ...newStory().flags, escaped: true, cellarCleared: true, oddaRescued: true, kitchenOpen: true }, quests: { larder: { delivered: 40, done: true } } } };
    expect(storyBeat(kitchen)).toBe('kitchen');
  });

  it("gains 'ravine' while Marrow waits, even with the kitchen open (the ravine is the earlier step)", () => {
    const flags = { ...newStory().flags, escaped: true, cellarCleared: true, oddaRescued: true, ravineHeard: true };
    expect(storyBeat({ story: { ...newStory(), flags } })).toBe('ravine');
    // The kitchen open doesn't jump the queue: the ravine is §3.4, the kitchen §3.6.
    const kitchenToo = { story: { ...newStory(), flags: { ...flags, kitchenOpen: true }, quests: { larder: { delivered: 40, done: true } } } };
    expect(storyBeat(kitchenToo)).toBe('ravine');
    // Once Marrow is rescued, the kitchen is the step again (finished or not).
    expect(storyBeat({ story: { ...newStory(), flags: { ...flags, marrowRescued: true } } })).toBe('woods');
    expect(storyBeat({ story: { ...kitchenToo.story, flags: { ...kitchenToo.story.flags, marrowRescued: true } } })).toBe('kitchen');
  });
});

describe('the cries for help', () => {
  it('ravineCalling is set at the cries’ mark of provisions brought home, and not one below', () => {
    expect(markRavineCalling(newStory(), storyRules.criesAt).flags.ravineCalling).toBe(true);
    expect(markRavineCalling(newStory(), storyRules.criesAt - 1).flags.ravineCalling).toBe(false);
    // Delivered provisions count too (the “brought home in total” rule).
    const delivered = { ...newStory(), quests: { larder: { delivered: 20, done: false } } };
    expect(markRavineCalling(delivered, storyRules.criesAt - 20).flags.ravineCalling).toBe(true);
    // Set once: after the flag, nothing changes.
    const calling = markRavineCalling(newStory(), storyRules.criesAt);
    expect(markRavineCalling(calling, 0)).toBe(calling);
    // Already heard: the flag stays as it was.
    const heard = { ...newStory(), flags: { ...newStory().flags, ravineHeard: true } };
    expect(markRavineCalling(heard, storyRules.criesAt).flags.ravineCalling).toBe(false);
  });

  it('bankRun sets ravineCalling when the provisions brought home reach the mark', () => {
    const at = { ...profile(), materials: { ...profile().materials, provisions: storyRules.criesAt } };
    expect(bankRun(at, finished('left', 'huntingWoods')).story.flags.ravineCalling).toBe(true);
    const below = { ...profile(), materials: { ...profile().materials, provisions: storyRules.criesAt - 1 } };
    expect(bankRun(below, finished('left', 'huntingWoods')).story.flags.ravineCalling).toBe(false);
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
    const generated = { id: 'escape-3', speaker: null, portrait: null, lines: ['Hilde, Krag and Mercy turn back toward the gap. We don’t look back.'] };
    const withGenerated = markCardSeen(story, generated);
    expect(cardFromSeen(withGenerated.seenCards[1])).toEqual({ ...generated, voice: escapeVoice(generated) });
  });

  it('saves a generated card without its voice and re-attaches the voice by card id', () => {
    const [escape2, escape3] = escapeCards(offer, offer.slice(0, 3).map((r) => r.hero.id));
    for (const card of [escape2, escape3]) {
      expect(card.voice).toBeDefined();
      expect(JSON.parse(seenEntry(card))).not.toHaveProperty('voice');
      expect(cardFromSeen(seenEntry(card))).toEqual(card);
    }
  });

  it("voices escape-2 in the leader's voice: female for a tagged female name, male otherwise", () => {
    const female = escapeVoice({ id: 'escape-2', speaker: 'Hilde' });
    const male = escapeVoice({ id: 'escape-2', speaker: 'Garrick' });
    expect(female).toBe('escape_2_f');
    expect(male).toBe('escape_2_m');
    expect(escapeVoice({ id: 'escape-2', speaker: 'Rowan' })).toBe(male);
    expect(escapeVoice({ id: 'escape-2', speaker: 'Sable' })).toBe(female);
    const saved = JSON.stringify({ id: 'escape-2', speaker: 'Hilde', portrait: null, lines: ['…'] });
    expect(cardFromSeen(saved)?.voice).toBe(female);
  });

  it('records a raw entry (a card shown before the guild exists) once', () => {
    const story = markEntrySeen(newStory(), 'intro-1');
    expect(story.seenCards).toEqual(['intro-1']);
    expect(markEntrySeen(story, 'intro-1')).toBe(story);
    expect(markEntrySeen(story, 'intro-2').seenCards).toEqual(['intro-1', 'intro-2']);
  });
});

describe('the voiced intro narration', () => {
  it("is six cards, intro-1 to intro-6, the captain's portrait and no speaker, one voice file and one paragraph each", () => {
    expect(introCards.map((c) => c.id)).toEqual(['intro-1', 'intro-2', 'intro-3', 'intro-4', 'intro-5', 'intro-6']);
    for (const card of introCards) {
      expect(card.speaker).toBeNull();
      expect(card.portrait).toBe(portraits.captain);
      expect(card.voice).toBeDefined();
      expect(card.lines).toHaveLength(1);
    }
    // Card 3 is the long one and shows whole.
    expect(introCards[2].lines[0]).toBe(
      'We ran through the night. The road gave out at a tavern on the edge of nowhere. The door hung open. The tables were broken. There was blood on the floor, and small, clawed tracks leading into the woods.',
    );
  });

  it('is registered in storyCards, so a seen intro card resolves back for the replay', () => {
    for (const card of introCards) {
      expect(storyCards[card.id]).toBe(card);
      expect(seenEntry(card)).toBe(card.id);
      expect(cardFromSeen(seenEntry(card))).toBe(card);
    }
  });

  it('plays as a cold open of intro-1 and intro-2, then after the pick as the escape cards and intro-3 to intro-6', () => {
    expect(introColdOpen).toEqual(introCards.slice(0, 2));
    // The escape cards no longer tell the gate or the tavern: the narration does.
    expect(escapeCards(offer, picked).map((c) => c.id)).toEqual(['escape-2', 'escape-3']);
    expect(afterPickCards(offer, picked).map((c) => c.id)).toEqual(['escape-2', 'escape-3', 'intro-3']);
    // The rest of the narration waits for the cellar, around the captain's cellar-1 line.
    expect(storySequences.cellar).toEqual(['intro-4', 'cellar-1', 'intro-5', 'intro-6']);
    expect(storyCards['cellar-1'].portrait).toBe(portraits.captain);
    expect(storyCards['cellar-1'].voice).toBeDefined();
    // The trail won: the captain tells the rescue around Odda's first line; her terms wait for the hall.
    expect(storySequences.oddaRescue).toEqual(['odda-rescue-1', 'odda-1', 'odda-rescue-2']);
    expect(storySequences.oddaHall).toEqual(['odda-2', 'odda-3', 'odda-4']);
    for (const id of [...storySequences.oddaRescue, ...storySequences.oddaHall]) expect(storyCards[id]).toBeDefined();
    // Every card has a voice slot: the speaker's, or the captain's for the narration (first-recruit aside;
    // Tamsin's cry is his voice before he has a name).
    for (const card of Object.values(storyCards).filter((c) => c.id !== 'first-recruit' && c.id !== 'tamsin-cry')) {
      expect(card.voiceName).toBe(card.speaker === null ? 'captain' : card.speaker.toLowerCase());
    }
    expect(storyCards['tamsin-cry'].voiceName).toBe('tamsin');
    // Odda's cards are recorded, and saved by id, so no clip id is ever persisted.
    for (const id of [...storySequences.oddaRescue, ...storySequences.oddaHall, 'kitchen-1', 'kitchen-2']) {
      expect(storyCards[id].voice).toBeDefined();
      expect(seenEntry(storyCards[id])).toBe(id);
    }
    for (const line of [...oddaTeaseLines, larderTeaseLine]) expect(teaseCard(line).voice).toBeDefined();
    // Tamsin's three beats (the woods, the rescue, the hall) are all recorded.
    for (const id of [...storySequences.tamsinCry, ...storySequences.tamsinFound, ...storySequences.tamsin, ...storySequences.tamsinHall]) {
      expect(storyCards[id].voice).toBeDefined();
    }
  });
});

describe('Odda’s tease line', () => {
  it('is one of the content’s lines, picked by seed', () => {
    const line = teaseLine('guild-seed');
    expect(oddaTeaseLines).toContain(line);
    expect(teaseLine('guild-seed')).toBe(line);
  });
});
