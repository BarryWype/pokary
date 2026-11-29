import { fightRules } from '@/content/fight';
import { mobById } from '@/content/enemies';

import type { BossDef, MobDef, SpecialId } from '../types';
import { createFight, outcome, step, view, type FightHero, type FightState, type FightView, type RoomFight } from '../fight/fight';
import type { FightEvent, PartyMember, PlayerAction } from './simulate';

// Specials fire only when the player plays them, so every test plays the
// special through a player action, at a chosen round.

/** No variance, crits or mishaps, and no enemy scaling, so effects can be checked exactly. */
const rules = {
  ...fightRules,
  mishapChance: 0,
  fortune: 0,
  damageVariance: 0,
  enemyCritChance: 0,
  enemyHpScale: 1,
  enemyDamageScale: 1,
  bossHpScale: 1,
  bossDamageScale: 1,
  maxRounds: 40,
};

function member(heroId: string, overrides: Partial<PartyMember> = {}): PartyMember {
  return {
    heroId,
    name: heroId,
    classId: 'warrior',
    traitId: 'none',
    weaponName: null,
    gearKeywords: [],
    heavy: false,
    concealed: false,
    maxHp: 1_000_000,
    hp: overrides.hp ?? overrides.maxHp ?? 1_000_000,
    power: 10,
    magic: 0,
    damageStat: 'power',
    armour: 0,
    resistance: 0,
    evasion: 0,
    speed: 7,
    crit: 0,
    luck: 0,
    threat: 1,
    resists: [],
    familyTags: [],
    abilities: [],
    consumable: null,
    ...overrides,
  };
}

/** A hero whose special is the one under test; no other ability or gear. */
const hero = (special: SpecialId, overrides: Partial<PartyMember> = {}) => member('a', { special, ...overrides });

/**
 * Fixed copies of three tier 1 mobs, so a refit of the dungeon strengths
 * can't change the fights these tests count (mobById is this file's own copy).
 */
const RAT = { ...mobById.giantRat, id: 'testRat', hp: 29, damage: 11 };
const BONES = { ...mobById.restlessBones, id: 'testBones', hp: 29, damage: 11 };
const BOGLING = { ...mobById.bogling, id: 'testBogling', hp: 125, damage: 36 };
Object.assign(mobById, { [RAT.id]: RAT, [BONES.id]: BONES, [BOGLING.id]: BOGLING });

const asFighter = (m: PartyMember): FightHero => ({ member: m, row: 'front', consumableCharges: m.consumable ? 1 : 0, potionLeft: !!m.potion });
const roomOf = (enemies: (MobDef | BossDef)[], isBoss = false): RoomFight => ({ name: 'test room', enemies, isBoss, threats: [], tier: 1 });

/** Plays a fight to its end; `actions` are the player actions by the round they apply to. */
function playOut(party: PartyMember[], room: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party.map(asFighter), room, seed, undefined, rules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.round + 1] ?? []).events);
  return { state, events };
}

/** Steps until `cond` holds on the view (or the fight ends), plays `actions` that round, then plays out. */
function playWhen(party: PartyMember[], room: RoomFight, seed: string, cond: (v: FightView) => boolean, actions: PlayerAction[]) {
  const state = createFight(party.map(asFighter), room, seed, undefined, rules);
  while (!state.done && !cond(view(state))) step(state);
  step(state, actions);
  while (!state.done) step(state);
  return state;
}

/** A seed where `check` holds, found here so chance tuning can't hide it. */
function findSeed(party: PartyMember[], room: RoomFight, actions: Record<number, PlayerAction[]>, check: (state: FightState) => boolean): string {
  for (let i = 0; i < 500; i++) {
    const seed = `s${i}`;
    if (check(playOut(party, room, seed, actions).state)) return seed;
  }
  throw new Error('no seed where the special plays as wanted');
}

const fired = (state: FightState, special: SpecialId) =>
  outcome(state)!.encounter.effects.some((f) => f.key === 'special' && f.specialId === special);
const specialEvent = (events: FightEvent[][], special: SpecialId) =>
  events.flat().filter((e) => e.kind === 'special' && e.specialId === special);

