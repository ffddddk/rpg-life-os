import { describe, expect, it } from 'vitest';
import { markDuplicates, parseFreeTextToDrafts } from '../src/domain/importer';
import { createQuest } from '../src/domain/quests';
import {
  deduplicateImportDrafts,
  deduplicateQuests,
  detectDraftTimeConflicts,
  findConflictsForCandidate,
  findDayTimeConflicts,
  findDuplicateQuestGroups,
  layoutDayTimelineColumns,
} from '../src/domain/scheduleAudit';

describe('schedule deduplication & time-conflict detection', () => {
  it('detects and safely deduplicates saved quests occupying the same time slot while keeping richest progress', () => {
    const olderRich = {
      ...createQuest({
        title: '高等数学',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '08:00',
        endTime: '09:40',
        repeatDays: [1, 3],
        activeWeeks: [1, 2, 3, 4],
        subtasks: ['第一章习题'],
        description: '携带教材',
      }),
      completed: true,
      lastCompletedDate: '2026-12-29',
      streak: 7,
    };

    const dupWithExtraMeta = createQuest({
      title: ' 高等数学 ',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '08:00',
      endTime: '09:40',
      location: 'C座311',
      teacher: '张教授',
      repeatDays: [1, 3],
      activeWeeks: [1, 2, 3, 4, 5],
      subtasks: ['第一章习题', '第二章预习'],
    });

    // Disjoint weeks at same time slot must NOT be treated as duplicates
    const secondHalfTerm = createQuest({
      title: '高等数学',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '08:00',
      endTime: '09:40',
      location: 'A座202',
      repeatDays: [1, 3],
      activeWeeks: [11, 12, 13, 14],
    });

    const groups = findDuplicateQuestGroups([olderRich, dupWithExtraMeta, secondHalfTerm]);
    expect(groups).toHaveLength(1);
    expect(groups[0].keepId).toBe(olderRich.id);
    expect(groups[0].removeIds).toEqual([dupWithExtraMeta.id]);

    const res = deduplicateQuests([olderRich, dupWithExtraMeta, secondHalfTerm]);
    expect(res.removedCount).toBe(1);
    expect(res.groupsMerged).toBe(1);
    expect(res.quests).toHaveLength(2);

    const kept = res.quests.find((q) => q.id === olderRich.id)!;
    expect(kept.streak).toBe(7);
    expect(kept.completed).toBe(true);
    expect(kept.description).toBe('携带教材');
    expect(kept.location).toBe('C座311');
    expect(kept.teacher).toBe('张教授');
    expect(kept.activeWeeks).toEqual([1, 2, 3, 4, 5]);
    expect(kept.subtasks.map((s) => s.title)).toEqual(['第一章习题', '第二章预习']);
  });

  it('flags batch-internal duplicates in markDuplicates and removes all exact duplicates in one click', () => {
    const existing = [
      createQuest({
        title: '数据结构',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '14:00',
        endTime: '15:40',
        repeatDays: [2],
      }),
    ];

    const drafts = parseFreeTextToDrafts(
      [
        '周二 14:00-15:40 数据结构 @教一101',
        '周四 08:00-09:40 概率论 @A座201',
        '周四 08:00-09:40 概率论 @A座201',
        '周五 10:00-11:40 大学物理 @B座302',
      ].join('\n'),
      '2026-12-30'
    );

    const marked = markDuplicates(drafts, existing);
    expect(marked[0].isDuplicate).toBe(true);
    expect(marked[0].matchedQuestId).toBe(existing[0].id);
    expect(marked[1].isDuplicate).toBe(false);
    expect(marked[2].isDuplicate).toBe(true);
    expect(marked[2].matchedQuestId).toBeUndefined();
    expect(marked[2].selected).toBe(false);
    expect(marked[3].isDuplicate).toBe(false);

    const deduped = deduplicateImportDrafts(marked);
    expect(deduped.removedCount).toBe(2);
    expect(deduped.drafts.map((d) => d.title)).toEqual(['概率论', '大学物理']);
  });

  it('detects overlapping time conflicts across day timeline, import drafts, and quick-add candidates', () => {
    const courseA = createQuest({
      title: '自动化专业导论',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '14:00',
      endTime: '15:40',
      repeatDays: [4],
      activeWeeks: [1, 2, 3, 4, 5, 6, 7, 8],
    });
    const courseB = createQuest({
      title: '人工智能基础及应用',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '14:00',
      endTime: '15:40',
      repeatDays: [4],
      activeWeeks: [11, 12, 13, 14, 15, 16, 17, 18],
    });
    const courseOverlap = createQuest({
      title: '学科竞赛辅导',
      kind: 'daily',
      difficulty: 'A',
      stat: 'CRT',
      startTime: '15:00',
      endTime: '16:30',
      repeatDays: [4],
      activeWeeks: [5, 6, 7, 8],
    });

    // Disjoint weeks (1-8 vs 11-18) do NOT conflict
    const noConflictDrafts = detectDraftTimeConflicts(
      [
        {
          id: 'd1',
          selected: true,
          title: '人工智能基础及应用',
          kind: 'daily',
          difficulty: 'B',
          stat: 'INT',
          startTime: '14:00',
          endTime: '15:40',
          repeatDays: [4],
          activeWeeks: [11, 12, 13, 14, 15, 16, 17, 18],
          isDuplicate: false,
          conflictAction: 'add',
          source: 'ocr',
        },
      ],
      [courseA]
    );
    expect(noConflictDrafts.size).toBe(0);

    // Overlapping weeks & time DO conflict
    const conflictDrafts = detectDraftTimeConflicts(
      [
        {
          id: 'd2',
          selected: true,
          title: '学科竞赛辅导',
          kind: 'daily',
          difficulty: 'A',
          stat: 'CRT',
          startTime: '15:00',
          endTime: '16:30',
          repeatDays: [4],
          activeWeeks: [5, 6, 7, 8],
          isDuplicate: false,
          conflictAction: 'add',
          source: 'ocr',
        },
      ],
      [courseA, courseB]
    );
    expect(conflictDrafts.get('d2')?.map((c) => c.withTitle)).toEqual(['自动化专业导论']);

    // Day timeline conflict & side-by-side column layout
    const dayConflicts = findDayTimeConflicts([courseA, courseOverlap]);
    expect(dayConflicts.get(courseA.id)?.[0].id).toBe(courseOverlap.id);
    expect(dayConflicts.get(courseOverlap.id)?.[0].id).toBe(courseA.id);

    const layout = layoutDayTimelineColumns([courseA, courseOverlap]);
    expect(layout.get(courseA.id)).toEqual({ col: 0, totalCols: 2 });
    expect(layout.get(courseOverlap.id)).toEqual({ col: 1, totalCols: 2 });

    // QuickAdd live candidate conflict check
    const liveHits = findConflictsForCandidate(
      {
        title: '临时会议',
        kind: 'daily',
        startTime: '14:30',
        endTime: '15:30',
        repeatDays: [4],
      },
      [courseA]
    );
    expect(liveHits).toHaveLength(1);
    expect(liveHits[0].quest.id).toBe(courseA.id);
  });
});
