// Plays whole runs of every Act I location (and the dungeons after it) with
// every trio of the base classes, for the difficulty pass: the real map
// generation, room scales, threats and fight engine (game/dungeon/run.ts),
// common tier 1 gear and a healing potion each, each class's three common
// specials in turn from run to run, HP and potions carried from
// room to room. Rooms are fought nearest first, the X room last; traps,
// locks and loot are skipped. Each hero fires their special as the pace
// script's --specials policy does (an engaged player); --auto leaves them unused.
//
// Prints, per location: the run clear rate, and per room kind (normal fights,
// the gatekeeper, the wing ends, the X room) the win rate from the HP the
// party walked in with and the share of max HP the room cost; then each
// class's damage per second against the damage classes' average, and its win rate.
//
// Usage: npm run pace:act-one -- [--locations=a,b] [--classes=a,b,c] [--seeds=N] [--auto]
//   [--set=fightRules.enemyHpScale=1.5] [--set=location.huntingWoods.enemyScale=1.2] (repeatable)
import { baseClasses } from '@/content/roster';
import { classSpecials } from '@/content/classSpecials';
import { classAffinities } from '@/content/equipment';
import { fightRules } from '@/content/fight';
import { heroClasses, newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { locationById, mapRules } from '@/content/locations';
import { createFight, outcome, step, type FightState } from '@/game/fight/fight';
import { makeGearPiece } from '@/game/gear/make';
import { depthBand } from '@/game/dungeon/generate';
import { atWayDeeper, campfireState, canEnter, closeRoom, enterRoom, goDeeper, isFightRoom, lightCampfire, resolveFight, roomFight, startRun } from '@/game/dungeon/run';
import type { RunState } from '@/game/dungeon/types';
import type { GearDef, HeroClassId, Roster } from '@/game/types';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const LEVELS: Record<string, number> = { tavernCellar: 1, goblinTrail: 1, huntingWoods: 1, ravine: 2, cave: 3, cemetery: 3, mine: 4 };
const locs = (arg('locations') ?? Object.keys(LEVELS).join(',')).split(',');
const classes = (arg('classes') ?? baseClasses.join(',')).split(',') as HeroClassId[];
const seeds = Number(arg('seeds') ?? 6);
const auto = process.argv.includes('--auto');
const levelOverride = arg('level') ? Number(arg('level')) : null;

// --set=fightRules.x=1 / mapRules.scales.gatekeeper=1 / location.<id>.enemyScale=1 / location.<id>.endRoom.scale=1
// / class.<id>.baseStats.power=6 / class.barbarian.abilities.0.multiplier=1.25
const roots: Record<string, object> = { fightRules, mapRules, location: locationById, class: heroClasses };
for (const a of process.argv.filter((x) => x.startsWith('--set='))) {
  const [path, value] = a.slice(6).split('=');
  const parts = path.split('.');
  let obj = roots[parts[0]] as Record<string, unknown>;
  const keys = parts.slice(1);
  for (const k of keys.slice(0, -1)) obj = obj[k] as Record<string, unknown>;
  obj[keys[keys.length - 1]] = Number(value);
}

type Affinities = Record<string, string>;
const weaponFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'weapon' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] === 'favoured')!;
const armourFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'armor' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] !== 'unfit')!;
/** The squad at a level, each hero with the nth of their class's common specials (runs rotate through the three). */
function roster(level: number, nth = 0): Roster {
  return {
    heroes: classes.map((c, i) => ({ ...newHero(`h${i}`, c, c, '', level, classSpecials[c].common[nth % 3]), equipment: { weapon: `w${i}`, armor: `a${i}`, helmet: null, offhand: null, consumable: 'healingPotion' } })),
    gear: classes.flatMap((c, i) => [makeGearPiece(`w${i}`, weaponFor(c).id, 'common', undefined, { roll: 10.5 }), makeGearPiece(`a${i}`, armourFor(c).id, 'common', undefined, { roll: 10.5 })]),
  };
}
const trios: number[][] = [];
for (let a = 0; a < classes.length; a++) for (let b = a + 1; b < classes.length; b++) for (let c = b + 1; c < classes.length; c++) trios.push([a, b, c]);

