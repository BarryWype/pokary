import { rosterCapByInnTier, squadSize, tavernRules } from '@/content/roster';
import { storyRules } from '@/content/story';
import { shopPrices } from '@/content/shop';

import { startRun } from './dungeon/run';
import type { RunState } from './dungeon/types';
import { migrateSave, SAVE_VERSION } from './migrations';
import { bankRun, buyItem, claimRecruit, dismissHero, equipConsumable, equipGear, hireRecruit, hireWanderer, newProfile, recruitCost, rosterCap, rosterFull, setSquad, startingOffer, tavernOffer } from './profile';
import { maxHpOf } from './taverns/heal';
import { newStory } from './story';
import { renovateInn } from './village/renovate';

const offer = startingOffer('profile');
const picked = [offer[0].hero.id, offer[3].hero.id, offer[4].hero.id];
const profile = () => newProfile(offer, picked, 'p');
/** A guild that has rescued Odda. */
const oddaProfile = () => ({ ...profile(), story: { ...newStory(), flags: { ...newStory().flags, oddaRescued: true } } });
const finished = (status: RunState['status'], gold = 30, xp = 100, locationId = 'cave'): RunState => {
  const run = startRun(profile().roster, profile().squad, locationId, 'r');
  return { ...run, status, loot: { gold, xp, gear: [offer[1].gear[0]], consumables: { firebomb: 1 }, materials: {} } };
};

