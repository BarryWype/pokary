import { locationById } from '@/content/locations';
import { ravineText, storyRules } from '@/content/story';

import { newProfile, startingOffer } from '../profile';
import { newStory, type StoryState } from '../story';
import { neighbours } from './generate';
import { freeMarrow, marrowDistance, marrowHint, startRun } from './run';
import type { Door, DungeonMap, RunState } from './types';

// Marrow in the ravine (doc/design/act-one-part-3-prompt.md §4): hidden in a
// random room of every ravine run until he's rescued — never the way in, the
// X room or the locked side room, so he's always reachable without Cunning or
// a pick. The map doesn't mark him: the hint line under the map reads by graph
// distance through open doors, and freeing him costs a torch.

const offer = startingOffer('marrow-test');
const profile = () => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'marrow-test');
const heard = (rescued = false): StoryState => ({ ...newStory(), flags: { ...newStory().flags, oddaRescued: true, ravineHeard: true, marrowRescued: rescued } });

const runOn = (seed: string, story: StoryState = heard()): RunState => startRun(profile().roster, profile().squad, 'ravine', seed, {}, story);
const marrowRoom = (run: RunState) => Object.values(run.map.rooms).find((r) => r.marrow)!;

/** BFS distance through the doors `passable` lets through. */
function distance(map: DungeonMap, from: string, to: string, passable: (door: Door) => boolean): number | null {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (id === to) return dist.get(id)!;
    for (const door of map.doors.filter(passable)) {
      const next = door.a === id ? door.b : door.b === id ? door.a : null;
      if (next && !dist.has(next)) {
        dist.set(next, dist.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  return null;
}

describe('where Marrow waits', () => {
  it('one random room of every ravine run until he’s rescued — never the way in, the X room or the side room', () => {
    for (const seed of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']) {
      const run = runOn(seed);
      const rooms = Object.values(run.map.rooms).filter((r) => r.marrow);
      expect(rooms).toHaveLength(1);
      const room = rooms[0];
      expect(room.id).not.toBe(run.map.start);
      expect(room.type).not.toBe('boss');
      expect(room.sideRoom).toBeUndefined();
      expect(room.enemies).toEqual([]);
      expect(room.threats).toEqual([]);
      // Reachable without the pick: through the open doors alone.
      expect(distance(run.map, run.map.start, room.id, (d) => !d.lock)).not.toBeNull();
    }
    // Once rescued, no ravine run carries him again; and the woods never does.
    expect(Object.values(runOn('m9', heard(true)).map.rooms).some((r) => r.marrow)).toBe(false);
    const woods = startRun(profile().roster, profile().squad, 'huntingWoods', 'm10', {}, heard());
    expect(Object.values(woods.map.rooms).some((r) => r.marrow)).toBe(false);
  });

  it('the placement moves between runs, and comes back on the next run when he isn’t freed', () => {
    const ids = new Set<string>();
    for (const seed of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) ids.add(marrowRoom(runOn(seed)).id);
    expect(ids.size).toBeGreaterThan(1);
  });
});

describe('the hot-and-cold hints', () => {
  it('read by graph distance to his room, through open doors only', () => {
    for (const seed of ['h1', 'h2', 'h3', 'h4']) {
      const run = runOn(seed);
      const marrow = marrowRoom(run);
      for (const room of Object.values(run.map.rooms)) {
        const at = { ...run, at: room.id } as RunState;
        const d = distance(run.map, room.id, marrow.id, (door) => !door.lock || run.opened.includes(`${[door.a, door.b].sort().join('|')}`));
        expect(marrowDistance(at)).toBe(d);
        if (d === null || d === 0 || d > 3) expect(marrowHint(at)).toBeNull();
        else expect(marrowHint(at)).toBe(ravineText.marrowHints[d]);
      }
    }
  });

  it('never points through a locked door: a side room’s distance only opens with its door', () => {
    const run = runOn('h5');
    const side = Object.values(run.map.rooms).find((r) => r.sideRoom)!;
    // Locked: no way to him from the way in through open doors.
    expect(distance(run.map, run.map.start, side.id, (d) => !d.lock)).toBeNull();
    const atStart = { ...run, at: run.map.start } as RunState;
    expect(marrowDistance({ ...atStart, at: side.id })).toBeNull();
    // The door opened (a pick spent), the way is there.
    const opened = { ...run, opened: run.map.doors.filter((d) => d.lock === 'side').map((d) => `${[d.a, d.b].sort().join('|')}`) } as RunState;
    expect(distance(opened.map, opened.map.start, side.id, (d) => !d.lock || opened.opened.includes(`${[d.a, d.b].sort().join('|')}`))).not.toBeNull();
    expect(marrowDistance({ ...opened, at: side.id })).not.toBeNull();
  });
});

describe('freeing him', () => {
  it('spends exactly one torch, clears his room, and marks the run', () => {
    const run = runOn('f1');
    const marrow = marrowRoom(run);
    const at = { ...run, at: marrow.id, visited: [...run.visited, marrow.id] } as RunState;
    const freed = freeMarrow(at);
    expect(freed.torches).toBe(at.torches - 1);
    expect(freed.darkness).toBe(at.darkness);
    expect(freed.map.rooms[marrow.id].marrow).toBeUndefined();
    expect(freed.rescued).toBe('marrow');
    expect(marrowHint({ ...freed, at: marrow.id })).toBeNull();
    // Freeing twice does nothing: the room is done.
    expect(freeMarrow(freed)).toBe(freed);
  });

  it('the last torch spends and the dark rises by one, as any torch', () => {
    const run = runOn('f2');
    const marrow = marrowRoom(run);
    const at = { ...run, at: marrow.id, torches: 1, visited: [...run.visited, marrow.id] } as RunState;
    const freed = freeMarrow(at);
    expect(freed.torches).toBe(0);
    expect(freed.darkness).toBe(run.darkness + 1);
  });

  it('no torch left: he isn’t freed, and he’s there again on the next ravine run', () => {
    const run = runOn('f3');
    const marrow = marrowRoom(run);
    const at = { ...run, at: marrow.id, torches: 0 } as RunState;
    expect(freeMarrow(at)).toBe(at);
    // The next run (a new seed) hides him in a room again.
    const next = runOn('f3-next');
    expect(Object.values(next.map.rooms).some((r) => r.marrow)).toBe(true);
  });

  it('he’s not freed from anywhere but his room', () => {
    const run = runOn('f4');
    const marrow = marrowRoom(run);
    const elsewhere = Object.values(run.map.rooms).find((r) => !r.marrow && r.id !== run.map.start)!;
    expect(freeMarrow({ ...run, at: elsewhere.id } as RunState)).toMatchObject({ at: elsewhere.id });
    expect(freeMarrow({ ...run, at: marrow.id, pending: { kind: 'loot', roomId: marrow.id, finds: [] } } as RunState).map.rooms[marrow.id].marrow).toBeTruthy();
  });
});

describe('the ravine run itself', () => {
  it('starts with the location’s torches, and its map has the locked side room the lockpick or Cunning opens', () => {
    const run = runOn('r1');
    expect(run.torches).toBe(locationById.ravine.torches);
    const sideDoors = run.map.doors.filter((d) => d.lock === 'side');
    expect(sideDoors).toHaveLength(1);
    const sideRoomId = [sideDoors[0].a, sideDoors[0].b].find((id) => neighbours(run.map.doors, id).length === 1)!;
    expect(run.map.rooms[sideRoomId].type).toBe('loot');
    expect(run.map.rooms[sideRoomId].sideRoom).toBe(true);
  });
});

describe('the torch the rescue costs', () => {
  it('is one, and the hint distances are the content’s', () => {
    expect(storyRules.marrowTorchCost).toBe(1);
    expect(ravineText.marrowHints[3]).toContain('faint cry');
    expect(ravineText.marrowHints[2]).toContain('closer');
    expect(ravineText.marrowHints[1]).toContain('Very close');
  });
});
