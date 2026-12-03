import { fightRules } from '@/content/fight';
import { locationById, runRules } from '@/content/locations';

import type { FightOutcome } from '../fight/fight';
import { heroOffer } from '../roster/recruit';
import type { Roster } from '../types';
import { neighbours } from './generate';
import {
  canEnter,
  closeRoom,
  enterRoom,
  knowledge,
  leave,
  lockedDoor,
  openDoor,
  openings,
  reorderParty,
  resolveFight,
  roomFight,
  roomThreats,
  runParty,
  startRun,
  type SquadSlot,
} from './run';
import type { Room, RunState } from './types';

const offer = heroOffer('run-test');
const roster: Roster = { heroes: offer.map((r) => r.hero), gear: offer.flatMap((r) => r.gear) };
const byClass = (classId: string) => offer.find((r) => r.hero.classId === classId)!.hero.id;
const squad = (classes = ['warrior', 'cleric', 'thief']): SquadSlot[] =>
  classes.map((c, i) => ({ heroId: byClass(c), row: i === 0 ? 'front' : 'back' }));
const fresh = (classes?: string[]) => startRun(roster, squad(classes), 'cave', 'run-seed');
const rooms = (run: RunState, type: Room['type']) => Object.values(run.map.rooms).filter((r) => r.type === type);
/** The run standing in `ids` as cleared rooms, the party in the last one. */
const clearedUpTo = (run: RunState, ids: string[]): RunState => ({ ...run, visited: [...new Set([...run.visited, ...ids])], at: ids[ids.length - 1] ?? run.at });
const outerIds = (run: RunState) => Object.values(run.map.rooms).filter((r) => r.zone === 'outer').map((r) => r.id);
const won = (run: RunState): FightOutcome => ({
  result: 'won',
  rounds: 5,
  ticks: 40,
  heroes: run.heroes.map((h) => ({ heroId: h.heroId, hp: h.hp, out: false, consumableCharges: h.consumableCharges, potionLeft: h.potionLeft })),
  carry: { specialsSpent: [], lastStands: [], runOnce: [], raised: [], raisedFor: [], parleyed: false, calmed: false, fightsSeen: 1 },
  encounter: {} as FightOutcome['encounter'],
  extraLootRolls: 0,
  stolen: { gold: 0, consumables: [] },
});

