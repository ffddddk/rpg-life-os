import { describe, expect, it } from 'vitest';
import {
  completeQuestInSave,
  createQuest,
  getScheduledQuestsForDate,
  isQuestCompletedOnDate,
  runDailyRollover,
  uncompleteQuestInSave,
} from '../src/domain/quests';
import { createSeedSave } from '../src/domain/seed';

describe('quests & daily rollover', () => {
  it('completes and uncompletes a side quest updating hero XP/gold/stats', () => {
    const save = createSeedSave('2026-12-29');
    const q = createQuest({
      title: '完成线性代数作业',
      kind: 'side',
      difficulty: 'B',
      stat: 'INT',
      dueDate: '2026-12-29',
    });
    save.quests.push(q);

    const done = completeQuestInSave(save, q.id, '2026-12-29', '2026-12-29T10:00:00Z', () => 0.99);
    expect(done).not.toBeNull();
    expect(done!.loot.xpGained).toBeGreaterThan(0);
    expect(done!.save.hero.gold).toBeGreaterThan(save.hero.gold);
    expect(done!.save.hero.stats.INT).toBe(save.hero.stats.INT + 2);
    expect(isQuestCompletedOnDate(done!.save.quests.find((x) => x.id === q.id)!, '2026-12-29')).toBe(true);

    const reverted = uncompleteQuestInSave(done!.save, q.id, '2026-12-29');
    expect(reverted).not.toBeNull();
    expect(isQuestCompletedOnDate(reverted!.quests.find((x) => x.id === q.id)!, '2026-12-29')).toBe(false);
  });

  it('auto-consumes freeze ticket when missing exactly 1 day', () => {
    const save = createSeedSave('2026-12-27');
    save.hero.streakDays = 6;
    save.hero.freezeTickets = 1;
    save.preferences.autoUseFreezeTicket = true;

    const rolled = runDailyRollover(save, '2026-12-29');
    expect(rolled.hero.streakDays).toBe(6);
    expect(rolled.hero.freezeTickets).toBe(0);
    expect(rolled.streakUsedFreezeOn).toBe('2026-12-28');
  });

  it('sorts scheduled quests chronologically for a date', () => {
    const save = createSeedSave('2026-12-29');
    save.quests = [
      createQuest({ title: '晚课', kind: 'daily', difficulty: 'C', stat: 'INT', startTime: '19:00', repeatDays: [2] }),
      createQuest({ title: '早课', kind: 'daily', difficulty: 'C', stat: 'INT', startTime: '08:00', repeatDays: [2] }),
    ];
    // 2026-12-29 is Tuesday (weekday 2)
    const list = getScheduledQuestsForDate(save.quests, '2026-12-29', true);
    expect(list.map((q) => q.title)).toEqual(['早课', '晚课']);
  });
});