describe('specials, played by the player', () => {
  it('plays the same fight for the same seed and inputs, and fires nothing without input', () => {
    const party = [hero('flurry'), member('b', { classId: 'ranger' })];
    const room = roomOf([RAT, RAT, RAT]);
    const actions = { 1: [{ kind: 'special', heroId: 'a' } as const] };
    const a = playOut(party, room, 'seed', actions);
    const b = playOut(party, room, 'seed', actions);
    expect(outcome(b.state)).toEqual(outcome(a.state));
    expect(b.events).toEqual(a.events);
    const idle = playOut(party, room, 'seed');
    expect(idle.events.flat().filter((e) => e.kind === 'special')).toEqual([]);
    expect(outcome(playOut(party, room, 'other', actions).state)).not.toEqual(outcome(a.state));
  });

  it('keeps the use when the effect finds no target', () => {
    // Resurrection with nobody fallen does nothing and is not spent.
    const state = createFight([hero('resurrection')].map(asFighter), roomOf([RAT]), 's', undefined, rules);
    expect(view(state).heroes[0].specialReady).toBe(true);
    const { events } = step(state, [{ kind: 'special', heroId: 'a' }]);
    expect(events.filter((e) => e.kind === 'special')).toEqual([]);
    expect(view(state).heroes[0].specialReady).toBe(true);
  });

  it('Cleave hits every enemy when played, once per fight', () => {
    const room = roomOf([RAT, RAT, RAT]);
    const result = playOut([hero('cleave', { power: 12 })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }], 2: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { power: 12 })], room, 's');
    // 45% of a hit of 12 on every rat up front: each takes one blow fewer to fell.
    expect(outcome(result.state)!.encounter.rounds).toBe(6);
    expect(outcome(plain.state)!.encounter.rounds).toBe(9);
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'cleave', count: 3 });
    // The second play found no use left.
    expect(specialEvent(result.events, 'cleave')).toHaveLength(1);
  });

  it('Elemental blast runs the whole hit through the elemental wheel', () => {
    const room = roomOf([BOGLING, BOGLING, BOGLING]);
    const caster = hero('elementalBlast', { damageStat: 'magic', magic: 13, weaponElement: 'fire' });
    const result = playOut([caster], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { damageStat: 'magic', magic: 13, weaponElement: 'fire' })], room, 's');
    // Fire beats the boglings' grass: a hit is 13 at the wheel's 1.5, and the blast lands 45% of one on each.
    const hit = 13 * 1.5;
    expect(outcome(result.state)!.encounter.rounds).toBe(3 * Math.ceil((BOGLING.hp - 0.45 * hit) / hit));
    expect(outcome(plain.state)!.encounter.rounds).toBe(3 * Math.ceil(BOGLING.hp / hit));
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'elementalBlast', count: 3 });
  });

  it('Aimed strike makes the hero’s next hit a sure crit', () => {
    const room = roomOf([RAT]);
    const result = playOut([hero('aimedStrike')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // The first hit crits for ×1.5; without it, three hits of 10 fell the 29 HP rat.
    expect(outcome(result.state)!.encounter.dealt.a).toBe(35);
    expect(outcome(plain.state)!.encounter.dealt.a).toBe(30);
    expect(fired(result.state, 'aimedStrike')).toBe(true);
  });

  it('Flurry lands three quick hits on top of the turn’s attack', () => {
    const room = roomOf([RAT]);
    const result = playOut([hero('flurry')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // Three full hits fell the 29 HP rat in round 1, before the turn's own attack.
    expect(outcome(result.state)!.encounter.rounds).toBe(1);
    expect(outcome(plain.state)!.encounter.rounds).toBe(3);
    expect(outcome(result.state)!.encounter.dealt.a).toBe(30);
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'flurry', count: 3 });
  });

  it('Poison wears at the target for three rounds', () => {
    const room = roomOf([{ ...RAT, id: 'boss', hp: 69, damage: 0, speed: 7 } as BossDef], true);
    const result = playOut([hero('poison')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // 60% of a hit at the start of each of the next three rounds saves a round.
    expect(outcome(result.state)!.encounter.rounds).toBe(6);
    expect(outcome(plain.state)!.encounter.rounds).toBe(7);
    expect(fired(result.state, 'poison')).toBe(true);
  });

  it('Smite lands a quadrupled hit on an undead', () => {
    const room = roomOf([BONES]);
    const result = playOut([hero('smite', { speed: BONES.speed })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { speed: BONES.speed })], room, 's');
    expect(outcome(result.state)!.encounter.rounds).toBe(1);
    expect(outcome(plain.state)!.encounter.rounds).toBe(3);
    expect(fired(result.state, 'smite')).toBe(true);
  });

  it('Execute lands a tripled hit on a faltering enemy', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playWhen([hero('execute')], room, 's', (v) => v.enemies[0].hp < 25, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a')], room, 's');
    // The boss under 25% of 100 HP eats a ×3 hit instead of a ×1, saving a round.
    expect(outcome(result)!.encounter.rounds).toBe(9);
    expect(outcome(plain.state)!.encounter.rounds).toBe(10);
    expect(fired(result, 'execute')).toBe(true);
  });

  it('Focus doubles the hero’s next attack, once per run', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 60, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playOut([hero('focus')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    expect(outcome(result.state)!.encounter.rounds).toBe(5);
    expect(outcome(plain.state)!.encounter.rounds).toBe(6);
    expect(fired(result.state, 'focus')).toBe(true);
  });

  it('Double or nothing is a ×8 hit or a miss, 50/50', () => {
    const room = roomOf([RAT]);
    const party = [hero('doubleOrNothing')];
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const hitSeed = findSeed(party, room, actions, (s) => outcome(s)!.encounter.dealt.a === 80);
    const missSeed = findSeed(party, room, actions, (s) => outcome(s)!.encounter.effects.some((f) => f.key === 'special' && f.specialId === 'doubleOrNothing' && f.missed));
    const hit = playOut(party, room, hitSeed, actions);
    const miss = playOut(party, room, missSeed, actions);
    const plain = playOut([member('a')], room, missSeed);
    expect(outcome(hit.state)!.encounter.dealt.a).toBe(80);
    expect(outcome(miss.state)!.encounter.dealt.a).toBe(outcome(plain.state)!.encounter.dealt.a);
  });

  it('Stagger takes the strongest enemy’s next turn, when it lands', () => {
    const room = roomOf([RAT]);
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const seed = findSeed([hero('stagger')], room, actions, (s) => outcome(s)!.encounter.taken.a === RAT.damage);
    const result = playOut([hero('stagger')], room, seed, actions);
    const plain = playOut([member('a')], room, seed);
    expect(outcome(result.state)!.encounter.taken.a).toBe(RAT.damage);
    expect(outcome(plain.state)!.encounter.taken.a).toBe(2 * RAT.damage);
    expect(fired(result.state, 'stagger')).toBe(true);
  });

  it('Stagger’s use is spent even when it is shaken off', () => {
    const room = roomOf([RAT]);
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const seed = findSeed([hero('stagger')], room, actions, (s) => outcome(s)!.encounter.taken.a === 2 * RAT.damage);
    const state = createFight([hero('stagger')].map(asFighter), room, seed, undefined, rules);
    const { events } = step(state, actions[1]);
    expect(specialEvent([events], 'stagger')).toHaveLength(0);
    expect(view(state).heroes[0].specialReady).toBe(false);
  });

  it('Deep freeze takes every enemy’s next turn, when it lands', () => {
    const room = roomOf([RAT, RAT, RAT]);
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const seed = findSeed(
      [hero('deepFreeze')],
      room,
      actions,
      (s) => outcome(s)!.encounter.effects.some((f) => f.key === 'special' && f.specialId === 'deepFreeze' && f.count === 3),
    );
    const result = playOut([hero('deepFreeze')], room, seed, actions);
    const plain = playOut([member('a')], room, seed);
    // All three rats skip their round 1 attack.
    expect(outcome(result.state)!.encounter.taken.a).toBe(outcome(plain.state)!.encounter.taken.a! - 3 * RAT.damage);
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'deepFreeze', count: 3 });
  });

  it('Dirty trick can take the boss’s next attack', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const seed = findSeed([hero('dirtyTrick')], room, actions, (s) => outcome(s)!.encounter.taken.a === 80);
    const result = playOut([hero('dirtyTrick')], room, seed, actions);
    const plain = playOut([member('a')], room, seed);
    expect(outcome(result.state)!.encounter.taken.a).toBe(80);
    expect(outcome(plain.state)!.encounter.taken.a).toBe(90);
    expect(fired(result.state, 'dirtyTrick')).toBe(true);
  });

  it('Taunt pulls the attacks onto its hero at half damage', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const party: PartyMember[] = [member('a', { special: 'taunt', threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })];
    const result = playWhen(party, room, 's', (v) => v.heroes[1].hp < 40, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })], room, 's');
    // The boss only ever meant to hit b; after the taunt, a takes the next two blows at half damage.
    const taken = outcome(result)!.encounter.taken;
    expect(taken.a).toBe(10);
    expect(taken.b).toBe(70);
    expect(taken.b! + taken.a!).toBeLessThan(outcome(plain.state)!.encounter.taken.b!);
    expect(fired(result, 'taunt')).toBe(true);
  });

  it('Distraction keeps the enemies off the weakest ally', () => {
    const room = roomOf([RAT, RAT]);
    const party: PartyMember[] = [member('a', { special: 'distraction', threat: 0 }), member('b', { maxHp: 1000, hp: 250, threat: 1 })];
    const result = playOut(party, room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { threat: 0 }), member('b', { maxHp: 1000, hp: 250, threat: 1 })], room, 's');
    // The weakest ally (b at 25%) is spared: every blow goes to a instead.
    expect(outcome(result.state)!.encounter.taken.b ?? 0).toBe(0);
    expect(outcome(plain.state)!.encounter.taken.b).toBeGreaterThan(0);
    expect(fired(result.state, 'distraction')).toBe(true);
  });

  it('Mana shield absorbs the next hit once it stands', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 5000, damage: 300, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playWhen([hero('manaShield', { power: 1000, maxHp: 1000, hp: 1000 })], room, 's', (v) => v.heroes[0].hp < 500, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { power: 1000, maxHp: 1000, hp: 1000 })], room, 's');
    // Below half HP after two blows, the third is swallowed whole.
    expect(outcome(result)!.encounter.taken.a).toBeLessThan(outcome(plain.state)!.encounter.taken.a!);
    expect(fired(result, 'manaShield')).toBe(true);
  });

  it('Ward absorbs the next hit on the weakest ally', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const party: PartyMember[] = [member('a', { special: 'ward', threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })];
    const result = playOut(party, room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })], room, 's');
    expect(outcome(result.state)!.encounter.taken.b).toBe(80);
    expect(outcome(plain.state)!.encounter.taken.b).toBe(90);
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'ward', allyId: 'b' });
  });

  it('Vanish slips out of the way of every attack for three rounds', () => {
    const room = roomOf([RAT, RAT]);
    const result = playWhen([hero('vanish', { maxHp: 100, hp: 40 })], room, 's', (v) => v.heroes[0].hp < 40, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { maxHp: 100, hp: 40 })], room, 's');
    // The first rat's blow brings the hero under 40%; three phases of misses buy rounds before the hero falls.
    expect(outcome(result)!.encounter.rounds).toBeGreaterThan(outcome(plain.state)!.encounter.rounds);
    expect(fired(result, 'vanish')).toBe(true);
  });

  it('Riposte counters the next two hits taken', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 120, damage: 5, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playWhen([hero('riposte')], room, 's', (v) => v.heroes[0].hp < 1_000_000, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a')], room, 's');
    // Two counters of a full hit shorten the fight.
    expect(outcome(result)!.encounter.rounds).toBeLessThan(outcome(plain.state)!.encounter.rounds);
    expect(fired(result, 'riposte')).toBe(true);
  });

  it('Second wind heals its hero 50% when played below 30%', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 90, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const wounded = () => [hero('secondWind', { maxHp: 100, hp: 100 })];
    const result = playWhen(wounded(), room, 's', (v) => v.heroes[0].hp < 30, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { maxHp: 100, hp: 100 })], room, 's');
    expect(outcome(result)!.encounter.healed.a).toBe(50);
    expect(outcome(result)!.heroes[0].hp).toBe(outcome(plain.state)!.heroes[0].hp + 50);
    expect(fired(result, 'secondWind')).toBe(true);
  });

  it('Mend heals the weakest ally when played', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const party: PartyMember[] = [member('a', { special: 'mend', threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })];
    const result = playWhen(party, room, 's', (v) => v.heroes[1].hp < 40, [{ kind: 'special', heroId: 'a' }]);
    expect(outcome(result)!.encounter.healed.b).toBeCloseTo(14);
    expect(outcome(result)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'mend', allyId: 'b' });
  });

  it('Regrowth heals the party a little every round for three rounds', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 20, damageType: 'power', speed: 7, tags: [] }], true);
    // Played once the party is hurting, all three ticks land.
    const result = playWhen([hero('regrowth', { maxHp: 100, hp: 100 })], room, 's', (v) => v.heroes[0].hp < 60, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { maxHp: 100, hp: 100 })], room, 's');
    expect(outcome(result)!.encounter.healed.a).toBe(15);
    expect(outcome(result)!.encounter.rounds).toBeGreaterThan(outcome(plain.state)!.encounter.rounds);
    expect(fired(result, 'regrowth')).toBe(true);
  });

  it('Rally lifts the party’s damage for two rounds', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 103, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playOut([hero('rally')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // +15% on rounds 1 and 2 is the 3 damage that saves a round.
    expect(outcome(result.state)!.encounter.rounds).toBe(10);
    expect(outcome(plain.state)!.encounter.rounds).toBe(11);
    expect(fired(result.state, 'rally')).toBe(true);
  });

  it('Patch up heals the party when played', () => {
    const room = roomOf([RAT]);
    const result = playOut([hero('patchUp', { maxHp: 100, hp: 80 })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    expect(outcome(result.state)!.encounter.healed.a).toBeCloseTo(5.5);
    expect(fired(result.state, 'patchUp')).toBe(true);
  });

  it('Feast heals the party when played', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 100, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playOut([hero('feast', { maxHp: 100, hp: 80 })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    expect(outcome(result.state)!.encounter.healed.a).toBe(18);
    expect(fired(result.state, 'feast')).toBe(true);
  });

  it('Resurrection raises a fallen ally the player picks, when the prayer lands', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 70, damage: 20, damageType: 'power', speed: 7, tags: [] }], true);
    const party: PartyMember[] = [member('a', { special: 'resurrection', threat: 0 }), member('b', { power: 0, maxHp: 100, threat: 1 })];
    const actions = [{ kind: 'special', heroId: 'a', target: { side: 'hero', index: 1 } } as const];
    // Scan seeds for one where the prayer lands when played as b falls.
    let result: FightState | null = null;
    for (let i = 0; i < 500 && !result; i++) {
      const s = `r${i}`;
      const state = createFight(party.map(asFighter), room, s, undefined, rules);
      while (!state.done && !view(state).heroes[1].out) step(state);
      step(state, actions);
      while (!state.done) step(state);
      if (outcome(state)!.encounter.effects.some((f) => f.key === 'special' && f.specialId === 'resurrection' && f.allyId === 'b')) result = state;
    }
    expect(result).not.toBeNull();
    // b fell on the boss’s fifth blow, came back at 30%, and took the rest of that round's blow (20).
    expect(outcome(result!)!.encounter.knockedOut).toEqual(['b']);
    expect(outcome(result!)!.heroes[1].out).toBe(false);
    expect(outcome(result!)!.heroes[1].hp).toBeGreaterThan(0);
    expect(outcome(result!)!.heroes[1].hp).toBeLessThanOrEqual(30);
    expect(outcome(result!)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'resurrection', allyId: 'b' });
  });

  it('Banish outright defeats one undead when played', () => {
    const room = roomOf([BONES, BONES]);
    const result = playOut([hero('banish', { speed: BONES.speed })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { speed: BONES.speed })], room, 's');
    expect(outcome(result.state)!.encounter.rounds).toBeLessThan(outcome(plain.state)!.encounter.rounds);
    expect(fired(result.state, 'banish')).toBe(true);
  });

  it('Parley talks one enemy of a big fight into leaving, when it lands', () => {
    const room = roomOf([RAT, RAT, RAT]);
    const actions = { 1: [{ kind: 'special', heroId: 'a' }] } as Record<number, PlayerAction[]>;
    const seed = findSeed([hero('parley')], room, actions, (s) => outcome(s)!.encounter.rounds < 9);
    const result = playOut([hero('parley')], room, seed, actions);
    const plain = playOut([member('a')], room, seed);
    // One rat of three leaves before a blow lands.
    expect(outcome(result.state)!.encounter.rounds).toBe(6);
    expect(outcome(plain.state)!.encounter.rounds).toBe(9);
    expect(fired(result.state, 'parley')).toBe(true);
  });

  it('Summon calls an ally that strikes every round of the fight', () => {
    const room = roomOf([RAT, RAT, RAT]);
    const result = playOut([hero('summon')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // 80% of a hit every round takes three rounds off the fight.
    expect(outcome(result.state)!.encounter.rounds).toBe(6);
    expect(outcome(plain.state)!.encounter.rounds).toBe(9);
    expect(fired(result.state, 'summon')).toBe(true);
  });

  it('Turret fires beside its hero for three rounds', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 60, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playOut([hero('turret')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // 40% of a hit for three rounds saves a round of the fight.
    expect(outcome(result.state)!.encounter.rounds).toBe(5);
    expect(outcome(plain.state)!.encounter.rounds).toBe(6);
    expect(fired(result.state, 'turret')).toBe(true);
  });

  it('Meteor falls on the boss once it is below half, when played', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 60, damage: 5, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playWhen([hero('meteor')], room, 's', (v) => v.enemies[0].hp < 30, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a')], room, 's');
    expect(outcome(result)!.encounter.rounds).toBe(5);
    expect(outcome(plain.state)!.encounter.rounds).toBe(6);
    expect(fired(result, 'meteor')).toBe(true);
  });

  it('Steal adds an extra roll of the won fight’s loot row', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 20, damage: 0, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playOut([hero('steal')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    expect(outcome(result.state)!.extraLootRolls).toBe(1);
    expect(outcome(plain.state)!.extraLootRolls).toBe(0);
    expect(fired(result.state, 'steal')).toBe(true);
  });
});
