import { bossById, mobById } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import { locationById, runRules, lootRules } from '@/content/locations';
import { roomEventById } from '@/content/roomEvents';
import { families, familyOfThreat, type FamilyId } from '@/content/families';

import { answersMemberOf, type PartyMember } from '../expeditions/simulate';
import { createFight, outcome, step, type FightHero, type FightOutcome, type InputLog, type RoomFight } from '../fight/fight';
import { familyCountsOf, familyLevels } from '../families/families';
import { createRng } from '../generation/rng';
import { heroAnswers } from '../threats/answers';
import { threatPenalties } from '../threats/penalties';
import { familyCount, scoreBriefing } from '../threats/score';
import { hasPotionSlot, healingPotion, partyMember } from '../team/team';
import type { ActiveThreat, BossDef, MobDef, Roster, ThreatLevel } from '../types';
import { doorId, generateMap, neighbours } from './generate';
import { bossLoot, cacheLoot, fightLoot, rewardOptions } from './loot';
import type { Boon, Door, Room, RunHero, RunState } from './types';

// The run through a location's map, room by room. Pure: every function takes
// a run and returns the next one.

export type SquadSlot = { heroId: string; row: RunHero['row']; auto: boolean };

const FIGHTS = new Set(['fight', 'elite', 'miniBoss', 'gatekeeper', 'boss']);
const BOSSES = new Set(['miniBoss', 'gatekeeper', 'boss']);
export const isFightRoom = (room: Room) => FIGHTS.has(room.type);

const heroOf = (roster: Pick<Roster, 'heroes'>, heroId: string) => roster.heroes.find((h) => h.id === heroId)!;

/** Charges a hero's consumable slot holds. */
export function maxCharges(roster: Roster, heroId: string) {
  const itemId = heroOf(roster, heroId).equipment.consumable;
  if (!itemId) return 0;
  return healingPotion(itemId) ? fightRules.consumableCharges.potion : fightRules.consumableCharges.other;
}

/** A new run: the location's map from the seed, the squad at full HP with full consumables, standing at the way in. */
export function startRun(roster: Roster, squad: SquadSlot[], locationId: string, seed: string): RunState {
  const map = generateMap(locationById[locationId], seed);
  return {
    version: 1,
    seed,
    map,
    visited: [map.start],
    at: map.start,
    torches: runRules.torches,
    darkness: 0,
    keys: [],
    opened: [],
    lockpicks: 0,
    heroes: squad.map((slot) => {
      const hero = heroOf(roster, slot.heroId);
      return {
        ...slot,
        hp: partyMember(roster, hero).maxHp,
        out: false,
        consumableCharges: maxCharges(roster, slot.heroId),
        potionLeft: hasPotionSlot(hero) && !!hero.equipment.potion,
      };
    }),
    carry: null,
    boons: [],
    loot: { gold: 0, xp: 0, gear: [], consumables: {} },
    pending: null,
    status: 'exploring',
  };
}

/** The squad as fighters: their carried HP, and the shrines' boons on the first hero. */
export function runParty(run: RunState, roster: Roster): PartyMember[] {
  return run.heroes.map((h, i) => {
    const member = partyMember(roster, heroOf(roster, h.heroId), h.out ? 0 : h.hp);
    if (i > 0 || run.boons.length === 0) return member;
    return { ...member, familyTags: [...member.familyTags, ...run.boons.map((b) => ({ family: b.family, count: 1, source: 'gear' as const }))] };
  });
}

/** The squad's level in a family, boons included. */
export function partyFamilyLevel(run: RunState, roster: Roster, family: FamilyId) {
  return familyLevels(familyCountsOf(runParty(run, roster).flatMap((m) => m.familyTags)))[family] ?? 0;
}

const visited = (run: RunState, id: string) => run.visited.includes(id);

/** A door lets the party through: unlocked, a side door opened, or the boss door with enough keys. */
export function passable(run: RunState, door: Door) {
  if (!door.lock) return true;
  if (door.lock === 'side') return run.opened.includes(doorId(door));
  return run.keys.length >= runRules.keysForBoss;
}

