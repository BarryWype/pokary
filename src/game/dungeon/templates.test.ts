import { locations, runRules } from '@/content/locations';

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

describe.each(smallTemplates)('the %s small story template', (_id, template) => {
  for (const mirrored of [false, true]) {
    const label = mirrored ? 'mirrored' : 'plain';
    const { cells, doors } = parseTemplate(template, mirrored);

    test(`${label}: exactly one way in and one camp, no locks, 2 to 6 rooms`, () => {
      expect(cells.filter((c) => c.char === 'S')).toHaveLength(1);
      expect(cells.filter((c) => c.char === 'X')).toHaveLength(1);
      expect(doors.every((d) => !d.lock)).toBe(true);
      expect(cells.length).toBeGreaterThanOrEqual(2);
      expect(cells.length).toBeLessThanOrEqual(6);
    });

    test(`${label}: every room is reachable from the way in`, () => {
      const start = roomId(cells.find((c) => c.char === 'S')!.cell);
      const seen = reach(doors, start, () => true);
      for (const { cell } of cells) expect(seen.has(roomId(cell))).toBe(true);
    });
  }
});
