import { elbowLegs, knownBounds, legRect, offscreen, scrollTarget } from './mapView';

describe('the map viewport', () => {
  const rooms = { a: { x: 2, y: 4 }, b: { x: 3, y: 4 }, c: { x: 1, y: 0 }, d: { x: 4, y: 1 } };

  it('spans only the rooms the party knows of', () => {
    expect(knownBounds(rooms, { a: 'visited', b: 'frontier', c: 'dark', d: 'dark' })).toEqual({ minX: 2, minY: 4, maxX: 3, maxY: 4 });
    expect(knownBounds(rooms, { a: 'visited', b: 'frontier', c: 'frontier', d: 'visited' })).toEqual({ minX: 1, minY: 0, maxX: 4, maxY: 4 });
  });

  it('centres a room when it can, and stops at the content’s edges', () => {
    const content = { w: 600, h: 400 };
    const viewport = { w: 300, h: 200 };
    expect(scrollTarget({ x: 300, y: 200 }, content, viewport)).toEqual({ x: 150, y: 100 });
    expect(scrollTarget({ x: 20, y: 20 }, content, viewport)).toEqual({ x: 0, y: 0 });
    expect(scrollTarget({ x: 590, y: 390 }, content, viewport)).toEqual({ x: 300, y: 200 });
    // Content smaller than the viewport doesn't scroll.
    expect(scrollTarget({ x: 50, y: 50 }, { w: 100, h: 100 }, viewport)).toEqual({ x: 0, y: 0 });
  });

  it('says which way the off-screen rooms lie', () => {
    const viewport = { w: 300, h: 200 };
    expect(offscreen([{ x: 150, y: 100 }], { x: 0, y: 0 }, viewport)).toEqual({ left: false, right: false, up: false, down: false });
    expect(offscreen([{ x: 450, y: 100 }, { x: 150, y: -20 }], { x: 0, y: 0 }, viewport)).toEqual({ left: false, right: true, up: true, down: false });
    expect(offscreen([{ x: 10, y: 260 }], { x: 50, y: 0 }, viewport)).toEqual({ left: true, right: false, up: false, down: true });
  });
});

describe('a diagonal door', () => {
  const none = () => false;

  it('runs across from a, then into b, bending on the empty corner', () => {
    // The trail's fork: from the middle room up-left into a fork room.
    expect(elbowLegs([2, 2], [1, 1], none)).toEqual([
      { from: [2, 2], to: [1, 2], fromRoom: true, toRoom: false },
      { from: [1, 2], to: [1, 1], fromRoom: false, toRoom: true },
    ]);
    // woods-1's den door: the across corner (1,1) is a room, so it bends on (2,0) instead.
    const rooms = new Set(['1,1']);
    expect(elbowLegs([2, 1], [1, 0], ([x, y]) => rooms.has(`${x},${y}`)).map((l) => l.to)).toEqual([[2, 0], [1, 0]]);
  });

  it('draws each run between its two ends, whichever way it goes', () => {
    const [cell, pad, thick] = [100, 10, 14];
    const [across, up] = elbowLegs([2, 2], [1, 1], none).map((leg) => legRect(leg, cell, pad, thick));
    // From the middle of (1,2) to just under the tile of (2,2), on row 2.
    expect(across).toEqual({ left: 143, top: 243, width: 69, height: 14, across: true });
    // From the middle of (1,2) up to just under the tile of (1,1), in column 1.
    expect(up).toEqual({ left: 143, top: 188, width: 14, height: 69, across: false });
    // The other way round gives the same runs.
    const [right] = elbowLegs([0, 2], [1, 1], none).map((leg) => legRect(leg, cell, pad, thick));
    expect(right).toEqual({ left: 88, top: 243, width: 69, height: 14, across: true });
  });

  it('matches a straight door between neighbours', () => {
    expect(legRect({ from: [1, 0], to: [2, 0], fromRoom: true, toRoom: true }, 100, 10, 14)).toEqual({ left: 188, top: 43, width: 24, height: 14, across: true });
  });
});
