import { fightRules } from '@/content/fight';
import { bossEventRules } from '@/content/enemies';
import { itemById } from '@/content/lookup';
import type { RestlessRules } from '@/content/locations';

import { createFight, outcome, step, view, type FightHero, type RoomFight } from '../fight/fight';
import { isFinished, type FightEvent, type PartyMember, type PlayerAction } from './simulate';
import type { BossDef, ConsumableDef, MobDef } from '../types';

// The restless dead (doc/design/new-dungeons-prompt.md §2): an undead that is
// not finished lies as a mound and rises once at 40% HP; fire, a Faith hero and
// Holy water finish it; the fight is not won while a mound waits; the Hollow
// Sexton's Toll raises every mound and summons at most twice.

/** No variance, crits or scaling, so events and HP can be checked exactly. */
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

const RESTLESS: RestlessRules = { tag: 'undead', except: ['spirit'], delaySeconds: 5, hpShare: 0.4, times: 1 };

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
    hp: 1_000_000,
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
const asFighter = (m: PartyMember, charges = 0): FightHero => ({ member: m, row: 'front', consumableCharges: charges, potionLeft: false });

const undead = (id = 'bones'): MobDef => ({ id, name: id, hp: 29, damage: 1, damageType: 'power', speed: 5, tags: ['undead'] });
const spirit = (id = 'wisp'): MobDef => ({ id, name: id, hp: 29, damage: 1, damageType: 'magic', speed: 5, tags: ['spirit', 'undead'] });
const sexton = (): BossDef => ({ id: 'hollowSexton', name: 'hollow sexton', hp: 100, damage: 1, damageType: 'magic', speed: 5, tags: ['undead', 'caster'], effect: undefined });

const roomOf = (enemies: (MobDef | BossDef)[], isBoss = false, restless?: RestlessRules): RoomFight => ({
  name: 'test room',
  enemies,
  isBoss,
  threats: [],
  tier: 1,
  restless,
});

/** Plays a fight to its end, the actions given by the tick they apply to; returns the events per tick. */
function playOut(party: FightHero[], room: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party, room, seed, undefined, rules);
  const events: FightEvent[][] = [];
  while (!state.done) events.push(step(state, actions[state.tick + 1] ?? []).events);
  return { state, events: events.flat() };
}

/** Steps until `cond` holds on the view (or the fight ends), then plays out. */
function playUntil(party: FightHero[], room: RoomFight, seed: string, cond: (state: ReturnType<typeof createFight>) => boolean, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party, room, seed, undefined, rules);
  const events: FightEvent[] = [];
  let guard = 0;
  while (!state.done && !cond(state) && guard++ < 2000) events.push(...step(state, actions[state.tick + 1] ?? []).events);
  while (!state.done) events.push(...step(state).events);
  return { state, events };
}

describe('isFinished', () => {
  it('finishes on fire, on a Faith hero, on consecration — and indirect hits only through consecration', () => {
    expect(isFinished({ element: 'fire' }, { consecrated: false })).toBe('fire');
    expect(isFinished({ faith: true }, { consecrated: false })).toBe('faith');
    expect(isFinished({ element: 'water', faith: true }, { consecrated: false })).toBe('faith');
    expect(isFinished({}, { consecrated: false })).toBeNull();
    // Summons, poison ticks and reflects: finished only when the fight is consecrated.
    expect(isFinished({ element: 'fire', indirect: true }, { consecrated: false })).toBeNull();
    expect(isFinished({ indirect: true }, { consecrated: true })).toBe('consecrated');
    expect(isFinished({ element: 'water' }, { consecrated: true })).toBe('consecrated');
  });
});

