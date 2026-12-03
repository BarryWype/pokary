import { clockSpeedOf } from '@/content/enemies';
import { fightRules, type FightRules } from '@/content/fight';
import type { RestlessRules } from '@/content/locations';

import { actionTime as actionTimeOf, frozenAt, hasteAt, hasteNow, slowAt } from './speed';

import {
  createWorld,
  emptyResult,
  prepareSimulation,
  type EncounterResult,
  type FightEvent,
  type FightRun,
  type IntentPreview,
  type PartyMember,
  type PlayerAction,
  type Row,
  type RunCarry,
  type TargetRef,
  type World,
} from '../expeditions/simulate';
import type { ActiveThreat, BossDef, DungeonDef, MobDef, MobGroup, SpecialDef, SpecialId, Tag } from '../types';

// A room's fight, one round at a time, on PQ's simulator: the same seed and
// the same input log always play the same fight.

/** A hero as they walk into a room. */
export type FightHero = {
  /** Stats, gear, special and consumable; `member.hp` is the HP carried in from the run. */
  member: PartyMember;
  row: Row;
  consumableCharges: number;
  /** The Alchemist's second potion. */
  potionLeft: boolean;
};

/** What a room puts up: its enemies, the threats it shows, its tier, and its restless rules when the location has them. */
export type RoomFight = {
  name: string;
  enemies: (MobDef | BossDef)[];
  isBoss: boolean;
  threats: ActiveThreat[];
  tier: number;
  restless?: RestlessRules;
};

export type InputLog = { tick: number; actions: PlayerAction[] }[];

export type FightState = {
  world: World;
  run: FightRun;
  result: EncounterResult;
  /** Ticks played so far. */
  tick: number;
  /** The room's tier, for enemy clock speeds. */
  tier: number;
  done: boolean;
  /** The player's actions, by the tick they applied to. */
  inputs: InputLog;
  maxRounds: number;
};

export type FightOutcome = {
  /** Won: every enemy fell. Lost: every hero fell. Timeout: the rounds ran out; the party falls back. */
  result: 'won' | 'lost' | 'timeout';
  rounds: number;
  /** Ticks played (the clock's time, 10 per second). */
  ticks: number;
  heroes: { heroId: string; hp: number; out: boolean; consumableCharges: number; potionLeft: boolean }[];
  carry: RunCarry;
  encounter: EncounterResult;
  extraLootRolls: number;
  /** Loot a Steal robbed in the fight: gold and consumables, joining the run's loot like a drop. */
  stolen: { gold: number; consumables: string[] };
};

export type FightView = {
  tick: number;
  /** The fight's elapsed time, in seconds. */
  seconds: number;
  done: boolean;
  focus: number | null;
  heroes: {
    heroId: string;
    name: string;
    classId: PartyMember['classId'];
    /** A story ally (Tamsin): drawn behind the party, never acts, his fall doesn't end the fight. */
    ally: boolean;
    hp: number;
    maxHp: number;
    out: boolean;
    row: Row;
    special: SpecialId | null;
    /** The special can be played now (only the player plays it). */
    specialReady: boolean;
    /** The special's uses left (only a once-per-run special runs out). */
    specialUses: number;
    /** Seconds until a cooldown special is playable again (0 when ready). */
    specialCooldown: number;
    /** The cooldown's full length in seconds (the ready wait before the first use). */
    specialCooldownTotal: number;
    /** The hero's timed special buffs standing now, with seconds left (0 = until it ends otherwise). */
    statusFx: { key: string; seconds: number }[];
    consumable: string | null;
    consumableCharges: number;
    /** The Alchemist's second potion, still to use. */
    potionLeft: boolean;
    /** The clock's action gauge, 0 to full; the actor acts when it fills. */
    gauge: number;
    /** The actor's action time in seconds at its current Speed. */
    actionTime: number;
    /** Gauge tint: hasted (green), slowed (blue), frozen. */
    hasted: boolean;
    slowed: boolean;
    frozen: boolean;
  }[];
  enemies: {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    tags: Tag[];
    isBoss: boolean;
    staggered: boolean;
    gauge: number;
    actionTime: number;
    /** The committed target: a hero index, or 'all' for a sweep. Null before the first roll. */
    intent: { hero: number } | 'all' | null;
    /** What the committed move will do: its kind, damage type and the average hit on each hero it aims at (no dice). */
    preview: IntentPreview | null;
    /** Seconds of wind-up left before a big hit lands, or null. */
    windUp: number | null;
    /** The wind-up attack's name, for the ticker. */
    windUpName: string | null;
    /** Seconds left before a restless enemy rises from its mound, or null (the countdown ring). */
    mound: number | null;
    /** Times this enemy has risen back. */
    rose: number;
    /** A blast mob: its wind-up is a lit charge (the fuse loop on its token). */
    blast: boolean;
    /** Gauge tint: hasted (green), slowed (blue), frozen. */
    hasted: boolean;
    slowed: boolean;
    frozen: boolean;
    /** The enemy's timed special debuffs standing now, with seconds left. */
    statusFx: { key: string; seconds: number }[];
  }[];
};