describe('starting a run', () => {
  it('stands the squad at the way in, at full HP, with 12 torches and full consumables', () => {
    const run = fresh();
    expect(run.visited).toEqual([run.map.start]);
    expect(run.torches).toBe(runRules.torches);
    expect(run.heroes.map((h) => h.hp)).toEqual(runParty(run, roster).map((m) => m.maxHp));
    expect(run.heroes.map((h) => h.consumableCharges)).toEqual([2, 2, 2].map(() => fightRules.consumableCharges.potion));
  });

  it('starts each hero at their carried HP: max HP minus their wounds, clamped at 0', () => {
    const warrior = byClass('warrior');
    const maxHp = runParty(fresh(), roster).find((m) => m.heroId === warrior)!.maxHp;
    const wounded = startRun(roster, squad(), 'cave', 'run-seed', { [warrior]: 5 });
    expect(wounded.heroes.find((h) => h.heroId === warrior)!.hp).toBe(maxHp - 5);
    const down = startRun(roster, squad(), 'cave', 'run-seed', { [warrior]: 9999 });
    expect(down.heroes.find((h) => h.heroId === warrior)!.hp).toBe(0);
  });

  it('a daylight location never burns a torch and the dark never rises', () => {
    const run = startRun(roster, squad(), 'goblinTrail', 'trail-seed');
    expect(locationById.goblinTrail.daylight).toBe(true);
    const next = Object.values(run.map.rooms).find((r) => canEnter(run, r.id))!;
    const after = enterRoom(run, roster, next.id);
    expect(after.torches).toBe(run.torches);
    expect(after.darkness).toBe(0);
  });

  it('a story map’s camp pays its fixed hoard instead of the boss loot, and wins the run', () => {
    const run = startRun(roster, squad(), 'goblinTrail', 'trail-seed');
    const camp = Object.values(run.map.rooms).find((r) => r.type === 'boss')!;
    expect(camp.enemies).toEqual(['goblinRaidLeader', 'goblinRunt', 'goblinRunt']);
    expect(camp.scale).toBeCloseTo((locationById.goblinTrail.enemyScale ?? 1) * (locationById.goblinTrail.endRoom!.scale ?? 1));
    const fighting = { ...run, pending: { kind: 'fight' as const, roomId: camp.id, from: run.at, inputs: [], tick: 0 } };
    const resolved = resolveFight(fighting, won(fighting));
    expect(resolved.status).toBe('won');
    expect(resolved.loot.gold).toBe(25);
    expect(resolved.loot.consumables.healingPotion).toBe(1);
    expect(resolved.loot.gear).toHaveLength(1);
    expect(resolved.loot.xp).toBeGreaterThan(0);
    // The cellar’s camp: 5 gold, no items.
    const cellar = startRun(roster, squad(), 'tavernCellar', 'cellar-seed');
    const cellarCamp = Object.values(cellar.map.rooms).find((r) => r.type === 'boss')!;
    expect(cellarCamp.enemies).toEqual(['goblinRunt', 'goblinRunt']);
    const cellarFight = { ...cellar, pending: { kind: 'fight' as const, roomId: cellarCamp.id, from: cellar.at, inputs: [], tick: 0 } };
    const cellarWon = resolveFight(cellarFight, won(cellarFight));
    expect(cellarWon.status).toBe('won');
    expect(cellarWon.loot.gold).toBe(5);
    expect(cellarWon.loot.consumables).toEqual({});
  });

  it('a story map’s camp fights as a normal room, so the trail’s camp still hits back', () => {
    const run = startRun(roster, squad(), 'goblinTrail', 'trail-seed');
    const camp = Object.values(run.map.rooms).find((r) => r.type === 'boss')!;
    const { room } = roomFight(run, roster, camp.id);
    expect(room.isBoss).toBe(false);
    // Every camp enemy deals at least 1 after the fight's damage scale; the raid leader hits hardest.
    const dealt = room.enemies.map((e) => Math.round(e.damage * fightRules.enemyDamageScale));
    expect(Math.min(...dealt)).toBeGreaterThanOrEqual(1);
    expect(dealt[0]).toBe(Math.max(...dealt));
    // A pool's real boss keeps the boss treatment.
    const cave = startRun(roster, squad(), 'cave', 'run-seed');
    const bossRoom = Object.values(cave.map.rooms).find((r) => r.type === 'boss')!;
    expect(roomFight(cave, roster, bossRoom.id).room.isBoss).toBe(true);
  });
});

describe('reordering the party strip', () => {
  it('moves a card one place sideways and makes the rightmost card the frontline', () => {
    const run = fresh(); // warrior front, cleric and thief back; the strip shows back row first: [cleric, thief, warrior]
    const [w, c, t] = run.heroes.map((h) => h.heroId);
    // Drag the front card (rightmost) one place left: it lands between the two back cards.
    const moved = reorderParty(run.heroes, w, -1);
    expect(moved.map((h) => h.heroId)).toEqual([c, w, t]);
    expect(moved.map((h) => h.row)).toEqual(['back', 'back', 'front']);
    // Drag the leftmost card one place right.
    const moved2 = reorderParty(run.heroes, c, 1);
    expect(moved2.map((h) => h.heroId)).toEqual([t, c, w]);
    expect(moved2.map((h) => h.row)).toEqual(['back', 'back', 'front']);
    // Unknown hero or a move past the end leaves the party unchanged.
    expect(reorderParty(run.heroes, 'nope', 1)).toBe(run.heroes);
    expect(reorderParty(run.heroes, w, 1)).toBe(run.heroes);
  });
});

