import { expeditionRules , dungeonById } from '@/content/dungeons';
import { familyRules, type FamilyEffectId, type FamilyId } from '@/content/families';
import { mobById } from '@/content/enemies';

import type { BossDef, DungeonDef, MobDef, MobGroup } from '../types';
import { createWorld, emptyResult, prepareSimulation, simulateRun, type EncounterResult, type PartyMember, type PlayerAction, type RunCarry, type RunOptions, type RunResult, type World } from './simulate';

/** No mishaps, fortune, variance or enemy crits, so a family effect is the only thing that changes. */
export const steady = { ...expeditionRules, mishapChance: 0, fortune: 0, damageVariance: 0, enemyCritChance: 0 };

export function member(heroId: string, overrides: Partial<PartyMember> = {}): PartyMember {
  return {
    heroId,
    name: heroId,
    classId: 'warrior',
    traitId: 'none',
    weaponName: null,
    gearKeywords: [],
    heavy: false,
    concealed: false,
    maxHp: 100,
    hp: overrides.hp ?? overrides.maxHp ?? 100,
    power: 10,
    magic: 0,
    damageStat: 'power',
    armour: 0,
    resistance: 0,
    evasion: 0,
    speed: 5,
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

export type FightSetup = {
  /** The heroes, by id; the first carries the family's tags. Default: one hero 'a'. */
  party?: Record<string, Partial<PartyMember>>;
  /** The boss, unkillable unless given HP. */
  boss?: Partial<BossDef>;
  /** A fight before the boss with these mobs: the fight looked at. */
  mobs?: MobGroup[];
  /** How many fights of `mobs` come before the boss (default 1). */
  fights?: number;
  /** Without `mobs`: how many hidden cache steps come before the boss (default 0). */
  caches?: number;
  /** Without `mobs`: how many traps catching everyone come before the boss, instead of caches. */
  traps?: number;
  options?: RunOptions;
  seed?: string;
};

export type FamilyFight = { run: RunResult; fight: EncounterResult; party: PartyMember[] };

/**
 * One fight of a party at a family level (0: no tags), with the boss alone or
 * a fight of `mobs` first; the fight looked at is the first one Watch 2 did
 * not skip.
 */
export function familyFight(family: FamilyId | null, level: number, setup: FightSetup = {}): FamilyFight {
  const count = level > 0 ? familyRules.levels[level - 1] : 0;
  const entries = Object.entries(setup.party ?? { a: {} });
  const party = entries.map(([id, over], i) =>
    member(id, {
      ...over,
      familyTags: [
        ...(over.familyTags ?? []),
        ...(i === 0 && family && count > 0 ? [{ family, count, source: 'gear' as const }] : []),
      ],
    }),
  );
  const boss: BossDef = { id: 'testBoss', name: 'test boss', hp: 1e6, damage: 5, damageType: 'power', speed: 5, tags: [], ...setup.boss };
  const steps = setup.mobs ? (setup.fights ?? 1) : (setup.traps ?? setup.caches ?? 0);
  const dungeon: DungeonDef = {
    ...dungeonById.ratCellar,
    encounterCount: [steps + 1, steps + 1],
    encounters: setup.mobs
      ? [{ type: 'fight', weight: 1, mobs: setup.mobs }]
      : setup.traps
        ? [{ type: 'trap', weight: 1, name: 'test trap' }]
        : [{ type: 'event', weight: 1, eventId: 'cache' }],
    boss,
  };
  const run = simulateRun(party, dungeon, setup.seed ?? 'seed', { rules: steady, ...setup.options });
  // The first encounter Watch 2 did not skip.
  const fight = run.encounters.find((e) => logged(e, 'watch2') === 0) ?? run.encounters[0];
  return { run, fight, party };
}

/** How many times the fight logged the effect (at most once per encounter). */
export const logged = (fight: EncounterResult, effect: FamilyEffectId) =>
  fight.effects.filter((e) => e.key === 'family' && e.familyEffect === effect).length;

export type DrivenFight = { result: EncounterResult; world: World };

/**
 * One fight of a party at a family level, driven round by round like the
 * game's fight screen: `actions` gives the player actions of each round, or a
 * function of the round and the world (to play a special whenever it is ready).
 */
export function driveFight(
  family: FamilyId | null,
  level: number,
  setup: FightSetup,
  actions: Record<number, PlayerAction[]> | ((round: number, world: World) => PlayerAction[]) = {},
  carry?: RunCarry,
): DrivenFight {
  const count = level > 0 ? familyRules.levels[level - 1] : 0;
  const entries = Object.entries(setup.party ?? { a: {} });
  const party = entries.map(([id, over], i) =>
    member(id, {
      ...over,
      familyTags: [
        ...(over.familyTags ?? []),
        ...(i === 0 && family && count > 0 ? [{ family, count, source: 'gear' as const }] : []),
      ],
    }),
  );
  const isBoss = !setup.mobs;
  const enemies: (MobDef | BossDef)[] = isBoss
    ? [{ id: 'testBoss', name: 'test boss', hp: 1e6, damage: 5, damageType: 'power', speed: 5, tags: [], ...setup.boss } as BossDef]
    : setup.mobs!.flatMap((g) => Array<MobDef>(g.count).fill(mobById[g.mobId]));
  const dungeon: DungeonDef = {
    ...dungeonById.ratCellar,
    encounterCount: [1, 1],
    encounters: [],
    boss: enemies[0] as BossDef,
  };
  const world = createWorld(
    prepareSimulation(party, dungeon, { rules: setup.options?.rules ?? steady, briefing: setup.options?.briefing ?? null, tally: setup.options?.tally }),
    setup.seed ?? 'seed',
    carry,
  );
  const result = emptyResult(isBoss ? 'boss' : 'fight', 'test', setup.mobs ?? []);
  const gen = world.startRoom(enemies, isBoss, result);
  let r = gen.next([]);
  let round = 0;
  while (!r.done) {
    round++;
    r = gen.next(typeof actions === 'function' ? actions(round, world) : (actions[round] ?? []));
  }
  return { result, world };
}

/** Play the first hero's special whenever it is ready. */
export const autoPlaySpecial = (_round: number, world: World): PlayerAction[] =>
  world.live()?.playable(world.heroes[0]) ? [{ kind: 'special', heroId: world.heroes[0].member.heroId }] : [];
