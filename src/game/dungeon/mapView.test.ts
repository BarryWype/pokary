import { knownBounds, offscreen, scrollTarget } from './mapView';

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
