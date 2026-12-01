import { bossById, mobById } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import { locationById, runRules } from '@/content/locations';
import { familyOfThreat } from '@/content/families';

import { storyRules } from '@/content/story';

import { answersMemberOf, type PartyMember } from '../expeditions/simulate';
import { allyMember } from '../fight/ally';
import { createFight, outcome, step, type FightHero, type FightOutcome, type InputLog, type RoomFight } from '../fight/fight';
import { heroAnswers } from '../threats/answers';
import { threatPenalties } from '../threats/penalties';
import { familyCount, scoreBriefing } from '../threats/score';
import { hasPotionSlot, healingPotion, partyMember } from '../team/team';
import type { StoryState } from '../story';
import type { ActiveThreat, BossDef, MobDef, Roster, ThreatLevel } from '../types';
import { doorId, generateMap, neighbours, placeAllyRoom } from './generate';
import { bossLoot, endLoot, felledTreeLoot, fightLoot, lootRoom, takeFinds } from './loot';
import type { Door, Room, RunHero, RunState } from './types';

// The run through a location's map, room by room. Pure: every function takes
// a run and returns the next one.

export type SquadSlot = { heroId: string; row: RunHero['row'] };

const FIGHTS = new Set(['fight', 'boss']);
const BOSSES = new Set(['boss']);
export const isFightRoom = (room: Room) => FIGHTS.has(room.type);

const heroOf = (roster: Pick<Roster, 'heroes'>, heroId: string) => roster.heroes.find((h) => h.id === heroId)!;

/** Charges a hero's consumable slot holds. */
export function maxCharges(roster: Roster, heroId: string) {
  const itemId = heroOf(roster, heroId).equipment.consumable;
  if (!itemId) return 0;
  return healingPotion(itemId) ? fightRules.consumableCharges.potion : fightRules.consumableCharges.other;
}

/**
 * A new run: the location's map from the seed, the squad at their carried HP
 * (max HP minus their wounds, at least 0) with full consumables, standing at
 * the way in. On a woods run where Tamsin's been heard of but not rescued, the
 * map's furthest room becomes his (fed the story state).
 */
export function startRun(roster: Roster, squad: SquadSlot[], locationId: string, seed: string, wounds: Record<string, number> = {}, story?: StoryState): RunState {
  const location = locationById[locationId];
  let map = generateMap(location, seed);
  if (locationId === 'huntingWoods' && story?.flags.tamsinHeard && !story.flags.tamsinRescued) {
    map = placeAllyRoom(map, [...storyRules.tamsinEnemies], { id: 'tamsin', hp: storyRules.tamsinHp });
  }
  return {
    version: 1,
    seed,
    map,
    visited: [map.start],
    at: map.start,
    torches: location.torches ?? runRules.torches,
    darkness: 0,
    keys: [],
    opened: [],
    heroes: squad.map((slot) => {
      const hero = heroOf(roster, slot.heroId);
      return {
        heroId: slot.heroId,
        row: slot.row,
        hp: Math.max(0, partyMember(roster, hero).maxHp - (wounds[slot.heroId] ?? 0)),
        out: false,
        consumableCharges: maxCharges(roster, slot.heroId),
        potionLeft: hasPotionSlot(hero) && !!hero.equipment.potion,
      };
    }),
    carry: null,
    loot: { gold: 0, xp: 0, gear: [], consumables: {}, materials: {} },
    pending: null,
    status: 'exploring',
  };
}

/** The squad as fighters: their carried HP. */
export function runParty(run: RunState, roster: Roster): PartyMember[] {
  return run.heroes.map((h) => partyMember(roster, heroOf(roster, h.heroId), h.out ? 0 : h.hp));
}

const visited = (run: RunState, id: string) => run.visited.includes(id);

/** A door lets the party through: unlocked, a side door opened, a rubble door dug through, or the boss door with enough keys. */
export function passable(run: RunState, door: Door) {
  if (!door.lock) return true;
  if (door.lock === 'side' || door.lock === 'rubble') return run.opened.includes(doorId(door));
  return run.keys.length >= runRules.keysForBoss;
}

export type RoomKnowledge = 'visited' | 'frontier' | 'dark';

