import { describe, expect, it } from 'vitest';
import {
  applyXpAndLevelUp,
  computeStreakBonusPct,
  xpRequiredForLevel,
} from '../src/domain/balance';

describe('balance formulas', () => {
  it('level XP curve grows monotonically', () => {
    expect(xpRequiredForLevel(1)).toBe(100);
    expect(xpRequiredForLevel(2)).toBeGreaterThan(xpRequiredForLevel(1));
    expect(xpRequiredForLevel(10)).toBeGreaterThan(xpRequiredForLevel(5));
  });

  it('handles multi-level-up cleanly', () => {
    const res = applyXpAndLevelUp(1, 0, 100 + xpRequiredForLevel(2) + 25);
    expect(res.level).toBe(3);
    expect(res.levelsGained).toBe(2);
    expect(res.xp).toBe(25);
  });

  it('caps base streak bonus at 45%', () => {
    expect(computeStreakBonusPct(0, 0)).toBe(0);
    expect(computeStreakBonusPct(5, 0)).toBe(15);
    expect(computeStreakBonusPct(30, 0)).toBe(45);
    expect(computeStreakBonusPct(30, 10)).toBe(55);
  });
});