/** What a played special or consumable needs picked: an enemy, a fallen ally, or nothing. */
export function specialTarget(def: SpecialDef): 'enemy' | null {
  const e = def.effect;
  if (e.kind === 'multiHit' || e.kind === 'chainHits' || e.kind === 'damageOverTime' || e.kind === 'ally') return 'enemy';
  if (e.kind === 'strike' && (e.target === 'any' || e.target === 'tags' || e.target === 'belowHp')) return 'enemy';
  if ((e.kind === 'skipTurn' || e.kind === 'knockback' || e.kind === 'freeze') && e.target === 'one') return 'enemy';
  if (e.kind === 'weaken' || e.kind === 'slow' || e.kind === 'steal') return 'enemy';
  return null;
}

/**
 * Where a played special or revive goes without the player picking: an enemy
 * one at the enemy the party is hitting (the focus while it stands, else the
 * first enemy standing, front-most on screen); a revive at the first fallen
 * hero, the story ally last. Null when there is nothing to aim at.
 */
export function autoTarget(
  aim: 'enemy' | 'fallenAlly',
  enemies: { hp: number }[],
  heroes: { out: boolean; ally: boolean }[],
  focus: number | null,
): TargetRef | null {
  if (aim === 'enemy') {
    const index = focus !== null && enemies[focus]?.hp > 0 ? focus : enemies.findIndex((e) => e.hp > 0);
    return index >= 0 ? { side: 'enemy', index } : null;
  }
  const fallen = heroes.findIndex((h) => h.out && !h.ally);
  const index = fallen >= 0 ? fallen : heroes.findIndex((h) => h.out);
  return index >= 0 ? { side: 'hero', index } : null;
}

const scaled = (def: MobDef | BossDef, isBoss: boolean, rules: FightRules) => ({
  ...def,
  hp: Math.round(def.hp * rules.enemyHpScale * (isBoss ? rules.bossHpScale : 1)),
  damage: Math.round(def.damage * rules.enemyDamageScale * (isBoss ? rules.bossDamageScale : 1)),
});

const groupsOf = (enemies: (MobDef | BossDef)[]): MobGroup[] =>
  enemies.reduce<MobGroup[]>((groups, def) => {
    const group = groups.find((g) => g.mobId === def.id);
    if (group) group.count++;
    else groups.push({ mobId: def.id, count: 1 });
    return groups;
  }, []);

/** Sets up a room's fight; it waits before round 1. */
export function createFight(party: FightHero[], room: RoomFight, seed: string, carry?: RunCarry, rules: FightRules = fightRules): FightState {
  const enemies = room.enemies.map((def) => scaled(def, room.isBoss, rules));
  // The simulator reads a dungeon for its tier and its element (a Sorcerer attunes to it).
  const dungeon: DungeonDef = {
    id: 'room',
    name: room.name,
    emoji: '',
    tier: room.tier,
    encounterCount: [1, 1],
    encounters: [],
    boss: (enemies.find((def) => def.element) ?? enemies[0]) as BossDef,
    gold: [0, 0],
    xp: 0,
  };
  const prepared = prepareSimulation(
    party.map((hero) => hero.member),
    dungeon,
    { rules, briefing: { threats: room.threats, restriction: null, opportunity: null } },
  );
  const world = createWorld(prepared, seed, carry, { clock: true });
  world.heroes.forEach((hero, i) => {
    hero.row = party[i].row;
    hero.consumableCharges = hero.member.consumable ? party[i].consumableCharges : 0;
    hero.potionLeft = !!hero.member.potion && party[i].potionLeft;
  });
  const result = emptyResult(room.isBoss ? 'boss' : 'fight', room.name, groupsOf(enemies));
  const run = world.startRoom(enemies, room.isBoss, result, { restless: room.restless });
  const first = run.next([]);
  return { world, run, result, tick: 0, tier: room.tier, done: !!first.done, inputs: [], maxRounds: rules.maxRounds };
}

/** Plays one tick, with the player's actions applied at its start. */
export function step(state: FightState, actions: PlayerAction[] = []): { state: FightState; events: FightEvent[] } {
  if (state.done) return { state, events: state.world.events.splice(0) };
  if (actions.length > 0) state.inputs.push({ tick: state.tick + 1, actions });
  const next = state.run.next(actions);
  state.tick++;
  state.done = !!next.done;
  return { state, events: state.world.events.splice(0) };
}

