import { DEFAULT_ACADEMIC_CONFIG } from './academic';
import { minutesToTime, parseTimeToMinutes } from './dates';
import { getScheduledQuestsForDate, isQuestCompletedOnDate } from './quests';
import { findDayTimeConflicts } from './scheduleAudit';
import type { AcademicConfig, PeriodSlot, Quest } from './types';

export interface SinglePeriodRow {
  period: number;
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
}

export interface TimetableBlock {
  quest: Quest;
  dateKey: string;
  /** 0-based index into SinglePeriodRow[] */
  startRow: number;
  /** 0-based inclusive index into SinglePeriodRow[] */
  endRow: number;
  /** Side-by-side column index when overlapping within the same day */
  col: number;
  /** Total side-by-side columns in this overlap cluster */
  totalCols: number;
  color: string;
  done: boolean;
  hasConflict: boolean;
  conflictTitles: string[];
}

export interface OffPeriodItem {
  quest: Quest;
  dateKey: string;
  color: string;
  done: boolean;
  hasConflict: boolean;
}

export interface DayTimetableColumn {
  dateKey: string;
  blocks: TimetableBlock[];
  offPeriodItems: OffPeriodItem[];
  conflictCount: number;
}

export interface WeekTimetableModel {
  rows: SinglePeriodRow[];
  columns: DayTimetableColumn[];
  totalItems: number;
  conflictDays: number;
}

/**
 * Vibrant, high-legibility solid card palette inspired by WakeUp-style university timetables.
 * Designed for crisp white text in both light and dark modes.
 */
export const TIMETABLE_CARD_COLORS = [
  '#ef7592', // Coral pink (e.g. 大学物理)
  '#26bfa8', // Mint teal (e.g. 模拟电子技术)
  '#ee5d2f', // Vermilion orange-red (e.g. 电路实验)
  '#2d74c4', // Cobalt blue (e.g. 人工智能)
  '#f5a027', // Warm amber (e.g. 体育)
  '#a480f2', // Soft lavender purple (e.g. 数字电子技术)
  '#f04369', // Crimson rose (e.g. 近现代史)
  '#2eb67d', // Emerald green
  '#1fa3c6', // Ocean cyan
  '#5d6ee2', // Indigo periwinkle
  '#c75ca3', // Berry plum
  '#de7b35', // Terracotta orange
] as const;

