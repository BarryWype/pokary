import { expeditionRules } from '@/content/dungeons';
import { fightRules } from '@/content/fight';
import { itemById } from '@/content/lookup';

import { member, steady } from '../expeditions/familyTestHelpers';
import { simulateRun, type FightEvent, type PartyMember, type PlayerAction } from '../expeditions/simulate';
import type { BossDef, ConsumableDef, MobDef } from '../types';
import { createFight, outcome, replay, specialTarget, step, view, type FightHero, type RoomFight } from './fight';

const hero = (m: PartyMember, overrides: Partial<FightHero> = {}): FightHero => ({
  member: m,
  row: 'front',
  auto: true,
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
const room = (enemies: (MobDef | BossDef)[], overrides: Partial<RoomFight> = {}): RoomFight => ({
  name: 'test room',
  enemies,
  isBoss: false,
  threats: [],
  tier: 1,
  ...overrides,
});
/** Plays a fight to its end, the actions given by round. */
function playOut(party: FightHero[], r: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}, rules = fightRules) {
  const state = createFight(party, r, seed, undefined, rules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.round + 1] ?? []).events);
  return { state, events };
}

const potion = itemById.healingPotion as ConsumableDef;
const party = () => [
  hero(member('w', { name: 'Warrior', maxHp: 120, power: 14, threat: 3, special: 'flurry', consumable: potion })),
  hero(member('r', { name: 'Ranger', maxHp: 90, power: 12, speed: 7, ranged: true, special: 'aimedStrike' })),
  hero(member('c', { name: 'Cleric', classId: 'cleric', maxHp: 90, power: 6, special: 'secondWind' })),
];
const band = () => room([mob('rat'), mob('spider', { damage: 8 }), mob('swarm', { hp: 90 })]);

describe('a room fight', () => {
  it('plays the same with the same seed and the same inputs', () => {
    const actions: Record<number, PlayerAction[]> = {
      1: [{ kind: 'focus', enemy: 2 }],
      2: [{ kind: 'special', heroId: 'w', target: { side: 'enemy', index: 1 } }],
      3: [{ kind: 'row', heroId: 'r', row: 'back' }, { kind: 'consumable', heroId: 'w' }],
    };
    const a = playOut(party(), band(), 'room-seed', actions);
    const b = playOut(party(), band(), 'room-seed', actions);
    expect(b.events).toEqual(a.events);
    expect(outcome(b.state)).toEqual(outcome(a.state));
    expect(view(b.state)).toEqual(view(a.state));
    // The input log alone rebuilds it.
    const again = replay(party(), band(), 'room-seed', a.state.inputs);
    expect(outcome(again)).toEqual(outcome(a.state));
    // Another seed plays another fight.
    expect(playOut(party(), band(), 'other-seed', actions).events).not.toEqual(a.events);
  });

  it('replays up to a round, to resume a fight where it stopped', () => {
    const actions = { 2: [{ kind: 'focus', enemy: 1 } as const] };
    const full = playOut(party(), band(), 'resume', actions);
    const resumed = replay(party(), band(), 'resume', full.state.inputs, undefined, fightRules, 2);
    expect(resumed.round).toBe(2);
    while (!resumed.done) step(resumed, []);
    expect(outcome(resumed)).toEqual(outcome(full.state));
  });

  it('with every hero on Auto and no input, plays as PQ’s run plays the fight', () => {
    // Steady rules (no variance, crits, dodges or mishaps) and one hero the enemies can pick: the rng can't
    // change these fights, so a room fight and PQ's run of it, which draws its encounters first, must match.
    const rules = { ...steady, maxRounds: 40, enemyHpScale: 1, enemyDamageScale: 1, bossHpScale: 1, bossDamageScale: 1, consumableCharges: fightRules.consumableCharges, roundMs: 1000 };
    const setups: { party: PartyMember[]; boss: BossDef }[] = [
      // Second wind fires below 30% HP; the potion is drunk below 35%.
      { party: [member('a', { maxHp: 100, power: 8, special: 'secondWind', consumable: potion })], boss: { ...mob('ogre', { hp: 200, damage: 12 }), effect: 'enrage' } },
      // Taunt draws the hits onto the warrior; Mend patches the party up.
      { party: [member('a', { maxHp: 150, power: 10, threat: 3, special: 'taunt' }), member('b', { maxHp: 60, power: 9, threat: 0, special: 'mend' })], boss: mob('troll', { hp: 300, damage: 10 }) },
      // Smite at the boss's first turn, Execute below its threshold.
      { party: [member('a', { maxHp: 200, power: 12, special: 'smite' }), member('b', { maxHp: 200, power: 12, threat: 0, special: 'execute' })], boss: mob('lich', { hp: 400, damage: 9, tags: ['undead'] }) },
    ];
    for (const { party: members, boss } of setups) {
      const pq = simulateRun(members, { id: 'd', name: 'd', emoji: '', tier: 1, encounterCount: [1, 1], encounters: [], boss, gold: [0, 0], xp: 0 }, 'pq', { rules: steady });
      const { state } = playOut(members.map((m) => hero(m)), room([boss], { isBoss: true, name: boss.name }), 'room', {}, rules);
      // PQ lists no mobs for a boss step.
      expect({ ...outcome(state)!.encounter, mobs: [] }).toEqual(pq.encounters[0]);
    }
  });

  it('never moves the enemies’ rolls for a player action', () => {
    // Enemies too tough to fall: every action changes only what it does, so who the enemies attack,
    // what they dodge and how hard they hit stay the same, round after round.
    const tough = () => room([mob('a', { hp: 1e6 }), mob('b', { hp: 1e6, damage: 9 }), mob('c', { hp: 1e6, speed: 8 })]);
    const manual = () => party().map((h) => ({ ...h, auto: false }));
    const rules = { ...fightRules, maxRounds: 8 };
    const enemyRolls = (events: FightEvent[][]) => events.map((round) => round.filter((e) => e.kind === 'attack' || e.kind === 'dodge' || e.kind === 'hurt'));
    const plain = playOut(manual(), tough(), 'rolls', {}, rules);
    const played = playOut(manual(), tough(), 'rolls', {
      1: [{ kind: 'focus', enemy: 2 }],
      2: [{ kind: 'special', heroId: 'w', target: { side: 'enemy', index: 0 } }, { kind: 'special', heroId: 'r' }],
      3: [{ kind: 'consumable', heroId: 'w' }],
    }, rules);
    expect(enemyRolls(played.events)).toEqual(enemyRolls(plain.events));
    // The actions did something.
    expect(played.events.flat()).toContainEqual({ kind: 'special', hero: 0, specialId: 'flurry' });
    expect(played.events.flat()).toContainEqual({ kind: 'consumable', hero: 0, itemId: 'healingPotion' });
  });
});

