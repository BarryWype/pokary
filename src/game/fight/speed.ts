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
