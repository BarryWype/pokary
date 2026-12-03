import { expeditionRules } from '@/content/dungeons';
import { fightRules } from '@/content/fight';
import { itemById } from '@/content/lookup';

import { member } from '../expeditions/familyTestHelpers';
import type { FightEvent, PartyMember, PlayerAction } from '../expeditions/simulate';
import type { BossDef, ConsumableDef, MobDef } from '../types';
import { autoTarget, createFight, outcome, replay, specialTarget, step, view, type FightHero, type RoomFight } from './fight';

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
const room = (enemies: (MobDef | BossDef)[], overrides: Partial<RoomFight> = {}): RoomFight => ({
  name: 'test room',
  enemies,
  isBoss: false,
  threats: [],
  tier: 1,
  ...overrides,
});
/** Plays a fight to its end, the actions given by tick. */
function playOut(party: FightHero[], r: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}, rules = fightRules) {
  const state = createFight(party, r, seed, undefined, rules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.tick + 1] ?? []).events);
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

  it('replays up to a tick, to resume a fight where it stopped', () => {
    const actions = { 80: [{ kind: 'focus', enemy: 1 } as const] };
    const full = playOut(party(), band(), 'resume', actions);
    const resumed = replay(party(), band(), 'resume', full.state.inputs, undefined, fightRules, 80);
    expect(resumed.tick).toBe(80);
    while (!resumed.done) step(resumed, []);
    expect(outcome(resumed)).toEqual(outcome(full.state));
  });

  it('fires no special and drinks no potion without player input', () => {
    // Every hero carries a special (and one a potion); with no actions, none of them ever fires.
    const { events } = playOut(party(), band(), 'idle');
    expect(events.flat().filter((e) => e.kind === 'special' || e.kind === 'consumable')).toEqual([]);
    expect(outcome(playOut(party(), band(), 'idle').state)!.heroes[0].consumableCharges).toBe(1);
  });

  it('never moves the enemies’ rolls for a player action', () => {
    // Enemies too tough to fall: every action changes only what it does, so who the enemies attack,
    // what they dodge and how hard they hit stay the same, round after round.
    const tough = () => room([mob('a', { hp: 1e6 }), mob('b', { hp: 1e6, damage: 9 }), mob('c', { hp: 1e6, speed: 8 })]);
    const rules = { ...fightRules, maxSeconds: 3 };
    const enemyRolls = (events: FightEvent[][]) => events.map((round) => round.filter((e) => e.kind === 'attack' || e.kind === 'dodge' || e.kind === 'hurt'));
    const plain = playOut(party(), tough(), 'rolls', {}, rules);
    const played = playOut(party(), tough(), 'rolls', {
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
    const { events } = playOut(party(), band(), 'focus', { 1: [{ kind: 'focus', enemy: 2 }] });
    const flat = events.flat();
    const downAt = flat.findIndex((e) => e.kind === 'enemyDown');
    const hits = flat.slice(0, downAt < 0 ? undefined : downAt).filter((e) => e.kind === 'hit');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((e) => e.kind === 'hit' && e.enemy === 2)).toBe(true);
  });

  it('drops a fallen focus, and the party’s hits move on to the next enemy standing', () => {
    const state = createFight(party(), room([mob('rat', { hp: 5 }), mob('spider')]), 'fallen');
    step(state, [{ kind: 'focus', enemy: 0 }]);
    while (view(state).enemies[0].hp > 0 && !state.done) step(state);
    expect(view(state).focus).toBeNull();
    let hits: FightEvent[] = [];
    for (let i = 0; i < 200 && hits.length === 0 && !state.done; i++) hits = step(state).events.filter((e) => e.kind === 'hit' && e.hero !== null);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((e) => e.kind === 'hit' && e.enemy === 1)).toBe(true);
  });

  it('plays a special only when the player presses it', () => {
    const idle = playOut(party(), band(), 'manual');
    expect(idle.events.flat().filter((e) => e.kind === 'special')).toEqual([]);
    const state = createFight(party(), band(), 'manual');
    expect(view(state).heroes[0]).toMatchObject({ special: 'flurry', specialReady: true });
    const { events } = step(state, [{ kind: 'special', heroId: 'w' }]);
    expect(events).toContainEqual({ kind: 'special', hero: 0, specialId: 'flurry' });
    // Flurry is once a fight.
    expect(view(state).heroes[0].specialReady).toBe(false);
  });

  it('uses a consumable’s charges only when played, and falls back to the Alchemist’s second potion', () => {
    const low = () => hero(member('a', { maxHp: 100, hp: 30, power: 5, consumable: potion }), { consumableCharges: 2 });
    const byHand = createFight([low()], band(), 'potion');
    step(byHand);
    expect(view(byHand).heroes[0].consumableCharges).toBe(2);
    const { events } = step(byHand, [{ kind: 'consumable', heroId: 'a' }]);
    expect(events[0]).toMatchObject({ kind: 'heal', hero: 0 });
    expect(view(byHand).heroes[0].consumableCharges).toBe(1);
    // No consumable in the slot, but the second potion: it is the one played.
    const alchemist = createFight([hero(member('a', { maxHp: 100, hp: 30, power: 5, consumable: null, potion }), { consumableCharges: 0, potionLeft: true })], band(), 'potion2');
    const used = step(alchemist, [{ kind: 'consumable', heroId: 'a' }]);
    expect(used.events[0]).toMatchObject({ kind: 'heal', hero: 0 });
    expect(view(alchemist).heroes[0].potionLeft).toBe(false);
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

  it('puts a played special on cooldown until the fight clock reaches it again', () => {
    // Cleave: cooldown 16 s, ready at 0.
    const state = createFight([hero(member('a', { special: 'cleave' }))], band(), 'cd');
    expect(view(state).heroes[0]).toMatchObject({ specialReady: true, specialCooldown: 0, specialCooldownTotal: 16 });
    step(state, [{ kind: 'special', heroId: 'a' }]);
    // Right after firing: not playable, ~16 s left of 16.
    expect(view(state).heroes[0].specialReady).toBe(false);
    expect(view(state).heroes[0].specialCooldown).toBeCloseTo(16, 0);
    expect(view(state).heroes[0].specialCooldownTotal).toBe(16);
    // A second tap within the cooldown does nothing.
    const { events } = step(state, [{ kind: 'special', heroId: 'a' }]);
    expect(events.filter((e) => e.kind === 'special')).toEqual([]);
    // 15 s in: 1 s left, still not ready; at 16 s it is back.
    for (let i = 0; i < 150; i++) step(state);
    expect(view(state).heroes[0].specialReady).toBe(false);
    expect(view(state).heroes[0].specialCooldown).toBeCloseTo(1, 0);
    for (let i = 0; i < 10; i++) step(state);
    expect(view(state).heroes[0]).toMatchObject({ specialReady: true, specialCooldown: 0 });
  });

  it('holds a heal back until its ready wait, then lets it fire', () => {
    // Mend: ready at 8 s, cooldown 14 s.
    const state = createFight([hero(member('a', { special: 'mend', maxHp: 100, hp: 40 })), hero(member('b', { maxHp: 100, hp: 30 }))], band(), 'mend');
    expect(view(state).heroes[0]).toMatchObject({ specialReady: false, specialCooldown: 8, specialCooldownTotal: 8 });
    for (let i = 0; i < 79; i++) step(state);
    expect(view(state).heroes[0].specialReady).toBe(false);
    step(state);
    expect(view(state).heroes[0]).toMatchObject({ specialReady: true, specialCooldown: 0, specialCooldownTotal: 8 });
    const { events } = step(state, [{ kind: 'special', heroId: 'a' }]);
    expect(events.some((e) => e.kind === 'special' && e.specialId === 'mend')).toBe(true);
    expect(view(state).heroes[0].specialReady).toBe(false);
    expect(view(state).heroes[0].specialCooldown).toBeCloseTo(14, 0);
    expect(view(state).heroes[0].specialCooldownTotal).toBe(14);
  });

  it('resets the mover’s gauge to 0 on a row change mid-fight', () => {
    const alone = () => [hero(member('a', { power: 10 }))];
    const swapped = createFight(alone(), band(), 'row');
    const { events } = step(swapped, [{ kind: 'row', heroId: 'a', row: 'back' }]);
    expect(events).toContainEqual({ kind: 'row', hero: 0, row: 'back' });
    expect(events.filter((e) => e.kind === 'hit')).toEqual([]);
    expect(view(swapped).heroes[0].gauge).toBeLessThan(0.1); // reset, then this tick's fill
    // The hero acts again once the gauge refills.
    let acted = false;
    for (let i = 0; i < 200 && !acted; i++) acted = step(swapped).events.some((e) => e.kind === 'hit');
    expect(acted).toBe(true);
  });

  it('keeps the back row out of melee attacks while the front row stands, and weakens melee from there', () => {
    const count = (row: 'front' | 'back', reachesBack = false) => {
      let hits = 0;
      for (let i = 0; i < 40; i++) {
        const { events } = playOut(
          [hero(member('t', { maxHp: 1e6, power: 0 }), { row: 'front' }), hero(member('x', { maxHp: 1e6, power: 0 }), { row })],
          room([mob('m', { hp: 1e6, reachesBack })]),
          `rows${i}`,
          {},
          { ...fightRules, maxSeconds: 2 },
        );
        hits += events.flat().filter((e) => e.kind === 'attack' && e.hero === 1).length;
      }
      return hits;
    };
    // Melee can't reach the back row while anyone stands in front.
    expect(count('back')).toBe(0);
    expect(count('front')).toBeGreaterThan(0);
    // An enemy that reaches the back row (archers, mages — later) can strike it, but less often than the front.
    expect(count('back', true)).toBeGreaterThan(0);
    expect(count('back', true)).toBeLessThan(count('front', true) * 0.6);
    // With the front row empty, the back row is all there is to hit.
    let backOnly = 0;
    for (let i = 0; i < 20; i++) {
      const { events } = playOut([hero(member('x', { maxHp: 1e6, power: 0 }), { row: 'back' })], room([mob('m', { hp: 1e6 })]), `solo${i}`, {}, { ...fightRules, maxSeconds: 2 });
      backOnly += events.flat().filter((e) => e.kind === 'attack').length;
    }
    expect(backOnly).toBeGreaterThan(0);
    const dealt = (row: 'front' | 'back', ranged: boolean) =>
      outcome(playOut([hero(member('a', { power: 10, ranged }), { row })], room([mob('m', { hp: 1e6, damage: 0 })]), 'melee', {}, { ...fightRules, maxSeconds: 1.5 }).state)!.encounter.dealt.a;
    expect(dealt('back', false)).toBeCloseTo(dealt('front', false) * 0.6, 5);
    expect(dealt('back', true)).toBeCloseTo(dealt('front', true), 5);
  });

  it('names what a special asks the player to pick', () => {
    const { specials } = jest.requireActual('@/content/specials');
    expect(specialTarget(specials.flurry)).toBe('enemy');
    expect(specialTarget(specials.meteor)).toBe('enemy');
    expect(specialTarget(specials.hex)).toBe('enemy');
    expect(specialTarget(specials.secondWind)).toBeNull();
  });

  it('aims a played special without asking: the focus, else the first enemy standing; a revive at a fallen hero before the ally', () => {
    const enemies = [{ hp: 0 }, { hp: 10 }, { hp: 5 }];
    const heroes = [
      { out: false, ally: false },
      { out: true, ally: true },
      { out: true, ally: false },
    ];
    expect(autoTarget('enemy', enemies, heroes, 2)).toEqual({ side: 'enemy', index: 2 });
    expect(autoTarget('enemy', enemies, heroes, 0)).toEqual({ side: 'enemy', index: 1 });
    expect(autoTarget('enemy', enemies, heroes, null)).toEqual({ side: 'enemy', index: 1 });
    expect(autoTarget('enemy', [{ hp: 0 }], heroes, null)).toBeNull();
    expect(autoTarget('fallenAlly', enemies, heroes, null)).toEqual({ side: 'hero', index: 2 });
    expect(autoTarget('fallenAlly', enemies, heroes.slice(0, 2), null)).toEqual({ side: 'hero', index: 1 });
    expect(autoTarget('fallenAlly', enemies, heroes.slice(0, 1), null)).toBeNull();
  });
});

