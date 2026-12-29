import { describe, expect, it } from 'vitest';
import {
  applyMergeDraftsToQuests,
  markDuplicates,
  parseCsvToDrafts,
  parseFreeTextToDrafts,
  parseIcsToDrafts,
  parseJsonDrafts,
} from '../src/domain/importer';
import { createQuest } from '../src/domain/quests';

describe('smart importer', () => {
  it('parses Chinese free-text courses, times, locations, and stats', () => {
    const drafts = parseFreeTextToDrafts(
      '周三 14:00-15:40 高等数学 @A302\n明天 跑步3公里 #运动 B',
      '2026-12-29'
    );
    expect(drafts).toHaveLength(2);
    expect(drafts[0].repeatDays).toEqual([3]);
    expect(drafts[0].startTime).toBe('14:00');
    expect(drafts[0].endTime).toBe('15:40');
    expect(drafts[0].location).toBe('A302');
    expect(drafts[0].stat).toBe('INT');
    expect(drafts[1].stat).toBe('STR');
    expect(drafts[1].dueDate).toBe('2026-12-30');
    expect(drafts[1].difficulty).toBe('B');
  });

  it('parses RFC 5545 .ics calendar events with RRULE BYDAY', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'SUMMARY:信号与系统',
      'LOCATION:教一 105',
      'DTSTART:20261229T083000',
      'DTEND:20261229T100500',
      'RRULE:FREQ=WEEKLY;BYDAY=TU,TH',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const drafts = parseIcsToDrafts(ics);
    expect(drafts).toHaveLength(1);
    expect(drafts[0].title).toBe('信号与系统');
    expect(drafts[0].repeatDays).toEqual([2, 4]);
    expect(drafts[0].startTime).toBe('08:30');
    expect(drafts[0].location).toBe('教一 105');
  });

  it('parses CSV & JSON and flags duplicates', () => {
    const csv = '课程,星期,开始时间,结束时间,教室\n模拟电路,周一,10:20,12:00,教二302';
    const csvDrafts = parseCsvToDrafts(csv);
    expect(csvDrafts).toHaveLength(1);
    expect(csvDrafts[0].repeatDays).toEqual([1]);

    const existing = [
      createQuest({
        title: '模拟电路',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '10:20',
        repeatDays: [1],
      }),
    ];
    const marked = markDuplicates(csvDrafts, existing);
    expect(marked[0].isDuplicate).toBe(true);
    expect(marked[0].matchType).toBe('exact');
    expect(marked[0].matchedQuestId).toBe(existing[0].id);
    expect(marked[0].conflictAction).toBe('skip');
    expect(marked[0].selected).toBe(false);

    const jsonDrafts = parseJsonDrafts(JSON.stringify([{ title: '算法刷题', difficulty: 'A', stat: 'CRT' }]));
    expect(jsonDrafts[0].difficulty).toBe('A');
  });

  it('merges updated courses while preserving original history, streak, subtasks, and unrelated quests', () => {
    const origCourse = {
      ...createQuest({
        title: '高等数学',
        description: '记得带计算器',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '08:30',
        endTime: '10:05',
        location: '教三201',
        repeatDays: [1, 3],
        tag: '课程',
        color: 'ocean',
        subtasks: ['复习第三章', '交习题册'],
      }),
      completed: true,
      lastCompletedDate: '2026-12-28',
      completedAt: '2026-12-28T02:00:00.000Z',
      streak: 5,
    };
    const unrelatedQuest = createQuest({
      title: '英语六级背单词',
      kind: 'daily',
      difficulty: 'C',
      stat: 'INT',
      repeatDays: [1, 2, 3, 4, 5],
    });

    const parsed = parseFreeTextToDrafts(
      '周一 08：30–10：15 高等数学 @教二305\n周三 08:30-10:05 高等数学 @教二305\n周五 14:00-15:40 概率论 @理学院102',
      '2026-12-29',
      'ocr'
    );
    const marked = markDuplicates(parsed, [origCourse, unrelatedQuest]);
    // First item matches title (similar because repeatDays differs [1] vs [1,3])
    expect(marked[0].matchedQuestId).toBe(origCourse.id);
    expect(marked[0].matchType).toBe('similar');
    expect(marked[0].existingSummary).toContain('连胜5');
    // Third item is brand new
    expect(marked[2].matchedQuestId).toBeUndefined();
    expect(marked[2].conflictAction).toBe('add');

    // User opts to update matched item 0, keep item 1 skipped, and add item 2
    const chosen = marked.map((d, idx) =>
      idx === 0 ? { ...d, selected: true, conflictAction: 'update' as const } : d
    );
    const merged = applyMergeDraftsToQuests([origCourse, unrelatedQuest], chosen);

    expect(merged.added).toBe(1);
    expect(merged.updated).toBe(1);
    expect(merged.skipped).toBe(1);
    expect(merged.quests).toHaveLength(3);

    const updated = merged.quests.find((q) => q.id === origCourse.id)!;
    expect(updated.location).toBe('教二305');
    expect(updated.endTime).toBe('10:15');
    // All original progress & notes preserved
    expect(updated.description).toBe('记得带计算器');
    expect(updated.subtasks).toEqual(origCourse.subtasks);
    expect(updated.completed).toBe(true);
    expect(updated.lastCompletedDate).toBe('2026-12-28');
    expect(updated.completedAt).toBe('2026-12-28T02:00:00.000Z');
    expect(updated.streak).toBe(5);
    expect(updated.color).toBe('ocean');
    expect(updated.createdAt).toBe(origCourse.createdAt);

    // Unrelated quest preserved verbatim
    const kept = merged.quests.find((q) => q.id === unrelatedQuest.id)!;
    expect(kept).toEqual(unrelatedQuest);
  });

  it('allows adding a duplicate as a separate item without modifying the original', () => {
    const existing = createQuest({
      title: '大学物理',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '10:00',
      repeatDays: [2],
      location: '教一101',
    });
    const drafts = markDuplicates(
      parseFreeTextToDrafts('周二 10:00-11:40 大学物理 @教一101', '2026-12-29'),
      [existing]
    );
    const forcedAdd = drafts.map((d) => ({ ...d, selected: true, conflictAction: 'add' as const }));
    const res = applyMergeDraftsToQuests([existing], forcedAdd);
    expect(res.added).toBe(1);
    expect(res.updated).toBe(0);
    expect(res.quests).toHaveLength(2);
    expect(res.quests.find((q) => q.id === existing.id)).toEqual(existing);
  });

  it('skips standalone teacher lines in free-text OCR fallback', () => {
    const drafts = parseFreeTextToDrafts(
      '周一 08:00-09:40 复变函数 @C座311\n贺福利[副教授]\n王晓丽[教授],董密[教授]\n教师：张伟\n周二 10:00-11:40 大学物理',
      '2026-12-30',
      'ocr'
    );
    expect(drafts.map((d) => d.title)).toEqual(['复变函数', '大学物理']);
  });

  it('skips standalone classroom lines in free-text OCR fallback', () => {
    const drafts = parseFreeTextToDrafts(
      '周一 08:00-09:40 复变函数\nC座311\n新校区A座401\n教室：教一105\n田径场\n周二 10:00-11:40 大学物理 @B座208',
      '2026-12-30',
      'ocr'
    );
    expect(drafts.map((d) => d.title)).toEqual(['复变函数', '大学物理']);
  });
});