export type RoomKnowledge = 'visited' | 'discovered' | 'revealed' | 'dark';

/**
 * What the party knows of each room: visited; discovered, next to a visited
 * room (locked doors show the room beyond); revealed, one step further with
 * Watch 2; dark otherwise.
 */
export function knowledge(run: RunState, watch: number): Record<string, RoomKnowledge> {
  const known: Record<string, RoomKnowledge> = Object.fromEntries(Object.keys(run.map.rooms).map((id) => [id, 'dark']));
  for (const id of run.visited) known[id] = 'visited';
  for (const id of run.visited) for (const next of neighbours(run.map.doors, id)) if (known[next] === 'dark') known[next] = 'discovered';
  if (watch >= 2) {
    for (const id of Object.keys(known).filter((k) => known[k] === 'discovered')) {
      for (const next of neighbours(run.map.doors, id)) if (known[next] === 'dark') known[next] = 'revealed';
    }
  }
  return known;
}

/** The doors between the room and the visited rooms next to it. */
const doorsIn = (run: RunState, id: string) =>
  run.map.doors.filter((d) => (d.a === id && visited(run, d.b)) || (d.b === id && visited(run, d.a)));

/** Whether the party can walk into the room now: not visited, through an open door from a visited room. */
export function canEnter(run: RunState, id: string) {
  if (run.status !== 'exploring' || (run.pending && run.pending.kind !== 'pedlar') || visited(run, id)) return false;
  return doorsIn(run, id).some((d) => passable(run, d));
}

/** The locked door keeping the party out of a discovered room, if that's all that does. */
export function lockedDoor(run: RunState, id: string): Door | null {
  if (visited(run, id)) return null;
  const doors = doorsIn(run, id);
  if (doors.length === 0 || doors.some((d) => passable(run, d))) return null;
  return doors[0];
}

/** How a side door can be opened: by the squad's Cunning (Traps answered) or with a lockpick. */
export function openings(run: RunState, roster: Roster, door: Door) {
  if (door.lock !== 'side') return { cunning: false, lockpick: false };
  const answers = runParty(run, roster).map((m) => heroAnswers(answersMemberOf(m)));
  const cunning = scoreBriefing({ threats: [{ id: 'traps', level: 1 }], restriction: null, opportunity: null }, answers).threats[0].state === 'met';
  return { cunning, lockpick: run.lockpicks > 0 };
}

export function openDoor(run: RunState, roster: Roster, door: Door, how: 'cunning' | 'lockpick'): RunState {
  const ways = openings(run, roster, door);
  if (!ways[how] || passable(run, door)) return run;
  return { ...run, opened: [...run.opened, doorId(door)], lockpicks: run.lockpicks - (how === 'lockpick' ? 1 : 0) };
}

/** The room's threats, Darkness raised by the rooms entered without a torch. */
export function roomThreats(run: RunState, room: Room): ActiveThreat[] {
  if (run.darkness === 0 || !isFightRoom(room)) return room.threats;
  const dark = room.threats.find((t) => t.id === 'darkness');
  const level = Math.min(3, (dark?.level ?? 0) + run.darkness) as ThreatLevel;
  return [...room.threats.filter((t) => t.id !== 'darkness'), { id: 'darkness', level }];
}

/** A room's enemies, scaled for it, the leader first. */
export function roomEnemies(room: Room): (MobDef | BossDef)[] {
  return room.enemies.map((id) => {
    const def = mobById[id] ?? bossById[id];
    return room.scale === 1 ? def : { ...def, hp: Math.round(def.hp * room.scale), damage: Math.round(def.damage * room.scale) };
  });
}

/** Everything `createFight` needs for the room. */
export function roomFight(run: RunState, roster: Roster, id: string) {
  const room = run.map.rooms[id];
  const location = locationById[run.map.locationId];
  const members = runParty(run, roster);
  const party: FightHero[] = run.heroes.map((h, i) => ({ member: members[i], row: h.row, auto: h.auto, consumableCharges: h.consumableCharges, potionLeft: h.potionLeft }));
  const fight: RoomFight = { name: room.type, enemies: roomEnemies(room), isBoss: BOSSES.has(room.type), threats: roomThreats(run, room), tier: location.tier };
  return { party, room: fight, seed: room.seed, carry: run.carry ?? undefined };
}

