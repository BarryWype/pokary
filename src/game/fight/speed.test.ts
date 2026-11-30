import { fightRules } from '@/content/fight';

import { actionTime, clockFillPerTick, combineHaste, emptyFx, fillPerTick, frozenAt, hasteAt, slowAt, withFreeze, withHaste, withSlow } from './speed';

describe('the Speed curve', () => {
  it('matches the design doc’s table for heroes', () => {
    expect(actionTime(-2, 'hero')).toBe(6.0); // clamped
    expect(actionTime(0, 'hero')).toBeCloseTo(5.95, 2);
    expect(actionTime(3, 'hero')).toBeCloseTo(4.8, 1);
    expect(actionTime(6, 'hero')).toBeCloseTo(4.0, 1);
    expect(actionTime(9, 'hero')).toBeCloseTo(3.5, 1);
    expect(actionTime(12, 'hero')).toBeCloseTo(3.2, 1);
    expect(actionTime(16, 'hero')).toBeCloseTo(2.9, 1);
    expect(actionTime(21, 'hero')).toBeCloseTo(2.7, 1);
    expect(actionTime(26, 'hero')).toBeCloseTo(2.6, 1);
    expect(actionTime(40, 'hero')).toBeGreaterThan(2.5);
  });

  it('clamps enemies to 2.0–7.0 s (the 2.0 floor binds through haste; the curve’s asymptote is 2.5)', () => {
    expect(actionTime(-10, 'enemy')).toBe(7.0);
    expect(actionTime(30, 'enemy')).toBeGreaterThan(2.5);
    expect(actionTime(30, 'enemy', 1.6)).toBe(2.0);
  });

  it('each extra point of Speed is worth less than the one before', () => {
    const deltas = [5, 6, 7, 8, 9, 10].map((s) => actionTime(s, 'hero') - actionTime(s + 1, 'hero'));
    for (let i = 1; i < deltas.length; i++) expect(deltas[i]).toBeLessThan(deltas[i - 1]);
    expect(deltas[0]).toBeGreaterThan(0);
  });
});

describe('haste stacking', () => {
  it('multiplies and clamps each multiplier to 0.5–1.6', () => {
    expect(combineHaste([])).toBe(1);
    expect(combineHaste([1.3, 1.3])).toBeCloseTo(1.6, 5);
    expect(combineHaste([0.7, 0.7])).toBeCloseTo(0.5, 5);
    expect(combineHaste([2, 0.1])).toBe(0.5);
  });

  it('haste shortens the action time within the clamp', () => {
    expect(actionTime(6, 'hero', 1.3)).toBeCloseTo(4.0 / 1.3, 5);
    expect(actionTime(30, 'hero', 1.6)).toBe(2.5); // the hero floor still applies
  });
});

describe('fillPerTick', () => {
  it('fills a normal hero’s gauge in 4 s at 1x', () => {
    const fill = fillPerTick(6, 'hero');
    expect(fill).toBeCloseTo((fightRules.tickMs / 1000) / 4.0, 10);
    expect(40 * fill).toBeCloseTo(1, 5);
  });
});

describe('clock gauge effects', () => {
  const base = fillPerTick(6, 'hero'); // 0.025 per tick at 4 s actions
  const fill = (fx: ReturnType<typeof emptyFx>, tick: number, extra?: number) => clockFillPerTick(6, 'hero', fx, tick, extra);

  it('haste multiplies the fill for its duration, then wears off', () => {
    const fx = withHaste(emptyFx(), 1.3, 80);
    expect(hasteAt(fx, 79)).toBe(1.3);
    expect(hasteAt(fx, 80)).toBeNull();
    expect(fill(fx, 10)).toBeCloseTo(base * 1.3, 10);
    expect(fill(fx, 80)).toBeCloseTo(base, 10);
  });

  it('slow divides the fill for its duration', () => {
    const fx = withSlow(emptyFx(), 0.7, 80);
    expect(slowAt(fx, 10)).toBe(0.7);
    expect(fill(fx, 10)).toBeCloseTo(base * 0.7, 10);
    expect(fill(fx, 81)).toBeCloseTo(base, 10);
  });

  it('freeze pauses the gauge entirely, and holds past an earlier freeze', () => {
    const fx = withFreeze(withFreeze(emptyFx(), 10), 20);
    expect(frozenAt(fx, 19)).toBe(true);
    expect(frozenAt(fx, 20)).toBe(false);
    expect(fill(fx, 15)).toBe(0);
    expect(fill(fx, 25)).toBeCloseTo(base, 10);
  });

  it('clamps haste and slow stacked together to 0.5–1.6', () => {
    const both = withSlow(withHaste(emptyFx(), 1.6, 100), 0.5, 100);
    expect(fill(both, 10)).toBeCloseTo(base * 0.8, 10);
    // The product clamps to 0.5: an 8 s action, which the hero clamp then holds at 6 s.
    const extreme = withSlow(withHaste(emptyFx(), 3, 100), 0.1, 100);
    expect(fill(extreme, 10)).toBeCloseTo(fightRules.tickMs / 1000 / 6.0, 10);
  });

  it('applies the clamps after haste: a fully hasted fast hero acts no faster than every 2.5 s, an enemy every 2.0 s', () => {
    const fx = withHaste(emptyFx(), 1.6, 100);
    expect(clockFillPerTick(30, 'hero', fx, 10)).toBeCloseTo(fightRules.tickMs / 1000 / 2.5, 10);
    expect(clockFillPerTick(30, 'enemy', fx, 10)).toBeCloseTo(fightRules.tickMs / 1000 / 2.0, 10);
  });

  it('extra haste (Fleet-footed) multiplies on top of timed effects', () => {
    const fx = withHaste(emptyFx(), 1.3, 100);
    expect(fill(fx, 10, 1.15)).toBeCloseTo(base * 1.495, 10);
  });
});