/** The fight as the screen shows it, between rounds. */
export function view(state: FightState): FightView {
  const live = state.world.live();
  const enemies = live?.enemies ?? [];
  const focused = live?.focused() ?? null;
  return {
    tick: state.tick,
    seconds: (state.tick * fightRules.tickMs) / 1000,
    done: state.done,
    // A fallen focus no longer counts: the party's hits move on to the next enemy standing.
    focus: focused && focused.hp > 0 ? enemies.indexOf(focused) : null,
    heroes: state.world.heroes.map((hero) => ({
      heroId: hero.member.heroId,
      name: hero.member.name,
      classId: hero.member.classId,
      /** A story ally (Tamsin): drawn behind the party, never acts, his fall doesn't end the fight. */
      ally: !!hero.member.ally,
      hp: Math.max(0, hero.hp),
      maxHp: hero.member.maxHp,
      out: hero.out,
      row: hero.row,
      special: hero.member.special ?? null,
      specialReady: !state.done && !!live?.playable(hero),
      specialUses: live?.usesLeft(hero) ?? 0,
      specialCooldown: live?.cooldownLeft(hero) ?? 0,
      specialCooldownTotal: live?.cooldownTotal(hero) ?? 0,
      statusFx: live?.statusOf(hero) ?? [],
      consumable: hero.member.consumable?.id ?? null,
      consumableCharges: hero.consumableCharges,
      potionLeft: hero.potionLeft,
      gauge: hero.gauge,
      actionTime: actionTimeOf(hero.member.speed, 'hero', hasteNow(hero.fx, state.tick)),
      hasted: hasteAt(hero.fx, state.tick) !== null,
      slowed: slowAt(hero.fx, state.tick) !== null,
      frozen: frozenAt(hero.fx, state.tick),
    })),
    enemies: enemies.map((enemy) => {
      const isBossEnemy = !!live?.isBoss || 'effect' in enemy.def;
      const intent = enemy.intent;
      return {
        id: enemy.def.id,
        name: enemy.def.name,
        hp: Math.max(0, enemy.hp),
        maxHp: enemy.maxHp,
        tags: enemy.def.tags,
        isBoss: isBossEnemy,
        staggered: enemy.staggered,
        gauge: enemy.gauge,
        actionTime: actionTimeOf(clockSpeedOf(enemy.def, state.tier, isBossEnemy), 'enemy', hasteNow(enemy.fx, state.tick)),
        intent: intent === 'all' ? 'all' : intent ? { hero: state.world.heroes.findIndex((h) => h.member.heroId === intent.heroId) } : null,
        preview: live?.intentOf(enemy) ?? null,
        windUp: enemy.windUp,
        windUpName: enemy.windUpName,
        mound: enemy.mound,
        rose: enemy.rose,
        blast: !!enemy.def.blast,
        hasted: hasteAt(enemy.fx, state.tick) !== null,
        slowed: slowAt(enemy.fx, state.tick) !== null,
        frozen: frozenAt(enemy.fx, state.tick),
        statusFx: live?.enemyStatusOf(enemy) ?? [],
      };
    }),
  };
}

/** How the fight ended, or null while it runs. */
export function outcome(state: FightState): FightOutcome | null {
  if (!state.done) return null;
  const heroes = state.world.heroes;
  // A story ally standing doesn't keep the fight going: only a standing hero does.
  const standing = heroes.some((h) => !h.out && !h.member.ally);
  return {
    result: state.result.cleared ? 'won' : standing ? 'timeout' : 'lost',
    rounds: state.result.rounds,
    ticks: state.tick,
    heroes: heroes.map((h) => ({
      heroId: h.member.heroId,
      hp: Math.max(0, Math.round(h.hp)),
      out: h.out,
      consumableCharges: h.consumableCharges,
      potionLeft: h.potionLeft,
    })),
    carry: state.world.carried(),
    encounter: state.result,
    extraLootRolls: state.world.extraLootRolls(),
    stolen: state.world.stolenLoot(),
  };
}

/** The same fight again from its seed and input log, played up to `ticks` (to the end when left out). */
export function replay(
  party: FightHero[],
  room: RoomFight,
  seed: string,
  inputs: InputLog,
  carry?: RunCarry,
  rules: FightRules = fightRules,
  ticks = Infinity,
): FightState {
  const state = createFight(party, room, seed, carry, rules);
  while (!state.done && state.tick < ticks) {
    step(state, inputs.find((input) => input.tick === state.tick + 1)?.actions ?? []);
  }
  state.world.events.length = 0;
  return state;
}
