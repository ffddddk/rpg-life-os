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

// Common academic titles plus frequent Tesseract OCR misreads (e.g. 授->投/受/接, 讲->进/计, 副->富/福)
const TEACHER_TITLE_WORDS =
  '(?:高级工程师|副研究员|高级实验师|实验师|工程师|副教授|富教授|福教授|教授|教投|教受|教接|副教投|副教受|副教|讲师|进师|计师|助教|研究员|博士后|博士|导师|任课教师|授课教师|主讲教师|教师|老师|高工|教)';

const TEACHER_LABEL_PREFIX_RE = /^(?:教师|老师|任课教师|授课教师|主讲教师|主讲|导师)\s*[:：]/;

// Bracketed title e.g. 贺福利[副教授], 王晓丽(教授), 李四【讲师】, 孙七 l教授], 赵五[教投]
const BRACKETED_TEACHER_RE = new RegExp(
  `[\\u4e00-\\u9fa5·]{2,5}\\s*(?:[[【(（{<lI|]\\s*${TEACHER_TITLE_WORDS}\\s*[\\]】)）}>1I|]|[[【(（{<]\\s*${TEACHER_TITLE_WORDS}\\s*\\S?\\s*[\\]】)）}>])`,
  'g'
);

const SINGLE_BRACKETED_TITLE_RE = new RegExp(
  `(?:[[【(（{<]\\s*${TEACHER_TITLE_WORDS}\\s*[\\]】)）}>]|[lI|]\\s*${TEACHER_TITLE_WORDS}\\s*[\\]】)）}>]|[\\s]*[[【(（{<]\\s*${TEACHER_TITLE_WORDS}\\s*[1I|])`
);

// Unbracketed title suffix e.g. "张教授", "李老师", "徐富新 教授", "王晓丽副教授"
const UNBRACKETED_TEACHER_RE = new RegExp(
  `^[\\u4e00-\\u9fa5·]{1,4}\\s*(?:${TEACHER_TITLE_WORDS})$`
);

// Comma-separated bare Chinese names e.g. "王晓丽,董密,蒋朝辉"
const MULTI_BARE_NAME_RE = /^[\u4e00-\u9fa5·]{2,4}(?:\s*[,，、;；/]\s*[\u4e00-\u9fa5·]{2,4})+[,，、]?$/;

// Course-title keywords that should never be treated as bare teacher names
const COURSE_KEYWORD_RE =
  /课|学|论|术|语|法|史|计|画|图|操|体|英|数|物|化|生|政|电|机|网|软|导|基|原|系|统|实|验|习|训|工|程|经|管|医|艺|音|美|文|哲|理|周易|形势|政策|体育|高数|线代|概率|离散|编译|算法|设计|分析|控制|信号|变换|函数|代数|写作|阅读|听力|口语|翻译|实习|毕业|创新|创业|实践|通识|必修|选修/;

/**
 * Checks whether a single line (from OCR or HTML timetable cell) represents teacher metadata
 * rather than a course name. Handles bracketed titles, OCR bracket/title typos, wrapped
 * multi-teacher lists, explicit "教师：" prefixes, and unbracketed titles like "张教授".
 */