const HEALS = new Set(['mend', 'regrowth', 'secondWind', 'sanctuary', 'patchUp', 'feast']);
const PARTY_HEALS = new Set(['regrowth', 'sanctuary', 'patchUp', 'feast']);
/** The pace script's special policy: fire when ready, heals below 60%, Bulwark on a wind-up or below 70%. */
function specialActions(state: FightState): { kind: 'special'; heroId: string }[] {
  const live = state.world.live();
  if (!live) return [];
  const up = state.world.heroes.filter((h) => !h.out);
  const avg = up.reduce((s, h) => s + h.hp / h.member.maxHp, 0) / Math.max(1, up.length);
  const weakest = Math.min(1, ...up.map((h) => h.hp / h.member.maxHp));
  const windingUp = live.enemies.some((e) => e.windUp !== null && e.hp > 0);
  return state.world.heroes
    .filter((h) => live.playable(h))
    .filter((h) => {
      const id = h.member.special;
      if (id && HEALS.has(id) && (PARTY_HEALS.has(id) ? avg : weakest) >= 0.6) return false;
      if (id === 'bulwark' && !windingUp && avg >= 0.7) return false;
      return true;
    })
    .map((h) => ({ kind: 'special' as const, heroId: h.member.heroId }));
}

/** Rooms by distance from the way in, the X room last; with `all`, every room (loot too), not only the fights. */
function order(run: RunState, all = false): string[] {
  const { rooms, doors, start } = run.map;
  const dist = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    for (const d of doors) {
      const next = d.a === id ? d.b : d.b === id ? d.a : null;
      if (next && !dist.has(next)) { dist.set(next, dist.get(id)! + 1); queue.push(next); }
    }
  }
  return Object.values(rooms)
    .filter((r) => (all ? r.type !== 'start' : isFightRoom(r)) && !r.ally && !r.marrow)
    .sort((a, b) => (a.type === 'boss' || a.type === 'deeper' ? 1 : 0) - (b.type === 'boss' || b.type === 'deeper' ? 1 : 0) || dist.get(a.id)! - dist.get(b.id)!)
    .map((r) => r.id);
}
const kindOf = (run: RunState, id: string) => {
  const r = run.map.rooms[id];
  return r.type === 'boss' ? 'X room' : r.zone === 'gate' ? 'gatekeeper' : r.keyFor ? 'wing end' : 'fight';
};

type Tally = { n: number; won: number; lost: number; timeout: number; cost: number; secs: number };
const tally = (): Tally => ({ n: 0, won: 0, lost: 0, timeout: 0, cost: 0, secs: 0 });
const pc = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '-').padStart(5);

/** Plays a room's fight to its end with the special policy; returns the outcome, what each hero dealt and healed, and the HP it cost. */
function playFight(run: RunState, r: Roster, id: string) {
  const { party, room, seed, carry } = roomFight(run, r, id);
  const hpIn = party.map((p) => p.member.hp);
  const state = createFight(party, room, seed, carry);
  const dealt = [0, 0, 0]; const healed = [0, 0, 0];
  while (!state.done) {
    const { events } = step(state, auto ? [] : specialActions(state));
    for (const e of events) {
      if (e.kind === 'hit' && e.hero !== null && e.hero < 3) dealt[e.hero] += e.amount;
      if (e.kind === 'heal' && e.hero < 3) healed[e.hero] += e.amount;
    }
  }
  const o = outcome(state)!;
  const cost = party.reduce((sum, p, i) => sum + Math.max(0, hpIn[i] - o.heroes[i].hp) / p.member.maxHp, 0) / 3;
  return { o, dealt, healed, cost };
}

/**
 * An endless location (the woods): the squad clears every room of a stretch,
 * nearest first, and goes deeper, lighting the campfire when the party is
 * below 70% on average and the meat pays for it, until it falls (or 8 stretches).
 */
