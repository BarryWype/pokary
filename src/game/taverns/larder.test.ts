import { storyRules } from '@/content/story';

import { newProfile, startingOffer, tavernOffer, type Profile } from '../profile';
import { deliverLarder, larderNeed } from './larder';

const offer = startingOffer('larder-test');
const profile = (): Profile => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'larder-test');
const withProvisions = (n: number): Profile => ({ ...profile(), materials: { ore: 0, provisions: n, timber: 0, stone: 0 } });
const withDelivered = (n: number, provisions = 0): Profile => ({
  ...withProvisions(provisions),
  story: { ...profile().story, quests: { larder: { delivered: n, done: n >= storyRules.larderGoal } } },
});

describe("Odda's larder", () => {
  it('hands over what is banked, up to what is still needed — never more', () => {
    expect(larderNeed(withProvisions(100))).toEqual({ needed: storyRules.larderGoal, give: storyRules.larderGoal, done: false });
    expect(larderNeed(withProvisions(7))).toEqual({ needed: storyRules.larderGoal, give: 7, done: false });
    expect(larderNeed(withDelivered(30, 25))).toEqual({ needed: 10, give: 10, done: false });
    const partial = deliverLarder(withProvisions(18));
    expect(partial.story.quests.larder).toEqual({ delivered: 18, done: false });
    expect(partial.materials.provisions).toBe(0);
    expect(partial.story.flags.kitchenOpen).toBe(false);
    // Refuses when there is nothing to give.
    expect(deliverLarder(withProvisions(0))).toEqual(withProvisions(0));
  });

  it('is done at exactly the goal, and the kitchen flag is set once', () => {
    const done = deliverLarder(withDelivered(30, 25)); // 30 + 10 needed, 25 banked → gives 10
    expect(done.story.quests.larder).toEqual({ delivered: storyRules.larderGoal, done: true });
    expect(done.materials.provisions).toBe(15);
    expect(done.story.flags.kitchenOpen).toBe(true);
    // Delivering again changes nothing.
    expect(deliverLarder(done)).toBe(done);
    expect(larderNeed(done)).toEqual({ needed: 0, give: 0, done: true });
    // Exactly the goal in one go.
    const exact = deliverLarder(withProvisions(storyRules.larderGoal));
    expect(exact.story.quests.larder.done).toBe(true);
    expect(exact.story.flags.kitchenOpen).toBe(true);
  });

  it('completing the larder rolls a fresh hiring offer so the row is not empty', () => {
    const start = withDelivered(storyRules.larderGoal - 10, 25); // gives 10, larder completes
    expect(start.tavern.offer).toEqual([]);
    const done = deliverLarder(start);
    expect(done.story.quests.larder.done).toBe(true);
    expect(done.tavern.offer.length).toBeGreaterThan(0);
    expect(done.tavern.hired).toEqual(done.tavern.offer.map(() => false));
    // Seeded like bankRun's offer: same seed and runs played, same recruits.
    expect(done.tavern.offer).toEqual(tavernOffer(start.seed, start.runsPlayed));
    // A partial delivery leaves the offer alone.
    const partial = deliverLarder(withProvisions(5));
    expect(partial.tavern).toEqual(withProvisions(5).tavern);
  });

  it('the kitchen open stops the wanderers at the door', () => {
    const withWanderer: Profile = {
      ...withProvisions(50),
      story: { ...profile().story, quests: { larder: { delivered: 39, done: false } }, recruits: { firstOffered: true, wandererAt: 12, wanderer: { hero: offer[0].hero, gear: [] } } },
    };
    const done = deliverLarder(withWanderer);
    expect(done.story.recruits.wanderer).toBeNull();
    expect(done.story.recruits.wandererAt).toBeNull();
    expect(done.story.flags.kitchenOpen).toBe(true);
  });
});