describe('the clock', () => {
  it('fills gauges by Speed: faster heroes act more often, and the view exposes gauge and action time', () => {
    const duo = () => [hero(member('f', { name: 'Fast', speed: 20, power: 5 })), hero(member('s', { name: 'Slow', speed: 2, power: 5 }))];
    const { state, events } = playOut(duo(), room([mob('wall', { hp: 1e6, damage: 0 })]), 'pace', {}, { ...fightRules, maxSeconds: 20 });
    const acts = (i: number) => events.flat().filter((e) => e.kind === 'hit' && e.hero === i).length;
    expect(acts(0)).toBeGreaterThan(acts(1) * 1.5);
    const v = view(state);
    expect(v.tick).toBe(state.tick);
    expect(v.seconds).toBeCloseTo((state.tick * fightRules.tickMs) / 1000, 5);
    expect(v.heroes[0].actionTime).toBeLessThan(v.heroes[1].actionTime);
    expect(v.heroes[0].gauge).toBeGreaterThanOrEqual(0);
    expect(v.heroes[0].gauge).toBeLessThanOrEqual(1);
  });
});

describe('the clock’s rules', () => {
  const wall = (overrides: Partial<MobDef> = {}) => room([mob('wall', { hp: 1e6, damage: 0, speed: 2, ...overrides })]);
  const tags = (family: 'volley' | 'watch', count: number) => [{ family, count, source: 'class' as const }];

  it('interrupts with a smoke bomb: every enemy’s gauge restarts from 0', () => {
    const smoke = itemById.smokeBomb as ConsumableDef;
    const h = () => hero(member('a', { maxHp: 1e6, power: 0, speed: 2, consumable: smoke }));
    const fastWall = () => room([mob('wall', { hp: 1e6, damage: 0, speed: 20 })]);
    const smoked = createFight([h()], fastWall(), 'smoke');
    step(smoked, []);
    step(smoked, [{ kind: 'consumable', heroId: 'a' }]);
    // The gauge was reset at the tick's start, so only that tick's fill remains.
    expect(view(smoked).enemies[0].gauge).toBeLessThan(0.05);
    const plain = createFight([h()], fastWall(), 'smoke');
    step(plain, []);
    step(plain, []);
    expect(view(plain).enemies[0].gauge).toBeGreaterThan(0.06);
  });

  it('interrupts with a skipTurn special: the target’s gauge restarts from 0', () => {
    const h = () => hero(member('a', { maxHp: 1e6, power: 0, speed: 2, special: 'stagger' }));
    const walls = () => room([mob('big', { hp: 2e6, damage: 0, speed: 20 }), mob('small', { hp: 1e6, damage: 0, speed: 2 })]);
    // Find a seed where the 30% roll lands: the strongest enemy's gauge is back to a single tick's fill.
    let interrupted: ReturnType<typeof createFight> | null = null;
    for (let i = 0; i < 500 && !interrupted; i++) {
      const s = createFight([h()], walls(), `int${i}`);
      step(s, []);
      step(s, [{ kind: 'special', heroId: 'a' }]);
      if (view(s).enemies[0].gauge < 0.05) interrupted = s;
    }
    expect(interrupted).not.toBeNull();
    expect(view(interrupted!).enemies[1].gauge).toBeGreaterThan(0.02); // only the weak one kept its fill
    const plain = createFight([h()], walls(), 'int0');
    step(plain, []);
    step(plain, [{ kind: 'special', heroId: 'a' }]);
    expect(view(plain).enemies[0].gauge).toBeGreaterThan(0.06); // the roll failed on this seed or the special wasn't spent: fill kept
  });

  it('the Stagger keyword knocks back: the target’s gauge loses half its fill', () => {
    const rules = { ...fightRules, damageVariance: 0, maxSeconds: 10 };
    // A soldier-paced wall (4 s actions): after 30 ticks its gauge holds 0.75.
    const soldierWall = () => wall({ tags: ['humanoid'], speed: 5 });
    const h = (keywords: PartyMember['gearKeywords']) => hero(member('a', { maxHp: 1e6, power: 10, speed: 20, gearKeywords: keywords }));
    // The hero acts at tick 28; a staggered enemy keeps 28 ticks of fill minus half.
    let knocked: ReturnType<typeof createFight> | null = null;
    for (let i = 0; i < 500 && !knocked; i++) {
      const s = createFight([h([{ keyword: 'stagger', magic: false }])], soldierWall(), `kb${i}`, undefined, rules);
      for (let t = 0; t < 30 && !s.done; t++) step(s, []);
      if (view(s).enemies[0].gauge < 0.35) knocked = s;
    }
    expect(knocked).not.toBeNull();
    const plain = createFight([h([])], soldierWall(), 'kb0', undefined, rules);
    for (let t = 0; t < 30 && !plain.done; t++) step(plain, []);
    expect(view(plain).enemies[0].gauge).toBeGreaterThan(0.6);
  });

  it('Reach starts the hero’s gauge full; strong Reach carries +30% into the next fill', () => {
    const h = (strong: boolean) =>
      hero(member('a', { maxHp: 1e6, power: 10, speed: 2, gearKeywords: [{ keyword: 'reach', magic: false, ...(strong ? { strong: true as const } : {}) }] }));
    const plain = createFight([h(false)], wall(), 'reach');
    expect(view(plain).heroes[0].gauge).toBe(1);
    const first = step(plain, []);
    expect(first.events.some((e) => e.kind === 'hit' && e.hero === 0)).toBe(true); // acts on tick 1
    expect(view(plain).heroes[0].gauge).toBeLessThan(0.05); // only the tick's fill remains
    const strong = createFight([h(true)], wall(), 'reachStrong');
    expect(view(strong).heroes[0].gauge).toBe(1.3);
    step(strong, []);
    expect(view(strong).heroes[0].gauge).toBeGreaterThan(0.3); // the +30% overflow carried
  });

  it('Volley 1 and Watch 3 start a hero’s gauge full; Watch 1 and Far sight partway', () => {
    const one = (overrides: Partial<PartyMember>) => [hero(member('a', { maxHp: 1e6, power: 10, speed: 2, ...overrides }))];
    const volley = createFight(one({ ranged: true, familyTags: tags('volley', 2) }), wall(), 'volley');
    expect(view(volley).heroes[0].gauge).toBe(1);
    const watch3 = createFight(one({ familyTags: tags('watch', 6) }), wall(), 'watch3');
    expect(view(watch3).heroes[0].gauge).toBe(1);
    const watch1 = createFight(one({ familyTags: tags('watch', 2) }), wall(), 'watch1');
    expect(view(watch1).heroes[0].gauge).toBeCloseTo(0.4, 5);
    const farSight = createFight(one({ affixes: { farSight: 3 } }), wall(), 'farsight');
    expect(view(farSight).heroes[0].gauge).toBeCloseTo(0.3, 5);
  });

  it('a missed Darkness ambushes: enemies start full and act on tick 1, heroes at 0', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2 }))];
    const dark = room([mob('w', { hp: 1e6, damage: 5, speed: 20 })], { threats: [{ id: 'darkness', level: 1 }] });
    const ambushed = createFight(h(), dark, 'ambush');
    expect(view(ambushed).enemies[0].gauge).toBe(1);
    expect(view(ambushed).heroes[0].gauge).toBe(0);
    expect(step(ambushed, []).events.some((e) => e.kind === 'attack')).toBe(true);
    const calm = createFight(h(), room([mob('w', { hp: 1e6, damage: 5, speed: 20 })]), 'calm');
    expect(view(calm).enemies[0].gauge).toBe(0);
    expect(step(calm, []).events.some((e) => e.kind === 'attack')).toBe(false);
  });

  it('counts a taunt down in seconds: 2 rounds are 8 s', () => {
    const rules = { ...fightRules, damageVariance: 0, maxSeconds: 12 };
    // Two fast enemies against a taunter and a wounded ally (the taunt's trigger).
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 2, special: 'taunt' })),
      hero(member('b', { maxHp: 1000, hp: 300, power: 0, speed: 2 })),
    ];
    const foes = () => room([mob('e0', { hp: 1e6, damage: 5, speed: 20 }), mob('e1', { hp: 1e6, damage: 5, speed: 20 })]);
    const s = createFight(h(), foes(), 'taunt', undefined, rules);
    const hurts: { tick: number; hero: number }[] = [];
    step(s, [{ kind: 'special', heroId: 'a' }]);
    while (!s.done) {
      const { events } = step(s, []);
      for (const e of events) if (e.kind === 'hurt') hurts.push({ tick: s.tick, hero: e.hero });
    }
    // While the taunt holds (8 s = tick 80), every hit lands on the taunter; after it, the roll is free again.
    const during = hurts.filter((h2) => h2.tick <= 80);
    const after = hurts.filter((h2) => h2.tick > 80);
    expect(during.length).toBeGreaterThan(0);
    expect(during.every((h2) => h2.hero === 0)).toBe(true);
    expect(after.some((h2) => h2.hero === 1)).toBe(true);
  });
});

