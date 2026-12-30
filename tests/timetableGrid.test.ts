import { describe, expect, it } from 'vitest';
import {
  formatActiveWeeks,
  formatTermWeekBadge,
  getTermWeekNumber,
  normalizeToMonday,
  parseWeekRanges,
  PERIOD_PRESETS,
  resolvePeriodTime,
  syncQuestsWithPeriodSlots,
} from '../src/domain/academic';
import { markDuplicates } from '../src/domain/importer';
import { createQuest, getScheduledQuestsForDate } from '../src/domain/quests';
import {
  detectTableGridFromGray,
  inferWeekdayColumns,
  parseCourseCellBlock,
  parseMultiCourseCardText,
  parsePeriodLabel,
  parseWeekdayHeader,
  splitBlockTextByDashes,
  splitCellByDashedDividers,
} from '../src/domain/timetableGrid';
import type { AcademicConfig } from '../src/domain/types';

describe('academic term and period scheduling', () => {
  const academic: AcademicConfig = {
    semesterStartDate: '2026-09-07', // Monday of Week 1
    totalWeeks: 20,
    periodSlots: PERIOD_PRESETS[0].slots, // 1-2 = 08:00-09:40
  };

  it('normalizes any date in Week 1 to Monday and computes subsequent weeks accurately', () => {
    expect(normalizeToMonday('2026-09-10')).toBe('2026-09-07'); // Thursday -> Monday
    expect(getTermWeekNumber('2026-09-07', '2026-09-10')).toBe(1);
    expect(getTermWeekNumber('2026-09-14', '2026-09-07')).toBe(2);
    expect(getTermWeekNumber('2026-10-26', '2026-09-07')).toBe(8);
    expect(getTermWeekNumber('2026-12-28', '2026-09-07')).toBe(17);
    expect(formatTermWeekBadge('2026-08-31', academic)).toBe('开学前 1 周');
    expect(formatTermWeekBadge('2026-09-07', academic)).toBe('第 1 周');
    expect(formatTermWeekBadge('2026-12-28', academic)).toBe('第 17 周');
    expect(formatTermWeekBadge('2027-02-01', academic)).toBe('第22周(结课)');
  });

  it('parses and formats university week expressions including odd/even and OCR typos', () => {
    expect(parseWeekRanges('3-12(周)')).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(parseWeekRanges('8,12(周)')).toEqual([8, 12]);
    expect(parseWeekRanges('17(周)')).toEqual([17]);
    expect(parseWeekRanges('3-9,11-18(周)')).toEqual([3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(parseWeekRanges('3-9(单周)')).toEqual([3, 5, 7, 9]);
    expect(parseWeekRanges('4-10(双周)')).toEqual([4, 6, 8, 10]);
    expect(parseWeekRanges('3-l2（用）')).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(formatActiveWeeks([3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18])).toBe('3-9,11-18周');
    expect(formatActiveWeeks([8, 12])).toBe('8,12周');
    expect(formatActiveWeeks([17])).toBe('17周');
  });

  it('filters scheduled courses by activeWeeks when semesterStartDate is configured', () => {
    const firstHalf = createQuest({
      title: '数字电子技术',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '14:00',
      endTime: '15:40',
      location: 'B座107',
      repeatDays: [1],
      activeWeeks: parseWeekRanges('3-10(周)'),
      periodRange: { start: 5, end: 6 },
    });
    const secondHalf = createQuest({
      title: '数字电子技术',
      kind: 'daily',
      difficulty: 'B',
      stat: 'INT',
      startTime: '14:00',
      endTime: '15:40',
      location: 'B座208',
      repeatDays: [1],
      activeWeeks: parseWeekRanges('11-18(周)'),
      periodRange: { start: 5, end: 6 },
    });

    // Week 5 Monday (2026-10-05) -> only firstHalf
    expect(getScheduledQuestsForDate([firstHalf, secondHalf], '2026-10-05', true, academic).map((q) => q.location)).toEqual(['B座107']);
    // Week 12 Monday (2026-11-23) -> only secondHalf
    expect(getScheduledQuestsForDate([firstHalf, secondHalf], '2026-11-23', true, academic).map((q) => q.location)).toEqual(['B座208']);
    // Week 1 Monday (2026-09-07) -> neither
    expect(getScheduledQuestsForDate([firstHalf, secondHalf], '2026-09-07', true, academic)).toHaveLength(0);
    // Without semesterStartDate -> both visible
    expect(getScheduledQuestsForDate([firstHalf, secondHalf], '2026-09-07', true, { ...academic, semesterStartDate: undefined })).toHaveLength(2);
  });

  it('resyncs course times when period presets change while preserving original history', () => {
    const course = {
      ...createQuest({
        title: '复变函数与积分变换',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '08:00',
        endTime: '09:40',
        repeatDays: [1, 3],
        periodRange: { start: 1, end: 2 },
        subtasks: ['课后习题'],
        description: '携带草稿纸',
      }),
      completed: true,
      lastCompletedDate: '2026-12-28',
      streak: 6,
    };

    const res = syncQuestsWithPeriodSlots([course], PERIOD_PRESETS[1].slots); // 1-2 = 08:30-10:05
    expect(res.updated).toBe(1);
    const updated = res.quests[0];
    expect(updated.startTime).toBe('08:30');
    expect(updated.endTime).toBe('10:05');
    expect(updated.id).toBe(course.id);
    expect(updated.completed).toBe(true);
    expect(updated.lastCompletedDate).toBe('2026-12-28');
    expect(updated.streak).toBe(6);
    expect(updated.subtasks).toEqual(course.subtasks);
    expect(updated.description).toBe('携带草稿纸');
  });
});

describe('grid-based university timetable parser', () => {
  const slots = PERIOD_PRESETS[0].slots; // 1-2 = 08:00-09:40, 3-4 = 10:00-11:40, etc.

  it('infers Sunday-first and Monday-first weekday headers and period labels', () => {
    expect(parseWeekdayHeader('星期日')).toBe(0);
    expect(parseWeekdayHeader('星期六')).toBe(6);
    expect(inferWeekdayColumns([0, 1, null, 3, 4, 5, 6])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(inferWeekdayColumns([null, 2, 3, 4, 5, 6, 0])).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(parsePeriodLabel('1 - 2', 0)).toEqual({ start: 1, end: 2 });
    expect(parsePeriodLabel('l - 2', 0)).toEqual({ start: 1, end: 2 });
    expect(parsePeriodLabel('5 - 6', 2)).toEqual({ start: 5, end: 6 });
    expect(parsePeriodLabel('9 - 10', 4)).toEqual({ start: 9, end: 10 });
    expect(parsePeriodLabel('11 - 12', 5)).toEqual({ start: 11, end: 12 });
    expect(resolvePeriodTime({ start: 1, end: 2 }, slots)).toEqual({ startTime: '08:00', endTime: '09:40' });
    expect(resolvePeriodTime({ start: 9, end: 10 }, slots)).toEqual({ startTime: '19:00', endTime: '20:40' });
  });

  it('accurately parses all 20 course blocks matching the uploaded timetable screenshot', () => {
    const samples: Array<{
      wd: number;
      pr: { start: number; end: number };
      text: string;
      expectedTitle: string;
      expectedStart: string;
      expectedEnd: string;
      expectedWeeks: number[];
      expectedLoc?: string;
    }> = [
      { wd: 1, pr: { start: 1, end: 2 }, text: '复变函数与积分变换\n贺福利[副教授]\n3-12(周)\nC座311', expectedTitle: '复变函数与积分变换', expectedStart: '08:00', expectedEnd: '09:40', expectedWeeks: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], expectedLoc: 'C座311' },
      { wd: 2, pr: { start: 1, end: 2 }, text: '大学物理B（二）（信息类）\n徐富新[教授]\n3-18(周)\nA座401', expectedTitle: '大学物理B（二）（信息类）', expectedStart: '08:00', expectedEnd: '09:40', expectedWeeks: Array.from({ length: 16 }, (_, i) => i + 3), expectedLoc: 'A座401' },
      { wd: 4, pr: { start: 1, end: 2 }, text: '形势与政策\n唐海波[教授]\n8,12(周)\nB座111', expectedTitle: '形势与政策', expectedStart: '08:00', expectedEnd: '09:40', expectedWeeks: [8, 12], expectedLoc: 'B座111' },
      { wd: 6, pr: { start: 1, end: 2 }, text: '《周易》（双语）\n刘可红[讲师]\n17(周)\nA座104', expectedTitle: '《周易》（双语）', expectedStart: '08:00', expectedEnd: '09:40', expectedWeeks: [17], expectedLoc: 'A座104' },
      { wd: 1, pr: { start: 3, end: 4 }, text: '体育（三）\n黄承[副教授]\n3-18(周)', expectedTitle: '体育（三）', expectedStart: '10:00', expectedEnd: '11:40', expectedWeeks: Array.from({ length: 16 }, (_, i) => i + 3), expectedLoc: undefined },
      { wd: 4, pr: { start: 5, end: 6 }, text: '自动化专业导论\n王晓丽[教授],董密[教授],蒋朝辉[教授],王击[副教授]\n1-8(周)\nB座517', expectedTitle: '自动化专业导论', expectedStart: '14:00', expectedEnd: '15:40', expectedWeeks: [1, 2, 3, 4, 5, 6, 7, 8], expectedLoc: 'B座517' },
      { wd: 4, pr: { start: 9, end: 10 }, text: '《周易》（双语）\n刘可红[讲师]\n3-9,11-18(周)\nB座308', expectedTitle: '《周易》（双语）', expectedStart: '19:00', expectedEnd: '20:40', expectedWeeks: [3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18], expectedLoc: 'B座308' },
    ];

    for (const s of samples) {
      const parsed = parseCourseCellBlock(s.text, s.wd, s.pr, slots);
      expect(parsed).not.toBeNull();
      expect(parsed!.title).toBe(s.expectedTitle);
      expect(parsed!.repeatDays).toEqual([s.wd]);
      expect(parsed!.startTime).toBe(s.expectedStart);
      expect(parsed!.endTime).toBe(s.expectedEnd);
      expect(parsed!.activeWeeks).toEqual(s.expectedWeeks);
      expect(parsed!.location).toBe(s.expectedLoc);
      expect(parsed!.periodRange).toEqual(s.pr);
      expect(parsed!.teacher).toBeTruthy();
    }

    // PE class should infer STR stat
    const pe = parseCourseCellBlock('体育（三）\n黄承[副教授]\n3-18(周)', 1, { start: 3, end: 4 }, slots)!;
    expect(pe.stat).toBe('STR');
    // Multi-course dashed text backup split
    const split = splitBlockTextByDashes('数字电子技术\n覃爱娜[教授]\n3-10(周)\nB座107\n--------------------\n数字电子技术\n覃爱娜[教授]\n11-18(周)\nB座208');
    expect(split).toHaveLength(2);
    const d1 = parseCourseCellBlock(split[0], 1, { start: 5, end: 6 }, slots)!;
    const d2 = parseCourseCellBlock(split[1], 1, { start: 5, end: 6 }, slots)!;
    // Disjoint week ranges in the same slot must NOT be marked as duplicates
    const existing = [
      createQuest({
        title: d1.title,
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: d1.startTime,
        endTime: d1.endTime,
        location: d1.location,
        repeatDays: d1.repeatDays,
        activeWeeks: d1.activeWeeks,
      }),
    ];
    const marked = markDuplicates([d1, d2], existing);
    expect(marked[0].isDuplicate).toBe(true);
    expect(marked[0].matchType).toBe('exact');
    expect(marked[1].isDuplicate).toBe(false);
    expect(marked[1].conflictAction).toBe('add');
    expect(marked[1].selected).toBe(true);
  });

  it('detects faint 1px grid lines with missing top/right outer borders and splits dashed cells', () => {
    const w = 800;
    const h = 420;
    const gray = new Uint8ClampedArray(w * h).fill(255);

    // Draw faint #dcdcdc (220) grid lines omitting top (y=0) and right (x=799)
    const yLines = [30, 130, 230, 330, 410];
    const xLines = [4, 100, 200, 300, 400, 500, 600, 700];
    for (const y of yLines) {
      for (let x = 0; x < w; x += 1) gray[y * w + x] = 220;
    }
    for (const x of xLines) {
      for (let y = 0; y < h; y += 1) gray[y * w + x] = 220;
    }
    // Put header text ink above y=30 and last column ink right of x=700
    for (let x = 120; x < 680; x += 40) {
      for (let dy = 10; dy < 18; dy += 1) gray[dy * w + x] = 60;
    }
    for (let y = 50; y < 90; y += 2) {
      for (let x = 720; x < 760; x += 3) gray[y * w + x] = 60;
    }

    const grid = detectTableGridFromGray(gray, w, h);
    expect(grid).not.toBeNull();
    expect(grid!.colSpans).toHaveLength(8); // period col + 7 weekdays
    expect(grid!.rowSpans).toHaveLength(5); // header + 4 period rows

    // Draw two course blocks separated by a 1px dashed divider inside cell (x: 100..200, y: 130..230)
    for (let y = 148; y < 168; y += 3) {
      for (let x = 120; x < 170; x += 4) gray[y * w + x] = 60;
    }
    for (let x = 110; x < 190; x += 1) {
      if (x % 3 !== 0) gray[180 * w + x] = 90; // dashed divider (>60% dark)
    }
    for (let y = 194; y < 214; y += 3) {
      for (let x = 120; x < 170; x += 4) gray[y * w + x] = 60;
    }

    const splits = splitCellByDashedDividers(gray, w, 100, 130, 200, 230);
    expect(splits).toHaveLength(2);
    expect(splits[0].end).toBeLessThan(180);
    expect(splits[1].start).toBeGreaterThan(180);
  });

  it('never mistakes wrapped, OCR-typo, unlabeled, or standalone teachers for course titles', () => {
    // 1. Multi-line wrapped teacher list
    const wrapped = parseCourseCellBlock(
      '自动化专业导论\n王晓丽[教授],董密[教授],\n蒋朝辉[教授],王击[副教授]\n1-8(周)\nB座517',
      4,
      { start: 5, end: 6 },
      slots
    )!;
    expect(wrapped.title).toBe('自动化专业导论');
    expect(wrapped.teacher).toBe('王晓丽,董密,蒋朝辉,王击');
    expect(wrapped.location).toBe('B座517');

    // 2. OCR-corrupted bracket & title typos
    const typo1 = parseCourseCellBlock('复变函数与积分变换\n贺福利 l副教投]\n3-12(周)\nC座311', 1, { start: 1, end: 2 }, slots)!;
    expect(typo1.title).toBe('复变函数与积分变换');
    expect(typo1.teacher).toBe('贺福利');

    const typo2 = parseCourseCellBlock('大学物理B\n徐富新 教授\n3-18(周)\nA座401', 2, { start: 1, end: 2 }, slots)!;
    expect(typo2.title).toBe('大学物理B');
    expect(typo2.teacher).toBe('徐富新');

    // 3. Standalone teacher-only block (e.g. after accidental dashed split) must return null
    expect(parseCourseCellBlock('王晓丽[教授],董密[教授]', 4, { start: 5, end: 6 }, slots)).toBeNull();
    expect(parseCourseCellBlock('贺福利[副教授]\n3-12(周)', 1, { start: 1, end: 2 }, slots)).toBeNull();
    expect(parseCourseCellBlock('教师：张伟', 1, { start: 1, end: 2 }, slots)).toBeNull();

    // 4. Unlabeled bare teacher name between title and week line
    const bare = parseCourseCellBlock('信号与系统\n陈志刚\n1-16(周)\n教一201', 3, { start: 3, end: 4 }, slots)!;
    expect(bare.title).toBe('信号与系统');
    expect(bare.teacher).toBe('陈志刚');

    // 5. Course title + teacher merged on one line
    const inline = parseCourseCellBlock('概率论与数理统计 李明[讲师]\n1-16(周)\nA座203', 5, { start: 3, end: 4 }, slots)!;
    expect(inline.title).toBe('概率论与数理统计');
    expect(inline.teacher).toBe('李明');

    // 6. Real courses containing "教师" / "实验" must NOT be rejected
    const ethics = parseCourseCellBlock('教师职业道德与法规\n刘老师\n1-8(周)\nB座102', 2, { start: 3, end: 4 }, slots)!;
    expect(ethics.title).toBe('教师职业道德与法规');
    expect(ethics.teacher).toBe('刘老师');

    const lab = parseCourseCellBlock('大学物理实验\n周敏[实验师]\n4-15(周)\n实验楼201', 4, { start: 7, end: 8 }, slots)!;
    expect(lab.title).toBe('大学物理实验');
    expect(lab.teacher).toBe('周敏');
  });

  it('never mistakes standalone, campus-prefixed, OCR-typo, or inline classrooms for course titles', () => {
    // Standalone classroom-only blocks must return null
    expect(parseCourseCellBlock('C座311', 1, { start: 1, end: 2 }, slots)).toBeNull();
    expect(parseCourseCellBlock('新校区A座401', 2, { start: 1, end: 2 }, slots)).toBeNull();
    expect(parseCourseCellBlock('C坐3ll', 1, { start: 1, end: 2 }, slots)).toBeNull();
    expect(parseCourseCellBlock('教一105', 3, { start: 3, end: 4 }, slots)).toBeNull();
    expect(parseCourseCellBlock('B座107(多媒体)\n3-12(周)', 4, { start: 5, end: 6 }, slots)).toBeNull();
    expect(parseCourseCellBlock('教室：综合楼302', 5, { start: 7, end: 8 }, slots)).toBeNull();
    expect(parseCourseCellBlock('田径场', 1, { start: 3, end: 4 }, slots)).toBeNull();

    // Campus-prefixed & OCR-typo classrooms extracted cleanly into location
    const campus = parseCourseCellBlock('复变函数与积分变换\n贺福利[副教授]\n3-12(周)\n新校区C坐311', 1, { start: 1, end: 2 }, slots)!;
    expect(campus.title).toBe('复变函数与积分变换');
    expect(campus.location).toBe('新校区C座311');

    // Multiple classroom lines / inline location merged with title
    const inline = parseCourseCellBlock('信号与系统 教一105\n陈志刚\n1-16(周)', 3, { start: 3, end: 4 }, slots)!;
    expect(inline.title).toBe('信号与系统');
    expect(inline.location).toBe('教一105');

    // Real courses mentioning building words must NOT be dropped
    const autoBldg = parseCourseCellBlock('建筑楼宇自动化\n王教授\n1-12(周)\nA座201', 2, { start: 5, end: 6 }, slots)!;
    expect(autoBldg.title).toBe('建筑楼宇自动化');
    expect(autoBldg.location).toBe('A座201');
  });

  it('recognizes wide multi-teacher dashed cell (自动化专业导论 + 人工智能基础及应用) even when dashes are faint or dropped by OCR', () => {
    // 1. Visual splitter handles wide 418x280 cell with faint 1px centered 21-segment dashed divider at y=143
    const w = 418;
    const h = 280;
    const gray = new Uint8ClampedArray(w * h).fill(255);
    // Simulate upper course text lines (14px-tall glyph bands like real timetable screenshots)
    for (const lineTop of [18, 46, 76, 105]) {
      for (let y = lineTop; y < lineTop + 14; y += 1) {
        for (let x = 20; x < 395; x += 6) gray[y * w + x] = 80;
      }
    }
    // Simulate 1px faint anti-aliased centered dashed divider (x=136..296, gray=200, 21 segments)
    for (let s = 0; s < 21; s += 1) {
      const sx = 136 + s * 8;
      for (let dx = 0; dx < 5; dx += 1) {
        gray[143 * w + sx + dx] = 200;
      }
    }
    // Simulate lower course text lines (14px-tall glyph bands)
    for (const lineTop of [166, 196, 224, 252]) {
      for (let y = lineTop; y < lineTop + 14; y += 1) {
        for (let x = 130; x < 290; x += 6) gray[y * w + x] = 80;
      }
    }

    const spans = splitCellByDashedDividers(gray, w, 0, 0, w, h);
    expect(spans).toHaveLength(2);
    expect(spans[0].end).toBeLessThan(143);
    expect(spans[1].start).toBeGreaterThan(143);

    // 2. Text splitter handles BOTH when dashed line survives AND when Tesseract drops the dashes completely
    const textWithoutDashes = [
      '自动化专业导论',
      '王晓丽[教授],董密[教授],蒋朝辉[教授],王击[副教授]',
      '1-8(周)',
      'B座517',
      '人工智能基础及应用',
      '陈白帆[副教授]',
      '11-18(周)',
      'B座108',
    ].join('\n');

    const splitBlocks = splitBlockTextByDashes(textWithoutDashes);
    expect(splitBlocks).toHaveLength(2);

    const drafts = parseMultiCourseCardText(textWithoutDashes, slots);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({
      title: '自动化专业导论',
      teacher: '王晓丽,董密,蒋朝辉,王击',
      activeWeeks: [1, 2, 3, 4, 5, 6, 7, 8],
      location: 'B座517',
    });
    expect(drafts[1]).toMatchObject({
      title: '人工智能基础及应用',
      teacher: '陈白帆',
      activeWeeks: [11, 12, 13, 14, 15, 16, 17, 18],
      location: 'B座108',
    });
  });
});