const withHeroes = (run: RunState, update: (hero: RunHero, i: number) => RunHero): RunState => ({ ...run, heroes: run.heroes.map(update) });

/** Heals the squad by a share of max HP; the fallen stay down unless `revive`. */
function healed(run: RunState, roster: Roster, pct: number, revive = 0): RunState {
  const members = runParty(run, roster);
  return withHeroes(run, (h, i) => {
    const max = members[i].maxHp;
    if (h.out) return revive > 0 ? { ...h, out: false, hp: Math.max(1, Math.round(revive * max)) } : h;
    return { ...h, hp: Math.min(max, Math.round(h.hp + pct * max)) };
  });
}

/** A trap's wounds on every standing hero, unless the squad's Cunning answers it; a trap never knocks anyone out. */
function sprung(run: RunState, roster: Roster, room: Room): RunState {
  const members = runParty(run, roster);
  const answers = members.map((m) => heroAnswers(answersMemberOf(m)));
  const score = scoreBriefing({ threats: room.threats, restriction: null, opportunity: null }, answers).threats[0];
  const pct = threatPenalties(score).find((p) => p.kind === 'trapWounds')?.pct ?? 0;
  const reduce = Math.min(1, ...members.filter((_, i) => !run.heroes[i].out).flatMap((m) => m.abilities.flatMap((a) => (a.kind === 'trapReduce' ? [a.multiplier] : []))));
  return withHeroes(run, (h, i) => (h.out ? h : { ...h, hp: Math.max(1, Math.round(h.hp - pct * reduce * members[i].maxHp)) }));
}

const shrineBoons = (room: Room): Boon[] => {
  const rng = createRng(`${room.seed}|boons`);
  const pool = families.filter((f) => f.kind === 'threat').map((f) => f.id);
  return [0, 1].map(() => ({ kind: 'tag' as const, family: pool.splice(rng.int(0, pool.length - 1), 1)[0] }));
};

/**
 * Walks into a room: a torch burns (or the dark deepens), then the room plays
 * out. A fight waits for its outcome; a choice waits for the player.
 */
export function enterRoom(run: RunState, roster: Roster, id: string): RunState {
  if (!canEnter(run, id)) return run;
  const room = run.map.rooms[id];
  const location = locationById[run.map.locationId];
  let next: RunState = {
    ...run,
    pending: null,
    torches: Math.max(0, run.torches - 1),
    darkness: run.torches > 0 ? run.darkness : run.darkness + runRules.darknessPerRoom,
  };
  if (isFightRoom(room)) return { ...next, pending: { kind: 'fight', roomId: id, from: run.at, inputs: [], round: 0 } };
  next = { ...next, visited: [...next.visited, id], at: id };
  switch (room.type) {
    case 'trap':
      return sprung(next, roster, room);
    case 'camp':
      return withHeroes(healed(next, roster, runRules.campHeal, runRules.campReviveHp), (h) => ({ ...h, consumableCharges: maxCharges(roster, h.heroId), potionLeft: hasPotionSlot(heroOf(roster, h.heroId)) && !!heroOf(roster, h.heroId).equipment.potion }));
    case 'cache': {
      const loot = cacheLoot(room, location.tier);
      return { ...next, loot: { ...next.loot, gold: next.loot.gold + loot.gold, gear: [...next.loot.gear, ...loot.gear] } };
    }
    case 'shrine':
      return { ...next, pending: { kind: 'boon', roomId: id, options: shrineBoons(room) } };
    case 'event':
      return { ...next, pending: { kind: 'event', roomId: id, eventId: room.eventId! } };
    case 'pedlar':
      return { ...next, pending: { kind: 'pedlar', roomId: id } };
    default:
      return next;
  }
}