describe('intent and wind-ups', () => {
  // Scales pinned so the tuning in content/fight.ts can't shift these scenarios.
  const slowRules = { ...fightRules, damageVariance: 0, maxSeconds: 30, enemyHpScale: 1, enemyDamageScale: 1, bossHpScale: 1, bossDamageScale: 1 };
  const soldier = () => room([mob('soldier', { hp: 1e6, damage: 5, speed: 5, tags: ['humanoid'] })]);
  const brute = () => room([mob('brute', { hp: 1e6, damage: 9, speed: 3, tags: ['brute'] })]);
  /** Plays `ticks` ticks, optionally with actions at tick 1; returns every event with its tick. */
  const runTicks = (state: ReturnType<typeof createFight>, ticks: number, actions: PlayerAction[] = []) => {
    const out: { tick: number; e: FightEvent }[] = [];
    for (let t = 0; t < ticks && !state.done; t++) {
      const { events } = step(state, t === 0 ? actions : []);
      for (const e of events) out.push({ tick: state.tick, e });
    }
    return out;
  };

  it('commits an intent at fight start, from the enemy’s intent stream, and keeps it until it acts', () => {
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 2, threat: 0 })),
      hero(member('b', { maxHp: 1e6, power: 0, speed: 2, threat: 10 })),
    ];
    const s = createFight(h(), soldier(), 'intent', undefined, slowRules);
    // b carries all the threat, so the enemy commits to b; the same seed commits the same way.
    expect(view(s).enemies[0].intent).toEqual({ hero: 1 });
    expect(view(createFight(h(), soldier(), 'intent', undefined, slowRules)).enemies[0].intent).toEqual({ hero: 1 });
    runTicks(s, 10);
    expect(view(s).enemies[0].intent).toEqual({ hero: 1 });
    // The strike lands on the committed target.
    const out = runTicks(s, 60);
    const atk = out.find((o) => o.e.kind === 'attack');
    expect(atk).toBeDefined();
    expect(atk!.e).toMatchObject({ kind: 'attack', hero: 1 });
  });

  it('re-rolls the intent at the strike when the committed target fell', () => {
    // a carries all the threat, so the soldier commits to a; once a falls, the blows move to b.
    const h = () => [
      hero(member('a', { maxHp: 1, power: 0, speed: 2, threat: 10 })), // a falls on the first blow
      hero(member('b', { maxHp: 1e6, power: 0, speed: 2, threat: 0 })),
    ];
    const s = createFight(h(), soldier(), 'downed', undefined, slowRules);
    expect(view(s).enemies[0].intent).toEqual({ hero: 0 });
    const out = runTicks(s, 130);
    const atk = out.filter((o) => o.e.kind === 'attack');
    expect(atk.length).toBeGreaterThanOrEqual(3);
    expect(atk[0].e).toMatchObject({ kind: 'attack', hero: 0 });
    expect(atk.slice(1).every((o) => o.e.kind === 'attack' && o.e.hero === 1)).toBe(true); // re-rolled onto b
  });

  it('a taunt started after the roll redirects the strike to the taunter', () => {
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 2, special: 'taunt', threat: 0 })),
      hero(member('b', { maxHp: 100, hp: 30, power: 0, speed: 2, threat: 10 })),
    ];
    const s = createFight(h(), soldier(), 'tauntIntent', undefined, slowRules);
    expect(view(s).enemies[0].intent).toEqual({ hero: 1 });
    const out = runTicks(s, 60, [{ kind: 'special', heroId: 'a' } as PlayerAction]);
    const atk = out.filter((o) => o.e.kind === 'attack');
    expect(atk.length).toBeGreaterThan(0);
    expect(atk.every((o) => o.e.kind === 'attack' && o.e.hero === 0)).toBe(true);
  });

  it('a sweep boss commits to \'all\'', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2 })), hero(member('b', { maxHp: 1e6, power: 0, speed: 2 }))];
    const sweepBoss = () => room([{ id: 'boss', name: 'boss', hp: 1e6, damage: 3, damageType: 'power', speed: 5, tags: ['brute'], effect: 'sweep' } as const], { isBoss: true });
    const s = createFight(h(), sweepBoss(), 'sweep', undefined, slowRules);
    expect(view(s).enemies[0].intent).toBe('all');
    const out = runTicks(s, 60);
    const atk = out.filter((o) => o.e.kind === 'attack');
    expect(atk.length).toBeGreaterThanOrEqual(2);
    expect(new Set(atk.map((o) => (o.e as { hero: number }).hero))).toEqual(new Set([0, 1]));
  });

  it('a wind-up keeps the committed target: the blow lands on the hero shown while the gauge filled', () => {
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 2, threat: 1 })),
      hero(member('b', { maxHp: 1e6, power: 0, speed: 2, threat: 1 })),
    ];
    for (const seed of ['w1', 'w2', 'w3', 'w4', 'w5', 'w6']) {
      const s = createFight(h(), brute(), seed, undefined, slowRules);
      let shown = view(s).enemies[0].intent;
      for (let t = 0; t < 200 && !s.done; t++) {
        const { events } = step(s, []);
        if (events.some((e) => e.kind === 'windUp')) expect(view(s).enemies[0].intent).toEqual(shown);
        const blow = events.find((e) => e.kind === 'attack');
        if (blow) {
          expect(shown).toEqual({ hero: blow.kind === 'attack' ? blow.hero : -1 });
          break;
        }
        shown = view(s).enemies[0].intent;
      }
    }
  });

  it('rolls intents from their own stream: an interrupt leaves the combat rolls of that tick as they were', () => {
    // b acts at tick 40 (4 s); a's Entangle on the second enemy lands at the start of that same tick.
    const party = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 6, special: 'entangle' })),
      hero(member('b', { maxHp: 1e6, power: 10, speed: 6 })),
    ];
    const foes = () => room([mob('x', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }), mob('y', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]);
    const rules = { ...fightRules, maxSeconds: 10 };
    const hitsAt = (s: ReturnType<typeof createFight>, order: PlayerAction[]) => {
      for (let t = 1; t < 40; t++) step(s, []);
      return step(s, order).events.filter((e) => e.kind === 'hit' && e.hero === 1);
    };
    let checked = 0;
    for (let i = 0; i < 40 && checked < 3; i++) {
      const order: PlayerAction[] = [{ kind: 'special', heroId: 'a', target: { side: 'enemy', index: 1 } }];
      const played = createFight(party(), foes(), `ent${i}`, undefined, rules);
      const hits = hitsAt(played, order);
      if (view(played).enemies[1].gauge > 0.05) continue; // the 75% roll missed
      checked++;
      expect(hits.length).toBeGreaterThan(0);
      expect(hits).toEqual(hitsAt(createFight(party(), foes(), `ent${i}`, undefined, rules), []));
    }
    expect(checked).toBe(3);
  });

  it('previews the committed hit: its move, its damage type, and the damage that lands without the dice', () => {
    const sure = { ...slowRules, enemyCritChance: 0, fortune: 0 };
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 2, threat: 0, armour: 20 })),
      hero(member('b', { maxHp: 1e6, power: 0, speed: 2, threat: 10, armour: 20 })),
    ];
    const s = createFight(h(), soldier(), 'preview', undefined, sure);
    const preview = view(s).enemies[0].preview!;
    expect(preview).toMatchObject({ move: 'hit', damageType: 'power', hits: [{ hero: 1 }] });
    // Armour blunts it: 5 × 100 / (100 + 4 × 20).
    expect(preview.hits[0].damage).toBeCloseTo((5 * 100) / (100 + expeditionRules.defenseFactor * 20));
    const out = runTicks(s, 60);
    const hurt = out.find((o) => o.e.kind === 'hurt');
    expect(hurt!.e).toMatchObject({ kind: 'hurt', hero: 1 });
    expect((hurt!.e as { amount: number }).amount).toBeCloseTo(preview.hits[0].damage);
  });

  it('a magic hit meets Resistance, not Armour', () => {
    const caster = () => room([mob('witch', { hp: 1e6, damage: 10, damageType: 'magic', speed: 5, tags: ['humanoid'] })]);
    const hitOn = (stats: { armour?: number; resistance?: number }) =>
      view(createFight([hero(member('a', { maxHp: 1e6, power: 0, speed: 2, ...stats }))], caster(), 'magic', undefined, slowRules)).enemies[0].preview!;
    expect(hitOn({}).damageType).toBe('magic');
    expect(hitOn({ armour: 50 }).hits[0].damage).toBeCloseTo(hitOn({}).hits[0].damage);
    expect(hitOn({ resistance: 50 }).hits[0].damage).toBeLessThan(hitOn({}).hits[0].damage);
  });

  it('names the move: a brute’s blow is heavy, a sweep reaches every hero', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2 })), hero(member('b', { maxHp: 1e6, power: 0, speed: 2 }))];
    expect(view(createFight(h(), brute(), 'heavy', undefined, slowRules)).enemies[0].preview!.move).toBe('heavy');
    const sweepBoss = room([{ id: 'boss', name: 'boss', hp: 1e6, damage: 3, damageType: 'power', speed: 5, tags: ['brute'], effect: 'sweep' } as const], { isBoss: true });
    const sweep = view(createFight(h(), sweepBoss, 'area', undefined, slowRules)).enemies[0].preview!;
    expect(sweep.move).toBe('area');
    expect(sweep.hits.map((hit) => hit.hero)).toEqual([0, 1]);
  });

  it('a brute telegraphs a wind-up of 1.5 s, then strikes', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2 }))];
    const s = createFight(h(), brute(), 'windup', undefined, slowRules);
    const out = runTicks(s, 120);
    const wind = out.find((o) => o.e.kind === 'windUp');
    const atk = out.find((o) => o.e.kind === 'attack');
    expect(wind).toBeDefined();
    expect(wind!.e).toMatchObject({ kind: 'windUp', name: 'Crushing blow' });
    expect(atk).toBeDefined();
    // The blow lands about 1.5 s (15 ticks) after the telegraph.
    expect(atk!.tick - wind!.tick).toBeGreaterThan(10);
    expect(atk!.tick - wind!.tick).toBeLessThanOrEqual(16);
  });

  it('an interrupt during the wind-up cancels the blow', () => {
    const smoke = itemById.smokeBomb as ConsumableDef;
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2, consumable: smoke }))];
    const s = createFight(h(), brute(), 'cancel', undefined, slowRules);
    let windTick = -1;
    const out: { tick: number; e: FightEvent }[] = [];
    let smoked = false;
    for (let t = 0; t < 300 && !s.done; t++) {
      const actions = windTick > 0 && !smoked ? [{ kind: 'consumable', heroId: 'a' } as PlayerAction] : [];
      if (actions.length > 0) smoked = true;
      const { events } = step(s, actions);
      for (const e of events) out.push({ tick: s.tick, e });
      if (windTick < 0 && events.some((e) => e.kind === 'windUp')) windTick = s.tick;
    }
    const attacks = out.filter((o) => o.e.kind === 'attack').map((o) => o.tick);
    expect(windTick).toBeGreaterThan(0);
    // The telegraphed blow never landed on schedule; the brute had to charge again.
    expect(attacks.every((t) => Math.abs(t - (windTick + 15)) > 2)).toBe(true);
    expect(attacks.length).toBeGreaterThan(0);
    expect(attacks[0]).toBeGreaterThan(windTick + 40);
  });

  it('a knockback during the wind-up delays the blow', () => {
    const h = (keywords: PartyMember['gearKeywords']) => [hero(member('a', { maxHp: 1e6, power: 10, speed: 26, gearKeywords: keywords }))];
    const span = (state: ReturnType<typeof createFight>) => {
      const out = runTicks(state, 120);
      const wind = out.find((o) => o.e.kind === 'windUp');
      const atk = out.find((o) => o.e.kind === 'attack');
      return wind && atk ? atk.tick - wind.tick : -1;
    };
    // Control: no keyword, the blow lands on the 1.5 s schedule.
    expect(span(createFight(h([]), brute(), 'kb-plain', undefined, slowRules))).toBeLessThanOrEqual(16);
    // Find a seed where the stagger lands on the hero's action while the brute winds up.
    let delayed = -1;
    for (let i = 0; i < 500 && delayed < 0; i++) {
      const spanI = span(createFight(h([{ keyword: 'stagger', magic: false }]), brute(), `kb${i}`, undefined, slowRules));
      if (spanI >= 18) delayed = spanI;
    }
    expect(delayed).toBeGreaterThanOrEqual(18); // 15 ticks of wind-up + the 0.5 s delay
  });
});

