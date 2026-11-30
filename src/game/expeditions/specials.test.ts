import { fightRules } from '@/content/fight';
import { mobById } from '@/content/enemies';

import type { BossDef, MobDef, SpecialId } from '../types';
import { createFight, outcome, step, view, type FightHero, type FightState, type FightView, type RoomFight } from '../fight/fight';
import { fillPerTick } from '../fight/speed';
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

/** Plays a fight to its end; `actions` are the player actions by the tick they apply to. */
function playOut(party: PartyMember[], room: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party.map(asFighter), room, seed, undefined, rules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.tick + 1] ?? []).events);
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

/** The tick a hero of `speed` takes their `n`th action, from an empty gauge. */
const actionTick = (speed: number, n: number) => Math.ceil(n / fillPerTick(speed, 'hero') - 1e-9);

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
    expect(playOut(party, room, 'other', actions).events).not.toEqual(a.events);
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
    // 45% of a hit of 12 on every rat up front: each takes two blows instead of three, so the fight ends on the 6th action, not the 9th.
    expect(outcome(result.state)!.ticks).toBe(actionTick(7, 6));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(7, 9));
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'cleave', count: 3 });
    // The second play found no use left.
    expect(specialEvent(result.events, 'cleave')).toHaveLength(1);
  });

  it('Elemental blast runs the whole hit through the elemental wheel', () => {
    const room = roomOf([BOGLING, BOGLING, BOGLING]);
    const caster = hero('elementalBlast', { damageStat: 'magic', magic: 13, weaponElement: 'fire' });
    const result = playOut([caster], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { damageStat: 'magic', magic: 13, weaponElement: 'fire' })], room, 's');
    // Fire beats the boglings' grass: a hit is 13 at the wheel's 1.5, and the blast lands 45% of one on each,
    // so each bogling falls in 6 hits instead of 7.
    const hit = 13 * 1.5;
    expect(outcome(result.state)!.ticks).toBe(actionTick(7, 3 * Math.ceil((BOGLING.hp - 0.45 * hit) / hit)));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(7, 3 * Math.ceil(BOGLING.hp / hit)));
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
    // Three full hits fell the 29 HP rat on the hero's first action; without them it takes three.
    expect(outcome(result.state)!.ticks).toBe(actionTick(7, 1));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(7, 3));
    expect(outcome(result.state)!.encounter.dealt.a).toBe(30);
    expect(outcome(result.state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'flurry', count: 3 });
  });

  it('Poison wears at the target for three rounds', () => {
    const room = roomOf([{ ...RAT, id: 'boss', hp: 69, damage: 0, speed: 7 } as BossDef], true);
    const result = playOut([hero('poison')], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a')], room, 's');
    // 6 a tick of poison, three times (every 4 s), saves a hit: 6 hits fell the 69 HP boss instead of 7.
    expect(outcome(result.state)!.ticks).toBe(actionTick(7, 6));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(7, 7));
    expect(outcome(result.state)!.encounter.dealt.a).toBe(78);
    expect(fired(result.state, 'poison')).toBe(true);
  });

  it('Smite lands a quadrupled hit on an undead', () => {
    const room = roomOf([BONES]);
    const result = playOut([hero('smite', { speed: BONES.speed })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { speed: BONES.speed })], room, 's');
    // ×4 on the first hit fells the 29 HP bones at once; without it, three hits.
    expect(outcome(result.state)!.ticks).toBe(actionTick(BONES.speed, 1));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(BONES.speed, 3));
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

  it('Stagger interrupts the strongest enemy when it lands: its gauge restarts from 0', () => {
    const room = roomOf([RAT, BOGLING]);
    let landed: FightState | null = null;
    for (let i = 0; i < 500 && !landed; i++) {
      const s = createFight([hero('stagger')].map(asFighter), room, `sg${i}`, undefined, rules);
      step(s, []);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' }]);
      if (events.some((e) => e.kind === 'special' && e.specialId === 'stagger')) {
        const v = view(s);
        const ti = v.enemies.findIndex((e) => e.id === 'testBogling');
        if (v.enemies[ti].gauge <= (fightRules.tickMs / 1000) / v.enemies[ti].actionTime + 1e-9) landed = s;
      }
    }
    expect(landed).not.toBeNull();
    const v = view(landed!);
    const ti = v.enemies.findIndex((e) => e.id === 'testBogling');
    // The interrupted enemy kept only the tick's fill; the other kept two ticks'.
    expect(v.enemies[ti].gauge).toBeLessThan(v.enemies[1 - ti].gauge);
    while (!landed!.done) step(landed!, []);
    expect(fired(landed!, 'stagger')).toBe(true);
  });

  it('Stagger’s use is spent even when it is shaken off', () => {
    const room = roomOf([RAT]);
    let shaken: FightState | null = null;
    for (let i = 0; i < 500 && !shaken; i++) {
      const s = createFight([hero('stagger')].map(asFighter), room, `sh${i}`, undefined, rules);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' }]);
      // Shaken off: no special event, and the use is spent all the same.
      if (!events.some((e) => e.kind === 'special' && e.specialId === 'stagger') && !view(s).heroes[0].specialReady) {
        expect(specialEvent([events], 'stagger')).toHaveLength(0);
        shaken = s;
      }
    }
    expect(shaken).not.toBeNull();
  });

  it('Deep freeze interrupts every enemy when it lands: all gauges restart from 0', () => {
    const room = roomOf([RAT, RAT, RAT]);
    let landed: FightState | null = null;
    for (let i = 0; i < 500 && !landed; i++) {
      const s = createFight([hero('deepFreeze')].map(asFighter), room, `df${i}`, undefined, rules);
      step(s, []);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' }]);
      if (events.some((e) => e.kind === 'special' && e.specialId === 'deepFreeze')) {
        const v = view(s);
        if (v.enemies.every((e) => e.gauge <= (fightRules.tickMs / 1000) / e.actionTime + 1e-9)) landed = s;
      }
    }
    expect(landed).not.toBeNull();
    while (!landed!.done) step(landed!, []);
    expect(outcome(landed!)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'deepFreeze', count: 3 });
  });

  it('Dirty trick interrupts the boss when it lands: its gauge restarts from 0', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 1e6, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    let landed: FightState | null = null;
    for (let i = 0; i < 500 && !landed; i++) {
      const s = createFight([hero('dirtyTrick')].map(asFighter), room, `dt${i}`, undefined, rules);
      step(s, []);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' }]);
      if (events.some((e) => e.kind === 'special' && e.specialId === 'dirtyTrick')) {
        const v = view(s);
        if (v.enemies[0].gauge <= (fightRules.tickMs / 1000) / v.enemies[0].actionTime + 1e-9) landed = s;
      }
    }
    expect(landed).not.toBeNull();
    while (!landed!.done) step(landed!, []);
    expect(fired(landed!, 'dirtyTrick')).toBe(true);
  });

  it('Taunt pulls the attacks onto its hero at half damage, for 8 s', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 1e6, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    // b starts below 40% HP, so the taunt can be played from tick 1.
    const party: PartyMember[] = [
      member('a', { special: 'taunt', threat: 0, power: 0, maxHp: 1e6 }),
      member('b', { power: 0, maxHp: 100, hp: 30, threat: 1 }),
    ];
    const state = createFight(party.map(asFighter), room, 'taunt', undefined, { ...rules, maxSeconds: 20 });
    const hurts: { tick: number; hero: number; amount: number }[] = [];
    let castTick = -1;
    while (!state.done) {
      const actions = castTick < 0 ? [{ kind: 'special', heroId: 'a' }] : [];
      const { events } = step(state, actions as PlayerAction[]);
      if (actions.length > 0) castTick = state.tick;
      for (const e of events) if (e.kind === 'hurt') hurts.push({ tick: state.tick, hero: e.hero, amount: e.amount });
    }
    expect(castTick).toBe(1);
    // While the taunt holds (2 rounds = 8 s), every blow lands on a at half damage.
    const during = hurts.filter((h) => h.tick < castTick + 80);
    const after = hurts.filter((h) => h.tick >= castTick + 80);
    expect(during.length).toBeGreaterThan(0);
    expect(during.every((h) => h.hero === 0 && h.amount === 5)).toBe(true);
    // After it wears off, the boss aims at b again.
    expect(after.some((h) => h.hero === 1)).toBe(true);
    expect(fired(state, 'taunt')).toBe(true);
  });

  it('Distraction keeps the enemies off the weakest ally', () => {
    const room = roomOf([RAT, RAT]);
    // Strong enough to end the fight inside the distraction's 16 s.
    const party: PartyMember[] = [member('a', { special: 'distraction', threat: 0, power: 100 }), member('b', { power: 100, maxHp: 1000, hp: 250, threat: 1 })];
    const result = playOut(party, room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { threat: 0, power: 100 }), member('b', { power: 100, maxHp: 1000, hp: 250, threat: 1 })], room, 's');
    // The weakest ally (b at 25%) is spared: every blow goes to a instead.
    expect(outcome(result.state)!.encounter.taken.b ?? 0).toBe(0);
    expect(outcome(plain.state)!.encounter.taken.b).toBeGreaterThan(0);
    expect(fired(result.state, 'distraction')).toBe(true);
  });

  it('Mana shield absorbs the next hit once it stands', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 5000, damage: 300, damageType: 'power', speed: 7, tags: [] }], true);
    const state = createFight([hero('manaShield', { power: 1000, maxHp: 1e6 })].map(asFighter), room, 's', undefined, rules);
    const events: FightEvent[] = [];
    let played = false;
    while (!state.done) {
      const v = view(state);
      const actions = !played && v.heroes[0].hp < v.heroes[0].maxHp ? [{ kind: 'special', heroId: 'a' }] : [];
      if (actions.length > 0) played = true;
      events.push(...step(state, actions as PlayerAction[]).events);
    }
    const attacks = events.filter((e) => e.kind === 'attack').length;
    const hurts = events.filter((e) => e.kind === 'hurt').length;
    // The shield swallowed exactly one of the boss's blows.
    expect(attacks).toBeGreaterThan(1);
    expect(hurts).toBe(attacks - 1);
    expect(fired(state, 'manaShield')).toBe(true);
  });

  it('Ward absorbs the next hit on the weakest ally', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 5000, damage: 10, damageType: 'power', speed: 7, tags: [] }], true);
    const party: PartyMember[] = [member('a', { special: 'ward', threat: 0, power: 1000 }), member('b', { power: 0, maxHp: 1e6, threat: 1 })];
    const state = createFight(party.map(asFighter), room, 's', undefined, rules);
    const events: FightEvent[] = step(state, [{ kind: 'special', heroId: 'a' }]).events;
    while (!state.done) events.push(...step(state, []).events);
    // The boss only ever means to hit b; the ward swallows exactly one of those blows.
    const attacksOnB = events.filter((e) => e.kind === 'attack' && e.hero === 1).length;
    const hurtsOnB = events.filter((e) => e.kind === 'hurt' && e.hero === 1).length;
    expect(attacksOnB).toBeGreaterThan(1);
    expect(hurtsOnB).toBe(attacksOnB - 1);
    expect(outcome(state)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'ward', allyId: 'b' });
  });

  it('Vanish slips out of the way of every attack for three rounds', () => {
    const room = roomOf([RAT, RAT]);
    const result = playWhen([hero('vanish', { maxHp: 100, hp: 40 })], room, 's', (v) => v.heroes[0].hp < 40, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a', { maxHp: 100, hp: 40 })], room, 's');
    // The first rat's blow brings the hero under 40%; 12 s of misses (three rounds) keep them up 10.8 s longer.
    expect(outcome(result)!.ticks).toBe(162);
    expect(outcome(plain.state)!.ticks).toBe(54);
    expect(fired(result, 'vanish')).toBe(true);
  });

  it('Riposte counters the next two hits taken', () => {
    const room = roomOf([{ id: 'boss', name: 'boss', hp: 120, damage: 5, damageType: 'power', speed: 7, tags: [] }], true);
    const result = playWhen([hero('riposte')], room, 's', (v) => v.heroes[0].hp < 1_000_000, [{ kind: 'special', heroId: 'a' }]);
    const plain = playOut([member('a')], room, 's');
    // Two counters of a full hit save two of the twelve hits the 120 HP boss takes.
    expect(outcome(result)!.ticks).toBe(actionTick(7, 10));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(7, 12));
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
    expect(outcome(result)!.encounter.healed.a).toBeGreaterThan(0);
    expect(outcome(plain.state)!.encounter.healed.a ?? 0).toBe(0);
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
    // b fell, and the prayer brought them back at 30% HP.
    expect(outcome(result!)!.encounter.knockedOut).toContain('b');
    expect(outcome(result!)!.encounter.effects).toContainEqual({ heroId: 'a', key: 'special', specialId: 'resurrection', allyId: 'b' });
  });

  it('Banish outright defeats one undead when played', () => {
    const room = roomOf([BONES, BONES]);
    const result = playOut([hero('banish', { speed: BONES.speed })], room, 's', { 1: [{ kind: 'special', heroId: 'a' }] });
    const plain = playOut([member('a', { speed: BONES.speed })], room, 's');
    // One bones banished: three hits for the other instead of six for both.
    expect(outcome(result.state)!.ticks).toBe(actionTick(BONES.speed, 3));
    expect(outcome(plain.state)!.ticks).toBe(actionTick(BONES.speed, 6));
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