/** Keeps the running fight's input log and the round it reached, so a fight the app lost can be replayed to there. */
export function recordInputs(run: RunState, inputs: InputLog, round: number): RunState {
  return run.pending?.kind === 'fight' ? { ...run, pending: { ...run.pending, inputs, round } } : run;
}

/**
 * The fight's outcome on the run. Won: the room is cleared, its loot taken,
 * its key or its rewards waiting. Lost: a wipe. Timeout: the party falls back.
 */
export function resolveFight(run: RunState, result: FightOutcome): RunState {
  if (run.pending?.kind !== 'fight') return run;
  const { roomId, from } = run.pending;
  const room = run.map.rooms[roomId];
  const tier = locationById[run.map.locationId].tier;
  const next: RunState = {
    ...run,
    pending: null,
    carry: result.carry,
    heroes: run.heroes.map((h, i) => ({ ...h, ...result.heroes[i] })),
  };
  if (result.result === 'lost') return { ...next, status: 'wiped' };
  if (result.result === 'timeout') return { ...next, at: from };
  const { gold, xp } = fightLoot(room);
  const won: RunState = {
    ...next,
    visited: [...next.visited, roomId],
    at: roomId,
    keys: room.keyFor ? [...next.keys, room.keyFor] : next.keys,
    loot: { ...next.loot, gold: next.loot.gold + gold, xp: next.loot.xp + xp },
  };
  if (room.type === 'boss') return { ...won, status: 'won', loot: { ...won.loot, gear: [...won.loot.gear, ...bossLoot(room, tier).gear] } };
  if (room.type === 'elite' || room.type === 'miniBoss' || room.type === 'gatekeeper') {
    return { ...won, pending: { kind: 'reward', roomId, options: rewardOptions(room, tier) } };
  }
  return won;
}

/** Plays the room's fight to its end with no player input (every hero as the squad set them). */
export function autoFight(run: RunState, roster: Roster, id: string): FightOutcome {
  const { party, room, seed, carry } = roomFight(run, roster, id);
  const state = createFight(party, room, seed, carry);
  while (!state.done) step(state);
  return outcome(state)!;
}

export function pickReward(run: RunState, index: number): RunState {
  if (run.pending?.kind !== 'reward') return run;
  const reward = run.pending.options[index];
  if (!reward) return run;
  const loot = { ...run.loot };
  if (reward.kind === 'gear') loot.gear = [...loot.gear, reward.piece];
  else if (reward.kind === 'gold') loot.gold += reward.amount;
  else loot.consumables = { ...loot.consumables, [reward.itemId]: (loot.consumables[reward.itemId] ?? 0) + 1 };
  return { ...run, loot, pending: null };
}

export function pickBoon(run: RunState, index: number): RunState {
  if (run.pending?.kind !== 'boon' || !run.pending.options[index]) return run;
  return { ...run, boons: [...run.boons, run.pending.options[index]], pending: null };
}

/** An event's choice; one that needs gold the run lacks does nothing. */
export function chooseEvent(run: RunState, roster: Roster, index: number): RunState {
  if (run.pending?.kind !== 'event') return run;
  const room = run.map.rooms[run.pending.roomId];
  const choice = roomEventById[run.pending.eventId].choices[index];
  if (!choice || (choice.needsGold ?? 0) > run.loot.gold) return run;
  let next: RunState = { ...run, pending: null };
  for (const effect of choice.effects) {
    if (effect.kind === 'heal') next = healed(next, roster, effect.pct);
    else if (effect.kind === 'hurt') next = healed(next, roster, -effect.pct);
    else if (effect.kind === 'gold') next = { ...next, loot: { ...next.loot, gold: Math.max(0, next.loot.gold + effect.amount) } };
    else if (effect.kind === 'torches') next = { ...next, torches: next.torches + effect.amount };
    else if (effect.kind === 'charges') next = withHeroes(next, (h) => ({ ...h, consumableCharges: h.consumableCharges + (maxCharges(roster, h.heroId) > 0 ? effect.amount : 0) }));
    else next = { ...next, boons: [...next.boons, shrineBoons(room)[0]] };
  }
  return next;
}