describe('player actions', () => {
  it('sends the party’s normal attacks to the focused enemy until it falls', () => {
    const { events } = playOut(party().map((h) => ({ ...h, auto: false })), band(), 'focus', { 1: [{ kind: 'focus', enemy: 2 }] });
    const firstRound = events[0].filter((e) => e.kind === 'hit');
    expect(firstRound.length).toBeGreaterThan(0);
    expect(firstRound.every((e) => e.kind === 'hit' && e.enemy === 2)).toBe(true);
  });

  it('plays a special by hand only, once its hero is off Auto', () => {
    const off = party().map((h) => ({ ...h, auto: false }));
    const idle = playOut(off, band(), 'manual');
    expect(idle.events.flat().filter((e) => e.kind === 'special')).toEqual([]);
    const state = createFight(off, band(), 'manual');
    expect(view(state).heroes[0]).toMatchObject({ special: 'flurry', specialReady: true, specialHint: true });
    const { events } = step(state, [{ kind: 'special', heroId: 'w' }]);
    expect(events).toContainEqual({ kind: 'special', hero: 0, specialId: 'flurry' });
    // Flurry is once a fight.
    expect(view(state).heroes[0].specialReady).toBe(false);
  });

  it('lights Second wind only once its hero is below 30% HP', () => {
    const low = createFight([hero(member('c', { maxHp: 100, hp: 20, special: 'secondWind' }), { auto: false })], band(), 'hint');
    expect(view(low).heroes[0].specialHint).toBe(true);
    const high = createFight([hero(member('c', { maxHp: 100, special: 'secondWind' }), { auto: false })], band(), 'hint');
    expect(view(high).heroes[0]).toMatchObject({ specialReady: true, specialHint: false });
  });

  it('uses a consumable’s charges, and drinks the potion on its own only on Auto', () => {
    const low = (auto: boolean) => hero(member('a', { maxHp: 100, hp: 30, power: 5, consumable: potion }), { auto, consumableCharges: 2 });
    const onAuto = createFight([low(true)], band(), 'potion');
    step(onAuto);
    expect(view(onAuto).heroes[0].consumableCharges).toBeLessThan(2);
    const byHand = createFight([low(false)], band(), 'potion');
    step(byHand);
    expect(view(byHand).heroes[0].consumableCharges).toBe(2);
    const { events } = step(byHand, [{ kind: 'consumable', heroId: 'a' }]);
    expect(events[0]).toMatchObject({ kind: 'heal', hero: 0 });
    expect(view(byHand).heroes[0].consumableCharges).toBe(1);
  });

  it('throws a firebomb at every enemy and gets a fallen ally up with a revival draught', () => {
    const bomb = itemById.firebomb as ConsumableDef;
    const draught = itemById.revivalDraught as ConsumableDef;
    const state = createFight(
      [hero(member('a', { consumable: bomb })), hero(member('b', { consumable: draught })), hero(member('c', { hp: 0 }))],
      band(),
      'bombs',
    );
    const { events } = step(state, [
      { kind: 'consumable', heroId: 'a' },
      { kind: 'consumable', heroId: 'b', target: { side: 'hero', index: 2 } },
    ]);
    expect(events.filter((e) => e.kind === 'hit' && e.hero === 0).map((e) => e.kind === 'hit' && e.enemy).slice(0, 3)).toEqual([0, 1, 2]);
    expect(events).toContainEqual({ kind: 'revive', hero: 2 });
    expect(view(state).heroes[2].out).toBe(false);
  });

  it('costs a hero their next attack to change rows mid-fight', () => {
    const alone = () => [hero(member('a', { power: 10 }), { auto: false })];
    const swapped = createFight(alone(), band(), 'row');
    const { events } = step(swapped, [{ kind: 'row', heroId: 'a', row: 'back' }]);
    expect(events).toContainEqual({ kind: 'row', hero: 0, row: 'back' });
    expect(events.filter((e) => e.kind === 'hit')).toEqual([]);
    expect(step(swapped).events.filter((e) => e.kind === 'hit').length).toBeGreaterThan(0);
  });

  it('keeps the back row out of most attacks, and weakens melee from there', () => {
    const count = (row: 'front' | 'back') => {
      let hits = 0;
      for (let i = 0; i < 40; i++) {
        const { events } = playOut(
          [hero(member('t', { maxHp: 1e6, power: 0 }), { row: 'front' }), hero(member('x', { maxHp: 1e6, power: 0 }), { row })],
          room([mob('m', { hp: 1e6 })]),
          `rows${i}`,
          {},
          { ...fightRules, maxRounds: 5 },
        );
        hits += events.flat().filter((e) => e.kind === 'attack' && e.hero === 1).length;
      }
      return hits;
    };
    expect(count('back')).toBeLessThan(count('front') * 0.6);
    const dealt = (row: 'front' | 'back', ranged: boolean) =>
      outcome(playOut([hero(member('a', { power: 10, ranged }), { row })], room([mob('m', { hp: 1e6, damage: 0 })]), 'melee', {}, { ...fightRules, maxRounds: 3 }).state)!.encounter.dealt.a;
    expect(dealt('back', false)).toBeCloseTo(dealt('front', false) * 0.6, 5);
    expect(dealt('back', true)).toBeCloseTo(dealt('front', true), 5);
  });

  it('names what a special asks the player to pick', () => {
    const { specials } = jest.requireActual('@/content/specials');
    expect(specialTarget(specials.flurry)).toBe('enemy');
    expect(specialTarget(specials.resurrection)).toBe('fallenAlly');
    expect(specialTarget(specials.secondWind)).toBeNull();
  });
});

