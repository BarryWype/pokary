import type { MapTemplate } from '@/game/dungeon/types';

// Mine maps: you go down — the way in is at the TOP of the map and the boss at
// the bottom, a little taller than the caves. `rubble` doors block only a
// shortcut, an optional wing and side rooms, never the way to the keys or the
// boss (templates.test.ts checks that). Same cell language as cave.ts.

export const mineTemplates: MapTemplate[] = [
  {
    id: 'mine-1',
    rows: [
      '.oSob',
      'oo.oB',
      'aoooc',
      'a.G.c',
      'a.D.c',
      'A.X.C',
    ],
    doors: [
      { a: [2, 2], b: [2, 3] }, { a: [2, 3], b: [2, 4] }, { a: [2, 4], b: [2, 5], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [3, 2], b: [4, 2] },
      { a: [3, 0], b: [4, 0], lock: 'rubble' }, // the short wing B
      { a: [3, 1], b: [3, 2], lock: 'rubble' }, // a shortcut down the right side
      { a: [1, 1], b: [0, 1], lock: 'side' },
    ],
  },
  {
    id: 'mine-2',
    rows: [
      'CcSoo',
      '.oo..',
      'aoooo',
      'a.G.b',
      'a.D.b',
      'A.X.B',
    ],
    doors: [
      { a: [2, 2], b: [2, 3] }, { a: [2, 3], b: [2, 4] }, { a: [2, 4], b: [2, 5], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [4, 2], b: [4, 3] },
      { a: [2, 0], b: [1, 0], lock: 'rubble' }, // wing C, right by the way in
      { a: [2, 1], b: [2, 2], lock: 'rubble' }, // the straight shaft down
      { a: [3, 0], b: [4, 0], lock: 'side' },
    ],
  },
];
