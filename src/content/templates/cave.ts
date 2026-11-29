import type { MapTemplate } from '@/game/dungeon/types';

// Cave maps, 5 columns, drawn top (the boss) to bottom (the way in). One
// character per cell:
//   .  no room          S  the way in      o  the outer rooms
//   G  the gatekeeper   D  the antechamber X  the boss
//   a b c  a wing       A B C  the wing's end, with its key mini-boss
// Neighbours of the same zone connect on their own (S with o, A with a);
// zones only meet through the listed doors. A door between two cells of one
// zone replaces their own connection (a locked side room).

export const caveTemplates: MapTemplate[] = [
  {
    id: 'cave-1',
    rows: [
      'AaXcC',
      '.aDc.',
      'BbG..',
      '.ooo.',
      'oo.oo',
      '.oSo.',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] },
      { a: [2, 2], b: [2, 1] },
      { a: [2, 2], b: [1, 2] },
      { a: [2, 1], b: [1, 1] },
      { a: [2, 1], b: [3, 1] },
      { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [3, 4], b: [4, 4], lock: 'side' },
    ],
  },
  {
    id: 'cave-2',
    rows: [
      'AaXbB',
      '.aDb.',
      'CcGoo',
      'ooo.o',
      '.oSoo',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] },
      { a: [2, 2], b: [2, 1] },
      { a: [2, 2], b: [1, 2] },
      { a: [2, 1], b: [1, 1] },
      { a: [2, 1], b: [3, 1] },
      { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [1, 3], b: [0, 3], lock: 'side' },
    ],
  },
  {
    id: 'cave-3',
    rows: [
      'BbXaA',
      '.bDa.',
      'CcG..',
      '.ooo.',
      'oo.o.',
      '.oS..',
    ],
    doors: [
      { a: [2, 3], b: [2, 2] },
      { a: [2, 2], b: [2, 1] },
      { a: [2, 2], b: [1, 2] },
      { a: [2, 1], b: [1, 1] },
      { a: [2, 1], b: [3, 1] },
      { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [1, 4], b: [0, 4], lock: 'side' },
    ],
  },
];
