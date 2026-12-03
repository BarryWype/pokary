import { bossById, mobById } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import { locationById, runRules } from '@/content/locations';
import { familyOfThreat, type FamilyId } from '@/content/families';

import { storyRules, ravineText } from '@/content/story';

import { answersMemberOf, type PartyMember } from '../expeditions/simulate';
import { createFight, outcome, step, type FightHero, type FightOutcome, type InputLog, type RoomFight } from '../fight/fight';
import { createRng } from '../generation/rng';
import { heroAnswers } from '../threats/answers';
import { threatPenalties } from '../threats/penalties';
import { familyCount, scoreBriefing } from '../threats/score';
import { hasPotionSlot, healingPotion, partyMember } from '../team/team';
import type { StoryState } from '../story';
import type { ActiveThreat, BossDef, MobDef, Roster, ThreatLevel } from '../types';
import { doorId, generateMap, neighbours, placeAllyRoom, placeGiftRoom, placeMarrowRoom, placeOneEye } from './generate';
import { bossLoot, endLoot, felledTreeLoot, fightLoot, lootRoom, rockfallLoot, sideRoomLoot, takeFinds } from './loot';
import type { Door, Reward, Room, RunHero, RunState } from './types';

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
 * map's furthest room becomes his; on a ravine run where Marrow waits, one
 * random eligible room becomes his (fed the story state). From the second
 * woods run, the first band 2 fight room is old one-eye, until he's beaten
 * once. `torchBonus` is a waiting torch bundle's torches (the workshop's).
 */
export function startRun(roster: Roster, squad: SquadSlot[], locationId: string, seed: string, wounds: Record<string, number> = {}, story?: StoryState, torchBonus = 0): RunState {
  const location = locationById[locationId];
  let map = generateMap(location, seed);
  if (locationId === 'huntingWoods' && story?.flags.tamsinHeard && !story.flags.tamsinRescued) {
    map = placeAllyRoom(map, [...storyRules.tamsinEnemies], { id: 'tamsin', hp: storyRules.tamsinHp });
  }
  const oneEyeDue = locationId === 'huntingWoods' && !!location.endless && !!story && story.flags.woodsFirstDone && !story.flags.oneEyeBeaten;
  if (oneEyeDue) map = placeOneEye(map, location.endless!);
  if (locationId === 'ravine' && story?.flags.ravineHeard && !story.flags.marrowRescued) {
    map = placeMarrowRoom(map, createRng(`${seed}|marrow`));
  }
  // The first woods run (none banked yet): a sure piece of the gift's family near the way in.
  const firstWoods = !!location.endless && !!story && !story.flags.woodsFirstDone;
  if (firstWoods) map = placeGiftRoom(map);
  return {
    version: 1,
    seed,
    map,
    visited: [map.start],
    at: map.start,
    torches: (location.torches ?? runRules.torches) + torchBonus,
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
    ...(location.endless ? { stretch: 1, depthBase: 0, firstWoods: firstWoods || undefined, oneEyeDue: oneEyeDue || undefined } : {}),
  };
}

/** Whether the party stands at an endless location's way deeper, free to go on. */
export const atWayDeeper = (run: RunState) => run.status === 'exploring' && !run.pending && run.map.rooms[run.at]?.type === 'deeper';

/**
 * Goes deeper (doc/design/endless-woods.md): the next stretch's map, its way in
 * as deep as the way deeper the party stood in. The squad, its HP, the torches,
 * the dark and the loot carry on; the campfire can be lit again at the next way
 * deeper. Refuses unless the party stands at the way deeper.
 */
export function goDeeper(run: RunState): RunState {
  // The first woods run is one stretch only: its far room is a way out, not a way deeper.
  if (!atWayDeeper(run) || run.firstWoods) return run;
  const location = locationById[run.map.locationId];
  const depthBase = run.map.rooms[run.at].depth ?? 0;
  const stretch = (run.stretch ?? 1) + 1;
  let map = generateMap(location, `${run.seed}|stretch${stretch}`, depthBase);
  // Old one-eye is due until beaten once: each new stretch's first band 2 fight room is his (flow fixes §9).
  if (run.oneEyeDue && location.endless) map = placeOneEye(map, location.endless);
  return { ...run, map, visited: [map.start], at: map.start, opened: [], keys: [], stretch, depthBase, campfire: false };
}

