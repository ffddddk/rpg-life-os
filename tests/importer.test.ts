import { describe, expect, it } from 'vitest';
import {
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
    expect(marked[0].selected).toBe(false);

    const jsonDrafts = parseJsonDrafts(JSON.stringify([{ title: '算法刷题', difficulty: 'A', stat: 'CRT' }]));
    expect(jsonDrafts[0].difficulty).toBe('A');
  });
});
