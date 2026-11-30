import { fightRules } from '@/content/fight';

// The clock's Speed maths (doc/design/per-character-clocks.md): a pure curve
// from effective Speed to action time, the haste/slow stacking, and the
// per-tick fill. All constants live in content/fight.ts.

export type Side = 'hero' | 'enemy';

/** The product of the haste/slow multipliers, each clamped to the configured range. */
export function combineHaste(multipliers: number[]): number {
  const [lo, hi] = fightRules.clock.hasteClamp;
  return Math.min(hi, Math.max(lo, multipliers.reduce((a, b) => a * b, 1)));
}

/**
 * An actor's action time in seconds from its effective Speed:
 * `base + factor × 2^(−(S − ref) / per)`, divided by the haste multiplier,
 * then clamped to the side's floor/ceiling.
 */
export function actionTime(speed: number, side: Side, haste = 1): number {
  const c = fightRules.clock;
  const raw = c.base + c.factor * Math.pow(2, -(speed - c.ref) / c.per);
  const [lo, hi] = side === 'hero' ? c.heroClamp : c.enemyClamp;
  return Math.min(hi, Math.max(lo, raw / combineHaste([haste])));
}

/** How much of a gauge (0–1) fills in one tick. */
export function fillPerTick(speed: number, side: Side, haste = 1): number {
  return (fightRules.tickMs / 1000) / actionTime(speed, side, haste);
}

// Timed gauge effects on the clock (doc section 2): haste and slow multiply
// the fill, freeze pauses it. Pure state plus pure transitions, tested below.

/** An actor's timed gauge effects (clock mode). */
export type ClockFx = {
  /** Fill multiplier while the tick is before `until`. */
  haste: { mult: number; until: number } | null;
  /** Fill multiplier (below 1) while the tick is before `until`. */
  slow: { mult: number; until: number } | null;
  /** The gauge (and any wind-up) pauses while the tick is before this. */
  frozenUntil: number;
};

export const emptyFx = (): ClockFx => ({ haste: null, slow: null, frozenUntil: 0 });

export const hasteAt = (fx: ClockFx, tick: number): number | null => (fx.haste && tick < fx.haste.until ? fx.haste.mult : null);
export const slowAt = (fx: ClockFx, tick: number): number | null => (fx.slow && tick < fx.slow.until ? fx.slow.mult : null);
export const frozenAt = (fx: ClockFx, tick: number): boolean => tick < fx.frozenUntil;

export const withHaste = (fx: ClockFx, mult: number, until: number): ClockFx => ({ ...fx, haste: { mult, until } });
export const withSlow = (fx: ClockFx, mult: number, until: number): ClockFx => ({ ...fx, slow: { mult, until } });
export const withFreeze = (fx: ClockFx, until: number): ClockFx => ({ ...fx, frozenUntil: Math.max(fx.frozenUntil, until) });

/** The haste multiplier on an actor at `tick`: its timed haste and slow, and `extraHaste` (Fleet-footed), clamped as one product. */
export const hasteNow = (fx: ClockFx, tick: number, extraHaste = 1): number => combineHaste([hasteAt(fx, tick) ?? 1, slowAt(fx, tick) ?? 1, extraHaste]);

/**
 * How much of a gauge fills in one tick under timed effects: a frozen actor
 * holds still; haste and slow shorten or lengthen the action time, and the
 * side's clamp applies after them.
 */
export function clockFillPerTick(speed: number, side: Side, fx: ClockFx, tick: number, extraHaste = 1): number {
  if (frozenAt(fx, tick)) return 0;
  return fillPerTick(speed, side, hasteNow(fx, tick, extraHaste));
}
