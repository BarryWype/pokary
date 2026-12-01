import { fightRules } from '@/content/fight';
import { bossEventRules } from '@/content/enemies';

import { createFight, outcome, step, view, type FightHero, type RoomFight } from '../fight/fight';
import type { FightEvent, PartyMember, PlayerAction } from './simulate';
import type { BossDef, MobDef } from '../types';

// Kobold sappers (doc/design/new-dungeons-prompt.md §3.3): a Lit charge is a
// telegraphed wind-up that hits the whole party for a share of the sapper's
// damage; a knockback delays it; downed mid-fuse it blows up its own side; the
// Blastmaster lights every fuse once below 50% HP.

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
const asFighter = (m: PartyMember, row: 'front' | 'back' = 'front'): FightHero => ({ member: m, row, consumableCharges: 0, potionLeft: false });

const sapper = (id = 'sapper'): MobDef => ({ id, name: id, hp: 29, damage: 10, damageType: 'power', speed: 5, tags: ['goblinoid'], blast: { share: 0.6, ownShare: 1 } });
const digger = (): MobDef => ({ id: 'digger', name: 'digger', hp: 100, damage: 1, damageType: 'power', speed: 5, tags: ['goblinoid'] });
const blastmaster = (): BossDef => ({ id: 'koboldBlastmaster', name: 'blastmaster', hp: 100, damage: 5, damageType: 'power', speed: 5, tags: ['goblinoid'], effect: 'sweep' });

const roomOf = (enemies: (MobDef | BossDef)[], isBoss = false): RoomFight => ({ name: 'test room', enemies, isBoss, threats: [], tier: 2 });

/** Plays a fight to its end, the actions given by the tick they apply to; returns the flat event log. */
function playOut(party: FightHero[], room: RoomFight, seed: string, actions: Record<number, PlayerAction[]> = {}) {
  const state = createFight(party, room, seed, undefined, rules);
  const events: FightEvent[] = [];
  let guard = 0;
  while (!state.done && guard++ < 3000) events.push(...step(state, actions[state.tick + 1] ?? []).events);
  return { state, events };
}

describe('a kobold sapper’s Lit charge', () => {
  it('winds up telegraphed, then hits the whole party — the back row too — for 60% of its damage', () => {
    const party = [asFighter(member('a'), 'front'), asFighter(member('b'), 'back')];
    const { events } = playOut(party, roomOf([sapper()]), 's');
    expect(events.some((e) => e.kind === 'windUp' && e.enemy === 0 && e.name === 'Lit charge')).toBe(true);
    // The thrown charge reached both rows: 10 × 0.6 = 6 to each.
    expect(events.some((e) => e.kind === 'attack' && e.enemy === 0 && e.hero === 1)).toBe(true);
    expect(events.some((e) => e.kind === 'hurt' && e.hero === 0 && e.amount === 6)).toBe(true);
    expect(events.some((e) => e.kind === 'hurt' && e.hero === 1 && e.amount === 6)).toBe(true);
  });

  it('a knockback during the wind-up delays the blow', () => {
    // The Stagger keyword's knockback adds windUpDelaySeconds to a running wind-up; scan fixed seeds for a proc.
    // Speed 9 lands the hero's blow inside the sapper's 1.5 s wind-up window.
    const party = [asFighter(member('a', { gearKeywords: [{ keyword: 'stagger', magic: false }], speed: 9 }))];
    let delayed = 0;
    const windUpTicks = Math.round((fightRules.clock.windUpSeconds * 1000) / fightRules.tickMs);
    for (let i = 0; i < 60; i++) {
      const state = createFight(party, roomOf([sapper()]), `k${i}`, undefined, rules);
      const seen: { tick: number; kind: string }[] = [];
      let guard = 0;
      while (!state.done && guard++ < 3000) {
        const { events } = step(state);
        for (const e of events) if (e.kind === 'windUp' || e.kind === 'attack') seen.push({ tick: state.tick, kind: e.kind });
      }
      const windUpAt = seen.find((s) => s.kind === 'windUp');
      const landedAt = seen.find((s) => s.kind === 'attack');
      if (windUpAt && landedAt && landedAt.tick - windUpAt.tick > windUpTicks) delayed++;
    }
    expect(delayed).toBeGreaterThan(0);
  });

  it('downed mid-fuse, the charge blows up its own side and not the party', () => {
    // One strong hit fells the sapper while its fuse is lit.
    const party = [asFighter(member('a', { power: 40 }))];
    const { state, events } = playOut(party, roomOf([sapper(), digger()]), 's');
    expect(events.some((e) => e.kind === 'selfBlast' && e.enemy === 0)).toBe(true);
    // Its ally took ownShare × damage (10), through armour like a Power hit.
    expect(events.some((e) => e.kind === 'hit' && e.enemy === 1 && e.amount === 10)).toBe(true);
    // The charge never struck the party.
    expect(events.some((e) => e.kind === 'attack' && e.enemy === 0)).toBe(false);
    expect(outcome(state)!.result).toBe('won');
  });
});

describe('the Kobold Blastmaster’s lightFuses', () => {
  it('below 50% HP it lights every standing fuse at once, once', () => {
    const party = [asFighter(member('a', { power: 60 }))];
    const { events } = playOut(party, roomOf([blastmaster(), sapper()], true), 's');
    const fuses = events.filter((e) => e.kind === 'lightFuses');
    expect(fuses).toHaveLength(1);
    // The standing sapper's fuse lit at once.
    expect(events.some((e) => e.kind === 'windUp' && e.enemy === 1 && e.name === 'Lit charge')).toBe(true);
    // No summon while a sapper stands.
    expect(events.some((e) => e.kind === 'toll')).toBe(false);
  });

  it('with no sapper standing, one scurries in — at most maxSummons', () => {
    const party = [asFighter(member('a', { power: 60 }))];
    const { state, events } = playOut(party, roomOf([blastmaster()], true), 's');
    expect(events.filter((e) => e.kind === 'lightFuses')).toHaveLength(1);
    // A sapper was summoned (the room's enemies grew by one) and no more than maxSummons.
    const enemies = view(state).enemies.length;
    expect(enemies - 1).toBeLessThanOrEqual(bossEventRules.koboldBlastmaster.maxSummons);
    expect(outcome(state)!.result).toBe('won');
  });
});