describe('speed effects and traits on the clock', () => {
  const fxRules = { ...fightRules, damageVariance: 0, maxSeconds: 30 };
  const wallFoe = () => room([mob('wall', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]);

  it('Quicksilver hastes its drinker for the rest of the fight', () => {
    const quick = itemById.quicksilver as ConsumableDef;
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 6, consumable: quick }))];
    const s = createFight(h(), wallFoe(), 'quick', undefined, fxRules);
    step(s, [{ kind: 'consumable', heroId: 'a' } as PlayerAction]);
    expect(view(s).heroes[0].hasted).toBe(true);
    step(s, []);
    const hastedFill = view(s).heroes[0].gauge; // one tick of hasted fill
    const plain = createFight(h(), wallFoe(), 'quick', undefined, fxRules);
    step(plain, []);
    step(plain, []);
    expect(view(plain).heroes[0].hasted).toBe(false);
    expect(hastedFill).toBeGreaterThan(view(plain).heroes[0].gauge / 2 + 0.005); // ~25% faster than normal
  });

  it('never lets haste push a hero past the 2.75 s floor, or an enemy past 2.0 s', () => {
    const quick = itemById.quicksilver as ConsumableDef;
    // Speed 40 (about 2.5 s raw), Quicksilver ×1.25 and a ×1.6 back-row haste: unclamped, an action every 1.3 s.
    const fast = hero(member('a', { maxHp: 1e6, power: 1, speed: 40, consumable: quick, abilities: [{ kind: 'backRowHaste', multiplier: 1.6 }] }), { row: 'back' });
    const s = createFight([fast], wallFoe(), 'cap', undefined, fxRules);
    const ticks: number[] = [];
    for (let t = 1; !s.done && t <= 290; t++) {
      const { events } = step(s, t === 1 ? [{ kind: 'consumable', heroId: 'a' } as PlayerAction] : []);
      if (events.some((e) => e.kind === 'hit' && e.hero === 0)) ticks.push(s.tick);
    }
    const gaps = ticks.slice(1).map((t, i) => t - ticks[i]);
    expect(gaps.length).toBeGreaterThan(5);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(27);
    // An enemy of Speed 40 strikes no more often than every 2.0 s.
    const quickFoe = room([mob('blur', { hp: 1e6, damage: 1, speed: 40, tags: ['humanoid'] })]);
    const e = createFight([hero(member('b', { maxHp: 1e6, power: 0 }))], quickFoe, 'capE', undefined, fxRules);
    const strikes: number[] = [];
    for (let t = 1; !e.done && t <= 290; t++) if (step(e, []).events.some((ev) => ev.kind === 'attack')) strikes.push(e.tick);
    const enemyGaps = strikes.slice(1).map((t, i) => t - strikes[i]);
    expect(enemyGaps.length).toBeGreaterThan(5);
    expect(Math.min(...enemyGaps)).toBeGreaterThanOrEqual(20);
  });

  it('a water dungeon is underwater: the party fills slower all fight', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 6 }))];
    const wet = room([mob('wall', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })], {
      threats: [{ id: 'element', level: 1, element: 'water' }],
    });
    const s = createFight(h(), wet, 'uw', undefined, fxRules);
    expect(view(s).heroes[0].slowed).toBe(true);
    step(s, []);
    step(s, []);
    expect(view(s).heroes[0].gauge).toBeCloseTo(2 * 0.025 * 0.8, 5); // slowed ×0.8
    const dry = createFight(h(), wallFoe(), 'uw', undefined, fxRules);
    expect(view(dry).heroes[0].slowed).toBe(false);
  });

  it('a water hit can chill its target', () => {
    const h = (element: 'water' | 'fire') => [hero(member('a', { maxHp: 1e6, power: 10, speed: 20, weaponElement: element }))];
    let chilled: ReturnType<typeof createFight> | null = null;
    for (let i = 0; i < 200 && !chilled; i++) {
      const s = createFight(h('water'), wallFoe(), `chill${i}`, undefined, fxRules);
      for (let t = 0; t < 30 && !s.done; t++) step(s, []);
      if (view(s).enemies[0].slowed) chilled = s;
    }
    expect(chilled).not.toBeNull();
    const fire = createFight(h('fire'), wallFoe(), 'chill0', undefined, fxRules);
    for (let t = 0; t < 30 && !fire.done; t++) step(fire, []);
    expect(view(fire).enemies[0].slowed).toBe(false);
  });

  it('a rally rouses the party: every ally’s gauge leaps a quarter', () => {
    const h = () => [
      hero(member('a', { maxHp: 1e6, power: 0, speed: 6, special: 'rally' })),
      hero(member('b', { maxHp: 1e6, power: 0, speed: 6 })),
    ];
    const bossRoom = () => room([mob('boss', { hp: 1e6, damage: 0, speed: 3, tags: ['brute'] })], { isBoss: true });
    const s = createFight(h(), bossRoom(), 'rouse', undefined, fxRules);
    step(s, []);
    step(s, []);
    const before = view(s).heroes.map((x) => x.gauge);
    step(s, [{ kind: 'special', heroId: 'a' } as PlayerAction]);
    const after = view(s).heroes.map((x) => x.gauge);
    for (let i = 0; i < 2; i++) expect(after[i]).toBeCloseTo(before[i] + fightRules.clock.rousePct + 0.025, 4);
  });

  it('Adrenaline fills the hero’s gauge at once, and they act this tick', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 10, speed: 2, special: 'adrenaline' }))];
    const s = createFight(h(), wallFoe(), 'act', undefined, fxRules);
    step(s, []);
    step(s, []);
    expect(view(s).heroes[0].gauge).toBeLessThan(0.1);
    const { events } = step(s, [{ kind: 'special', heroId: 'a' } as PlayerAction]);
    expect(events.filter((e) => e.kind === 'hit' && e.hero === 0)).toHaveLength(1);
    // Exactly one extra action: the next tick starts a fresh fill.
    expect(step(s, []).events.filter((e) => e.kind === 'hit' && e.hero === 0)).toHaveLength(0);
    expect(view(s).heroes[0].gauge).toBeLessThan(0.1);
  });

  it('Tremor knocks every enemy’s gauge back 30%', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2, special: 'tremor' }))];
    const foes = () => room([mob('e0', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }), mob('e1', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]);
    // Find a seed where the 60% roll lands: after two ticks of fill (0.05), the knockback clamps to 0.
    let knocked: ReturnType<typeof createFight> | null = null;
    for (let i = 0; i < 200 && !knocked; i++) {
      const s = createFight(h(), foes(), `trem${i}`, undefined, fxRules);
      step(s, []);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' } as PlayerAction]);
      if (events.some((e) => e.kind === 'special' && e.specialId === 'tremor') && view(s).enemies.every((e) => e.gauge < 0.03)) knocked = s;
    }
    expect(knocked).not.toBeNull();
  });

  it('Deep freeze pauses the enemies’ gauges', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2, special: 'deepFreeze' }))];
    const foes = () => room([mob('e0', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }), mob('e1', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }), mob('e2', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]);
    let frozen: ReturnType<typeof createFight> | null = null;
    for (let i = 0; i < 200 && !frozen; i++) {
      const s = createFight(h(), foes(), `frz${i}`, undefined, fxRules);
      step(s, []);
      const { events } = step(s, [{ kind: 'special', heroId: 'a' } as PlayerAction]);
      if (events.some((e) => e.kind === 'special' && e.specialId === 'deepFreeze') && view(s).enemies.every((e) => e.frozen)) frozen = s;
    }
    expect(frozen).not.toBeNull();
    // While frozen (2 s = 20 ticks), the gauges do not move.
    const at = view(frozen!).enemies.map((e) => e.gauge);
    for (let t = 0; t < 10; t++) step(frozen!, []);
    expect(view(frozen!).enemies.map((e) => e.gauge)).toEqual(at);
  });

  it('Fleet-footed hastes a back-row hero; moving to front loses it', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 6, abilities: [{ kind: 'backRowHaste', multiplier: 1.15 }] }), { row: 'back' })];
    const s = createFight(h(), wallFoe(), 'fleet', undefined, fxRules);
    step(s, []);
    step(s, []);
    expect(view(s).heroes[0].gauge).toBeCloseTo(2 * 0.025 * 1.15, 5); // back-row haste
    const front = createFight(h(), wallFoe(), 'fleet', undefined, fxRules);
    front.world.heroes[0].row = 'front';
    step(front, []);
    step(front, []);
    expect(view(front).heroes[0].gauge).toBeCloseTo(2 * 0.025, 5);
  });

  it('Patient’s first hit of the fight is 25% stronger', () => {
    const h = (abilities: PartyMember['abilities']) => [hero(member('a', { maxHp: 1e6, power: 10, speed: 20, damageStat: 'power', abilities }))];
    const foe = () => room([mob('wall', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]);
    const patient = playOut(h([{ kind: 'patient', speedAdd: -1, damageMultiplier: 1.25 }]), foe(), 'pat', {}, fxRules);
    const plain = playOut(h([]), foe(), 'pat', {}, fxRules);
    const hitOf = (r: typeof patient) => r.events.flat().find((e) => e.kind === 'hit' && e.hero === 0);
    expect(hitOf(patient)).toBeDefined();
    expect((hitOf(patient) as { amount: number }).amount).toBeCloseTo((hitOf(plain) as { amount: number }).amount * 1.25, 3);
    // Only the fight's first hit: the second is a normal one.
    const secondOf = (r: typeof patient) => r.events.flat().filter((e) => e.kind === 'hit' && e.hero === 0)[1] as { amount: number };
    expect(secondOf(patient).amount).toBeCloseTo(secondOf(plain).amount, 3);
  });
});