/** The pedlar sells a potion charge (to a hero carrying a healing potion) or a lockpick, for the run's gold. */
export function buy(run: RunState, roster: Roster, what: 'potion' | 'lockpick', heroId?: string): RunState {
  if (run.pending?.kind !== 'pedlar') return run;
  const price = lootRules.pedlar[what];
  if (run.loot.gold < price) return run;
  const paid = { ...run, loot: { ...run.loot, gold: run.loot.gold - price } };
  if (what === 'lockpick') return { ...paid, lockpicks: paid.lockpicks + 1 };
  const hero = run.heroes.find((h) => h.heroId === heroId);
  const itemId = hero && heroOf(roster, hero.heroId).equipment.consumable;
  if (!hero || !itemId || !healingPotion(itemId)) return run;
  return withHeroes(paid, (h) => (h.heroId === heroId ? { ...h, consumableCharges: h.consumableCharges + 1 } : h));
}

/** Done with the pedlar: back to the map. */
export const closeRoom = (run: RunState): RunState => (run.pending?.kind === 'pedlar' ? { ...run, pending: null } : run);

/** Leaves the location from a cleared room, keeping the loot. */
export function leave(run: RunState): RunState {
  if (run.status !== 'exploring' || (run.pending && run.pending.kind !== 'pedlar')) return run;
  return { ...run, status: 'left', pending: null };
}

export type Danger = 'safe' | 'risky' | 'deadly';

/** The danger band of a fighting room for the squad as it stands: the share of simulated fights it wins. */
export function danger(run: RunState, roster: Roster, id: string): Danger | null {
  const room = run.map.rooms[id];
  if (!isFightRoom(room)) return null;
  const { party, room: fight, carry } = roomFight(run, roster, id);
  let wins = 0;
  for (let i = 0; i < runRules.danger.samples; i++) {
    const state = createFight(party, fight, `${room.seed}|odds|${i}`, carry);
    while (!state.done) step(state);
    if (outcome(state)!.result === 'won') wins++;
  }
  const share = wins / runRules.danger.samples;
  return share >= runRules.danger.safe ? 'safe' : share >= runRules.danger.risky ? 'risky' : 'deadly';
}

export type RoomPreview = {
  type: Room['type'];
  /** Exact with Watch 1: each enemy with its count; otherwise the likely ones, a decoy among them. */
  enemies: { id: string; name: string; count: number | null }[];
  exact: boolean;
  threats: ActiveThreat[];
  locked: Door['lock'] | null;
};

/** What the map shows of a discovered or revealed room. */
export function preview(run: RunState, id: string, watch: number): RoomPreview {
  const room = run.map.rooms[id];
  const exact = watch >= 1;
  const nameOf = (mobId: string) => (mobById[mobId] ?? bossById[mobId]).name;
  const counts = new Map<string, number>();
  for (const mobId of room.enemies) counts.set(mobId, (counts.get(mobId) ?? 0) + 1);
  const ids = exact ? [...counts.keys()] : [...new Set([...counts.keys(), ...(room.decoy ? [room.decoy] : [])])].sort();
  return {
    type: room.type,
    enemies: ids.map((mobId) => ({ id: mobId, name: nameOf(mobId), count: exact ? counts.get(mobId)! : null })),
    exact,
    threats: roomThreats(run, room),
    locked: lockedDoor(run, id)?.lock ?? null,
  };
}

/** The squad's Watch level: scouting (see the brief's "Scouting"). */
export const watchLevel = (run: RunState, roster: Roster) => partyFamilyLevel(run, roster, 'watch');

/** A threat's sockets as the map and fight show them: the family that answers it, the tags it needs and how many the squad has. */
export function threatSockets(run: RunState, roster: Roster, threats: ActiveThreat[]) {
  const answers = runParty(run, roster).map((m) => heroAnswers(answersMemberOf(m)));
  return threats.map((threat) => {
    const family = familyOfThreat(threat.id);
    return { threat, family, needed: threat.level, have: Math.min(threat.level, familyCount(answers, family, threat.level)) };
  });
}
