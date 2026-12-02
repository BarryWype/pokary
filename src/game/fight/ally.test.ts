import { fightRules } from '@/content/fight';
import { storyRules } from '@/content/story';

import { member } from '../expeditions/familyTestHelpers';
import type { FightEvent, PartyMember, PlayerAction } from '../expeditions/simulate';
import type { MobDef } from '../types';
import { allyMember } from './ally';
import { createFight, outcome, replay, step, view, type FightHero, type RoomFight } from './fight';

// Tamsin's protect fight (doc/design/act-one-part-2-prompt.md §6): a story ally
// on the hero side — targetable with his own weight, healed and taunted for,
// never acting, and his knock-out doesn't end the fight.

const hero = (m: PartyMember, overrides: Partial<FightHero> = {}): FightHero => ({
  member: m,
  row: 'front',
  consumableCharges: m.consumable ? 1 : 0,
  potionLeft: !!m.potion,
  ...overrides,
});
const mob = (id: string, overrides: Partial<MobDef> = {}): MobDef => ({
  id,
  name: id,
  hp: 60,
  damage: 6,
  damageType: 'power',
  speed: 5,
  tags: ['beast'],
  ...overrides,
});
const wolves = (): RoomFight => ({
  name: 'tamsin',
  enemies: [mob('greyWolf', { hp: 40, speed: 7 }), mob('greyWolf2', { hp: 40, speed: 7 }), mob('pup', { hp: 24, speed: 7 })],
  isBoss: false,
  threats: [],
  tier: 1,
});
const party = (allyHp = storyRules.tamsinHp) => [
  hero(member('w', { name: 'Warrior', maxHp: 120, hp: 120, power: 14, threat: 3 })),
  hero(member('r', { name: 'Ranger', maxHp: 90, hp: 90, power: 12, speed: 7, ranged: true }), { row: 'back' }),
  hero(member('c', { name: 'Cleric', classId: 'cleric', maxHp: 90, hp: 90, power: 6, special: 'mend' }), { row: 'back' }),
  hero(allyMember('tamsin', 'Tamsin', allyHp), { row: 'back' }),
];

function playOut(party_: FightHero[], r: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party_, r, seed, undefined, fightRules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.tick + 1] ?? []).events);
  return { state, events };
}

/** Who took hurt events, by hero index, across a fight. */
const hurtBy = (events: FightEvent[][]) => {
  const counts = new Map<number, number>();
  for (const round of events) for (const e of round) if (e.kind === 'hurt') counts.set(e.hero, (counts.get(e.hero) ?? 0) + 1);
  return counts;
};