export function normalizeCourseColorKey(title: string): string {
  return title
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds a deterministic title -> color map across all quests so:
 * 1. The same course always shares the exact same color across days and weeks.
 * 2. Distinct courses avoid color collisions whenever <= 12 unique courses exist.
 */
export function buildCourseColorMap(quests: Quest[]): Map<string, string> {
  const uniqueKeys = [
    ...new Set(quests.map((q) => normalizeCourseColorKey(q.title)).filter(Boolean)),
  ].sort();

  const map = new Map<string, string>();
  const used = new Set<number>();
  const n = TIMETABLE_CARD_COLORS.length;

  for (const key of uniqueKeys) {
    const base = hashString(key) % n;
    let chosen = base;
    if (used.size < n) {
      for (let step = 0; step < n; step += 1) {
        const candidate = (base + step) % n;
        if (!used.has(candidate)) {
          chosen = candidate;
          used.add(candidate);
          break;
        }
      }
    }
    map.set(key, TIMETABLE_CARD_COLORS[chosen]);
  }
  return map;
}

export function getCourseBlockColor(title: string, colorMap?: Map<string, string>): string {
  const key = normalizeCourseColorKey(title);
  const mapped = colorMap?.get(key);
  if (mapped) return mapped;
  return TIMETABLE_CARD_COLORS[hashString(key || title) % TIMETABLE_CARD_COLORS.length];
}

/**
 * Expands configured period slots (commonly double-period blocks like 1-2: 08:00–09:40)
 * into single-period timetable rows (1: 08:00–08:45, 2: 08:55–09:40, ...).
 */
export function expandPeriodSlotsToSinglePeriods(slots?: PeriodSlot[]): SinglePeriodRow[] {
  const source =
    slots && slots.length > 0 ? slots : DEFAULT_ACADEMIC_CONFIG.periodSlots;
  const byPeriod = new Map<number, SinglePeriodRow>();

  for (const slot of source) {
    const startMin = parseTimeToMinutes(slot.startTime);
    const endMin = parseTimeToMinutes(slot.endTime);
    if (startMin === null || endMin === null || endMin <= startMin) continue;

    const count = Math.max(1, slot.endPeriod - slot.startPeriod + 1);
    if (count === 1) {
      byPeriod.set(slot.startPeriod, {
        period: slot.startPeriod,
        startTime: minutesToTime(startMin),
        endTime: minutesToTime(endMin),
        startMin,
        endMin,
      });
      continue;
    }

    const totalMin = endMin - startMin;
    let breakMin = 0;
    if (totalMin === 45 * count + 10 * (count - 1)) {
      breakMin = 10;
    } else if (totalMin === 45 * count + 5 * (count - 1)) {
      breakMin = 5;
    } else if (totalMin === 40 * count + 10 * (count - 1)) {
      breakMin = 10;
    } else if (totalMin === 50 * count + 10 * (count - 1)) {
      breakMin = 10;
    } else if (totalMin === 45 * count) {
      breakMin = 0;
    } else if (totalMin >= 45 * count + 10 * (count - 1)) {
      breakMin = 10;
    } else if (totalMin >= 40 * count + 5 * (count - 1)) {
      breakMin = 5;
    }

    const lessonTotal = Math.max(count, totalMin - breakMin * (count - 1));
    const singleLesson = lessonTotal / count;

    for (let k = 0; k < count; k += 1) {
      const pNum = slot.startPeriod + k;
      const pStart = k === 0 ? startMin : Math.round(startMin + k * (singleLesson + breakMin));
      const pEnd =
        k === count - 1
          ? endMin
          : Math.max(pStart + 1, Math.round(startMin + (k + 1) * singleLesson + k * breakMin));
      byPeriod.set(pNum, {
        period: pNum,
        startTime: minutesToTime(pStart),
        endTime: minutesToTime(pEnd),
        startMin: pStart,
        endMin: pEnd,
      });
    }
  }

  return [...byPeriod.values()].sort((a, b) => a.period - b.period);
}

/**
 * Maps a scheduled quest onto a [startRow, endRow] span in the single-period grid.
 * Prefers explicit `periodRange`; falls back to matching `startTime`/`endTime` against rows.
 * Returns null if the item falls strictly outside all configured periods (e.g. lunch break or dawn run).
 */
export function mapQuestToPeriodSpan(
  quest: Quest,
  rows: SinglePeriodRow[]
): { startRow: number; endRow: number } | null {
  if (rows.length === 0) return null;

  // 1. Explicit periodRange takes priority
  if (quest.periodRange && quest.periodRange.start >= 1) {
    const startIdx = rows.findIndex((r) => r.period >= quest.periodRange!.start);
    if (startIdx !== -1) {
      let endIdx = startIdx;
      for (let i = startIdx; i < rows.length; i += 1) {
        if (rows[i].period <= quest.periodRange.end) {
          endIdx = i;
        } else {
          break;
        }
      }
      return { startRow: startIdx, endRow: Math.max(startIdx, endIdx) };
    }
  }

  // 2. Match by wall-clock startTime/endTime
  const qStart = parseTimeToMinutes(quest.startTime);
  if (qStart === null) return null;
  const rawEnd = parseTimeToMinutes(quest.endTime);
  const qEnd = rawEnd !== null && rawEnd > qStart ? rawEnd : qStart + 45;
  const qDuration = Math.max(15, qEnd - qStart);
  const minOverlap = Math.min(15, Math.max(5, Math.floor(qDuration * 0.35)));

  const matched: number[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const overlap = Math.min(qEnd, r.endMin) - Math.max(qStart, r.startMin);
    if (overlap >= minOverlap) {
      matched.push(i);
    }
  }

  if (matched.length > 0) {
    return {
      startRow: matched[0],
      endRow: matched[matched.length - 1],
    };
  }

  // 3. Snap short items that sit within 12 minutes of a period boundary
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const dist = qStart < r.startMin ? r.startMin - qStart : qStart > r.endMin ? qStart - r.endMin : 0;
    if (dist <= 12 && dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  if (bestIdx !== -1) {
    return { startRow: bestIdx, endRow: bestIdx };
  }

  return null;
}

/** Computes side-by-side columns for overlapping grid blocks within a single day column. */
function layoutDayGridBlocks(
  rawBlocks: Array<Omit<TimetableBlock, 'col' | 'totalCols'>>
): TimetableBlock[] {
  if (rawBlocks.length === 0) return [];
  const sorted = [...rawBlocks].sort(
    (a, b) => a.startRow - b.startRow || a.endRow - b.endRow || a.quest.id.localeCompare(b.quest.id)
  );

  const output: TimetableBlock[] = [];
  let cluster: Array<Omit<TimetableBlock, 'col' | 'totalCols'>> = [];
  let clusterMaxRow = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    const colEndRows: number[] = [];
    const placed: Array<{ item: Omit<TimetableBlock, 'col' | 'totalCols'>; col: number }> = [];

    for (const item of cluster) {
      let col = -1;
      for (let c = 0; c < colEndRows.length; c += 1) {
        if (colEndRows[c] < item.startRow) {
          col = c;
          colEndRows[c] = item.endRow;
          break;
        }
      }
      if (col === -1) {
        col = colEndRows.length;
        colEndRows.push(item.endRow);
      }
      placed.push({ item, col });
    }

    const totalCols = Math.max(1, colEndRows.length);
    for (const p of placed) {
      output.push({
        ...p.item,
        col: p.col,
        totalCols,
        hasConflict: p.item.hasConflict || totalCols > 1,
      });
    }
    cluster = [];
    clusterMaxRow = -1;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.startRow > clusterMaxRow) {
      flush();
    }
    cluster.push(item);
    clusterMaxRow = Math.max(clusterMaxRow, item.endRow);
  }
  flush();

  return output;
}

