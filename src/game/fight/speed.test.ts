import { fightRules } from '@/content/fight';

import { actionTime, combineHaste, fillPerTick } from './speed';

describe('the Speed curve', () => {
  it('matches the design doc’s table for heroes', () => {
    expect(actionTime(-2, 'hero')).toBe(6.0); // clamped
    expect(actionTime(0, 'hero')).toBeCloseTo(6.0, 0);
    expect(actionTime(3, 'hero')).toBeCloseTo(4.8, 1);
    expect(actionTime(6, 'hero')).toBeCloseTo(4.0, 1);
    expect(actionTime(9, 'hero')).toBeCloseTo(3.5, 1);
    expect(actionTime(12, 'hero')).toBeCloseTo(3.2, 1);
    expect(actionTime(16, 'hero')).toBeCloseTo(2.9, 1);
    expect(actionTime(21, 'hero')).toBeCloseTo(2.7, 1);
    expect(actionTime(26, 'hero')).toBeCloseTo(2.5, 0); // approaching the floor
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
