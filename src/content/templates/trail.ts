import type { MapTemplate } from '@/game/dungeon/types';

// Act I's small story maps (doc/design/act-one-part-1-prompt.md §3): one
// character per cell —
//   .  no room   S  the way in   o  a room   X  the camp / the boss
// Small templates carry no gate, antechamber, wings or locks: just S, rooms
// and X. Rooms keep their drawn types through `fixedTypes` (keyed by the
// template's own "x,y" cells, mirrored with the map).

/** The ransacked tavern cellar (§3.2): two rooms, S and X side by side. */
export const cellarTemplates: MapTemplate[] = [
  {
    id: 'cellar-1',
    small: true,
    rows: ['SX'],
    doors: [{ a: [0, 0], b: [1, 0] }],
  },
];

/**
 * The Goblin Trail (§3.3): five rooms — the way in, one fight, then a fork of
 * two rooms side by side (each shows its enemy preview), both leading on to
 * the camp (X). The middle room and the left fork are fights; the right fork
 * is a dropped sack (loot). The left fork carries a fixed Beasts threat — a
 * goblin with his snarling dog — so the trail teaches the first threat; the
 * right fork stays threat-free (flow fixes §2).
 */
export const trailTemplates: MapTemplate[] = [
  {
    id: 'trail-1',
    small: true,
    rows: ['..X..', '.o.o.', '..o..', '..S..'],
    doors: [
      { a: [2, 2], b: [1, 1] },
      { a: [2, 2], b: [3, 1] },
      { a: [1, 1], b: [2, 0] },
      { a: [3, 1], b: [2, 0] },
    ],
    fixedTypes: { '2,2': 'fight', '1,1': 'fight', '3,1': 'loot' },
    fixedEnemies: { '1,1': ['goblinRunt', 'guardDog'] },
    fixedThreats: { '1,1': [{ id: 'beasts', level: 1 }] },
  },
];