/** Formats location with leading `@` matching the WakeUp timetable card convention. */
export function formatTimetableLocation(location?: string): string {
  const trimmed = location?.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

/** Builds the complete 7-day period grid model for WeekScheduleView. */
export function buildWeekTimetableModel(
  weekDates: string[],
  quests: Quest[],
  academic?: AcademicConfig
): WeekTimetableModel {
  const rows = expandPeriodSlotsToSinglePeriods(academic?.periodSlots);
  const colorMap = buildCourseColorMap(quests);

  let totalItems = 0;
  let conflictDays = 0;

  const columns: DayTimetableColumn[] = weekDates.map((dateKey) => {
    const items = getScheduledQuestsForDate(quests, dateKey, true, academic);
    totalItems += items.length;
    const dayConflicts = findDayTimeConflicts(items);
    if (dayConflicts.size > 0) conflictDays += 1;

    const rawBlocks: Array<Omit<TimetableBlock, 'col' | 'totalCols'>> = [];
    const offPeriodItems: OffPeriodItem[] = [];

    for (const q of items) {
      const span = mapQuestToPeriodSpan(q, rows);
      const color = getCourseBlockColor(q.title, colorMap);
      const done = isQuestCompletedOnDate(q, dateKey);
      const conflictPeers = dayConflicts.get(q.id) || [];
      const hasConflict = conflictPeers.length > 0;

      if (span) {
        rawBlocks.push({
          quest: q,
          dateKey,
          startRow: span.startRow,
          endRow: span.endRow,
          color,
          done,
          hasConflict,
          conflictTitles: conflictPeers.map((peer) => peer.title),
        });
      } else {
        offPeriodItems.push({
          quest: q,
          dateKey,
          color,
          done,
          hasConflict,
        });
      }
    }

    return {
      dateKey,
      blocks: layoutDayGridBlocks(rawBlocks),
      offPeriodItems,
      conflictCount: dayConflicts.size,
    };
  });

  return {
    rows,
    columns,
    totalItems,
    conflictDays,
  };
}