/**
 * What the campfire would cost and whether it can be lit now: once per way
 * deeper, with the meat in the run's loot. Free while the kitchen isn't open
 * (`freeBeforeKitchen`, flow fixes §7); never on the first woods run, whose far
 * room is a way out.
 */
export function campfireState(run: RunState, kitchenOpen = false) {
  const rules = locationById[run.map.locationId].endless;
  if (!rules) return { cost: 0, heal: 0, can: false };
  const meat = run.loot.materials.meat ?? 0;
  const cost = !kitchenOpen && rules.campfire.freeBeforeKitchen ? 0 : rules.campfire.meat;
  return { cost, heal: rules.campfire.heal, can: atWayDeeper(run) && !run.campfire && !run.firstWoods && meat >= cost };
}

/**
 * Lights the campfire at the way deeper: the run's meat pays for it (nothing
 * while the kitchen isn't open), and every standing hero gets the campfire's
 * share of their max HP back. A hero who is down stays down. Refuses when it
 * can't be lit (see campfireState).
 */
export function lightCampfire(run: RunState, roster: Roster, kitchenOpen = false): RunState {
  const { cost, heal, can } = campfireState(run, kitchenOpen);
  if (!can) return run;
  const members = runParty(run, roster);
  const heroes = run.heroes.map((h, i) => (h.out ? h : { ...h, hp: Math.min(members[i].maxHp, Math.round(h.hp + heal * members[i].maxHp)) }));
  const materials = { ...run.loot.materials, meat: (run.loot.materials.meat ?? 0) - cost };
  return { ...run, heroes, campfire: true, loot: { ...run.loot, materials } };
}

/**
 * Heads home from the first woods run's way out (flow fixes §6): the run ends
 * as won and banks everything. Refuses anywhere else.
 */
export function headHome(run: RunState): RunState {
  if (!run.firstWoods || !atWayDeeper(run)) return run;
  return { ...run, status: 'won', pending: null };
}

/** How many tags of a family the squad's standing heroes bring (class, gear and bonuses), as a threat of level 1 counts them. */
export function squadFamilyCount(run: RunState, roster: Roster, family: FamilyId): number {
  const answers = runParty(run, roster)
    .filter((_, i) => !run.heroes[i].out)
    .map((m) => heroAnswers(answersMemberOf(m)));
  return familyCount(answers, family, 1);
}

