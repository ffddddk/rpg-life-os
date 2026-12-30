import { describe, expect, it } from 'vitest';
import { DEFAULT_ACADEMIC_CONFIG, PERIOD_PRESETS } from '../src/domain/academic';
import { getWeekDates } from '../src/domain/dates';
import type { Quest } from '../src/domain/types';
import {
  buildCourseColorMap,
  buildWeekTimetableModel,
  expandPeriodSlotsToSinglePeriods,
  formatTimetableLocation,
  getCourseBlockColor,
  mapQuestToPeriodSpan,
} from '../src/domain/weekTimetable';

function makeCourse(overrides: Partial<Quest>): Quest {
  return {
    id: overrides.id || 'q_1',
    title: overrides.title || '大学物理B(二)',
    kind: 'daily',
    difficulty: 'B',
    stat: 'INT',
    startTime: '08:00',
    endTime: '09:40',
    repeatDays: [2],
    subtasks: [],
    completed: false,
    streak: 0,
    createdAt: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('weekTimetable', () => {
  it('expands standard 8:00 double-period slots into exact 45-min single periods with 10-min breaks', () => {
    const rows = expandPeriodSlotsToSinglePeriods(DEFAULT_ACADEMIC_CONFIG.periodSlots);
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ period: 1, startTime: '08:00', endTime: '08:45' });
    expect(rows[1]).toMatchObject({ period: 2, startTime: '08:55', endTime: '09:40' });
    expect(rows[2]).toMatchObject({ period: 3, startTime: '10:00', endTime: '10:45' });
    expect(rows[3]).toMatchObject({ period: 4, startTime: '10:55', endTime: '11:40' });
    expect(rows[4]).toMatchObject({ period: 5, startTime: '14:00', endTime: '14:45' });
    expect(rows[5]).toMatchObject({ period: 6, startTime: '14:55', endTime: '15:40' });
    expect(rows[8]).toMatchObject({ period: 9, startTime: '19:00', endTime: '19:45' });
    expect(rows[9]).toMatchObject({ period: 10, startTime: '19:55', endTime: '20:40' });
  });

  it('expands 8:30 preset (95-min double periods) with 5-min breaks cleanly', () => {
    const rows = expandPeriodSlotsToSinglePeriods(PERIOD_PRESETS[1].slots);
    expect(rows[0]).toMatchObject({ period: 1, startTime: '08:30', endTime: '09:15' });
    expect(rows[1]).toMatchObject({ period: 2, startTime: '09:20', endTime: '10:05' });
  });

  it('maps courses by explicit periodRange and by wall-clock time without bleeding into next period', () => {
    const rows = expandPeriodSlotsToSinglePeriods(DEFAULT_ACADEMIC_CONFIG.periodSlots);

    const byPeriod = makeCourse({ periodRange: { start: 3, end: 4 }, startTime: '10:00', endTime: '11:40' });
    expect(mapQuestToPeriodSpan(byPeriod, rows)).toEqual({ startRow: 2, endRow: 3 });

    // Seed-like 08:30-10:05 without periodRange should cover 1-2, not bleed 5 min into period 3
    const byClock = makeCourse({ periodRange: undefined, startTime: '08:30', endTime: '10:05' });
    expect(mapQuestToPeriodSpan(byClock, rows)).toEqual({ startRow: 0, endRow: 1 });

    // Strictly lunchtime item (12:20-13:10) should be classified as off-period
    const lunch = makeCourse({ periodRange: undefined, startTime: '12:20', endTime: '13:10' });
    expect(mapQuestToPeriodSpan(lunch, rows)).toBeNull();
  });

  it('assigns identical colors to the same course across days and distinct colors to different courses', () => {
    const courses = [
      makeCourse({ id: 'c1', title: '大学物理B（二）', repeatDays: [2] }),
      makeCourse({ id: 'c2', title: '大学物理B(二)', repeatDays: [4] }),
      makeCourse({ id: 'c3', title: '模拟电子技术', repeatDays: [2, 5] }),
      makeCourse({ id: 'c4', title: '电路实验', repeatDays: [2, 4] }),
      makeCourse({ id: 'c5', title: '人工智能基础及应用', repeatDays: [2, 4] }),
    ];

    const map = buildCourseColorMap(courses);
    expect(getCourseBlockColor('大学物理B（二）', map)).toBe(getCourseBlockColor('大学物理B(二)', map));
    const uniqueColors = new Set([
      getCourseBlockColor('大学物理B(二)', map),
      getCourseBlockColor('模拟电子技术', map),
      getCourseBlockColor('电路实验', map),
      getCourseBlockColor('人工智能基础及应用', map),
    ]);
    expect(uniqueColors.size).toBe(4);
  });

  it('builds 7-day timetable model with side-by-side conflict layout and off-period fallback', () => {
    const weekDates = getWeekDates('2026-12-30', 1); // Mon 2026-12-28 .. Sun 2027-01-03
    const quests: Quest[] = [
      makeCourse({
        id: 'phys_tue',
        title: '大学物理B(二)',
        location: 'A座401',
        repeatDays: [2],
        periodRange: { start: 1, end: 2 },
        startTime: '08:00',
        endTime: '09:40',
      }),
      makeCourse({
        id: 'conflict_tue',
        title: '选修冲突课',
        location: 'B座102',
        repeatDays: [2],
        periodRange: { start: 1, end: 2 },
        startTime: '08:00',
        endTime: '09:40',
      }),
      makeCourse({
        id: 'lunch_wed',
        title: '午间自习',
        repeatDays: [3],
        startTime: '12:30',
        endTime: '13:20',
      }),
    ];

    const model = buildWeekTimetableModel(weekDates, quests, DEFAULT_ACADEMIC_CONFIG);
    expect(model.totalItems).toBe(3);
    expect(model.conflictDays).toBe(1);

    // Tuesday is index 1 (weekStart = 1)
    const tueCol = model.columns[1];
    expect(tueCol.blocks).toHaveLength(2);
    expect(tueCol.blocks[0].totalCols).toBe(2);
    expect(tueCol.blocks[1].totalCols).toBe(2);
    expect(tueCol.blocks[0].col).not.toBe(tueCol.blocks[1].col);
    expect(tueCol.blocks.every((b) => b.hasConflict)).toBe(true);

    // Wednesday is index 2 -> off-period lunch item preserved
    const wedCol = model.columns[2];
    expect(wedCol.blocks).toHaveLength(0);
    expect(wedCol.offPeriodItems).toHaveLength(1);
    expect(wedCol.offPeriodItems[0].quest.id).toBe('lunch_wed');
  });

  it('formats locations with a single leading @', () => {
    expect(formatTimetableLocation('A座401')).toBe('@A座401');
    expect(formatTimetableLocation('@B座210')).toBe('@B座210');
    expect(formatTimetableLocation('  ')).toBe('');
  });
});
