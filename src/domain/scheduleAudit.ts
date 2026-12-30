import { formatActiveWeeks } from './academic';
import { getWeekday, parseTimeToMinutes, WEEKDAY_SHORT_ZH } from './dates';
import type { ImportDraftItem, Quest } from './types';

export interface DuplicateQuestGroup {
  key: string;
  keepId: string;
  removeIds: string[];
  quests: Quest[];
}

export interface DeduplicateQuestsResult {
  quests: Quest[];
  removedCount: number;
  groupsMerged: number;
}

export interface ScheduleConflictPair {
  a: Quest;
  b: Quest;
  reason: string;
}

export interface DraftTimeConflict {
  withTitle: string;
  source: 'existing' | 'draft';
  timeLabel: string;
  dayLabel: string;
}

function normalizeTitle(title: string): string {
  return title
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function sortedNumKey(nums?: number[]): string {
  return [...new Set(nums || [])].sort((a, b) => a - b).join(',');
}

function arraysOverlap(a?: number[], b?: number[]): boolean {
  if (!a || a.length === 0 || !b || b.length === 0) return true;
  const setB = new Set(b);
  return a.some((x) => setB.has(x));
}

function getTimeInterval(startTime?: string, endTime?: string): { start: number; end: number } | null {
  const s = parseTimeToMinutes(startTime);
  if (s === null) return null;
  const e = parseTimeToMinutes(endTime);
  const end = e !== null && e > s ? e : s + 55;
  return { start: s, end };
}

function intervalsOverlap(
  a: { start: number; end: number } | null,
  b: { start: number; end: number } | null
): boolean {
  if (!a || !b) return false;
  return a.start < b.end && b.start < a.end;
}

function formatTimeRangeLabel(startTime?: string, endTime?: string): string {
  if (!startTime) return '';
  return endTime ? `${startTime}–${endTime}` : startTime;
}

function buildTimeSlotKey(item: {
  title: string;
  kind: string;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  repeatDays?: number[];
  periodRange?: { start: number; end: number };
}): string {
  const titleKey = normalizeTitle(item.title);
  const timeKey = item.startTime
    ? `${item.startTime}-${item.endTime || ''}`
    : item.periodRange
      ? `p${item.periodRange.start}-${item.periodRange.end}`
      : '';
  const dayOrDate =
    item.repeatDays && item.repeatDays.length > 0
      ? `d:${sortedNumKey(item.repeatDays)}`
      : item.dueDate
        ? `dt:${item.dueDate}`
        : `k:${item.kind}`;
  return `${titleKey}|${dayOrDate}|${timeKey}`;
}

/**
 * Checks whether two quests represent the exact same scheduled item at the same time
 * (same normalized title, same day/date & time slot, and overlapping/same activeWeeks).
 */
export function areQuestsDuplicateAtSameTime(a: Quest, b: Quest): boolean {
  if (normalizeTitle(a.title) !== normalizeTitle(b.title)) return false;

  // Must share a concrete time slot (or both unscheduled on the same date/day)
  const timeA = a.startTime || (a.periodRange ? `p${a.periodRange.start}-${a.periodRange.end}` : '');
  const timeB = b.startTime || (b.periodRange ? `p${b.periodRange.start}-${b.periodRange.end}` : '');
  if (!timeA || !timeB || timeA !== timeB) return false;

  const daysA = sortedNumKey(a.repeatDays);
  const daysB = sortedNumKey(b.repeatDays);
  if (daysA || daysB) {
    if (daysA !== daysB) return false;
    // Same slot but disjoint weeks (e.g. 1-8周 vs 11-18周) are separate sessions, not duplicates
    return arraysOverlap(a.activeWeeks, b.activeWeeks);
  }

  if (a.dueDate && b.dueDate) {
    return a.dueDate === b.dueDate;
  }

  return a.kind === b.kind && !a.dueDate && !b.dueDate;
}

function scoreQuestRichness(q: Quest): number {
  let score = 0;
  score += q.streak * 100;
  if (q.completed) score += 60;
  if (q.lastCompletedDate) score += 40;
  score += q.subtasks.length * 15;
  if (q.description?.trim()) score += 20;
  if (q.location?.trim()) score += 10;
  if (q.teacher?.trim()) score += 10;
  if (q.activeWeeks && q.activeWeeks.length > 0) score += 8;
  if (q.endTime) score += 5;
  return score;
}

/** Finds groups of duplicate saved quests that occupy the same time slot. */
export function findDuplicateQuestGroups(quests: Quest[]): DuplicateQuestGroup[] {
  const visited = new Set<string>();
  const groups: DuplicateQuestGroup[] = [];

  for (let i = 0; i < quests.length; i += 1) {
    const base = quests[i];
    if (visited.has(base.id)) continue;
    const members: Quest[] = [base];

    for (let j = i + 1; j < quests.length; j += 1) {
      const other = quests[j];
      if (visited.has(other.id)) continue;
      if (areQuestsDuplicateAtSameTime(base, other)) {
        members.push(other);
      }
    }

    if (members.length > 1) {
      members.forEach((m) => visited.add(m.id));
      const ranked = [...members].sort((x, y) => {
        const diff = scoreQuestRichness(y) - scoreQuestRichness(x);
        if (diff !== 0) return diff;
        return x.createdAt.localeCompare(y.createdAt);
      });
      groups.push({
        key: buildTimeSlotKey(ranked[0]),
        keepId: ranked[0].id,
        removeIds: ranked.slice(1).map((q) => q.id),
        quests: ranked,
      });
    }
  }

  return groups;
}

/**
 * Safely deduplicates saved quests occupying the same time slot.
 * Keeps the richest record (streak/completion/subtasks/notes) and fills any missing
 * metadata from removed duplicates so user progress is never lost.
 */
export function deduplicateQuests(quests: Quest[]): DeduplicateQuestsResult {
  const groups = findDuplicateQuestGroups(quests);
  if (groups.length === 0) {
    return { quests, removedCount: 0, groupsMerged: 0 };
  }

  const removeSet = new Set<string>();
  const mergedById = new Map<string, Quest>();

  for (const g of groups) {
    const [keeper, ...dups] = g.quests;
    dups.forEach((d) => removeSet.add(d.id));

    // Preserve keeper progress, fill missing metadata, merge unique subtasks
    const mergedSubtasks = [...keeper.subtasks];
    const seenSubTitles = new Set(mergedSubtasks.map((s) => s.title.trim().toLowerCase()));
    let location = keeper.location;
    let teacher = keeper.teacher;
    let endTime = keeper.endTime;
    let description = keeper.description;
    let periodRange = keeper.periodRange;
    let activeWeeks = keeper.activeWeeks ? [...keeper.activeWeeks] : undefined;

    for (const d of dups) {
      if (!location && d.location) location = d.location;
      if (!teacher && d.teacher) teacher = d.teacher;
      if (!endTime && d.endTime) endTime = d.endTime;
      if (!description && d.description) description = d.description;
      if (!periodRange && d.periodRange) periodRange = d.periodRange;
      if (d.activeWeeks && d.activeWeeks.length > 0) {
        if (!activeWeeks) {
          activeWeeks = [...d.activeWeeks];
        } else {
          activeWeeks = [...new Set([...activeWeeks, ...d.activeWeeks])].sort((a, b) => a - b);
        }
      }
      for (const st of d.subtasks) {
        const key = st.title.trim().toLowerCase();
        if (!seenSubTitles.has(key)) {
          seenSubTitles.add(key);
          mergedSubtasks.push(st);
        }
      }
    }

    mergedById.set(keeper.id, {
      ...keeper,
      location,
      teacher,
      endTime,
      description,
      periodRange,
      activeWeeks,
      subtasks: mergedSubtasks,
    });
  }

  const nextQuests = quests
    .filter((q) => !removeSet.has(q.id))
    .map((q) => mergedById.get(q.id) || q);

  return {
    quests: nextQuests,
    removedCount: removeSet.size,
    groupsMerged: groups.length,
  };
}

/**
 * One-click deduplication for import preview drafts:
 * - Drops batch-internal duplicates (same normalized title + same time/day/overlapping weeks)
 * - Drops exact duplicates already present in saved quests (keeping non-duplicate & similar drafts)
 */
export function deduplicateImportDrafts(
  drafts: ImportDraftItem[]
): { drafts: ImportDraftItem[]; removedCount: number } {
  const kept: ImportDraftItem[] = [];
  let removedCount = 0;

  for (const d of drafts) {
    // Skip exact matches already existing in the user's saved schedule
    if (d.isDuplicate && d.matchType === 'exact') {
      removedCount += 1;
      continue;
    }

    const dupInBatch = kept.some((k) => {
      if (normalizeTitle(k.title) !== normalizeTitle(d.title)) return false;
      const timeK = k.startTime || (k.periodRange ? `p${k.periodRange.start}-${k.periodRange.end}` : '');
      const timeD = d.startTime || (d.periodRange ? `p${d.periodRange.start}-${d.periodRange.end}` : '');
      if (timeK !== timeD) return false;
      if (sortedNumKey(k.repeatDays) !== sortedNumKey(d.repeatDays)) return false;
      if ((k.dueDate || '') !== (d.dueDate || '')) return false;
      return arraysOverlap(k.activeWeeks, d.activeWeeks);
    });

    if (dupInBatch) {
      removedCount += 1;
      continue;
    }
    kept.push(d);
  }

  return { drafts: kept, removedCount };
}

/** Checks if two scheduled items conflict in time on at least one shared day/date & active week. */
function checkScheduleOverlap(
  a: {
    title: string;
    kind: string;
    dueDate?: string;
    startTime?: string;
    endTime?: string;
    repeatDays?: number[];
    activeWeeks?: number[];
  },
  b: {
    title: string;
    kind: string;
    dueDate?: string;
    startTime?: string;
    endTime?: string;
    repeatDays?: number[];
    activeWeeks?: number[];
  }
): { dayLabel: string; timeLabel: string } | null {
  const intA = getTimeInterval(a.startTime, a.endTime);
  const intB = getTimeInterval(b.startTime, b.endTime);
  if (!intervalsOverlap(intA, intB)) return null;

  const aHasRepeat = Boolean(a.repeatDays && a.repeatDays.length > 0);
  const bHasRepeat = Boolean(b.repeatDays && b.repeatDays.length > 0);

  // Case 1: Both repeat on weekdays
  if (aHasRepeat && bHasRepeat) {
    const sharedDays = a.repeatDays!.filter((wd) => b.repeatDays!.includes(wd));
    if (sharedDays.length === 0) return null;
    if (!arraysOverlap(a.activeWeeks, b.activeWeeks)) return null;
    const dayStr = sharedDays
      .sort((x, y) => x - y)
      .map((wd) => `周${WEEKDAY_SHORT_ZH[wd]}`)
      .join('/');
    const sharedWeeks =
      a.activeWeeks && b.activeWeeks
        ? a.activeWeeks.filter((w) => b.activeWeeks!.includes(w))
        : undefined;
    const weekSuffix = sharedWeeks && sharedWeeks.length > 0 ? ` (${formatActiveWeeks(sharedWeeks)})` : '';
    return {
      dayLabel: `${dayStr}${weekSuffix}`,
      timeLabel: formatTimeRangeLabel(b.startTime, b.endTime),
    };
  }

  // Case 2: Both are one-off dated items
  if (a.dueDate && b.dueDate) {
    if (a.dueDate !== b.dueDate) return null;
    return {
      dayLabel: a.dueDate,
      timeLabel: formatTimeRangeLabel(b.startTime, b.endTime),
    };
  }

  // Case 3: One repeats weekly, the other is a dated item
  if (aHasRepeat && b.dueDate) {
    const wd = getWeekday(b.dueDate);
    if (!a.repeatDays!.includes(wd)) return null;
    return {
      dayLabel: `${b.dueDate} (周${WEEKDAY_SHORT_ZH[wd]})`,
      timeLabel: formatTimeRangeLabel(b.startTime, b.endTime),
    };
  }
  if (bHasRepeat && a.dueDate) {
    const wd = getWeekday(a.dueDate);
    if (!b.repeatDays!.includes(wd)) return null;
    return {
      dayLabel: `${a.dueDate} (周${WEEKDAY_SHORT_ZH[wd]})`,
      timeLabel: formatTimeRangeLabel(b.startTime, b.endTime),
    };
  }

  return null;
}

/**
 * Finds time-overlapping pairs among items already filtered for a single specific date
 * (used by DayTimelineView and WeekScheduleView).
 */
export function findDayTimeConflicts(dayItems: Quest[]): Map<string, Quest[]> {
  const map = new Map<string, Quest[]>();
  for (let i = 0; i < dayItems.length; i += 1) {
    const a = dayItems[i];
    const intA = getTimeInterval(a.startTime, a.endTime);
    if (!intA) continue;
    for (let j = i + 1; j < dayItems.length; j += 1) {
      const b = dayItems[j];
      const intB = getTimeInterval(b.startTime, b.endTime);
      if (!intervalsOverlap(intA, intB)) continue;
      map.set(a.id, [...(map.get(a.id) || []), b]);
      map.set(b.id, [...(map.get(b.id) || []), a]);
    }
  }
  return map;
}

/** Computes side-by-side column slots for overlapping timeline items so cards never hide each other. */
export function layoutDayTimelineColumns(
  dayItems: Quest[]
): Map<string, { col: number; totalCols: number }> {
  const sorted = [...dayItems].sort(
    (a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0)
  );
  const result = new Map<string, { col: number; totalCols: number }>();

  // Group into connected overlapping clusters
  let cluster: Quest[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const assigned: Array<{ id: string; col: number }> = [];

    for (const q of cluster) {
      const interval = getTimeInterval(q.startTime, q.endTime) ?? { start: 0, end: 55 };
      let placed = -1;
      for (let c = 0; c < colEnds.length; c += 1) {
        if (colEnds[c] <= interval.start) {
          placed = c;
          colEnds[c] = interval.end;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(interval.end);
      }
      assigned.push({ id: q.id, col: placed });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const a of assigned) {
      result.set(a.id, { col: a.col, totalCols });
    }
    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const q of sorted) {
    const interval = getTimeInterval(q.startTime, q.endTime) ?? { start: 0, end: 55 };
    if (cluster.length > 0 && interval.start >= clusterMaxEnd) {
      flushCluster();
    }
    cluster.push(q);
    clusterMaxEnd = Math.max(clusterMaxEnd, interval.end);
  }
  flushCluster();

  return result;
}

/** Finds all time conflicts for active import drafts against existing quests and other selected drafts. */
export function detectDraftTimeConflicts(
  drafts: ImportDraftItem[],
  existing: Quest[]
): Map<string, DraftTimeConflict[]> {
  const conflicts = new Map<string, DraftTimeConflict[]>();

  const activeDrafts = drafts.filter((d) => {
    const action = d.conflictAction ?? (d.matchedQuestId ? 'skip' : 'add');
    return d.selected && action !== 'skip';
  });

  const addConflict = (draftId: string, item: DraftTimeConflict) => {
    const list = conflicts.get(draftId) || [];
    if (!list.some((c) => c.withTitle === item.withTitle && c.dayLabel === item.dayLabel && c.timeLabel === item.timeLabel)) {
      list.push(item);
      conflicts.set(draftId, list);
    }
  };

  // 1. Draft vs existing saved quests (excluding the matched quest being updated)
  for (const d of activeDrafts) {
    if (!d.startTime) continue;
    for (const q of existing) {
      if (d.matchedQuestId && q.id === d.matchedQuestId) continue;
      if (q.completed && q.kind !== 'daily') continue;
      const overlap = checkScheduleOverlap(d, q);
      if (overlap) {
        addConflict(d.id, {
          withTitle: q.title,
          source: 'existing',
          dayLabel: overlap.dayLabel,
          timeLabel: overlap.timeLabel,
        });
      }
    }
  }

  // 2. Draft vs other active drafts in the same import batch
  for (let i = 0; i < activeDrafts.length; i += 1) {
    const a = activeDrafts[i];
    if (!a.startTime) continue;
    for (let j = i + 1; j < activeDrafts.length; j += 1) {
      const b = activeDrafts[j];
      if (!b.startTime) continue;
      const overlap = checkScheduleOverlap(a, b);
      if (overlap) {
        addConflict(a.id, {
          withTitle: b.title,
          source: 'draft',
          dayLabel: overlap.dayLabel,
          timeLabel: formatTimeRangeLabel(b.startTime, b.endTime),
        });
        addConflict(b.id, {
          withTitle: a.title,
          source: 'draft',
          dayLabel: overlap.dayLabel,
          timeLabel: formatTimeRangeLabel(a.startTime, a.endTime),
        });
      }
    }
  }

  return conflicts;
}

/** Finds existing quests that conflict with a newly composed quest/course in QuickAddSheet. */
export function findConflictsForCandidate(
  candidate: {
    title: string;
    kind: string;
    dueDate?: string;
    startTime?: string;
    endTime?: string;
    repeatDays?: number[];
    activeWeeks?: number[];
  },
  existing: Quest[]
): Array<{ quest: Quest; dayLabel: string; timeLabel: string }> {
  if (!candidate.startTime) return [];
  const hits: Array<{ quest: Quest; dayLabel: string; timeLabel: string }> = [];
  for (const q of existing) {
    if (q.completed && q.kind !== 'daily') continue;
    const overlap = checkScheduleOverlap(candidate, q);
    if (overlap) {
      hits.push({ quest: q, dayLabel: overlap.dayLabel, timeLabel: overlap.timeLabel });
    }
  }
  return hits;
}