/** How deep the party has been on an endless run: the deepest room it walked into. */
export function deepest(run: RunState): number {
  const here = Math.max(0, ...run.visited.map((id) => run.map.rooms[id]?.depth ?? 0));
  return Math.max(here, run.depthBase ?? 0);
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
  // A story ally in the room (Tamsin up his tree) stays out of the fight: the squad fights the wolves alone.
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
    case 'rockfall': {
      // A rockfall: the Traps threat's wounds unless the squad answers it, then the stone to look over.
      const wounded = sprung(next, roster, room);
      const finds = rockfallLoot(room, location);
      return { ...wounded, loot: takeFinds(wounded.loot, finds), pending: { kind: 'loot', roomId: id, finds } };
    }
    case 'loot': {
      // A side room on a location with its own, better table (the ravine's purse) rolls that instead.
      const finds = room.sideRoom && location.rewards?.gold?.sideRoom ? sideRoomLoot(room, location) : lootRoom(room, location);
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
  // A rescued ally: won with him in the room, he's saved and his timber comes on top.
  const bonus = room.ally ? [{ kind: 'material' as const, id: 'timber' as const, amount: storyRules.tamsinTimber }] : [];
  // A Steal's robbery joins the run's loot like a drop.
  const stolen: Reward[] = [
    ...(result.stolen.gold > 0 ? [{ kind: 'gold' as const, amount: result.stolen.gold }] : []),
    ...result.stolen.consumables.map((itemId) => ({ kind: 'consumable' as const, itemId })),
  ];
  const won: RunState = {
    ...next,
    rescued: room.ally ? room.ally.id : next.rescued,
    visited: [...next.visited, roomId],
    at: roomId,
    keys: room.keyFor ? [...next.keys, room.keyFor] : next.keys,
    loot: takeFinds(takeFinds(takeFinds(next.loot, finds), bonus), stolen),
  };
  if (room.type === 'boss') {
    if (location.endLoot) return { ...won, status: 'won' };
    return { ...won, status: 'won', loot: takeFinds(won.loot, bossLoot(room, location)) };
  }
  return { ...won, pending: { kind: 'loot', roomId, finds, ...(stolen.length > 0 ? { stolen } : {}) } };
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

/**
 * The cries for help (act-one-part-3 §2): whether they sound as this room is
 * entered — a woods run with the ravine calling, the line not yet heard, and
 * `storyRules.criesAfterRooms` rooms explored (the way in doesn't count).
 * When they do, the caller sets the run's `cries` and the story's
 * `ravineHeard` at once, so a wipe afterwards can't miss the ravine.
 */
export function criesOnEnter(run: RunState, story: StoryState): boolean {
  return run.map.locationId === 'huntingWoods' && story.flags.ravineCalling && !story.flags.ravineHeard && !run.cries && run.visited.length - 1 >= storyRules.criesAfterRooms;
}

/** A threat's sockets as the map and fight show them: the family that answers it, the tags it needs and how many the squad has. */
export function threatSockets(run: RunState, roster: Roster, threats: ActiveThreat[]) {
  const answers = runParty(run, roster).map((m) => heroAnswers(answersMemberOf(m)));
  return threats.map((threat) => {
    const family = familyOfThreat(threat.id);
    return { threat, family, needed: threat.level, have: Math.min(threat.level, familyCount(answers, family, threat.level)) };
  });
}

// Marrow, hidden in the ravine (act-one-part-3 §4): his cries get louder as the
// party nears his unmarked room, and freeing him costs a torch.

/** The graph distance from the party's room to Marrow's, through open doors only — locked ones count as closed, so the hint never points through a door the party can't open yet. */
export function marrowDistance(run: RunState): number | null {
  const marrow = Object.values(run.map.rooms).find((room) => room.marrow);
  if (!marrow || run.status !== 'exploring') return null;
  const dist = new Map<string, number>([[run.at, 0]]);
  const queue = [run.at];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (id === marrow.id) return dist.get(id)!;
    for (const door of run.map.doors) {
      if (!passable(run, door)) continue;
      const next = door.a === id ? door.b : door.b === id ? door.a : null;
      if (next && !dist.has(next)) {
        dist.set(next, dist.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  return null;
}

/** The hint line under the map, by distance to Marrow's room (null when the party stands in it, he's far, or he's freed). */
export const marrowHint = (run: RunState): string | null => {
  const distance = marrowDistance(run);
  return distance && distance > 0 && distance <= 3 ? (ravineText.marrowHints[distance] ?? null) : null;
};

/**
 * Lures the wolves off Tamsin (flow fixes §4): spends `storyRules.tamsinLureMeat`
 * from the run's loot — no fight, no timber bonus, no fight XP — and he climbs
 * down: the room is cleared and he's rescued. The flag is set by the store as
 * soon as he's rescued, so a wipe afterwards keeps the rescue. Refuses (returns
 * the run unchanged) when the room isn't his or the run's meat is short.
 */
export function lureAlly(run: RunState, roomId: string): RunState {
  const room = run.map.rooms[roomId];
  if (!room?.ally || !canEnter(run, roomId)) return run;
  const meat = run.loot.materials.meat ?? 0;
  if (meat < storyRules.tamsinLureMeat) return run;
  const cleared = { ...room, type: 'nothing' as const, enemies: [], threats: [] as ActiveThreat[] };
  delete (cleared as Partial<Room>).ally;
  return {
    ...run,
    rescued: room.ally.id,
    visited: [...run.visited, roomId],
    at: roomId,
    map: { ...run.map, rooms: { ...run.map.rooms, [roomId]: cleared } },
    loot: { ...run.loot, materials: { ...run.loot.materials, meat: meat - storyRules.tamsinLureMeat } },
  };
}

/**
 * Frees Marrow from his cart: spends the torch (the dark rises if it was the
 * last, as any torch) and his room is done. The flag is set by the store as
 * soon as he's freed, so a wipe afterwards keeps the rescue. Refuses (returns
 * the run unchanged) when the party isn't in his room or has no torch.
 */
export function freeMarrow(run: RunState): RunState {
  const room = run.map.rooms[run.at];
  if (run.status !== 'exploring' || run.pending || !room.marrow || run.torches < storyRules.marrowTorchCost) return run;
  const torches = run.torches - storyRules.marrowTorchCost;
  const freed = { ...room };
  delete freed.marrow;
  return {
    ...run,
    torches,
    darkness: torches > 0 ? run.darkness : run.darkness + runRules.darknessPerRoom,
    rescued: 'marrow',
    map: { ...run.map, rooms: { ...run.map.rooms, [room.id]: freed } },
  };
}
