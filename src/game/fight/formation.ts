import type { PlayerAction, Row } from '../expeditions/simulate';

// The fight screen's lanes. Any number of heroes may stand in either lane,
// the front one included, or none at all (the fight then strikes anyone; see
// simulate.ts). Dropping a hero on an empty part of a lane moves that hero
// alone; dropping them on another hero swaps the two heroes' lanes. Each move
// is an ordinary row order, so every standing hero that changes rows loses
// their next turn; a downed one moves for free (see simulate.ts).

type Lane = { heroId: string; row: Row; out: boolean };

/** The row order that puts `heroId` in `to`; nobody else moves. */
export function formationMove(heroes: Lane[], heroId: string, to: Row): PlayerAction[] {
  const moved = heroes.find((h) => h.heroId === heroId);
  if (!moved || moved.row === to) return [];
  return [{ kind: 'row', heroId, row: to }];
}

/** The row orders that swap two heroes' lanes, downed or not; nothing when they share a lane. */
export function formationSwap(heroes: Lane[], heroId: string, withId: string): PlayerAction[] {
  const a = heroes.find((h) => h.heroId === heroId);
  const b = heroes.find((h) => h.heroId === withId);
  if (!a || !b || a === b || a.row === b.row) return [];
  return [
    { kind: 'row', heroId: a.heroId, row: b.row },
    { kind: 'row', heroId: b.heroId, row: a.row },
  ];
}

/** A hero token's box on the field, where it stands now (its lane's offset included). */
export type DropBox = { heroId: string; x: number; y: number; width: number; height: number };

/** Whose token the dragged token's centre lands on once moved by (`dx`, `dy`), if anyone else's. */
export function dropOnto(boxes: DropBox[], heroId: string, dx: number, dy: number): string | null {
  const dragged = boxes.find((b) => b.heroId === heroId);
  if (!dragged) return null;
  const cx = dragged.x + dragged.width / 2 + dx;
  const cy = dragged.y + dragged.height / 2 + dy;
  const hit = boxes.find((b) => b.heroId !== heroId && cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height);
  return hit?.heroId ?? null;
}

/** The row orders for a drop: onto another hero swaps the two, anywhere else moves the hero alone into `lane`. */
export function formationDrop(heroes: Lane[], heroId: string, drop: { onto: string | null; lane: Row }): PlayerAction[] {
  return drop.onto ? formationSwap(heroes, heroId, drop.onto) : formationMove(heroes, heroId, drop.lane);
}

/** The heroes' rows once the queued orders are played: the last row order for a hero wins. */
export function plannedRows<T extends Lane>(heroes: T[], orders: PlayerAction[]): T[] {
  const rows = new Map<string, Row>();
  for (const o of orders) if (o.kind === 'row') rows.set(o.heroId, o.row);
  return heroes.map((h) => (rows.has(h.heroId) ? { ...h, row: rows.get(h.heroId)! } : h));
}

/** The focus once the queued orders are played: the last focus order, else the current one. */
export function plannedFocus(focus: number | null, orders: PlayerAction[]): number | null {
  let planned = focus;
  for (const o of orders) if (o.kind === 'focus') planned = o.enemy;
  return planned;
}

/**
 * The queued orders with a swap folded in: a hero's new row order replaces
 * their older one, and an order back to the row they stand in now is dropped,
 * so changing your mind before the round costs no turn.
 */
export function withRowOrders(current: Lane[], orders: PlayerAction[], swap: PlayerAction[]): PlayerAction[] {
  const moving = new Set(swap.flatMap((o) => (o.kind === 'row' ? [o.heroId] : [])));
  const kept = orders.filter((o) => !(o.kind === 'row' && moving.has(o.heroId)));
  const fresh = swap.filter((o) => o.kind === 'row' && current.find((h) => h.heroId === o.heroId)?.row !== o.row);
  return [...kept, ...fresh];
}