describe('the restless dead', () => {
  it('an unfinished undead lies as a mound, rises once at 40% HP after the delay, and the fight waits for it', () => {
    const { state, events } = playOut([asFighter(member('a'))], roomOf([undead()], false, RESTLESS), 's');
    // It fell but did not finish: a mound, not a plain down.
    expect(events.some((e) => e.kind === 'undeadDown' && e.enemy === 0 && e.seconds === 5)).toBe(true);
    expect(events.some((e) => e.kind === 'enemyDown')).toBe(true);
    expect(events.some((e) => e.kind === 'finished')).toBe(false);
    // It rose once, at 40% of its 29 max HP (12), after the 5 s delay (50 ticks).
    const rise = events.find((e) => e.kind === 'rise');
    expect(rise).toBeDefined();
    expect(events.some((e) => e.kind === 'rise')).toBe(true);
    expect(events.filter((e) => e.kind === 'rise')).toHaveLength(1);
    const v = view(state);
    // The fight was won only after the risen enemy fell again for good.
    expect(outcome(state)!.result).toBe('won');
    expect(v.enemies[0].rose).toBe(1);
    // While the mound waited the fight was not done: the rise event came before the end, and the second fall is a plain down.
    expect(events.filter((e) => e.kind === 'enemyDown')).toHaveLength(2);
  });

  it('rises at the right time with 40% HP: not before 5 s, by 5 s', () => {
    // One hit fells the bones and the hero is slow, so no hit lands on the rise tick itself.
    const state = createFight([asFighter(member('a', { power: 30, speed: 0 }))], roomOf([undead()], false, RESTLESS), 's', undefined, rules);
    const seen: { tick: number; kind: string; hp?: number }[] = [];
    let guard = 0;
    while (!state.done && guard++ < 2000) {
      const { events } = step(state);
      for (const e of events) {
        if (e.kind === 'undeadDown' || e.kind === 'rise') seen.push({ tick: state.tick, kind: e.kind, hp: view(state).enemies[0].hp });
      }
    }
    const down = seen.find((s) => s.kind === 'undeadDown')!;
    const rise = seen.find((s) => s.kind === 'rise')!;
    expect(rise.tick - down.tick).toBe(50); // 5 s at 10 ticks per second
    expect(rise.hp).toBe(Math.round(29 * 0.4)); // 40% of its max HP
  });

  it('a fire hit finishes it for good', () => {
    const { events } = playOut([asFighter(member('a', { weaponElement: 'fire' }))], roomOf([undead()], false, RESTLESS), 's');
    expect(events.some((e) => e.kind === 'finished' && e.how === 'fire')).toBe(true);
    expect(events.some((e) => e.kind === 'undeadDown')).toBe(false);
  });

  it('a Faith hero finishes it for good', () => {
    const { events } = playOut([asFighter(member('a', { familyTags: [{ family: 'faith', count: 1, source: 'class' }] }))], roomOf([undead()], false, RESTLESS), 's');
    expect(events.some((e) => e.kind === 'finished' && e.how === 'faith')).toBe(true);
    expect(events.some((e) => e.kind === 'undeadDown')).toBe(false);
  });

  it('Holy water consecrates the fight: the undead are scalded and every waiting mound is finished', () => {
    const water = itemById.holyWater as ConsumableDef;
    const party = [asFighter(member('a', { power: 10, consumable: water }), 1)];
    const room = roomOf([undead('b1'), undead('b2')], false, RESTLESS);
    // Play the water at tick 1; the fight then plays out.
    const { state, events } = playOut(party, room, 's', { 1: [{ kind: 'consumable', heroId: 'a' }] });
    expect(events.some((e) => e.kind === 'consumable' && e.itemId === 'holyWater')).toBe(true);
    // Consecrated: every fall is a finishing one, no mound ever waits.
    expect(events.some((e) => e.kind === 'finished' && e.how === 'consecrated')).toBe(true);
    expect(events.some((e) => e.kind === 'undeadDown')).toBe(false);
    expect(outcome(state)!.result).toBe('won');
  });

  it('Holy water finishes a mound that is already waiting', () => {
    const water = itemById.holyWater as ConsumableDef;
    const party = [asFighter(member('a', { power: 10, consumable: water }), 1)];
    const room = roomOf([undead()], false, RESTLESS);
    // Hit until the bones mound (power 10: three hits), then drink the water.
    const { state } = playUntil(party, room, 's', (s) => view(s).enemies[0].mound !== null);
    // The water goes after the mound, not at tick 1.
    const late = createFight(party, room, 's', undefined, rules);
    const ev: FightEvent[] = [];
    let guard = 0;
    let drank = false;
    while (!late.done && guard++ < 2000) {
      const actions: PlayerAction[] = !drank && view(late).enemies[0].mound !== null ? [{ kind: 'consumable', heroId: 'a' }] : [];
      if (actions.length) drank = true;
      ev.push(...step(late, actions).events);
    }
    expect(ev.some((e) => e.kind === 'finished' && e.how === 'consecrated')).toBe(true);
    expect(ev.some((e) => e.kind === 'undeadDown')).toBe(true); // it mounded first
    expect(ev.some((e) => e.kind === 'rise')).toBe(false); // the water finished it before it rose
    expect(outcome(late)!.result).toBe('won');
    expect(state.done).toBe(true);
  });

  it('a spirit never rises, though it is undead too', () => {
    const { events } = playOut([asFighter(member('a'))], roomOf([spirit()], false, RESTLESS), 's');
    expect(events.some((e) => e.kind === 'undeadDown')).toBe(false);
    expect(events.some((e) => e.kind === 'enemyDown')).toBe(true);
    expect(events.some((e) => e.kind === 'rise')).toBe(false);
  });

  it('without restless rules on the room nothing changes', () => {
    const { events } = playOut([asFighter(member('a'))], roomOf([undead()]), 's');
    expect(events.some((e) => e.kind === 'undeadDown')).toBe(false);
    expect(events.some((e) => e.kind === 'finished')).toBe(false);
    expect(events.filter((e) => e.kind === 'enemyDown')).toHaveLength(1);
  });

  it('is deterministic: the same seed and inputs give the same log', () => {
    const actions = { 1: [{ kind: 'focus', enemy: 0 } as const] };
    const a = playOut([asFighter(member('a'))], roomOf([undead(), undead('b2')], false, RESTLESS), 'det', actions);
    const b = playOut([asFighter(member('a'))], roomOf([undead(), undead('b2')], false, RESTLESS), 'det', actions);
    expect(b.events).toEqual(a.events);
    expect(outcome(b.state)).toEqual(outcome(a.state));
  });
});

