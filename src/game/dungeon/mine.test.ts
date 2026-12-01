import { newHero } from '@/content/heroes';
import { locationById, runRules } from '@/content/locations';

import { doorId, neighbours } from './generate';
import { canEnter, digThrough, enterRoom, knowledge, lockedDoor, openings, passable, roomThreats, rubbleCost, startRun, type SquadSlot } from './run';
import type { Door, Room, RunState } from './types';
import type { HeroClassId, Roster } from '../types';

// The Collapsed Mine's run rules (doc/design/new-dungeons-prompt.md §3):
// rubble doors cost torches to dig through (less with a standing Breaker),
// cave-in traps eat a torch, the run starts with the location's torches, and
// out of torches the location's exhaust threat rises (Holy in the cemetery).

const rosterOf = (...classIds: HeroClassId[]): Roster => ({
  heroes: classIds.map((c, i) => newHero(`h${i}`, `H${i}`, c, 'none', 1)),
  gear: [],
});
const squadOf = (roster: Roster): SquadSlot[] => roster.heroes.map((h, i) => ({ heroId: h.id, row: (i === 0 ? 'front' : 'back') as SquadSlot['row'] }));

/** No Breaker, one Cunning (the thief): traps answered. */
const plainRoster = rosterOf('warrior', 'thief', 'cleric');
const plainSquad = squadOf(plainRoster);
/** A Breaker (the monk), no Cunning: traps unanswered. */
const breakerRoster = rosterOf('warrior', 'monk', 'cleric');
const breakerSquad = squadOf(breakerRoster);

const freshMine = (seed = 'mine-seed') => startRun(breakerRoster, breakerSquad, 'mine', seed);

/** The first rubble door of the run's map. */
const rubbleDoor = (run: RunState): Door => run.map.doors.find((d) => d.lock === 'rubble')!;

/** The run standing in `ids` as cleared rooms, the party in the last one. */
const clearedUpTo = (run: RunState, ids: string[]): RunState => ({ ...run, visited: [...new Set([...run.visited, ...ids])], at: ids[ids.length - 1] ?? run.at });

/** A trap room the party can walk into once the outer rooms and the gate are cleared. */
const reachableTrap = (run: RunState): { trap: Room; via: string } => {
  const outer = Object.values(run.map.rooms).filter((r) => r.zone === 'outer' || r.zone === 'start' || r.zone === 'gate').map((r) => r.id);
  const there = clearedUpTo(run, outer);
  for (const room of Object.values(run.map.rooms)) {
    if (room.type !== 'trap') continue;
    const via = neighbours(run.map.doors, room.id).find((id) => there.visited.includes(id));
    if (via && canEnter(there, room.id)) return { trap: room, via };
  }
  throw new Error('no reachable trap room');
};

describe('torches and the exhaust threat per location', () => {
  it('the mine starts with 10 torches, the cave with runRules.torches', () => {
    expect(freshMine().torches).toBe(10);
    expect(locationById.mine.torches).toBe(10);
    expect(startRun(plainRoster, plainSquad, 'cave', 'cave-seed').torches).toBe(runRules.torches);
  });

  it('out of torches the cemetery raises Holy, the cave Darkness', () => {
    const cemetery = startRun(plainRoster, plainSquad, 'cemetery', 'cem-seed');
    const fight = Object.values(cemetery.map.rooms).find((r) => r.type === 'fight')!;
    const base = fight.threats.find((t) => t.id === 'holy')?.level ?? 0;
    const holy = roomThreats({ ...cemetery, darkness: 2 }, fight);
    expect(holy.find((t) => t.id === 'holy')!.level).toBe(Math.min(3, base + 2));
    expect(holy.some((t) => t.id === 'darkness')).toBe(false);
    const cave = startRun(plainRoster, plainSquad, 'cave', 'cave-seed');
    const caveFight = Object.values(cave.map.rooms).find((r) => r.type === 'fight')!;
    const dark = roomThreats({ ...cave, darkness: 2 }, caveFight);
    expect(dark.find((t) => t.id === 'darkness')!.level).toBeGreaterThanOrEqual(2);
  });
});

