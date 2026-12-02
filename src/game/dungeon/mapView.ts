import type { RoomKnowledge } from './run';
import type { Room } from './types';

// The map viewport's geometry, in map cells and pixels: what part of the map
// is worth scrolling over, where to scroll to show a room, and which way the
// rooms you can walk into lie when they are off-screen.

/** The cells the party knows of (visited and frontier rooms), inclusive. */
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export function knownBounds(rooms: Record<string, Pick<Room, 'x' | 'y'>>, known: Record<string, RoomKnowledge>): Bounds {
  const lit = Object.entries(rooms).filter(([id]) => known[id] !== 'dark').map(([, r]) => r);
  if (lit.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return {
    minX: Math.min(...lit.map((r) => r.x)),
    minY: Math.min(...lit.map((r) => r.y)),
    maxX: Math.max(...lit.map((r) => r.x)),
    maxY: Math.max(...lit.map((r) => r.y)),
  };
}

type Size = { w: number; h: number };
type Point = { x: number; y: number };

/** The scroll offset that centres `point` in the viewport, kept inside the content. */
export function scrollTarget(point: Point, content: Size, viewport: Size): Point {
  return {
    x: Math.min(Math.max(0, content.w - viewport.w), Math.max(0, point.x - viewport.w / 2)),
    y: Math.min(Math.max(0, content.h - viewport.h), Math.max(0, point.y - viewport.h / 2)),
  };
}

/** Which edges have a point beyond them, seen through a viewport scrolled to `at`. */
export function offscreen(points: Point[], at: Point, viewport: Size) {
  return {
    left: points.some((p) => p.x < at.x),
    right: points.some((p) => p.x > at.x + viewport.w),
    up: points.some((p) => p.y < at.y),
    down: points.some((p) => p.y > at.y + viewport.h),
  };
}

type Cell = [number, number];

/** One straight run of corridor, from cell to cell; an end at a room stops at its tile, an end at a bend meets the other run. */
export type Leg = { from: Cell; to: Cell; fromRoom: boolean; toRoom: boolean };

/**
 * A diagonal door (the trail's fork, the woods' branches) as an elbow of two
 * straight runs: across from `a`, then up or down into `b`. The bend sits on
 * the empty one of the two corner cells, so the corridor never runs through
 * another room.
 */
export function elbowLegs(a: Cell, b: Cell, hasRoom: (cell: Cell) => boolean): Leg[] {
  const corner: Cell = hasRoom([b[0], a[1]]) ? [a[0], b[1]] : [b[0], a[1]];
  return [
    { from: a, to: corner, fromRoom: true, toRoom: false },
    { from: corner, to: b, fromRoom: false, toRoom: true },
  ];
}

/** A corridor run's rectangle in pixels from the map's origin, for cells `cell` wide, room tiles inset by `pad`, `thick` across. */
export function legRect(leg: Leg, cell: number, pad: number, thick: number) {
  const across = leg.from[1] === leg.to[1];
  const axis = across ? 0 : 1;
  const [lo, loRoom, hi, hiRoom] =
    leg.from[axis] <= leg.to[axis] ? [leg.from[axis], leg.fromRoom, leg.to[axis], leg.toRoom] : [leg.to[axis], leg.toRoom, leg.from[axis], leg.fromRoom];
  // Into a room: up to its tile, a little under it. At a bend: to the cell's middle, plus half the corridor so the runs join square.
  const start = lo * cell + (loRoom ? cell - pad - 2 : (cell - thick) / 2);
  const end = hi * cell + (hiRoom ? pad + 2 : (cell + thick) / 2);
  const side = leg.from[1 - axis] * cell + (cell - thick) / 2;
  return across ? { left: start, top: side, width: end - start, height: thick, across } : { left: side, top: start, width: thick, height: end - start, across };
}