function endlessRuns(locId: string, level: number) {
  const rosters = [0, 1, 2].map((nth) => roster(level, nth));
  const MAX = 8;
  const reached = Array(MAX + 1).fill(0); const meatAt = Array(MAX + 1).fill(0);
  const bands: Record<number, Tally> = {};
  let runs = 0; let campfires = 0; let elites = 0; let eliteWins = 0;
  for (const trio of trios) for (let s = 0; s < seeds; s++) {
    const r = rosters[s % 3];
    const squad = trio.map((i, k) => ({ heroId: `h${i}`, row: (k < 2 ? 'front' : 'back') as 'front' | 'back' }));
    let run = startRun(r, squad, locId, `act1|${locId}|${s}|${trio.join('')}`);
    runs++;
    let alive = true;
    for (let stretch = 1; stretch <= MAX && alive; stretch++) {
      for (const id of order(run, true)) {
        if (!canEnter(run, id)) continue;
        run = enterRoom(run, r, id);
        if (run.pending?.kind === 'fight') {
          const room = run.map.rooms[id];
          const { o, cost } = playFight(run, r, id);
          const t = (bands[depthBand(locationById[locId].endless!, room.depth ?? 0)] ??= tally());
          t.n++; t[o.result === 'won' ? 'won' : o.result === 'lost' ? 'lost' : 'timeout']++; t.cost += cost; t.secs += (o.ticks * fightRules.tickMs) / 1000;
          if (room.elite) { elites++; if (o.result === 'won') eliteWins++; }
          run = resolveFight(run, o);
          if (o.result !== 'won') { alive = false; break; }
        }
        run = closeRoom(run);
      }
      if (!alive || !atWayDeeper(run)) { alive = false; break; }
      reached[stretch]++; meatAt[stretch] += run.loot.materials.provisions ?? 0;
      const up = run.heroes.filter((h) => !h.out);
      const avg = up.reduce((sum, h) => sum + h.hp, 0) / Math.max(1, up.length);
      const max = roomFight({ ...run, pending: null }, r, run.at).party.reduce((sum, p) => sum + p.member.maxHp, 0) / 3;
      if (avg / max < 0.7 && campfireState(run).can) { run = lightCampfire(run, r); campfires++; }
      run = goDeeper(run);
    }
  }
  console.log(`\n=== ${locId} endless (level ${level}, ${trios.length} trios x ${seeds} seeds${auto ? ', specials unused' : ''}) ===`);
  for (let k = 1; k <= MAX; k++) if (reached[k] > 0 || k <= 4) console.log(`  end of stretch ${k}: reached ${pc(reached[k], runs)}  meat carried ${(reached[k] ? meatAt[k] / reached[k] : 0).toFixed(1)}`);
  for (const [b, t] of Object.entries(bands)) console.log(`  band ${b} (rooms ${Number(b) * 3}-${Number(b) * 3 + 2} deep) n=${String(t.n).padStart(4)}  win ${pc(t.won, t.n)}  hp cost ${pc(t.cost, t.n)}  avg ${(t.secs / t.n).toFixed(0)}s`);
  console.log(`  campfires lit per run ${(campfires / runs).toFixed(2)}  elites met ${elites} (won ${pc(eliteWins, elites)})`);
}

