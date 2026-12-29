import { diffDays, getWeekDates, pad2 } from './dates';
import type { AcademicConfig, PeriodSlot, Quest } from './types';

export interface PeriodPreset {
  id: string;
  name: string;
  description: string;
  slots: PeriodSlot[];
}

export const PERIOD_PRESETS: PeriodPreset[] = [
  {
    id: 'std_800',
    name: '8:00 起（标准双节）',
    description: '1-2节 08:00–09:40，下午 14:00 起，晚上 19:00 起',
    slots: [
      { id: '1-2', label: '1-2节', startPeriod: 1, endPeriod: 2, startTime: '08:00', endTime: '09:40' },
      { id: '3-4', label: '3-4节', startPeriod: 3, endPeriod: 4, startTime: '10:00', endTime: '11:40' },
      { id: '5-6', label: '5-6节', startPeriod: 5, endPeriod: 6, startTime: '14:00', endTime: '15:40' },
      { id: '7-8', label: '7-8节', startPeriod: 7, endPeriod: 8, startTime: '16:00', endTime: '17:40' },
      { id: '9-10', label: '9-10节', startPeriod: 9, endPeriod: 10, startTime: '19:00', endTime: '20:40' },
      { id: '11-12', label: '11-12节', startPeriod: 11, endPeriod: 12, startTime: '21:00', endTime: '22:30' },
    ],
  },
  {
    id: 'std_830',
    name: '8:30 起（通用高校）',
    description: '1-2节 08:30–10:05，下午 14:00 起，晚上 18:30 起',
    slots: [
      { id: '1-2', label: '1-2节', startPeriod: 1, endPeriod: 2, startTime: '08:30', endTime: '10:05' },
      { id: '3-4', label: '3-4节', startPeriod: 3, endPeriod: 4, startTime: '10:25', endTime: '12:00' },
      { id: '5-6', label: '5-6节', startPeriod: 5, endPeriod: 6, startTime: '14:00', endTime: '15:35' },
      { id: '7-8', label: '7-8节', startPeriod: 7, endPeriod: 8, startTime: '15:55', endTime: '17:30' },
      { id: '9-10', label: '9-10节', startPeriod: 9, endPeriod: 10, startTime: '18:30', endTime: '20:05' },
      { id: '11-12', label: '11-12节', startPeriod: 11, endPeriod: 12, startTime: '20:20', endTime: '21:55' },
    ],
  },
  {
    id: 'early_pm',
    name: '8:00 起（午间紧凑）',
    description: '1-2节 08:00–09:35，下午 13:30 起，晚上 18:30 起',
    slots: [
      { id: '1-2', label: '1-2节', startPeriod: 1, endPeriod: 2, startTime: '08:00', endTime: '09:35' },
      { id: '3-4', label: '3-4节', startPeriod: 3, endPeriod: 4, startTime: '09:50', endTime: '11:25' },
      { id: '5-6', label: '5-6节', startPeriod: 5, endPeriod: 6, startTime: '13:30', endTime: '15:05' },
      { id: '7-8', label: '7-8节', startPeriod: 7, endPeriod: 8, startTime: '15:20', endTime: '16:55' },
      { id: '9-10', label: '9-10节', startPeriod: 9, endPeriod: 10, startTime: '18:30', endTime: '20:05' },
      { id: '11-12', label: '11-12节', startPeriod: 11, endPeriod: 12, startTime: '20:20', endTime: '21:55' },
    ],
  },
];

export function clonePeriodSlots(slots: PeriodSlot[]): PeriodSlot[] {
  return slots.map((s) => ({ ...s }));
}

export const DEFAULT_ACADEMIC_CONFIG: AcademicConfig = {
  semesterStartDate: undefined,
  totalWeeks: 20,
  periodSlots: clonePeriodSlots(PERIOD_PRESETS[0].slots),
};

/** Snaps any YYYY-MM-DD date to the Monday of that week. */
export function normalizeToMonday(dateKey: string): string {
  return getWeekDates(dateKey, 1)[0];
}

/**
 * Computes the 1-indexed semester week number for `dateKey`.
 * Returns `null` if `semesterStartDate` is not set.
 * Returns `<= 0` for dates before Week 1 Monday.
 */