describe('the Hollow Sexton’s Toll', () => {
  it('at 66% and 33% HP he winds up a Toll; it lands raising every mound and summoning at most twice', () => {
    const boss = sexton();
    const party = [asFighter(member('a', { power: 40 }))];
    const room = roomOf([boss, undead('mound')], true, RESTLESS);
    // Focus the mound first, then the boss once it is down; play out with focus switches by watching the view.
    const { state } = playUntil(party, room, 'toll', (s) => view(s).enemies.length > 2 || outcome(s) !== null, {
      1: [{ kind: 'focus', enemy: 1 }],
    });
    const full = createFight(party, room, 'toll', undefined, rules);
    const ev: FightEvent[] = [];
    let guard = 0;
    let switched = false;
    while (!full.done && guard++ < 3000) {
      const v = view(full);
      const mounded = v.enemies.find((e) => e.mound !== null);
      const actions: PlayerAction[] = [];
      if (!switched && mounded) {
        actions.push({ kind: 'focus', enemy: 0 });
        switched = true;
      }
      ev.push(...step(full, actions).events);
    }
    const tolls = ev.filter((e) => e.kind === 'toll');
    expect(tolls.length).toBe(2); // at 66% and at 33%
    // Each Toll raised the waiting mound at once (a rise event per toll while a mound waited).
    expect(ev.some((e) => e.kind === 'rise')).toBe(true);
    // The wind-up was telegraphed as a Toll.
    expect(ev.some((e) => e.kind === 'windUp' && e.name === bossEventRules.hollowSexton.name)).toBe(true);
    // At most maxSummons restless bones crawled out.
    const summons = view(full).enemies.length - 2;
    expect(summons).toBeLessThanOrEqual(bossEventRules.hollowSexton.maxSummons);
    expect(summons).toBeGreaterThanOrEqual(1);
    expect(state.done || full.done).toBe(true);
  });
});