const allDps: Record<string, { dmg: number; secs: number; heal: number }> = {};
const allWins: Record<string, { runs: number; clears: number }> = {};
for (const locId of locs) {
  const level = levelOverride ?? LEVELS[locId];
  if (locationById[locId].endless) { endlessRuns(locId, level); continue; }
  const rosters = [0, 1, 2].map((nth) => roster(level, nth));
  const rooms: Record<string, Tally> = {};
  let runs = 0; let clears = 0; let wipes = 0; let stalls = 0;
  const dps: Record<string, { dmg: number; secs: number; heal: number }> = {};
  const wins: Record<string, { runs: number; clears: number }> = {};
  for (const trio of trios) for (let s = 0; s < seeds; s++) {
    const r = rosters[s % 3];
    const squad = trio.map((i, k) => ({ heroId: `h${i}`, row: (k === 0 ? 'front' : k === 1 ? 'front' : 'back') as 'front' | 'back' }));
    let run = startRun(r, squad, locId, `act1|${locId}|${s}|${trio.join('')}`);
    runs++;
    let cleared = false;
    for (const id of order(run)) {
      const kind = kindOf(run, id);
      run = { ...run, pending: { kind: 'fight', roomId: id, from: run.at, inputs: [], tick: 0 } };
      const { party, room, seed, carry } = roomFight(run, r, id);
      const hpIn = party.map((p) => p.member.hp);
      const state = createFight(party, room, seed, carry);
      const dealt = [0, 0, 0]; const healed = [0, 0, 0];
      while (!state.done) {
        const { events } = step(state, auto ? [] : specialActions(state));
        for (const e of events) {
          if (e.kind === 'hit' && e.hero !== null && e.hero < 3) dealt[e.hero] += e.amount;
          if (e.kind === 'heal' && e.hero < 3) healed[e.hero] += e.amount;
        }
      }
      const o = outcome(state)!;
      const t = (rooms[kind] ??= tally());
      t.n++;
      t[o.result === 'won' ? 'won' : o.result === 'lost' ? 'lost' : 'timeout']++;
      t.secs += (o.ticks * fightRules.tickMs) / 1000;
      t.cost += party.reduce((sum, p, i) => sum + Math.max(0, hpIn[i] - o.heroes[i].hp) / p.member.maxHp, 0) / 3;
      trio.forEach((ci, k) => {
        const c = classes[ci];
        const d = (dps[c] ??= { dmg: 0, secs: 0, heal: 0 });
        d.dmg += dealt[k]; d.heal += healed[k]; d.secs += (o.ticks * fightRules.tickMs) / 1000;
      });
      run = closeRoom(resolveFight(run, o));
      if (o.result === 'lost') { wipes++; break; }
      if (o.result === 'timeout') { stalls++; break; }
      if (kind === 'X room') cleared = true;
    }
    if (cleared) clears++;
    for (const ci of trio) { const w = (wins[classes[ci]] ??= { runs: 0, clears: 0 }); w.runs++; if (cleared) w.clears++; }
  }
  console.log(`\n=== ${locId} (level ${level}, ${trios.length} trios x ${seeds} seeds${auto ? ', specials unused' : ''}) ===`);
  console.log(`run: clear ${pc(clears, runs)}  wiped ${pc(wipes, runs)}  stalled ${pc(stalls, runs)}`);
  for (const [kind, t] of Object.entries(rooms)) console.log(`  ${kind.padEnd(11)} n=${String(t.n).padStart(4)}  win ${pc(t.won, t.n)}  lost ${pc(t.lost, t.n)}  timeout ${pc(t.timeout, t.n)}  hp cost ${pc(t.cost, t.n)}  avg ${(t.secs / t.n).toFixed(0)}s`);
  for (const [c, d] of Object.entries(dps)) { const a = (allDps[c] ??= { dmg: 0, secs: 0, heal: 0 }); a.dmg += d.dmg; a.secs += d.secs; a.heal += d.heal; }
  for (const [c, w] of Object.entries(wins)) { const a = (allWins[c] ??= { runs: 0, clears: 0 }); a.runs += w.runs; a.clears += w.clears; }
}

const SUPPORT = new Set(['warrior', 'cleric', 'druid']);
const rate = (c: string) => allDps[c].dmg / allDps[c].secs;
const damageClasses = classes.filter((c) => !SUPPORT.has(c) && allDps[c]);
const mean = damageClasses.reduce((s, c) => s + rate(c), 0) / Math.max(1, damageClasses.length);
console.log(`\n=== classes, all locations (damage per fight second vs the damage classes' mean ${mean.toFixed(2)}) ===`);
for (const c of classes.filter((x) => allDps[x])) {
  console.log(`  ${c.padEnd(10)} dps ${rate(c).toFixed(2).padStart(6)}  ${(((rate(c) / mean) - 1) * 100).toFixed(0).padStart(4)}%${SUPPORT.has(c) ? ' (tank/heal)' : '            '}  heal/s ${(allDps[c].heal / allDps[c].secs).toFixed(2)}  run clear ${pc(allWins[c].clears, allWins[c].runs)}`);
}