describe('the guild', () => {
  it('starts with the 3 picked heroes in the squad, the first in front', () => {
    const p = profile();
    expect(p.roster.heroes.map((h) => h.id)).toEqual(picked);
    expect(p.squad.map((s) => s.row)).toEqual(['front', 'back', 'back']);
  });

  it('kicks a hero out of the guild: roster, squad and wounds, gear stays in the stash', () => {
    const p = { ...profile(), wounds: { [picked[0]]: 3 } };
    const kicked = dismissHero(p, picked[0]);
    expect(kicked.roster.heroes.map((h) => h.id)).toEqual(picked.slice(1));
    expect(kicked.squad.map((s) => s.heroId)).not.toContain(picked[0]);
    expect(kicked.wounds).toEqual({});
    expect(kicked.roster.gear).toEqual(p.roster.gear);
    // Unknown hero: nothing changes.
    expect(dismissHero(p, 'nobody')).toBe(p);
  });

  it('banks a won or left run: gold, gear, consumables and XP', () => {
    const p = bankRun(profile(), finished('left'));
    expect(p.gold).toBe(30);
    expect(p.roster.gear).toContainEqual(offer[1].gear[0]);
    expect(p.consumables.firebomb).toBe(1);
    expect(p.roster.heroes.every((h) => h.level > 1 || h.xp > 0)).toBe(true);
    expect(p.runsPlayed).toBe(1);
  });

  it('loses a wipe’s loot; after Odda the squad comes home knocked out and can’t be picked until healed', () => {
    const p = bankRun(oddaProfile(), finished('wiped'));
    expect(p.gold).toBe(0);
    expect(p.roster.gear).toEqual(oddaProfile().roster.gear);
    // Wiped: every squad hero is at max wounds (0 HP) — knocked out, and out of the squad.
    for (const id of picked) expect(p.wounds[id]).toBe(maxHpOf(p, id));
    expect(p.squad).toEqual([]);
    expect(setSquad(p, picked[0], true).squad).toEqual([]);
  });

  it('records wounds from a kept run’s end HP after Odda, and none before her or on a story map', () => {
    const run = finished('left');
    const hurt = { ...run, heroes: run.heroes.map((h, i) => ({ ...h, hp: i === 0 ? 1 : h.hp, out: i === 1 })) };
    const before = oddaProfile();
    const after = bankRun(before, hurt);
    // Wounds are measured against the max HP the heroes went in with (before the run's XP).
    expect(after.wounds[picked[0]]).toBe(maxHpOf(before, picked[0]) - 1);
    // A hero who was out is at max wounds.
    expect(after.wounds[picked[1]]).toBe(maxHpOf(before, picked[1]));
    // Before Odda: no wounds recorded, even on a dungeon.
    expect(bankRun(profile(), hurt).wounds).toEqual({});
    // On a story map (after Odda): no wounds recorded either — the place stays open to retry.
    expect(bankRun(before, { ...hurt, map: { ...hurt.map, locationId: 'goblinTrail' } }).wounds).toEqual({});
    expect(bankRun(before, finished('wiped', 0, 0, 'tavernCellar')).wounds).toEqual({});
  });

  it('offers the free recruit on the first woods run banked — won, left or wiped — of a family the squad lacked, once', () => {
    // Not before Odda, not on the rescue run, not on a non-woods run after her.
    expect(bankRun(profile(), finished('left')).freeRecruit).toBeNull();
    expect(bankRun(profile(), finished('won', 0, 0, 'goblinTrail')).freeRecruit).toBeNull();
    expect(bankRun(oddaProfile(), finished('left', 0, 0, 'cave')).freeRecruit).toBeNull();
    expect(bankRun(oddaProfile(), finished('left', 0, 0, 'cave')).story.recruits.firstOffered).toBe(false);
    // The first woods run banked, whatever its outcome, opens it.
    for (const status of ['won', 'left', 'wiped'] as const) {
      const p = bankRun(oddaProfile(), finished(status, 0, 0, 'huntingWoods'));
      expect(p.story.recruits.firstOffered).toBe(true);
      expect(p.freeRecruit).not.toBeNull();
      const families = p.freeRecruit!.offer.map((r) => r.hero.classId);
      expect(families.length).toBeGreaterThan(0);
      for (const classId of families) expect(p.roster.heroes.map((h) => h.classId)).not.toContain(classId);
    }
    const p = bankRun(oddaProfile(), finished('won', 0, 0, 'huntingWoods'));
    // Once only: a later run doesn't reopen it, and claiming works once.
    expect(bankRun(p, finished('won', 0, 0, 'huntingWoods')).freeRecruit).toBe(p.freeRecruit);
    const claimed = claimRecruit(p, 0);
    expect(claimed.roster.heroes).toHaveLength(4);
    expect(claimRecruit(claimed, 1).roster.heroes).toHaveLength(4);
    expect(bankRun(claimed, finished('left', 0, 0, 'huntingWoods')).freeRecruit!.claimed).toBe(true);
  });

  it('a wanderer waits at the door every wandererRooms rooms after the first recruit, replaced until hired, none after the kitchen', () => {
    let p = bankRun(oddaProfile(), finished('won', 0, 0, 'huntingWoods'));
    const due = p.story.recruits.wandererAt!;
    expect(due).toBe(p.roomsExplored + storyRules.wandererRooms);
    expect(p.story.recruits.wanderer).toBeNull();
    // Not before it's due.
    p = { ...p, roomsExplored: due - 1 };
    expect(bankRun(p, finished('left', 0, 0, 'cave')).story.recruits.wanderer).toBeNull();
    // At the mark, one wanderer waits.
    p = { ...p, roomsExplored: due };
    const w = bankRun(p, finished('left', 0, 0, 'cave'));
    expect(w.story.recruits.wanderer).not.toBeNull();
    const first = w.story.recruits.wanderer!;
    expect(w.story.recruits.wandererAt).toBe(due + storyRules.wandererRooms);
    // Still the same one on the next run; replaced at the next interval if not hired.
    const w2 = bankRun(w, finished('left', 0, 0, 'cave'));
    expect(w2.story.recruits.wanderer).toEqual(first);
    const w3 = bankRun({ ...w2, roomsExplored: due + storyRules.wandererRooms }, finished('left', 0, 0, 'cave'));
    expect(w3.story.recruits.wanderer).not.toBeNull();
    expect(w3.story.recruits.wanderer!.hero.id).not.toBe(first.hero.id);
    // Hired for gold: gone, the next due later.
    const hired = hireWanderer({ ...w3, gold: 1000 });
    expect(hired.story.recruits.wanderer).toBeNull();
    expect(hired.roster.heroes).toHaveLength(4);
    expect(hired.gold).toBe(1000 - recruitCost(w3));
    // Refused when short of gold or the roster is full.
    const poor = { ...w3, gold: 0 };
    expect(hireWanderer(poor).story.recruits.wanderer).not.toBeNull();
    // Once the kitchen is open, wanderers stop.
    const kitchen = { ...w3, story: { ...w3.story, flags: { ...w3.story.flags, kitchenOpen: true } } };
    const after = bankRun({ ...kitchen, roomsExplored: due + 2 * storyRules.wandererRooms }, finished('left', 0, 0, 'cave'));
    expect(after.story.recruits.wanderer).toBeNull();
    expect(after.story.recruits.wandererAt).toBeNull();
  });

  it('fills the tavern with new faces after every run once the kitchen is open — never before — the same ones for the same guild', () => {
    expect(profile().tavern.offer).toEqual([]);
    // The regular offer waits for the kitchen, even after Odda.
    expect(bankRun(oddaProfile(), finished('left')).tavern.offer).toEqual([]);
    const opened = { ...profile(), story: { ...newStory(), flags: { ...newStory().flags, oddaRescued: true, kitchenOpen: true } } };
    const once = bankRun(opened, finished('left'));
    expect(once.tavern.offer).toHaveLength(tavernRules.offerSize);
    expect(once.tavern.hired).toEqual([false, false, false]);
    // Different classes, ids that can't clash with the roster.
    expect(new Set(once.tavern.offer.map((r) => r.hero.classId)).size).toBe(tavernRules.offerSize);
    expect(once.tavern.offer.every((r) => !once.roster.heroes.some((h) => h.id === r.hero.id))).toBe(true);
    // Deterministic per seed and run; a fresh set after the next run.
    expect(tavernOffer(opened.seed, 1)).toEqual(once.tavern.offer);
    const twice = bankRun(once, finished('left'));
    expect(twice.tavern.offer.map((r) => r.hero.id)).not.toEqual(once.tavern.offer.map((r) => r.hero.id));
    // A wipe brings new faces too.
    expect(bankRun(once, finished('wiped')).tavern.offer).toHaveLength(tavernRules.offerSize);
  });

  it('prices a hire by the heroes beyond the starting squad', () => {
    const p = profile();
    expect(recruitCost(p)).toBe(tavernRules.base);
    const extra = { ...p, roster: { ...p.roster, heroes: [...p.roster.heroes, { ...p.roster.heroes[0], id: 'x1' }, { ...p.roster.heroes[0], id: 'x2' }] } };
    expect(recruitCost(extra)).toBe(tavernRules.base + 2 * tavernRules.perExtraHero);
    expect(p.roster.heroes).toHaveLength(squadSize);
  });

  it('hires new faces for gold: not twice, not when short, not when full', () => {
    const opened = { ...bankRun(oddaProfile(), finished('left')), story: { ...newStory(), flags: { ...newStory().flags, oddaRescued: true, kitchenOpen: true } } };
    const p = { ...bankRun(opened, finished('left')), gold: 1000 };
    const cost = recruitCost(p);
    const one = hireRecruit(p, 0);
    expect(one.gold).toBe(1000 - cost);
    expect(one.roster.heroes.map((h) => h.id)).toContain(p.tavern.offer[0].hero.id);
    expect(one.roster.gear).toEqual(expect.arrayContaining(p.tavern.offer[0].gear));
    expect(one.tavern.hired).toEqual([true, false, false]);
    // The same face can't be hired twice; another one can, at the next price.
    expect(hireRecruit(one, 0)).toBe(one);
    const two = hireRecruit(one, 1);
    expect(two.gold).toBe(one.gold - recruitCost(one));
    expect(recruitCost(one)).toBeGreaterThan(cost);
    // Short of gold, or a full roster: refused.
    const poor = { ...p, gold: cost - 1 };
    expect(hireRecruit(poor, 0)).toBe(poor);
    const filler = Array.from({ length: rosterCap(p) - p.roster.heroes.length }, (_, i) => ({ ...p.roster.heroes[0], id: `f${i}` }));
    const full = { ...p, roster: { ...p.roster, heroes: [...p.roster.heroes, ...filler] } };
    expect(hireRecruit(full, 0)).toBe(full);
  });

  it('houses more heroes with each renovation of the inn', () => {
    expect([0, 1, 2].map((innTier) => rosterCap({ innTier: innTier as 0 | 1 | 2 }))).toEqual([...rosterCapByInnTier]);
    expect(rosterCapByInnTier[0]).toBeLessThan(rosterCapByInnTier[1]);
    expect(rosterCapByInnTier[1]).toBeLessThan(rosterCapByInnTier[2]);
  });

  it('caps the roster: a full guild can’t hire, the free recruit waits, and renovating makes room', () => {
    const p = bankRun(oddaProfile(), finished('won', 0, 0, 'huntingWoods'));
    const cap = rosterCap(p);
    const filler = (n: number) => Array.from({ length: n }, (_, i) => ({ ...p.roster.heroes[0], id: `extra${i}` }));
    const full = { ...p, gold: 1000, materials: { ...p.materials, stone: 10 }, buildings: { workshop: { state: 'built' as const } }, roster: { ...p.roster, heroes: [...p.roster.heroes, ...filler(cap - p.roster.heroes.length)] } };
    expect(rosterFull(full)).toBe(true);
    expect(claimRecruit(full, 0)).toBe(full);
    expect(full.freeRecruit).toMatchObject({ claimed: false });
    // Renovating the inn makes room: the same offer is still there to take.
    const renovated = renovateInn(full);
    expect(rosterCap(renovated)).toBeGreaterThan(cap);
    const hired = claimRecruit(renovated, 0);
    expect(hired.roster.heroes).toHaveLength(cap + 1);
    expect(hired.freeRecruit).toMatchObject({ claimed: true });
    // A new guild starts well under the cap.
    expect(profile().roster.heroes.length).toBeLessThanOrEqual(rosterCap(profile()));
  });

  it('keeps every hero of a save already over the cap; it just can’t hire', () => {
    const p = bankRun(profile(), finished('left'));
    const extra = Array.from({ length: rosterCap(p) }, (_, i) => ({ ...p.roster.heroes[0], id: `extra${i}` }));
    const crowded = { ...p, roster: { ...p.roster, heroes: [...p.roster.heroes, ...extra] } };
    const loaded = migrateSave({ offer: null, profile: crowded, run: null } as never, SAVE_VERSION).profile!;
    expect(loaded.roster.heroes).toHaveLength(crowded.roster.heroes.length);
    expect(claimRecruit(loaded, 0)).toBe(loaded);
  });

  it('equips a stash piece to a hero’s slot, and only one that fits and is free', () => {
    // A won run banks a spare weapon into the stash.
    const p = bankRun(profile(), finished('left'));
    const spare = offer[1].gear[0];
    expect(p.roster.gear).toContainEqual(spare);
    // A piece worn by another hero can't be taken.
    const worn = p.roster.heroes.find((h) => h.id === picked[0])!.equipment.weapon!;
    expect(equipGear(p, picked[1], 'weapon', worn)).toBe(p);
    // The spare fits the weapon slot; the hero's old weapon stays in the stash.
    const moved = equipGear(p, picked[0], 'weapon', spare.uid);
    expect(moved.roster.heroes.find((h) => h.id === picked[0])!.equipment.weapon).toBe(spare.uid);
    expect(moved.roster.gear).toContainEqual(p.roster.gear.find((g) => g.uid === worn)!);
    // It does not fit the armour slot, and an unknown uid changes nothing.
    expect(equipGear(moved, picked[0], 'armor', spare.uid)).toBe(moved);
    expect(equipGear(moved, picked[0], 'weapon', 'nope')).toBe(moved);
  });

  it('buys from the store with banked gold, only what’s in stock: a potion into the stock, a lockpick aside', () => {
    const p = { ...profile(), gold: 40 };
    const bought = buyItem(p, 'healingPotion');
    expect(bought.gold).toBe(40 - shopPrices.healingPotion);
    expect(bought.consumables.healingPotion).toBe(1);
    expect(bought.shop.stock.healingPotion).toBe(2);
    const pick = buyItem(p, 'lockpick');
    expect(pick.gold).toBe(40 - shopPrices.lockpick);
    expect(pick.lockpicks).toBe(1);
    // Not stocked at tier 0, too poor, or unknown item: nothing changes.
    expect(buyItem(p, 'firebomb')).toBe(p);
    const broke = { ...profile(), gold: 1 };
    expect(buyItem(broke, 'healingPotion')).toBe(broke);
    expect(buyItem(p, 'nope')).toBe(p);
  });

  it('swaps consumables between the stock and a hero’s slot', () => {
    const p = { ...profile(), consumables: { firebomb: 1 } };
    const swapped = equipConsumable(p, picked[0], 'firebomb');
    expect(swapped.roster.heroes[0].equipment.consumable).toBe('firebomb');
    expect(swapped.consumables).toEqual({ firebomb: 0, healingPotion: 1 });
    expect(equipConsumable(swapped, picked[1], 'firebomb')).toBe(swapped);
  });
});

