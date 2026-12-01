import type { MapTemplate } from '@/game/dungeon/types';

// Cemetery maps, 5 columns, drawn top (the chapel's boss) to bottom (the way
// in), in the same cell language as the caves (see cave.ts): rows of graves —
// long parallel wings reached from the outer yard, the chapel behind the
// gatekeeper.

export const cemeteryTemplates: MapTemplate[] = [
  {
    id: 'cemetery-1',
    rows: [
      'aAXBb',
      'a.D.b',
      'aoGob',
      'ooooo',
      'Cc.oo',
      '.oSo.',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [3, 2], b: [4, 2] }, { a: [1, 3], b: [1, 4] },
      { a: [2, 5], b: [1, 5], lock: 'side' },
    ],
  },
  {
    id: 'cemetery-2',
    rows: [
      '.BXA.',
      '.bDa.',
      'CbGao',
      'c.o.o',
      'coooo',
      '.oS..',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [2, 2], b: [1, 2] }, { a: [2, 2], b: [3, 2] }, { a: [1, 4], b: [0, 4] },
      { a: [4, 3], b: [4, 2], lock: 'side' },
    ],
  },
  {
    id: 'cemetery-3',
    rows: [
      'BbXaA',
      '.bDa.',
      '..G..',
      'Ccooo',
      '.o.o.',
      'ooSoo',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [2, 1], b: [1, 1] }, { a: [2, 1], b: [3, 1] }, { a: [2, 3], b: [1, 3] },
      { a: [1, 5], b: [0, 5], lock: 'side' },
    ],
  },
];