export function isTeacherLine(raw: string): boolean {
  const line = raw.trim();
  if (!line) return false;
  if (TEACHER_LABEL_PREFIX_RE.test(line)) return true;

  const compact = line.replace(/\s+/g, '');

  // Ignore obvious course titles that merely contain words like "教师职业道德" or "实验"
  if (
    !TEACHER_LABEL_PREFIX_RE.test(line) &&
    !SINGLE_BRACKETED_TITLE_RE.test(line) &&
    /职业|道德|教育|法规|素质|技能|能力|发展|心理|研究方法/.test(compact)
  ) {
    return false;
  }

  // Contains bracketed academic title (even with OCR typos)
  if (SINGLE_BRACKETED_TITLE_RE.test(line)) {
    const inline = extractInlineTeacher(line);
    // If a course title sits before the bracketed teacher (e.g. "概率论与数理统计 李明[讲师]"),
    // it is a merged line rather than a pure teacher line — let extractInlineTeacher split it.
    if (inline.teacher && inline.rest.length >= 2 && /[\s]/.test(line) && COURSE_KEYWORD_RE.test(inline.rest)) {
      return false;
    }
    const stripped = cleanTeacherNames(line);
    if (stripped.length > 0 && stripped.length <= 40 && !COURSE_KEYWORD_RE.test(stripped)) {
      return true;
    }
    // Only treat comma-separated chunks as pure teacher line when each chunk is short (name + title)
    const parts = line.split(/[,，、;；]/).map((p) => p.trim()).filter(Boolean);
    if (
      parts.length > 1 &&
      parts.every((p) => p.length <= 14 && (SINGLE_BRACKETED_TITLE_RE.test(p) || /^[\u4e00-\u9fa5·]{2,4}$/.test(p)))
    ) {
      return true;
    }
    return false;
  }

  // Unbracketed "张教授" / "李老师" / "贺福利 副教授" (avoid matching bare "X教" like "一教" building)
  if (UNBRACKETED_TEACHER_RE.test(line) && !/[一二三四五六七八九十\d]教$/.test(compact)) {
    if (!/教育|教材|教学|教室|教务|教研|高工/.test(compact)) {
      return true;
    }
  }

  // Multiple comma-separated bare names e.g. "王晓丽,董密"
  if (MULTI_BARE_NAME_RE.test(line) && !COURSE_KEYWORD_RE.test(compact)) {
    return true;
  }

  // Space-separated list of teachers where at least one has a title keyword at word end
  if (
    new RegExp(`^[\\u4e00-\\u9fa5·]{2,4}(?:\\s+${TEACHER_TITLE_WORDS})(?:[,，、\\s]+[\\u4e00-\\u9fa5·]{2,4}(?:\\s+${TEACHER_TITLE_WORDS})?)*$`).test(line)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether an unlabeled line sitting between course title and week line looks like
 * a bare Chinese teacher name (e.g. "贺福利", "王晓丽,董密").
 */
export function isBareTeacherNameLine(raw: string): boolean {
  const compact = raw.replace(/\s+/g, '').replace(/[,，、]+$/g, '');
  if (!compact) return false;
  if (isTeacherLine(raw)) return true;
  if (/^[\u4e00-\u9fa5·]{2,4}$/.test(compact) && !COURSE_KEYWORD_RE.test(compact)) {
    return true;
  }
  return false;
}

/** Cleans teacher names by removing label prefixes, bracketed titles, and stray OCR punctuation. */
export function cleanTeacherNames(raw: string): string {
  const withoutPrefix = raw.replace(TEACHER_LABEL_PREFIX_RE, '').trim();
  // Preserve readable short unbracketed titles like "张教授" / "李老师" (single surname + title)
  if (/^[\u4e00-\u9fa5](?:教授|副教授|讲师|助教|研究员|老师|博士)$/.test(withoutPrefix)) {
    return withoutPrefix;
  }
  const titleStripRe = new RegExp(
    `(?:[[【(（{<lI|]\\s*${TEACHER_TITLE_WORDS}\\s*[\\]】)）}>1I|]|[[【(（{<]\\s*${TEACHER_TITLE_WORDS}\\s*[\\]】)）}>]?|(?<=[\\u4e00-\\u9fa5·]{2})\\s*${TEACHER_TITLE_WORDS}(?=\\s*[,，、;；]|$))`,
    'g'
  );
  return withoutPrefix
    .replace(titleStripRe, '')
    .replace(/\s*[,，、;；/]+\s*/g, ',')
    .replace(/\s+/g, '')
    .replace(/^,+|,+$/g, '')
    .trim();
}

/**
 * If OCR merged course title and teacher onto a single line (e.g. "复变函数 贺福利[副教授]"),
 * splits out the teacher snippet so the course title stays clean.
 */
export function extractInlineTeacher(line: string): { rest: string; teacher?: string } {
  const matches = line.match(BRACKETED_TEACHER_RE);
  if (!matches || matches.length === 0) return { rest: line };
  const rest = line
    .replace(BRACKETED_TEACHER_RE, ' ')
    .replace(/\s*[,，、;；]+\s*$/g, '')
    .replace(/^\s*[,，、;；]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (rest.length < 2) return { rest: line };
  const teacher = cleanTeacherNames(matches.join(','));
  return { rest, teacher: teacher || undefined };
}
