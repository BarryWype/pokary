import type { MapTemplate } from '@/game/dungeon/types';

// The Ravine's small maps (doc/design/act-one-part-3-prompt.md §3), drawn going
// down — row 0 is the bottom of the ravine, the way in is at the bottom. One
// character per cell:
//   .  no room   S  the way in   o  a room   X  the brood mother
// Like the cave templates, a door between two cells of one zone replaces their
// own connection: the side room hangs off a main-path room behind a locked
// side door. Room types are drawn from the location's own `roomWeights`
// (fight, loot, rockfall, nothing), except the side room (always a loot room).

/**
 * ravine-1: eight rooms — a fork at the top of the descent with a way on to
 * the brood mother either side, and the wreckers' locked side room off the
 * right-hand path.
 */
export const ravineTemplates: MapTemplate[] = [
  {
    id: 'ravine-1',
    small: true,
    rows: ['X....', '.o.o.', '..o..', '.o.oo', '..S..'],
    doors: [
      { a: [0, 0], b: [1, 1] },
      { a: [1, 1], b: [2, 2] },
      { a: [3, 1], b: [2, 2] },
      { a: [2, 2], b: [1, 3] },
      { a: [2, 2], b: [3, 3] },
      { a: [1, 3], b: [2, 4] },
      { a: [3, 3], b: [2, 4] },
      { a: [3, 3], b: [4, 3], lock: 'side' },
    ],
  },
  /**
   * ravine-2: seven rooms — a fork a little way down, the brood mother up a
   * dead-end crawl at the top, and the locked side room off the fork's right
   * arm.
   */
  {
    id: 'ravine-2',
    small: true,
    rows: ['.X...', '..o..', '.o.oo', '..o..', '..S..'],
    doors: [
      { a: [1, 0], b: [2, 1] },
      { a: [2, 1], b: [1, 2] },
      { a: [2, 1], b: [3, 2] },
      { a: [1, 2], b: [2, 3] },
      { a: [3, 2], b: [2, 3] },
      { a: [2, 3], b: [2, 4] },
      { a: [3, 2], b: [4, 2], lock: 'side' },
    ],
  },
];
