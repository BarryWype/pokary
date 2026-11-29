import { fightRules } from '@/content/fight';
import { runRules } from '@/content/locations';

import type { FightOutcome } from '../fight/fight';
import { heroOffer } from '../roster/recruit';
import type { Roster } from '../types';
import { neighbours } from './generate';
import {
  autoFight,
  buy,
  canEnter,
  chooseEvent,
  danger,
  enterRoom,
  knowledge,
  leave,
  lockedDoor,
  openDoor,
  openings,
  pickBoon,
  pickReward,
  preview,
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
  classes.map((c, i) => ({ heroId: byClass(c), row: i === 0 ? 'front' : 'back', auto: true }));
const fresh = (classes?: string[]) => startRun(roster, squad(classes), 'cave', 'run-seed');
const rooms = (run: RunState, type: Room['type']) => Object.values(run.map.rooms).filter((r) => r.type === type);
/** The run standing in `ids` as cleared rooms, the party in the last one. */
const clearedUpTo = (run: RunState, ids: string[]): RunState => ({ ...run, visited: [...new Set([...run.visited, ...ids])], at: ids[ids.length - 1] ?? run.at });
const outerIds = (run: RunState) => Object.values(run.map.rooms).filter((r) => r.zone === 'outer' && r.type !== 'cache').map((r) => r.id);
const won = (run: RunState): FightOutcome => ({
  result: 'won',
  rounds: 5,
  heroes: run.heroes.map((h) => ({ heroId: h.heroId, hp: h.hp, out: false, consumableCharges: h.consumableCharges, potionLeft: h.potionLeft })),
  carry: { specialsSpent: [], bonusUses: {}, lastStands: [], runOnce: [], raised: [], raisedFor: [], parleyed: false, calmed: false, fightsSeen: 1 },
  encounter: {} as FightOutcome['encounter'],
  extraLootRolls: 0,
});

describe('starting a run', () => {
  it('stands the squad at the way in, at full HP, with 12 torches and full consumables', () => {
    const run = fresh();
    expect(run.visited).toEqual([run.map.start]);
    expect(run.torches).toBe(runRules.torches);
    expect(run.heroes.map((h) => h.hp)).toEqual(runParty(run, roster).map((m) => m.maxHp));
    expect(run.heroes.map((h) => h.consumableCharges)).toEqual([2, 2, 2].map(() => fightRules.consumableCharges.potion));
  });
});

describe('fog of war', () => {
  it('discovers the rooms next to the visited ones; the rest stays dark', () => {
    const run = fresh();
    const known = knowledge(run, 0);
    const next = neighbours(run.map.doors, run.map.start);
    expect(next.every((id) => known[id] === 'discovered')).toBe(true);
    const dark = Object.keys(known).filter((id) => known[id] === 'dark');
    expect(dark.length).toBe(Object.keys(run.map.rooms).length - 1 - next.length);
  });

  it('reveals one step further with Watch 2, and shows exact enemies from Watch 1', () => {
    const run = fresh();
    expect(Object.values(knowledge(run, 2)).filter((k) => k === 'revealed').length).toBeGreaterThan(0);
    const fight = neighbours(run.map.doors, run.map.start).map((id) => run.map.rooms[id]).find((r) => r.type === 'fight')!;
    expect(preview(run, fight.id, 1)).toMatchObject({ exact: true });
    expect(preview(run, fight.id, 1).enemies.every((e) => e.count! > 0)).toBe(true);
    const likely = preview(run, fight.id, 0);
    expect(likely.exact).toBe(false);
    expect(likely.enemies.every((e) => e.count === null)).toBe(true);
    if (fight.decoy) expect(likely.enemies.map((e) => e.id)).toContain(fight.decoy);
  });

  it('keeps the deep half dark until the gatekeeper falls', () => {
    const run = clearedUpTo(fresh(), outerIds(fresh()));
    const gate = rooms(run, 'gatekeeper')[0];
    const deep = Object.values(run.map.rooms).filter((r) => r.zone.startsWith('wing') || r.zone === 'antechamber');
    expect(deep.every((r) => knowledge(run, 0)[r.id] === 'dark')).toBe(true);
    expect(canEnter(run, gate.id)).toBe(true);
    const past = clearedUpTo(run, [gate.id]);
    expect(neighbours(past.map.doors, gate.id).filter((id) => !past.visited.includes(id)).every((id) => canEnter(past, id))).toBe(true);
  });
});

describe('walking in', () => {
  it('enters any discovered room, burns a torch, and deepens the dark once the torches are out', () => {
    const run = fresh();
    const next = neighbours(run.map.doors, run.map.start)[0];
    const far = Object.keys(run.map.rooms).find((id) => knowledge(run, 0)[id] === 'dark')!;
    expect(canEnter(run, far)).toBe(false);
    const entered = enterRoom(run, roster, next);
    expect(entered.torches).toBe(runRules.torches - 1);
    const dark = enterRoom({ ...run, torches: 0 }, roster, next);
    expect(dark.darkness).toBe(runRules.darknessPerRoom);
    const fight = rooms(run, 'fight')[0];
    expect(roomThreats({ ...run, darkness: 2 }, fight).find((t) => t.id === 'darkness')!.level).toBeGreaterThanOrEqual(2);
  });

  it('waits on a fight room’s fight, then clears it and pays gold and XP', () => {
    const run = fresh();
    const room = neighbours(run.map.doors, run.map.start).map((id) => run.map.rooms[id]).find((r) => r.type === 'fight')!;
    const entered = enterRoom(run, roster, room.id);
    expect(entered.pending).toMatchObject({ kind: 'fight', roomId: room.id, from: run.map.start });
    expect(canEnter(entered, neighbours(run.map.doors, run.map.start).find((id) => id !== room.id)!)).toBe(false);
    const result = autoFight(entered, roster, room.id);
    const after = resolveFight(entered, result);
    if (result.result === 'won') {
      expect(after.visited).toContain(room.id);
      expect(after.loot.gold).toBeGreaterThan(0);
      expect(after.loot.xp).toBeGreaterThan(0);
    }
    expect(after.pending).toBeNull();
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

  it('offers 3 rewards after an elite, and the key after a wing’s mini-boss', () => {
    const run = fresh();
    const elite = rooms(run, 'elite')[0];
    const atElite: RunState = { ...run, pending: { kind: 'fight', roomId: elite.id, from: run.at, inputs: [], round: 0 } };
    const rewarded = resolveFight(atElite, won(atElite));
    expect(rewarded.pending).toMatchObject({ kind: 'reward' });
    const picked = pickReward(rewarded, 1);
    expect(picked.pending).toBeNull();
    expect(picked.loot.gold).toBeGreaterThan(rewarded.loot.gold);
    const mini = rooms(run, 'miniBoss')[0];
    const atMini: RunState = { ...run, pending: { kind: 'fight', roomId: mini.id, from: run.at, inputs: [], round: 0 } };
    expect(resolveFight(atMini, won(atMini)).keys).toEqual([mini.keyFor]);
  });

  it('opens the boss door with 2 of the 3 keys, and banks the run on the boss', () => {
    const base = fresh();
    const ante = rooms(base, 'camp').find((r) => r.zone === 'antechamber')!;
    const boss = rooms(base, 'boss')[0];
    const there = clearedUpTo(base, [ante.id]);
    expect(lockedDoor(there, boss.id)?.lock).toBe('boss');
    expect(canEnter({ ...there, keys: ['A'] }, boss.id)).toBe(false);
    const open = { ...there, keys: ['A', 'C'] as RunState['keys'] };
    expect(canEnter(open, boss.id)).toBe(true);
    const fighting: RunState = { ...open, pending: { kind: 'fight', roomId: boss.id, from: ante.id, inputs: [], round: 0 } };
    const done = resolveFight(fighting, won(fighting));
    expect(done.status).toBe('won');
    expect(done.loot.gear.length).toBeGreaterThan(0);
  });

  it('opens a side door with Cunning, or with a lockpick bought from the pedlar', () => {
    const base = fresh();
    const door = base.map.doors.find((d) => d.lock === 'side')!;
    const outside = base.map.rooms[door.a].type === 'cache' ? door.b : door.a;
    const inside = outside === door.a ? door.b : door.a;
    const there = clearedUpTo(base, [outside]);
    expect(lockedDoor(there, inside)).toEqual(door);
    // The thief's Cunning answers Traps 1.
    expect(openings(there, roster, door).cunning).toBe(true);
    expect(canEnter(openDoor(there, roster, door, 'cunning'), inside)).toBe(true);
    const plain = clearedUpTo(startRun(roster, squad(['warrior', 'ranger', 'fireMage']), 'cave', 'run-seed'), [outside]);
    const pedlar = rooms(plain, 'pedlar')[0];
    const shopping: RunState = { ...plain, loot: { ...plain.loot, gold: 20 }, pending: { kind: 'pedlar', roomId: pedlar.id } };
    const bought = buy(shopping, roster, 'lockpick');
    expect(bought.lockpicks).toBe(1);
    expect(openings(bought, roster, door).lockpick).toBe(true);
    const opened = openDoor(bought, roster, door, 'lockpick');
    expect(opened.lockpicks).toBe(0);
    expect(canEnter({ ...opened, pending: null }, inside)).toBe(true);
  });

  it('heals and refills at a camp, and adds a shrine’s boon to the squad’s tags', () => {
    const base = fresh();
    const camp = rooms(base, 'camp').find((r) => r.zone === 'outer')!;
    const door = base.map.doors.find((d) => !d.lock && (d.a === camp.id || d.b === camp.id))!;
    const hurt: RunState = {
      ...clearedUpTo(base, [door.a === camp.id ? door.b : door.a]),
      heroes: base.heroes.map((h, i) => ({ ...h, hp: 1, out: i === 2, consumableCharges: 0 })),
    };
    const rested = enterRoom(hurt, roster, camp.id);
    expect(rested.heroes.every((h) => h.hp > 1 && !h.out && h.consumableCharges > 0)).toBe(true);
    const blessed = pickBoon({ ...base, pending: { kind: 'boon', roomId: base.map.start, options: [{ kind: 'tag', family: 'wild' }] } }, 0);
    expect(runParty(blessed, roster)[0].familyTags).toContainEqual({ family: 'wild', count: 1, source: 'gear' });
  });

  it('plays an event’s choice, refusing one the run can’t pay', () => {
    const base = fresh();
    const lantern: RunState = { ...base, pending: { kind: 'event', roomId: base.map.start, eventId: 'lostLantern' } };
    expect(chooseEvent(lantern, roster, 0).torches).toBe(base.torches + 2);
    expect(chooseEvent(lantern, roster, 1)).toBe(lantern);
  });

  it('leaves from a cleared room, keeping the loot, but not mid-fight', () => {
    const run = fresh();
    expect(leave(run).status).toBe('left');
    const fight = rooms(run, 'fight').find((r) => neighbours(run.map.doors, run.map.start).includes(r.id))!;
    expect(leave(enterRoom(run, roster, fight.id)).status).toBe('exploring');
  });
});

test('rates a fighting room’s danger by the squad’s simulated wins, and no other room', () => {
  const run = fresh();
  const fight = rooms(run, 'fight')[0];
  expect(['safe', 'risky', 'deadly']).toContain(danger(run, roster, fight.id));
  expect(danger(run, roster, run.map.start)).toBeNull();
  // A squad nearly out of HP is in more danger.
  const order = ['safe', 'risky', 'deadly'];
  const weak = { ...run, heroes: run.heroes.map((h) => ({ ...h, hp: 3 })) };
  expect(order.indexOf(danger(weak, roster, fight.id)!)).toBeGreaterThanOrEqual(order.indexOf(danger(run, roster, fight.id)!));
});

test('a room fight carries the squad’s rows, Auto and HP', () => {
  const run = { ...fresh(), heroes: fresh().heroes.map((h, i) => ({ ...h, hp: 10 + i, auto: i !== 1 })) };
  const { party } = roomFight(run, roster, rooms(run, 'fight')[0].id);
  expect(party.map((p) => [p.row, p.auto, p.member.hp])).toEqual([['front', true, 10], ['back', false, 11], ['back', true, 12]]);
});
