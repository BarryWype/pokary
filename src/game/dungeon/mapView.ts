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