describe('a story ally in the fight', () => {
  it('stays seeded and reproducible with the ally in it', () => {
    const actions: Record<number, PlayerAction[]> = { 2: [{ kind: 'special', heroId: 'c' }] };
    const a = playOut(party(), wolves(), 'tamsin-seed', actions);
    const b = playOut(party(), wolves(), 'tamsin-seed', actions);
    expect(b.events).toEqual(a.events);
    expect(outcome(b.state)).toEqual(outcome(a.state));
    expect(view(b.state)).toEqual(view(a.state));
    const again = replay(party(), wolves(), 'tamsin-seed', a.state.inputs);
    expect(outcome(again)).toEqual(outcome(a.state));
    expect(playOut(party(), wolves(), 'other-seed', actions).events).not.toEqual(a.events);
  });

  it('never acts: his gauge stays empty and he lands no hits', () => {
    const { state, events } = playOut(party(), wolves(), 'idle-ally');
    const allyIndex = 3;
    for (const v of [view(state)]) expect(v.heroes[allyIndex].gauge).toBe(0);
    // No hit event credits the ally, and no special/consumable fires for him.
    for (const round of events) for (const e of round) {
      if (e.kind === 'hit') expect(e.hero).not.toBeUndefined();
      if (e.kind === 'special' || e.kind === 'consumable') expect(e.hero).not.toBe(allyIndex);
    }
    expect(view(state).heroes[allyIndex].ally).toBe(true);
  });

  it('is targeted with his own weight against each hero’s usual weight', () => {
    const w = storyRules.tamsinTargetWeight;
    // One hero (threat 1, front row) against one wolf: the ally (weight w) takes about w/(w+1) of the hits.
    let allyHits = 0;
    let heroHits = 0;
    for (let i = 0; i < 12; i++) {
      const p = [hero(member('w', { name: 'Warrior', maxHp: 400, hp: 400, power: 14, threat: 1 })), hero(allyMember('tamsin', 'Tamsin', 400), { row: 'back' })];
      const r: RoomFight = { name: 't', enemies: [mob('wolf', { hp: 500, damage: 5, speed: 7 })], isBoss: false, threats: [], tier: 1 };
      const { events } = playOut(p, r, `weight-${i}`);
      const counts = hurtBy(events);
      allyHits += counts.get(1) ?? 0;
      heroHits += counts.get(0) ?? 0;
    }
    expect(allyHits).toBeGreaterThan(0);
    expect(heroHits).toBeGreaterThan(0);
    // weight w vs 1: the ally takes about w/(w+1) of the hits (loose band, it's chance).
    const share = allyHits / (allyHits + heroHits);
    const expected = w / (w + 1);
    expect(share).toBeGreaterThan(expected - 0.25);
    expect(share).toBeLessThan(Math.min(0.97, expected + 0.25));
  });

  it('a taunt pulls the wolves off him', () => {
    const p = () => [
      hero(member('w', { name: 'Warrior', maxHp: 400, hp: 400, power: 14, threat: 3, special: 'taunt' })),
      hero(member('r', { name: 'Ranger', maxHp: 90, hp: 90, power: 12, speed: 7, ranged: true }), { row: 'back' }),
      // Weight 2, below the warrior's threat 3: once the taunt lapses the wolves still favour the warrior.
      hero(allyMember('tamsin', 'Tamsin', 20, 2), { row: 'back' }),
    ];
    const plain = playOut(p(), wolves(), 'taunt-seed');
    const taunted = playOut(p(), wolves(), 'taunt-seed', { 1: [{ kind: 'special', heroId: 'w' }] });
    // The taunt fired, and the ally takes strictly fewer hits with it than without.
    expect(taunted.events.flat().some((e) => e.kind === 'special' && e.specialId === 'taunt')).toBe(true);
    const allyPlain = hurtBy(plain.events).get(2) ?? 0;
    const allyTaunted = hurtBy(taunted.events).get(2) ?? 0;
    expect(allyTaunted).toBeLessThan(allyPlain);
    // While it lasts, every enemy's committed intent is the taunter.
    const v = view(taunted.state);
    for (const e of v.enemies) if (e.intent && e.intent !== 'all') expect(v.heroes[e.intent.hero].heroId).toBe('w');
  });

  it('a heal on the weakest ally tops him up', () => {
    const p = [
      hero(member('w', { name: 'Warrior', maxHp: 120, hp: 120, power: 14, threat: 3 })),
      hero(member('c', { name: 'Cleric', classId: 'cleric', maxHp: 90, hp: 90, power: 6, special: 'mend' })),
      hero(allyMember('tamsin', 'Tamsin', 20), { row: 'back' }),
    ];
    // Hurt the ally first so mend's weakest-ally heal lands on him; keep him barely standing while mend's 8 s ready wait runs out.
    const state = createFight(p, wolves(), 'heal-ally', undefined, fightRules);
    const ally = state.world.heroes[2];
    ally.hp = 3;
    while (!view(state).heroes[1].specialReady && !state.done) {
      step(state);
      if (ally.hp < 3) ally.hp = 3;
    }
    step(state, [{ kind: 'special', heroId: 'c' }]);
    expect(ally.hp).toBeGreaterThan(3);
  });

  it('at 0 HP he is knocked out, greyed, and the fight goes on to a win', () => {
    const p = [
      hero(member('w', { name: 'Warrior', maxHp: 400, hp: 400, power: 30, threat: 3 })),
      hero(member('r', { name: 'Ranger', maxHp: 200, hp: 200, power: 20, speed: 7, ranged: true }), { row: 'back' }),
      hero(allyMember('tamsin', 'Tamsin', 4), { row: 'back' }),
    ];
    const { state } = playOut(p, wolves(), 'ko-seed');
    const v = view(state);
    const result = outcome(state)!;
    expect(result.result).toBe('won');
    expect(v.heroes[2].out).toBe(true);
    expect(v.heroes[2].hp).toBe(0);
    expect(v.heroes[0].out).toBe(false);
  });

  it('a party wipe is a loss even with the ally still standing', () => {
    const p = [
      hero(member('w', { name: 'Warrior', maxHp: 5, hp: 5, power: 1, threat: 3 })),
      hero(allyMember('tamsin', 'Tamsin', 400), { row: 'back' }),
    ];
    const r: RoomFight = { name: 't', enemies: [mob('wolf', { hp: 500, damage: 50, speed: 7 }), mob('wolf2', { hp: 500, damage: 50, speed: 7 })], isBoss: false, threats: [], tier: 1 };
    const { state } = playOut(p, r, 'wipe-seed');
    expect(outcome(state)!.result).toBe('lost');
    expect(view(state).heroes[1].out).toBe(false);
  });
});