describe('bosses on the clock', () => {
  const bossRules = {
    ...fightRules,
    damageVariance: 0,
    enemyHpScale: 1,
    bossHpScale: 1,
    enemyDamageScale: 1,
    bossDamageScale: 1,
    maxSeconds: 20,
  };
  const enrageBoss = () =>
    room([{ id: 'boss', name: 'boss', hp: 2000, damage: 0, damageType: 'power', speed: 5, tags: ['humanoid'], effect: 'enrage' } as const], { isBoss: true });

  it('a roaring boss (the Rat King) restarts every hero’s gauge once, when it first drops below half HP', () => {
    const king = () => room([{ id: 'ratKing', name: 'rat king', hp: 100, damage: 0, damageType: 'power', speed: 5, tags: ['vermin'] } as const], { isBoss: true });
    const party = () => [hero(member('a', { maxHp: 1e6, power: 30, speed: 6 })), hero(member('b', { maxHp: 1e6, power: 0, speed: 2 }))];
    const s = createFight(party(), king(), 'roar', undefined, bossRules);
    const roars: number[] = [];
    let before = 0;
    for (let t = 0; t < 200 && !s.done; t++) {
      before = view(s).heroes[1].gauge;
      if (step(s, []).events.some((e) => e.kind === 'roar')) {
        roars.push(s.tick);
        expect(view(s).enemies[0].hp).toBeLessThan(50);
        // b's gauge restarted: it holds at most one tick's fill, though it had more before.
        expect(view(s).heroes[1].gauge).toBeLessThan(before);
      }
    }
    expect(roars).toHaveLength(1);
    // A boss without a roar never roars.
    const plain = createFight(party(), room([{ id: 'other', name: 'other', hp: 100, damage: 0, damageType: 'power', speed: 5, tags: ['vermin'] } as const], { isBoss: true }), 'roar', undefined, bossRules);
    let anyRoar = false;
    for (let t = 0; t < 200 && !plain.done; t++) anyRoar ||= step(plain, []).events.some((e) => e.kind === 'roar');
    expect(anyRoar).toBe(false);
  });

  it('an enraged boss (below half HP) hastes ×1.25 and acts sooner', () => {
    // The hero (speed 6) lands 1100 at tick 40, putting the 2000 HP boss below half.
    const h = () => [hero(member('a', { maxHp: 1e6, power: 1100, speed: 6 }))];
    const s = createFight(h(), enrageBoss(), 'enrage', undefined, bossRules);
    expect(view(s).enemies[0].hasted).toBe(false);
    const atkTicks: number[] = [];
    // The hero's first hit (tick 28) puts the boss below half; from the next tick it hastes.
    while (!s.done && !view(s).enemies[0].hasted) {
      const { events } = step(s, []);
      for (const e of events) if (e.kind === 'attack') atkTicks.push(s.tick);
    }
    expect(view(s).enemies[0].hasted).toBe(true);
    while (!s.done && atkTicks.length < 3) {
      const { events } = step(s, []);
      for (const e of events) if (e.kind === 'attack') atkTicks.push(s.tick);
    }
    const gaps = atkTicks.slice(1).map((t, i) => t - atkTicks[i]);
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((g) => g <= 36)).toBe(true); // 4.0 s actions hasted to ~3.2 s (32 ticks)
  });

  it('a boss’s allies catch its speed aura; the boss itself does not', () => {
    const h = () => [hero(member('a', { maxHp: 1e6, power: 0, speed: 2 }))];
    const bossRoom = () =>
      room(
        [
          { id: 'boss', name: 'boss', hp: 1e6, damage: 0, damageType: 'power', speed: 5, tags: ['humanoid'], effect: 'enrage' } as const,
          mob('add0', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }),
          mob('add1', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] }),
        ],
        { isBoss: true },
      );
    const s = createFight(h(), bossRoom(), 'aura', undefined, bossRules);
    const v = view(s);
    expect(v.enemies[0].hasted).toBe(false);
    expect(v.enemies[1].hasted).toBe(true);
    expect(v.enemies[2].hasted).toBe(true);
    // The aura shortens the adds' action time.
    expect(v.enemies[1].actionTime).toBeLessThan(v.enemies[0].actionTime);
    const plain = createFight(h(), room([mob('add0', { hp: 1e6, damage: 0, speed: 5, tags: ['humanoid'] })]), 'aura', undefined, bossRules);
    expect(view(plain).enemies[0].hasted).toBe(false);
  });
});