/**
 * What the party knows of each room: visited; frontier, next to a visited room
 * through any door (locked or not — there is a way on, but nothing is known of
 * what waits); dark otherwise. The layout itself stays hidden.
 */
export function knowledge(run: RunState): Record<string, RoomKnowledge> {
  const known: Record<string, RoomKnowledge> = Object.fromEntries(Object.keys(run.map.rooms).map((id) => [id, 'dark']));
  for (const id of run.visited) known[id] = 'visited';
  for (const id of run.visited) for (const next of neighbours(run.map.doors, id)) if (known[next] === 'dark') known[next] = 'frontier';
  return known;
}

/** The doors between the room and the visited rooms next to it. */
const doorsIn = (run: RunState, id: string) =>
  run.map.doors.filter((d) => (d.a === id && visited(run, d.b)) || (d.b === id && visited(run, d.a)));

/** Whether the party can walk into the room now: not visited, through an open door from a visited room. */
export function canEnter(run: RunState, id: string) {
  if (run.status !== 'exploring' || run.pending || visited(run, id)) return false;
  return doorsIn(run, id).some((d) => passable(run, d));
}

/** The locked door keeping the party out of a discovered room, if that's all that does. */
export function lockedDoor(run: RunState, id: string): Door | null {
  if (visited(run, id)) return null;
  const doors = doorsIn(run, id);
  if (doors.length === 0 || doors.some((d) => passable(run, d))) return null;
  return doors[0];
}

/** How a side door can be opened: by the squad's Cunning (Traps answered) or with one of the party's lockpicks. */
export function openings(run: RunState, roster: Roster, door: Door, lockpicks: number) {
  if (door.lock !== 'side') return { cunning: false, lockpick: false };
  const answers = runParty(run, roster).map((m) => heroAnswers(answersMemberOf(m)));
  const cunning = scoreBriefing({ threats: [{ id: 'traps', level: 1 }], restriction: null, opportunity: null }, answers).threats[0].state === 'met';
  return { cunning, lockpick: lockpicks > 0 };
}

/** Opens a door; a lockpick is spent by the caller (the profile owns the lockpicks). */
export function openDoor(run: RunState, roster: Roster, door: Door, how: 'cunning' | 'lockpick', lockpicks: number): RunState {
  const ways = openings(run, roster, door, lockpicks);
  if (!ways[how] || passable(run, door)) return run;
  return { ...run, opened: [...run.opened, doorId(door)] };
}

/** The torches digging through a rubble door costs: less with a standing Breaker in the squad. */
export function rubbleCost(run: RunState, roster: Roster, door: Door): number {
  const location = locationById[run.map.locationId];
  if (!location.caveIns || door.lock !== 'rubble') return 0;
  const standing = runParty(run, roster).filter((_, i) => !run.heroes[i].out);
  const answers = standing.map((m) => heroAnswers(answersMemberOf(m)));
  const breaker = familyCount(answers, 'breaker', 1) > 0;
  return breaker ? location.caveIns.rubbleTorchesBreaker : location.caveIns.rubbleTorches;
}

/**
 * Digs through a rubble door: takes the cost from the torches, and whatever
 * the torches can't pay deepens the dark by that much instead; then the door
 * is open. Refuses (returns the run unchanged) when it isn't a closed rubble door.
 */
export function digThrough(run: RunState, roster: Roster, door: Door): RunState {
  if (door.lock !== 'rubble' || passable(run, door)) return run;
  const cost = rubbleCost(run, roster, door);
  const paid = Math.min(cost, run.torches);
  return { ...run, torches: run.torches - paid, darkness: run.darkness + (cost - paid), opened: [...run.opened, doorId(door)] };
}