export function getTermWeekNumber(dateKey: string, semesterStartDate?: string): number | null {
  if (!semesterStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const startMonday = normalizeToMonday(semesterStartDate);
  const delta = diffDays(startMonday, dateKey);
  return Math.floor(delta / 7) + 1;
}

export function formatTermWeekBadge(dateKey: string, academic?: AcademicConfig): string | null {
  if (!academic?.semesterStartDate) return null;
  const w = getTermWeekNumber(dateKey, academic.semesterStartDate);
  if (w === null) return null;
  const total = academic.totalWeeks || 20;
  if (w <= 0) return `开学前 ${1 - w} 周`;
  if (w > total) return `第${w}周(结课)`;
  return `第 ${w} 周`;
}

export function isCourseActiveInWeek(activeWeeks: number[] | undefined, weekNumber: number | null): boolean {
  if (!activeWeeks || activeWeeks.length === 0) return true;
  if (weekNumber === null) return true;
  return activeWeeks.includes(weekNumber);
}

/**
 * Parses Chinese university week expressions such as:
 * - "3-12(周)", "3-12周", "第3-12周"
 * - "8,12(周)", "17(周)", "3-9,11-18(周)"
 * - "3-12(单周)", "4-12(双周)"
 */
export function parseWeekRanges(raw: string): number[] | undefined {
  if (!raw) return undefined;
  let normalized = raw
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[，、；;]/g, ',')
    .replace(/[－–—～~至到]/g, '-')
    .replace(/\s+/g, '')
    // Gentle OCR character fixes inside week patterns
    .replace(/[lI|](?=[-,)\d周])/g, '1')
    .replace(/[Oo](?=[-,)\d周])/g, '0')
    .replace(/(?<=\d)[lI|]/g, '1')
    .replace(/(?<=\d)[Oo]/g, '0');

  // Extract explicit week segment when present (preferred)
  const explicitMatch = normalized.match(/第?([\d,-]+)\s*\(?(单|双)?(?:周|用|同)\)?/);
  const candidate = explicitMatch ? explicitMatch[1] : normalized;
  const parity = explicitMatch?.[2];

  if (!/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(candidate)) return undefined;

  const set = new Set<number>();
  for (const part of candidate.split(',')) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      let start = Number(range[1]);
      let end = Number(range[2]);
      if (start > end) [start, end] = [end, start];
      if (start < 1 || end > 30) continue;
      for (let w = start; w <= end; w += 1) {
        if (parity === '单' && w % 2 === 0) continue;
        if (parity === '双' && w % 2 === 1) continue;
        set.add(w);
      }
    } else {
      const single = Number(part);
      if (single >= 1 && single <= 30) {
        set.add(single);
      }
    }
  }

  if (set.size === 0) return undefined;
  return [...set].sort((a, b) => a - b);
}

/** Compacts [3,4,5,6,7,8,9,10,11,12] -> "3-12周", [3..9,11..18] -> "3-9,11-18周", [17] -> "17周" */
export function formatActiveWeeks(weeks?: number[]): string {
  if (!weeks || weeks.length === 0) return '';
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return `${parts.join(',')}周`;
}

export function formatPeriodRange(periodRange?: { start: number; end: number }): string {
  if (!periodRange) return '';
  return periodRange.start === periodRange.end
    ? `第${periodRange.start}节`
    : `${periodRange.start}-${periodRange.end}节`;
}

/** Maps a period range (e.g. { start: 1, end: 2 }) to start/end HH:mm from configured slots. */
export function resolvePeriodTime(
  periodRange: { start: number; end: number } | undefined,
  slots: PeriodSlot[]
): { startTime: string; endTime: string } | null {
  if (!periodRange || !slots || slots.length === 0) return null;
  const exact = slots.find(
    (s) => s.startPeriod === periodRange.start && s.endPeriod === periodRange.end
  );
  if (exact) return { startTime: exact.startTime, endTime: exact.endTime };

  const startSlot = slots.find(
    (s) => s.startPeriod <= periodRange.start && s.endPeriod >= periodRange.start
  );
  const endSlot = slots.find(
    (s) => s.startPeriod <= periodRange.end && s.endPeriod >= periodRange.end
  );
  if (startSlot && endSlot) {
    return { startTime: startSlot.startTime, endTime: endSlot.endTime };
  }
  if (startSlot) return { startTime: startSlot.startTime, endTime: startSlot.endTime };
  return null;
}

export function sanitizePeriodSlots(candidate: unknown): PeriodSlot[] {
  if (!Array.isArray(candidate) || candidate.length === 0) {
    return clonePeriodSlots(PERIOD_PRESETS[0].slots);
  }
  const timeRe = /^\d{2}:\d{2}$/;
  const out: PeriodSlot[] = [];
  for (const item of candidate) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<PeriodSlot>;
    const sp = Number(raw.startPeriod);
    const ep = Number(raw.endPeriod);
    if (!Number.isFinite(sp) || !Number.isFinite(ep) || sp < 1 || ep < sp) continue;
    if (!raw.startTime || !raw.endTime || !timeRe.test(raw.startTime) || !timeRe.test(raw.endTime)) continue;
    out.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : `${sp}-${ep}`,
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : `${sp}-${ep}节`,
      startPeriod: sp,
      endPeriod: ep,
      startTime: raw.startTime,
      endTime: raw.endTime,
    });
  }
  return out.length > 0 ? out.sort((a, b) => a.startPeriod - b.startPeriod) : clonePeriodSlots(PERIOD_PRESETS[0].slots);
}

/**
 * Updates startTime/endTime of all existing courses that carry `periodRange`,
 * strictly preserving completion records, streaks, subtasks, notes, and IDs.
 */
export function syncQuestsWithPeriodSlots(
  quests: Quest[],
  slots: PeriodSlot[]
): { quests: Quest[]; updated: number } {
  let updated = 0;
  const next = quests.map((q) => {
    if (!q.periodRange) return q;
    const resolved = resolvePeriodTime(q.periodRange, slots);
    if (!resolved) return q;
    if (q.startTime === resolved.startTime && q.endTime === resolved.endTime) return q;
    updated += 1;
    return {
      ...q,
      startTime: resolved.startTime,
      endTime: resolved.endTime,
    };
  });
  return { quests: next, updated };
}

/** Normalizes "8:00" -> "08:00", clamping safely. */
export function normalizeTimeHHMM(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})[:：](\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${pad2(h)}:${pad2(min)}`;
}