describe('the end of a room fight', () => {
  it('is won when every enemy falls, lost when every hero does, a timeout when the clock runs out', () => {
    expect(outcome(playOut(party(), room([mob('weak', { hp: 5, damage: 0 })]), 'win').state)!.result).toBe('won');
    expect(outcome(playOut([hero(member('a', { maxHp: 10, power: 0 }))], room([mob('brute', { damage: 50 })]), 'lose').state)!.result).toBe('lost');
    const long = playOut([hero(member('a', { maxHp: 1e6, power: 1 }))], room([mob('wall', { hp: 1e6, damage: 1 })]), 'long');
    expect(outcome(long.state)).toMatchObject({ result: 'timeout', rounds: expeditionRules.maxRounds === fightRules.maxRounds ? expeditionRules.maxRounds : fightRules.maxRounds });
  });

  it('carries a spent per-run special to the next room, and resets a cooldown special', () => {
    const wounded = () => [hero(member('a', { maxHp: 100, hp: 20, power: 50, special: 'feast' }))];
    // Played by hand once, a per-run special is spent for the rest of the run.
    const first = createFight(wounded(), room([mob('m', { hp: 300 })]), 'carry');
    step(first, [{ kind: 'special', heroId: 'a' }]);
    while (!first.done) step(first);
    const carry = outcome(first)!.carry;
    expect(carry.specialsSpent).toEqual(['a']);
    const next = createFight(wounded(), room([mob('m', { hp: 30 })]), 'carry2', carry);
    expect(view(next).heroes[0].specialReady).toBe(false);
    // A cooldown special resets at the next fight.
    const cooled = () => [hero(member('a', { power: 50, special: 'cleave' }))];
    const c1 = createFight(cooled(), room([mob('m', { hp: 300 })]), 'carry3');
    step(c1, [{ kind: 'special', heroId: 'a' }]);
    expect(view(c1).heroes[0].specialReady).toBe(false);
    while (!c1.done) step(c1);
    const c2 = createFight(cooled(), room([mob('m', { hp: 30 })]), 'carry4', outcome(c1)!.carry);
    expect(view(c2).heroes[0].specialReady).toBe(true);
  });
});

describe('status icons for timed special effects', () => {
  it('shows a hero buff and an enemy debuff with their seconds left', () => {
    const room: RoomFight = { name: 't', enemies: [{ id: 'boss', name: 'boss', hp: 500, damage: 5, damageType: 'power', speed: 7, tags: [] }], isBoss: true, threats: [], tier: 1 };
    const state = createFight(
      [hero(member('a', { special: 'bulwark', maxHp: 100, hp: 100 })), hero(member('b', { special: 'hex', power: 5 }))],
      room,
      'fx',
    );
    step(state, [
      { kind: 'special', heroId: 'a' },
      { kind: 'special', heroId: 'b' },
    ]);
    const v = view(state);
    expect(v.heroes[0].statusFx).toContainEqual({ key: 'bulwark', seconds: 12 });
    expect(v.enemies[0].statusFx).toContainEqual({ key: 'hex', seconds: 12 });
    // Four seconds later the badges count down.
    for (let i = 0; i < 40; i++) step(state);
    expect(view(state).heroes[0].statusFx).toContainEqual({ key: 'bulwark', seconds: 8 });
  });
});