describe('cleared locations and banked materials', () => {
  const withMaterials = (status: RunState['status'], materials: RunState['loot']['materials']) => ({ ...finished(status), loot: { gold: 10, xp: 5, gear: [], consumables: {}, materials } });
  const withOre = (status: RunState['status'], ore: number) => withMaterials(status, { ore });

  it('a won run counts the location’s boss in `cleared`; a left or wiped run does not', () => {
    const p = profile();
    expect(bankRun(p, withOre('won', 0)).cleared).toEqual({ cave: 1 });
    expect(bankRun(p, withOre('left', 0)).cleared).toEqual({});
    expect(bankRun(p, withOre('wiped', 0)).cleared).toEqual({});
    // And it accumulates.
    expect(bankRun(bankRun(p, withOre('won', 0)), withOre('won', 0)).cleared).toEqual({ cave: 2 });
  });

  it('ore is banked on a kept run and lost on a wipe', () => {
    const p = profile();
    expect(bankRun(p, withOre('won', 4)).materials.ore).toBe(4);
    expect(bankRun(p, withOre('left', 3)).materials.ore).toBe(3);
    expect(bankRun(p, withOre('wiped', 9)).materials.ore).toBe(0);
    // It accumulates over kept runs.
    expect(bankRun(bankRun(p, withOre('left', 2)), withOre('won', 5)).materials.ore).toBe(7);
  });

  it('a new profile starts empty on cleared, materials and seenUnlocks', () => {
    const p = profile();
    expect(p.cleared).toEqual({});
    expect(p.materials).toEqual({ ore: 0, provisions: 0, timber: 0, stone: 0 });
    expect(p.seenUnlocks).toEqual([]);
  });
});
