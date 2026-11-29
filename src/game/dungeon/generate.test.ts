import { locationById, type LocationDef } from '@/content/locations';
import { caveTemplates } from '@/content/templates/cave';

import { generateMap, neighbours } from './generate';
import type { Door, DungeonMap } from './types';

const cave = locationById.cave;
const only = (template: (typeof caveTemplates)[number]): LocationDef => ({ ...cave, templates: [template] });
const seeds = Array.from({ length: 500 }, (_, i) => `seed${i}`);

/** Rooms reached from the way in, through the doors `passable` lets through, never entering `blocked`. */
function reach(map: DungeonMap, passable: (door: Door) => boolean, blocked: (id: string) => boolean = () => false) {
  const doors = map.doors.filter(passable);
  const seen = new Set([map.start]);
  const queue = [map.start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(doors, id)) {
      if (seen.has(next) || blocked(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}
const deep = (map: DungeonMap) => Object.values(map.rooms).filter((r) => r.zone.startsWith('wing') || r.zone === 'antechamber' || r.zone === 'boss');
const ofType = (map: DungeonMap, type: string) => Object.values(map.rooms).filter((r) => r.type === type);

describe.each(caveTemplates.map((t) => [t.id, t] as const))('the %s template', (_id, template) => {
  const maps = seeds.map((seed) => generateMap(only(template), seed));

  test('has 16 to 24 rooms, each with its own seed', () => {
    for (const map of maps) {
      const rooms = Object.values(map.rooms);
      expect(rooms.length).toBeGreaterThanOrEqual(16);
      expect(rooms.length).toBeLessThanOrEqual(24);
      expect(new Set(rooms.map((r) => r.seed)).size).toBe(rooms.length);
    }
  });

  test('always lets the party reach the boss', () => {
    for (const map of maps) expect(reach(map, () => true).has(ofType(map, 'boss')[0].id)).toBe(true);
  });

  test('reaches every wing’s key room once the gatekeeper falls, with no key and no lock opened', () => {
    for (const map of maps) {
      const reached = reach(map, (door) => !door.lock);
      const keys = Object.values(map.rooms).filter((r) => r.keyFor);
      expect(keys.map((r) => r.keyFor).sort()).toEqual(['A', 'B', 'C']);
      for (const room of keys) {
        expect(room.type).toBe('fight');
        expect(reached.has(room.id)).toBe(true);
      }
    }
  });

  test('puts the gatekeeper between the outer rooms and the deep half', () => {
    for (const map of maps) {
      const gate = Object.values(map.rooms).find((r) => r.zone === 'gate')!;
      expect(gate.type).toBe('fight');
      const reached = reach(map, () => true, (id) => id === gate.id);
      expect(deep(map).filter((r) => reached.has(r.id))).toEqual([]);
    }
  });

  test('opens the boss room only through the boss door, and hides loot behind a side door', () => {
    for (const map of maps) {
      const boss = ofType(map, 'boss')[0].id;
      expect(map.doors.filter((d) => d.a === boss || d.b === boss).map((d) => d.lock)).toEqual(['boss']);
      const side = map.doors.find((d) => d.lock === 'side')!;
      expect([map.rooms[side.a].type, map.rooms[side.b].type]).toContain('loot');
    }
  });

  test('fills the rooms from the small set, with a fight by the way in', () => {
    const allowed = new Set(['start', 'fight', 'loot', 'trap', 'nothing', 'boss']);
    for (const map of maps) {
      for (const room of Object.values(map.rooms)) expect(allowed.has(room.type)).toBe(true);
      expect(neighbours(map.doors, map.start).some((id) => map.rooms[id].type === 'fight')).toBe(true);
      // The antechamber before the boss is an empty room.
      expect(Object.values(map.rooms).find((r) => r.zone === 'antechamber')!.type).toBe('nothing');
    }
  });

  test('gives every fighting room enemies and every wing or gate room a threat', () => {
    for (const map of maps) {
      for (const room of Object.values(map.rooms)) {
        const fights = room.type === 'fight' || room.type === 'boss';
        expect([room.id, room.enemies.length > 0]).toEqual([room.id, fights]);
        if (fights && (room.zone.startsWith('wing') || room.zone === 'gate')) expect(room.threats.length).toBeGreaterThan(0);
        // Beasts only where a beast stands.
        if (room.threats.some((t) => t.id === 'beasts')) expect(room.enemies.length).toBeGreaterThan(0);
      }
      expect(ofType(map, 'boss')[0].threats).toHaveLength(2);
    }
  });
});

test('the same seed always makes the same map, another seed another', () => {
  expect(generateMap(cave, 'same')).toEqual(generateMap(cave, 'same'));
  expect(generateMap(cave, 'same')).not.toEqual(generateMap(cave, 'other'));
});

test('uses every template, plain and mirrored', () => {
  const seen = new Set(seeds.map((seed) => generateMap(cave, seed)).map((m) => `${m.templateId}:${m.mirrored}`));
  expect(seen.size).toBe(caveTemplates.length * 2);
});
