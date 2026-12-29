import { describe, expect, it } from 'vitest';
import {
  abandonFocusSession,
  completeFocusSession,
  getFocusRemainingMs,
  startFocusSession,
} from '../src/domain/dungeon';
import { createSeedSave } from '../src/domain/seed';

describe('focus dungeon state machine', () => {
  it('computes remaining time from wall-clock timestamps and completes cleanly', () => {
    const save = createSeedSave('2026-12-29');
    const t0 = 1_700_000_000_000;
    const started = startFocusSession(save, { durationMin: 25, questTitle: '刷题' }, t0);
    expect(getFocusRemainingMs(started.activeFocus, t0 + 5 * 60_000)).toBe(20 * 60_000);

    const res = completeFocusSession(started, '2026-12-29', t0 + 25 * 60_000, () => 0.99);
    expect(res).not.toBeNull();
    expect(res!.save.activeFocus).toBeNull();
    expect(res!.save.hero.totalFocusMinutes).toBe(save.hero.totalFocusMinutes + 25);
    expect(res!.session.completed).toBe(true);
    expect(res!.loot.bossDamage).toBeGreaterThan(0);
  });

  it('applies HP penalty on abandon without deleting hero progress', () => {
    const save = createSeedSave('2026-12-29');
    const started = startFocusSession(save, { durationMin: 15 }, 1000);
    const abandoned = abandonFocusSession(started, 5000);
    expect(abandoned).not.toBeNull();
    expect(abandoned!.save.activeFocus).toBeNull();
    expect(abandoned!.save.hero.hp).toBe(save.hero.hp - abandoned!.hpPenalty);
  });
});