describe('rubble doors', () => {
  it('cost 2 torches, 1 with a standing Breaker in the squad; a knocked-out Breaker does not count', () => {
    const plain = startRun(plainRoster, plainSquad, 'mine', 'mine-seed');
    expect(rubbleCost(plain, plainRoster, rubbleDoor(plain))).toBe(locationById.mine.caveIns!.rubbleTorches);
    expect(locationById.mine.caveIns!.rubbleTorches).toBe(2);
    const run = freshMine();
    const door = rubbleDoor(run);
    expect(rubbleCost(run, breakerRoster, door)).toBe(locationById.mine.caveIns!.rubbleTorchesBreaker);
    expect(locationById.mine.caveIns!.rubbleTorchesBreaker).toBe(1);
    const monkOut = { ...run, heroes: run.heroes.map((h) => (h.heroId === 'h1' ? { ...h, out: true } : h)) };
    expect(rubbleCost(monkOut, breakerRoster, door)).toBe(2);
  });

  it('digging takes the cost from the torches and opens the door; digging twice does nothing', () => {
    const run = freshMine();
    const door = rubbleDoor(run);
    expect(passable(run, door)).toBe(false);
    const dug = digThrough(run, breakerRoster, door);
    expect(dug.torches).toBe(run.torches - 1); // the monk stands: 1 torch
    expect(dug.darkness).toBe(0);
    expect(dug.opened).toContain(doorId(door));
    expect(passable(dug, door)).toBe(true);
    // Digging again changes nothing.
    expect(digThrough(dug, breakerRoster, door)).toBe(dug);
    // Digging a non-rubble door changes nothing.
    const plainDoor = run.map.doors.find((d) => !d.lock)!;
    expect(digThrough(run, breakerRoster, plainDoor)).toBe(run);
  });

  it('with too few torches the dark deepens by the rest', () => {
    const run = { ...freshMine(), torches: 0 };
    const door = rubbleDoor(run);
    const dug = digThrough(run, breakerRoster, door);
    expect(dug.torches).toBe(0);
    expect(dug.darkness).toBe(1); // 1 torch short of the Breaker's cost
    expect(passable(dug, door)).toBe(true);
    const plain = startRun(plainRoster, plainSquad, 'mine', 'mine-seed');
    const dug2 = digThrough({ ...plain, torches: 1 }, plainRoster, rubbleDoor(plain));
    expect(dug2.torches).toBe(0);
    expect(dug2.darkness).toBe(1); // 2 − 1 paid
  });

  it('a rubble door is the room sheet’s locked door, but Cunning and lockpicks do not open it', () => {
    const run = freshMine();
    const door = rubbleDoor(run);
    // Mark one end visited and ask about the other: with only the rubble door between them, it is the lock.
    for (const [visitedEnd, other] of [[door.a, door.b], [door.b, door.a]] as const) {
      const there = clearedUpTo(run, [visitedEnd]);
      if (lockedDoor(there, other)) {
        expect(lockedDoor(there, other)).toEqual(door);
        expect(openings(there, breakerRoster, door, 5)).toEqual({ cunning: false, lockpick: false });
        return;
      }
    }
    throw new Error('no end of the rubble door is sealed by it alone');
  });
});

describe('cave-in traps', () => {
  it('a sprung cave-in in the mine also burns a torch (the dark deepens by the rest)', () => {
    const run = freshMine(); // no Cunning: the trap is unanswered
    const { trap, via } = reachableTrap(run);
    const there = clearedUpTo(run, [via]);
    const sprung = enterRoom(there, breakerRoster, trap.id);
    // One torch for walking in, plus the cave-in's torch.
    expect(sprung.torches).toBe(there.torches - 1 - locationById.mine.caveIns!.trapTorches);
    expect(sprung.darkness).toBe(0);
    // With no torch left, the walk-in deepens the dark by a room and the cave-in by the rest.
    const dark = enterRoom({ ...there, torches: 0 }, breakerRoster, trap.id);
    expect(dark.torches).toBe(0);
    expect(dark.darkness).toBe(runRules.darknessPerRoom + locationById.mine.caveIns!.trapTorches);
  });

  it('an answered trap costs nothing', () => {
    // Two thieves: enough Cunning for even a level-2 trap.
    const cunningRoster = rosterOf('thief', 'thief', 'warrior');
    const run = startRun(cunningRoster, squadOf(cunningRoster), 'mine', 'mine-seed');
    const { trap, via } = reachableTrap(run);
    const there = clearedUpTo(run, [via]);
    const sprung = enterRoom(there, cunningRoster, trap.id);
    expect(sprung.heroes.map((h) => h.hp)).toEqual(run.heroes.map((h) => h.hp));
    expect(sprung.torches).toBe(there.torches - 1); // only the walk-in torch
    expect(sprung.darkness).toBe(0);
  });
});