/** The room's threats, the location's exhaust threat raised by the rooms entered without a torch (Darkness in the caves). */
export function roomThreats(run: RunState, room: Room): ActiveThreat[] {
  if (run.darkness === 0 || !isFightRoom(room)) return room.threats;
  const exhaust = locationById[run.map.locationId].exhaustThreat ?? 'darkness';
  const raised = room.threats.find((t) => t.id === exhaust);
  const level = Math.min(3, (raised?.level ?? 0) + run.darkness) as ThreatLevel;
  return [...room.threats.filter((t) => t.id !== exhaust), { id: exhaust, level }];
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
  const party: FightHero[] = run.heroes.map((h, i) => ({ member: members[i], row: h.row, consumableCharges: h.consumableCharges, potionLeft: h.potionLeft }));
  // A story ally in the room fights beside the party, behind the back row.
  if (room.ally) party.push({ member: allyMember(room.ally.id, 'Tamsin', room.ally.hp), row: 'back', consumableCharges: 0, potionLeft: false });
  // A story map's X room (location.endRoom) ends the run like a boss, but fights as a normal room: the boss scales,
  // wind-ups and aura are for a pool's real boss, and stacked on the story map's own scale they left the camp hitting for 0.
  const isBoss = BOSSES.has(room.type) && !location.endRoom;
  const fight: RoomFight = { name: room.type, enemies: roomEnemies(room), isBoss, threats: roomThreats(run, room), tier: location.tier, restless: location.restless };
  return { party, room: fight, seed: room.seed, carry: run.carry ?? undefined };
}

const withHeroes = (run: RunState, update: (hero: RunHero, i: number) => RunHero): RunState => ({ ...run, heroes: run.heroes.map(update) });

/**
 * Drag a party card one place sideways in the map's strip (front row last, so
 * the rightmost card is the frontline); rows are assigned by position after the move.
 */
export function reorderParty(heroes: RunHero[], heroId: string, dir: 1 | -1): RunHero[] {
  const order = [...heroes].sort((a, b) => (a.row === 'front' ? 1 : 0) - (b.row === 'front' ? 1 : 0));
  const from = order.findIndex((h) => h.heroId === heroId);
  const to = Math.min(order.length - 1, Math.max(0, from + dir));
  if (from < 0 || to === from) return heroes;
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return order.map((h, i) => ({ ...h, row: (i === order.length - 1 ? 'front' : 'back') as RunHero['row'] }));
}

/** A trap's wounds on every standing hero, unless the squad's Cunning answers it; a trap never knocks anyone out. In the mine, a sprung cave-in also eats torches (the dark deepens by whatever the torches can't pay). */
function sprung(run: RunState, roster: Roster, room: Room): RunState {
  const members = runParty(run, roster);
  const answers = members.map((m) => heroAnswers(answersMemberOf(m)));
  const score = scoreBriefing({ threats: room.threats, restriction: null, opportunity: null }, answers).threats[0];
  const pct = threatPenalties(score).find((p) => p.kind === 'trapWounds')?.pct ?? 0;
  const reduce = Math.min(1, ...members.filter((_, i) => !run.heroes[i].out).flatMap((m) => m.abilities.flatMap((a) => (a.kind === 'trapReduce' ? [a.multiplier] : []))));
  const wounded = withHeroes(run, (h, i) => (h.out ? h : { ...h, hp: Math.max(1, Math.round(h.hp - pct * reduce * members[i].maxHp)) }));
  const caveIns = locationById[run.map.locationId].caveIns;
  if (!caveIns || pct <= 0) return wounded;
  const paid = Math.min(caveIns.trapTorches, wounded.torches);
  return { ...wounded, torches: wounded.torches - paid, darkness: wounded.darkness + (caveIns.trapTorches - paid), lastCaveIn: room.id };
}

/**
 * Walks into a room: a torch burns (or the dark deepens), then the room plays
 * out. A fight waits for its outcome; a choice waits for the player.
 */
export function enterRoom(run: RunState, roster: Roster, id: string): RunState {
  if (!canEnter(run, id)) return run;
  const room = run.map.rooms[id];
  const location = locationById[run.map.locationId];
  // Daylight: no torch burns and the dark never rises.
  const daylight = location.daylight === true;
  let next: RunState = {
    ...run,
    pending: null,
    torches: daylight ? run.torches : Math.max(0, run.torches - 1),
    darkness: daylight || run.torches > 0 ? run.darkness : run.darkness + runRules.darknessPerRoom,
    lastCaveIn: undefined,
  };
  if (isFightRoom(room)) return { ...next, pending: { kind: 'fight', roomId: id, from: run.at, inputs: [], tick: 0 } };
  next = { ...next, visited: [...next.visited, id], at: id };
  switch (room.type) {
    case 'trap':
      return sprung(next, roster, room);
    case 'loot': {
      const finds = lootRoom(room, location);
      return { ...next, loot: takeFinds(next.loot, finds), pending: { kind: 'loot', roomId: id, finds } };
    }
    case 'felledTree': {
      // A felled tree: no fight, just its timber to look over.
      const finds = felledTreeLoot(room, location);
      return { ...next, loot: takeFinds(next.loot, finds), pending: { kind: 'loot', roomId: id, finds } };
    }
    default:
      return next;
  }
}