describe('the end of a room fight', () => {
  it('is won when every enemy falls, lost when every hero does, a timeout when the rounds run out', () => {
    expect(outcome(playOut(party(), room([mob('weak', { hp: 5, damage: 0 })]), 'win').state)!.result).toBe('won');
    expect(outcome(playOut([hero(member('a', { maxHp: 10, power: 0 }))], room([mob('brute', { damage: 50 })]), 'lose').state)!.result).toBe('lost');
    const long = playOut([hero(member('a', { maxHp: 1e6, power: 1 }))], room([mob('wall', { hp: 1e6, damage: 1 })]), 'long');
    expect(outcome(long.state)).toMatchObject({ result: 'timeout', rounds: expeditionRules.maxRounds === fightRules.maxRounds ? expeditionRules.maxRounds : fightRules.maxRounds });
  });

  it('carries per-run special uses to the next room', () => {
    const wounded = () => [hero(member('a', { maxHp: 100, hp: 20, power: 50, special: 'secondWind' }))];
    // Second wind fires at the first hit taken below 30% HP, and only once a run.
    const first = playOut(wounded(), room([mob('m', { hp: 300 })]), 'carry').state;
    const carry = outcome(first)!.carry;
    expect(carry.specialsSpent).toEqual(['a']);
    const next = createFight(wounded(), room([mob('m', { hp: 30 })]), 'carry2', carry);
    expect(view(next).heroes[0].specialReady).toBe(false);
  });
});