describe('fog of war', () => {
  it('shows only the visited rooms and the frontier next to them; the rest stays dark', () => {
    const run = fresh();
    const known = knowledge(run);
    const next = neighbours(run.map.doors, run.map.start);
    expect(next.length).toBeGreaterThan(0);
    expect(next.every((id) => known[id] === 'frontier')).toBe(true);
    const dark = Object.keys(known).filter((id) => known[id] === 'dark');
    expect(dark.length).toBe(Object.keys(run.map.rooms).length - 1 - next.length);
    // Nothing about an unvisited room is known: no type, no enemies, no threats.
    expect(Object.values(known).every((k) => k === 'visited' || k === 'frontier' || k === 'dark')).toBe(true);
  });

  it('keeps the deep half dark until the gatekeeper falls', () => {
    const run = clearedUpTo(fresh(), outerIds(fresh()));
    const gate = Object.values(run.map.rooms).find((r) => r.zone === 'gate')!;
    const deep = Object.values(run.map.rooms).filter((r) => r.zone.startsWith('wing') || r.zone === 'antechamber' || r.zone === 'boss');
    expect(deep.every((r) => knowledge(run)[r.id] === 'dark')).toBe(true);
    expect(canEnter(run, gate.id)).toBe(true);
    const past = clearedUpTo(run, [gate.id]);
    expect(neighbours(past.map.doors, gate.id).filter((id) => !past.visited.includes(id)).every((id) => canEnter(past, id))).toBe(true);
  });
});