/** Keeps the running fight's input log and the round it reached, so a fight the app lost can be replayed to there. */
export function recordInputs(run: RunState, inputs: InputLog, tick: number): RunState {
  return run.pending?.kind === 'fight' ? { ...run, pending: { ...run.pending, inputs, tick } } : run;
}

/**
 * The fight's outcome on the run. Won: the room is cleared, its key and loot
 * taken, its finds waiting to be looked over (the boss ends the run instead).
 * Lost: a wipe. Timeout: the party falls back.
 */
export function resolveFight(run: RunState, result: FightOutcome): RunState {
  if (run.pending?.kind !== 'fight') return run;
  const { roomId, from } = run.pending;
  const room = run.map.rooms[roomId];
  const location = locationById[run.map.locationId];
  const next: RunState = {
    ...run,
    pending: null,
    carry: result.carry,
    // The fight's party may hold a story ally after the squad; the run's heroes map by id.
    heroes: run.heroes.map((h) => ({ ...h, ...(result.heroes.find((r) => r.heroId === h.heroId) ?? {}) })),
  };
  if (result.result === 'lost') return { ...next, status: 'wiped' };
  if (result.result === 'timeout') return { ...next, at: from };
  // A story map's X room pays its fixed hoard instead of the fight's and the boss's loot.
  const finds = room.type === 'boss' && location.endLoot ? endLoot(room, location) : fightLoot(room, location);
  // A rescued ally: won with him in the room, he's saved either way; standing, he earns the timber on top.
  const allyStanding = room.ally ? (result.heroes.find((h) => h.heroId === room.ally!.id)?.out === false) : false;
  const bonus = room.ally && allyStanding ? [{ kind: 'material' as const, id: 'timber' as const, amount: storyRules.tamsinTimber }] : [];
  const won: RunState = {
    ...next,
    rescued: room.ally ? room.ally.id : next.rescued,
    visited: [...next.visited, roomId],
    at: roomId,
    keys: room.keyFor ? [...next.keys, room.keyFor] : next.keys,
    loot: takeFinds(takeFinds(next.loot, finds), bonus),
  };
  if (room.type === 'boss') {
    if (location.endLoot) return { ...won, status: 'won' };
    return { ...won, status: 'won', loot: takeFinds(won.loot, bossLoot(room, location)) };
  }
  return { ...won, pending: { kind: 'loot', roomId, finds } };
}

/** Plays the room's fight to its end with no player input (every hero as the squad set them). */
export function autoFight(run: RunState, roster: Roster, id: string): FightOutcome {
  const { party, room, seed, carry } = roomFight(run, roster, id);
  const state = createFight(party, room, seed, carry);
  while (!state.done) step(state);
  return outcome(state)!;
}

/** Done with a loot room's or a won fight's finds: back to the map. */
export const closeRoom = (run: RunState): RunState => (run.pending?.kind === 'loot' ? { ...run, pending: null } : run);

/** Leaves the location from a cleared room, keeping the loot. */
export function leave(run: RunState): RunState {
  if (run.status !== 'exploring' || run.pending) return run;
  return { ...run, status: 'left', pending: null };
}

/** A threat's sockets as the map and fight show them: the family that answers it, the tags it needs and how many the squad has. */
export function threatSockets(run: RunState, roster: Roster, threats: ActiveThreat[]) {
  const answers = runParty(run, roster).map((m) => heroAnswers(answersMemberOf(m)));
  return threats.map((threat) => {
    const family = familyOfThreat(threat.id);
    return { threat, family, needed: threat.level, have: Math.min(threat.level, familyCount(answers, family, threat.level)) };
  });
}
