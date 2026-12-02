import { locationById, locations, runRules } from '@/content/locations';

import { neighbours, parseTemplate, roomId } from './generate';
import type { Door, MapTemplate } from './types';

// Every location's templates, plain and mirrored, must keep the run's promises.
// Dungeon templates (the caves, cemetery, mine) keep the full set of promises:
// everything reachable once all locks are open; with the rubble and side doors
// still closed, the keys' wing ends and the way to the boss door are reachable
// anyway (rubble is never required); each side lock leads to exactly one room;
// and there is exactly one way in, gatekeeper, antechamber and boss.
// Small story templates (the cellar, the trail) are simpler: one way in, one
// camp, no locks, everything reachable, and 2 to 6 rooms.

const allTemplates = locations.flatMap((location) => location.templates.map((t) => [`${location.id}/${t.id}`, t] as [string, MapTemplate]));
const dungeonTemplates = allTemplates.filter(([, t]) => !t.small);
const smallTemplates = allTemplates.filter(([, t]) => t.small);

/** Rooms reached from the way in through the doors `passable` lets through. */
function reach(doors: Door[], start: string, passable: (door: Door) => boolean) {
  const open = doors.filter(passable);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(open, id)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

describe.each(dungeonTemplates)('the %s dungeon template', (_id, template) => {
  for (const mirrored of [false, true]) {
    const label = mirrored ? 'mirrored' : 'plain';
    const { cells, doors } = parseTemplate(template, mirrored);
    const charOf = new Map(cells.map(({ cell, char }) => [roomId(cell), char]));
    const start = cells.find((c) => c.char === 'S')!.cell;
    const wingEnds = cells.filter((c) => 'ABC'.includes(c.char)).map((c) => roomId(c.cell));
    const boss = roomId(cells.find((c) => c.char === 'X')!.cell);
    const bossDoor = doors.find((d) => d.lock === 'boss' && (d.a === boss || d.b === boss))!;

    test(`${label}: exactly one way in, gatekeeper, antechamber and boss`, () => {
      for (const char of ['S', 'G', 'D', 'X']) expect(cells.filter((c) => c.char === char)).toHaveLength(1);
    });

    test(`${label}: every room is reachable from the way in when all locks are open`, () => {
      const seen = reach(doors, roomId(start), () => true);
      for (const { cell } of cells) expect(seen.has(roomId(cell))).toBe(true);
    });

    test(`${label}: rubble is never required — with rubble and side doors closed, enough wing ends and the boss door stay reachable`, () => {
      const seen = reach(doors, roomId(start), (d) => d.lock !== 'rubble' && d.lock !== 'side');
      const ends = wingEnds.filter((id) => seen.has(id));
      expect(ends.length).toBeGreaterThanOrEqual(runRules.keysForBoss);
      // The boss door's other end (the antechamber side) is reached, so the door itself can be opened with keys.
      const other = bossDoor.a === boss ? bossDoor.b : bossDoor.a;
      expect(seen.has(other)).toBe(true);
      // And with the boss door open too, the boss room itself.
      expect(reach(doors, roomId(start), (d) => d.lock !== 'rubble' && d.lock !== 'side').has(boss)).toBe(true);
    });

    test(`${label}: each side lock leads to exactly one room`, () => {
      for (const door of doors.filter((d) => d.lock === 'side')) {
        const singles = [door.a, door.b].filter((id) => charOf.get(id) === 'o' && neighbours(doors, id).length === 1);
        expect(singles).toHaveLength(1);
      }
    });
  }
});

describe.each(smallTemplates)('the %s small story template', (id, template) => {
  // A small map with its own room weights (the woods, the ravine) also branches: a fork, a dead end, and the camp far from the way in.
  const weighted = !!locationById[id.split('/')[0]]?.roomWeights;
  // The ravine's small maps carry one locked side room, in the cave templates' door format (act-one-part-3 §3).
  const ravine = id.startsWith('ravine/');
  for (const mirrored of [false, true]) {
    const label = mirrored ? 'mirrored' : 'plain';
    const { cells, doors } = parseTemplate(template, mirrored);

    test(`${label}: exactly one way in and one camp, no locks but side doors, 2 to 8 rooms`, () => {
      expect(cells.filter((c) => c.char === 'S')).toHaveLength(1);
      expect(cells.filter((c) => c.char === 'X')).toHaveLength(1);
      expect(doors.every((d) => !d.lock || d.lock === 'side')).toBe(true);
      if (ravine) expect(doors.filter((d) => d.lock === 'side')).toHaveLength(1);
      else expect(doors.every((d) => !d.lock)).toBe(true);
      expect(cells.length).toBeGreaterThanOrEqual(2);
      expect(cells.length).toBeLessThanOrEqual(8);
    });

    test(`${label}: every room is reachable from the way in`, () => {
      const start = roomId(cells.find((c) => c.char === 'S')!.cell);
      const seen = reach(doors, start, () => true);
      for (const { cell } of cells) expect(seen.has(roomId(cell))).toBe(true);
    });

    if (ravine) {
      test(`${label}: the side lock leads to exactly one room, off the main path and unreachable while locked`, () => {
        const charOf = new Map(cells.map(({ cell, char }) => [roomId(cell), char]));
        for (const door of doors.filter((d) => d.lock === 'side')) {
          const singles = [door.a, door.b].filter((id) => charOf.get(id) === 'o' && neighbours(doors, id).length === 1);
          expect(singles).toHaveLength(1);
        }
        const start = roomId(cells.find((c) => c.char === 'S')!.cell);
        const side = doors.find((d) => d.lock === 'side')!;
        const sideRoomId = [side.a, side.b].find((id) => neighbours(doors, id).length === 1)!;
        // While the side door is closed, the way in reaches everything but the side room.
        const closed = reach(doors, start, (d) => d.lock !== 'side');
        expect(closed.has(sideRoomId)).toBe(false);
        for (const { cell } of cells) {
          if (roomId(cell) !== sideRoomId) expect(closed.has(roomId(cell))).toBe(true);
        }
      });
    }

    if (weighted) {
      test(`${label}: branches (a fork and a dead end) and the camp far from the way in`, () => {
        const degree = (id: string) => neighbours(doors, id).length;
        const ids = cells.map(({ cell }) => roomId(cell));
        // A fork: some room with three ways on.
        expect(ids.some((id) => degree(id) >= 3)).toBe(true);
        // A dead end: a room other than the way in and the camp with a single door.
        const start = roomId(cells.find((c) => c.char === 'S')!.cell);
        const camp = roomId(cells.find((c) => c.char === 'X')!.cell);
        expect(ids.some((id) => id !== start && id !== camp && degree(id) === 1)).toBe(true);
        // The camp is at the far end: at least three rooms away from the way in.
        const dist = new Map([[start, 0]]);
        const queue = [start];
        while (queue.length > 0) {
          const id = queue.shift()!;
          for (const next of neighbours(doors, id)) if (!dist.has(next)) { dist.set(next, dist.get(id)! + 1); queue.push(next); }
        }
        expect(dist.get(camp)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});
