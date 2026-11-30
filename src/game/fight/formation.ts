import type { PlayerAction, Row } from '../expeditions/simulate';

// The fight screen's lanes: dragging a hero into a lane swaps whoever stands
// there into the other one. Each move is an ordinary row order, so every
// standing hero that changes rows loses their next turn; a downed one moves
// for free (see simulate.ts).

type Lane = { heroId: string; row: Row; out: boolean };

const other = (row: Row): Row => (row === 'front' ? 'back' : 'front');

/** The row orders that put `heroId` in `to` and send everyone there, downed or not, to the other lane. */
export function formationSwap(heroes: Lane[], heroId: string, to: Row): PlayerAction[] {
  const moved = heroes.find((h) => h.heroId === heroId);
  if (!moved || moved.row === to) return [];
  const displaced = heroes.filter((h) => h.heroId !== heroId && h.row === to);
  return [{ kind: 'row', heroId, row: to }, ...displaced.map((h): PlayerAction => ({ kind: 'row', heroId: h.heroId, row: other(to) }))];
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