describe('walking in', () => {
  it('enters any frontier room, burns a torch, and deepens the dark once the torches are out', () => {
    const run = fresh();
    const next = neighbours(run.map.doors, run.map.start)[0];
    const far = Object.keys(run.map.rooms).find((id) => knowledge(run)[id] === 'dark')!;
    expect(canEnter(run, far)).toBe(false);
    const entered = enterRoom(run, roster, next);
    expect(entered.torches).toBe(runRules.torches - 1);
    const dark = enterRoom({ ...run, torches: 0 }, roster, next);
    expect(dark.darkness).toBe(runRules.darknessPerRoom);
    const fight = rooms(run, 'fight')[0];
    expect(roomThreats({ ...run, darkness: 2 }, fight).find((t) => t.id === 'darkness')!.level).toBeGreaterThanOrEqual(2);
  });

  it('takes a loot room’s finds and waits on them before the map again', () => {
    const base = fresh();
    const door = base.map.doors.find((d) => !d.lock && base.map.rooms[d.a].type === 'loot' && base.map.rooms[d.b].zone === 'outer')!;
    const lootRoom = base.map.rooms[door.a];
    const via = door.b;
    const there = clearedUpTo(base, [via]);
    expect(canEnter(there, lootRoom.id)).toBe(true);
    const entered = enterRoom(there, roster, lootRoom.id);
    expect(entered.pending).toMatchObject({ kind: 'loot', roomId: lootRoom.id });
    const pending = entered.pending!;
    expect(pending.kind === 'loot' && pending.finds.some((f) => f.kind === 'gold')).toBe(true);
    expect(entered.loot.gold).toBeGreaterThan(base.loot.gold);
    expect(canEnter(entered, neighbours(base.map.doors, lootRoom.id).find((id) => id !== via)!)).toBe(false);
    expect(closeRoom(entered).pending).toBeNull();
  });

  it('waits on a fight room’s fight, then clears it, pays gold and XP, and shows the finds before the map', () => {
    const run = fresh();
    const room = neighbours(run.map.doors, run.map.start).map((id) => run.map.rooms[id]).find((r) => r.type === 'fight')!;
    const entered = enterRoom(run, roster, room.id);
    expect(entered.pending).toMatchObject({ kind: 'fight', roomId: room.id, from: run.map.start });
    expect(canEnter(entered, neighbours(run.map.doors, run.map.start).find((id) => id !== room.id)!)).toBe(false);
    const after = resolveFight(entered, won(entered));
    expect(after.visited).toContain(room.id);
    expect(after.loot.gold).toBeGreaterThan(0);
    expect(after.loot.xp).toBeGreaterThan(0);
    expect(after.pending).toMatchObject({ kind: 'loot', roomId: room.id });
    const finds = after.pending!.kind === 'loot' ? after.pending!.finds : [];
    expect(finds.filter((f) => f.kind === 'gold').map((f) => f.kind === 'gold' && f.amount)).toEqual([after.loot.gold]);
    expect(closeRoom(after).pending).toBeNull();
    expect(after.pending).not.toHaveProperty('stolen');
    // A Steal's haul joins the loot and is listed apart from the drops.
    const robbed = resolveFight(entered, { ...won(entered), stolen: { gold: 1, consumables: ['firebomb'] } });
    expect(robbed.loot.gold).toBe(after.loot.gold + 1);
    expect(robbed.loot.consumables.firebomb ?? 0).toBe((after.loot.consumables.firebomb ?? 0) + 1);
    expect(robbed.pending).toMatchObject({ kind: 'loot', stolen: [{ kind: 'gold', amount: 1 }, { kind: 'consumable', itemId: 'firebomb' }] });
  });

  it('falls back to the room it came from on a timeout, and wipes when every hero falls', () => {
    const run = fresh();
    const room = rooms(run, 'fight').find((r) => neighbours(run.map.doors, run.map.start).includes(r.id))!;
    const entered = enterRoom(run, roster, room.id);
    const timeout = resolveFight(entered, { ...won(entered), result: 'timeout' });
    expect(timeout.at).toBe(run.map.start);
    expect(timeout.visited).not.toContain(room.id);
    expect(canEnter(timeout, room.id)).toBe(true);
    expect(resolveFight(entered, { ...won(entered), result: 'lost' }).status).toBe('wiped');
  });

  it('drops the wing-end fight’s key', () => {
    const run = fresh();
    const keyRoom = Object.values(run.map.rooms).find((r) => r.keyFor)!;
    const atKey: RunState = { ...run, pending: { kind: 'fight', roomId: keyRoom.id, from: run.at, inputs: [], tick: 0 } };
    expect(resolveFight(atKey, won(atKey)).keys).toEqual([keyRoom.keyFor]);
  });

  it('opens the boss door with 2 of the 3 keys, and banks the run on the boss', () => {
    const base = fresh();
    const ante = Object.values(base.map.rooms).find((r) => r.zone === 'antechamber')!;
    const boss = rooms(base, 'boss')[0];
    const there = clearedUpTo(base, [ante.id]);
    expect(lockedDoor(there, boss.id)?.lock).toBe('boss');
    expect(canEnter({ ...there, keys: ['A'] }, boss.id)).toBe(false);
    const open = { ...there, keys: ['A', 'C'] as RunState['keys'] };
    expect(canEnter(open, boss.id)).toBe(true);
    const fighting: RunState = { ...open, pending: { kind: 'fight', roomId: boss.id, from: ante.id, inputs: [], tick: 0 } };
    const done = resolveFight(fighting, won(fighting));
    expect(done.status).toBe('won');
    expect(done.loot.gear.length).toBeGreaterThan(0);
  });

  it('opens a side door with Cunning, or with a lockpick the party carries', () => {
    const base = fresh();
    const door = base.map.doors.find((d) => d.lock === 'side')!;
    const outside = base.map.rooms[door.a].type === 'loot' ? door.b : door.a;
    const inside = outside === door.a ? door.b : door.a;
    const there = clearedUpTo(base, [outside]);
    expect(lockedDoor(there, inside)).toEqual(door);
    // The thief's Cunning answers Traps 1.
    expect(openings(there, roster, door, 0).cunning).toBe(true);
    expect(canEnter(openDoor(there, roster, door, 'cunning', 0), inside)).toBe(true);
    const plain = clearedUpTo(startRun(roster, squad(['warrior', 'ranger', 'fireMage']), 'cave', 'run-seed'), [outside]);
    expect(openings(plain, roster, door, 0).lockpick).toBe(false);
    expect(openings(plain, roster, door, 1).lockpick).toBe(true);
    const opened = openDoor(plain, roster, door, 'lockpick', 1);
    expect(canEnter(opened, inside)).toBe(true);
  });

  it('leaves from a cleared room, keeping the loot, but not mid-fight', () => {
    const run = fresh();
    expect(leave(run).status).toBe('left');
    const fight = rooms(run, 'fight').find((r) => neighbours(run.map.doors, run.map.start).includes(r.id))!;
    expect(leave(enterRoom(run, roster, fight.id)).status).toBe('exploring');
  });
});

test('a room fight carries the squad’s rows and HP', () => {
  const run = { ...fresh(), heroes: fresh().heroes.map((h, i) => ({ ...h, hp: 10 + i })) };
  const { party } = roomFight(run, roster, rooms(run, 'fight')[0].id);
  expect(party.map((p) => [p.row, p.member.hp])).toEqual([['front', 10], ['back', 11], ['back', 12]]);
});
