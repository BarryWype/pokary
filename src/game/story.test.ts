import { afterPickCards, escapeCards, escapeVoice, introCards, introColdOpen, larderTeaseLine, objectiveLines, oddaTeaseLines, portraits, storyCards, storySequences, teaseCard } from '@/content/story';

import { startRun } from './dungeon/run';
import type { RunState } from './dungeon/types';
import { bankRun, newProfile, startingOffer } from './profile';
import { cardFromSeen, currentObjective, markCardSeen, markEntrySeen, newStory, seenEntry, storyAfterRun, storyBeat, teaseLine } from './story';
import { settleBuildings } from './village/build';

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
  it('the ravine calls only when the workshop is finished — whatever the meat brought home', () => {
    // No cries from meat alone: any amount banked, workshop not built, nothing calls.
    const rich = { ...profile(), materials: { ...profile().materials, meat: 500 } };
    expect(bankRun(rich, finished('left', 'huntingWoods')).story.flags.ravineCalling).toBe(false);
    // The workshop standing sets it (flow fixes §8); starting it does not.
    const built = settleBuildings({ ...profile(), buildings: { workshop: { state: 'building', startedAt: 0 } }, roomsExplored: 12 });
    expect(built.buildings.workshop.state).toBe('built');
    expect(built.story.flags.ravineCalling).toBe(true);
    const building = settleBuildings({ ...profile(), buildings: { workshop: { state: 'building', startedAt: 0 } }, roomsExplored: 11 });
    expect(building.story.flags.ravineCalling).toBe(false);
    // Not once the ravine is already heard.
    const heard = { ...profile(), story: { ...newStory(), flags: { ...newStory().flags, ravineHeard: true } } };
    expect(settleBuildings({ ...heard, buildings: { workshop: { state: 'building', startedAt: 0 } }, roomsExplored: 12 }).story.flags.ravineCalling).toBe(false);
  });
});

describe('currentObjective', () => {
  type Flags = ReturnType<typeof newStory>['flags'];
  const at = (flags: Partial<Flags>, over: { workshop?: 'none' | 'building' | 'built'; startedAt?: number; roomsExplored?: number; delivered?: number; larderDone?: boolean } = {}) => {
    const story = {
      ...newStory(),
      flags: { ...newStory().flags, ...flags },
      quests: { larder: { delivered: over.delivered ?? 0, done: over.larderDone ?? (over.delivered ?? 0) >= 40 } },
    };
    return {
      story,
      buildings: { workshop: over.workshop === 'building' ? { state: 'building' as const, startedAt: over.startedAt ?? 0 } : { state: (over.workshop ?? 'none') as 'none' | 'built' } },
      roomsExplored: over.roomsExplored ?? 0,
    } as never;
  };

  it('walks the rows in order: cellar, trail, woods, Tamsin, workshop, building, ravine, larder, kitchen', () => {
    expect(currentObjective(at({}))).toBe(objectiveLines.cellar);
    expect(currentObjective(at({ cellarCleared: true }))).toBe(objectiveLines.trail);
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true }))).toBe(objectiveLines.woods);
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, tamsinHeard: true }))).toBe(objectiveLines.tamsin);
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, tamsinHeard: true, tamsinRescued: true }))).toBe(objectiveLines.workshopCost(60, 10));
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, tamsinRescued: true }, { workshop: 'building', startedAt: 2, roomsExplored: 7 }))).toBe(objectiveLines.building(7));
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, tamsinRescued: true, ravineHeard: true }, { workshop: 'built' }))).toBe(objectiveLines.ravine);
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, tamsinRescued: true, ravineHeard: true, marrowRescued: true }, { workshop: 'built', delivered: 18 }))).toBe(objectiveLines.larder(18, 40));
    expect(currentObjective(at({ cellarCleared: true, oddaRescued: true, woodsFirstDone: true, kitchenOpen: true, marrowRescued: true }, { delivered: 40, larderDone: true }))).toBe(objectiveLines.kitchen);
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
    // Every card has a voice slot: the speaker's, or the captain's for the narration (first-recruit aside).
    for (const card of Object.values(storyCards).filter((c) => c.id !== 'first-recruit')) {
      expect(card.voiceName).toBe(card.speaker === null ? 'captain' : card.speaker.toLowerCase());
    }
    // Odda's cards are recorded, and saved by id, so no clip id is ever persisted.
    for (const id of [...storySequences.oddaRescue, ...storySequences.oddaHall, 'kitchen-1', 'kitchen-2']) {
      expect(storyCards[id].voice).toBeDefined();
      expect(seenEntry(storyCards[id])).toBe(id);
    }
    for (const line of [...oddaTeaseLines, larderTeaseLine]) expect(teaseCard(line).voice).toBeDefined();
    // Tamsin's three beats (the woods, the rescue, the hall) are all recorded.
    for (const id of [...storySequences.tamsinFound, ...storySequences.tamsin, ...storySequences.tamsinHall]) {
      expect(storyCards[id].voice).toBeDefined();
    }
    // The new flow-fix cards ship text-only: a voiceName with no clip yet.
    for (const id of ['woods-deeper-1', 'tamsin-stone-1', 'marrow-3', 'one-eye-1']) {
      expect(storyCards[id].voiceName).toBeDefined();
      expect(storyCards[id].voice).toBeUndefined();
    }
    // No cry: "cries" belong to the ravine and Marrow now.
    expect(storyCards['tamsin-cry']).toBeUndefined();
    expect(Object.values(storySequences).flat()).not.toContain('tamsin-cry');
    expect(storySequences.marrow).toEqual(['marrow-1', 'marrow-2', 'marrow-3']);
  });
});

describe('Odda’s tease line', () => {
  it('is one of the content’s lines, picked by seed', () => {
    const line = teaseLine('guild-seed');
    expect(oddaTeaseLines).toContain(line);
    expect(teaseLine('guild-seed')).toBe(line);
  });
});
