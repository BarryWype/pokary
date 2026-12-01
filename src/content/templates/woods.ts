import type { MapTemplate } from '@/game/dungeon/types';

// The Hunting Woods' small maps (doc/design/act-one-part-2-prompt.md §2): one
// character per cell —
//   .  no room   S  the way in   o  a room   X  old one-eye's den
// Small templates carry no gate, antechamber, wings or locks: just S, rooms
// and X. Room types are drawn from the location's own `roomWeights` (fight,
// loot, felledTree, nothing), not fixed here.

/**
 * woods-1: eight rooms — a fork at the way in, a four-way junction at B, a
 * dead-end spur at the left edge, and old one-eye at the far end.
 */
export const woodsTemplates: MapTemplate[] = [
  {
    id: 'woods-1',
    small: true,
    rows: ['.X...', 'ooo..', '..o..', '.o.o.', '..S..'],
    // Adjacent rooms join on their own (left to right, top to bottom); the forks, the spur and the den's door are explicit.
    doors: [
      { a: [2, 2], b: [1, 3] },
      { a: [2, 2], b: [3, 3] },
      { a: [1, 3], b: [2, 4] },
      { a: [3, 3], b: [2, 4] },
      { a: [2, 1], b: [1, 0] },
    ],
  },
  /**
   * woods-2: six rooms — a chain from the way in with a fork at the middle
   * room (one way on to the den, one back to the way in) and a dead-end spur.
   */
  {
    id: 'woods-2',
    small: true,
    rows: ['X....', '.o.o.', '..o..', '...o.', '..S..'],
    doors: [
      { a: [1, 1], b: [0, 0] },
      { a: [1, 1], b: [2, 2] },
      { a: [3, 1], b: [2, 2] },
      { a: [2, 2], b: [3, 3] },
      { a: [3, 3], b: [2, 4] },
    ],
  },
  /**
   * woods-3: seven rooms — a fork at the way in, a three-way junction in the
   * middle, a dead-end spur at the right edge, and old one-eye at the far end.
   */
  {
    id: 'woods-3',
    small: true,
    rows: ['..X..', '.o...', '..o.o', '.o.o.', '..S..'],
    doors: [
      { a: [1, 1], b: [2, 0] },
      { a: [1, 1], b: [2, 2] },
      { a: [2, 2], b: [1, 3] },
      { a: [2, 2], b: [3, 3] },
      { a: [4, 2], b: [3, 3] },
      { a: [1, 3], b: [2, 4] },
      { a: [3, 3], b: [2, 4] },
    ],
  },
];
