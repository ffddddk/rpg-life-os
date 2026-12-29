import {
  cleanTeacherNames,
  extractInlineTeacher,
  isTeacherLine,
  parseWeekRanges,
  resolvePeriodTime,
} from './academic';
import { inferDifficulty, inferStat } from './importer';
import { makeId } from './quests';
import type {
  EduAdapterManifest,
  EduSchoolPreset,
  ImportDraftItem,
  PeriodSlot,
  RemoteEduAdapterDef,
} from './types';

/**
 * Unified intermediate course model inspired by WakeUp's DxClassItem/DxClassTimeLocBean,
 * decoupled from any specific school DOM or React/Android APIs.
 */
export interface EduCourseEntry {
  name: string;
  /** 0 = Sunday, 1 = Monday .. 6 = Saturday */
  day: number;
  startPeriod: number;
  endPeriod: number;
  weeks?: number[];
  teacher?: string;
  location?: string;
  rawText?: string;
}

export interface EduParseResult {
  ok: boolean;
  adapterId: string;
  courses: EduCourseEntry[];
  sourceUrl?: string;
  message?: string;
}

const ZH_DAY_MAP: Record<string, number> = {
  日: 0,
  天: 0,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
};

const EN_DAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const ZH_NUM_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12,
  十三: 13,
  十四: 14,
  十五: 15,
  十六: 16,
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function htmlCellToLines(rawCellHtml: string): string[] {
  const cleaned = rawCellHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(cleaned)
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

interface ParsedCell {
  rawHtml: string;
  lines: string[];
  text: string;
  rowspan: number;
  colspan: number;
}

interface GridCell {
  text: string;
  lines: string[];
  rowspan: number;
  colspan: number;
  originRow: number;
  originCol: number;
}

function parseAttrInt(attrs: string, name: string, fallback = 1): number {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"(\\d+)"|'(\\d+)'|(\\d+))`, 'i');
  const m = attrs.match(re);
  if (!m) return fallback;
  const val = Number(m[1] || m[2] || m[3]);
  return Number.isFinite(val) && val >= 1 && val <= 30 ? val : fallback;
}

function extractTopLevelTables(html: string): string[] {
  const tables: string[] = [];
  const tagRe = /<\/?table\b[^>]*>/gi;
  let depth = 0;
  let start = -1;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html)) !== null) {
    const isClose = m[0].startsWith('</');
    if (!isClose) {
      if (depth === 0) start = m.index;
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        tables.push(html.slice(start, m.index + m[0].length));
        start = -1;
      }
    }
  }
  return tables;
}

function extractTableMatrix(tableHtml: string): GridCell[][] {
  // Remove nested tables temporarily? For university timetables, inner layout tables
  // sometimes exist inside cells; flatten only cell tags belonging to rows.
  const rows: ParsedCell[][] = [];
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRe.exec(tableHtml)) !== null) {
    const rowHtml = trMatch[1];
    const cells: ParsedCell[] = [];
    const cellRe = /<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRe.exec(rowHtml)) !== null) {
      const attrs = cellMatch[2] || '';
      const rawHtml = cellMatch[3] || '';
      const lines = htmlCellToLines(rawHtml);
      cells.push({
        rawHtml,
        lines,
        text: lines.join('\n'),
        rowspan: parseAttrInt(attrs, 'rowspan', 1),
        colspan: parseAttrInt(attrs, 'colspan', 1),
      });
    }
    if (cells.length > 0) rows.push(cells);
  }

  // Expand rowspan/colspan into a dense 2D matrix
  const grid: (GridCell | undefined)[][] = [];
  for (let r = 0; r < rows.length; r += 1) {
    if (!grid[r]) grid[r] = [];
    let c = 0;
    for (const cell of rows[r]) {
      while (grid[r][c]) c += 1;
      const entry: GridCell = {
        text: cell.text,
        lines: cell.lines,
        rowspan: cell.rowspan,
        colspan: cell.colspan,
        originRow: r,
        originCol: c,
      };
      for (let dr = 0; dr < cell.rowspan; dr += 1) {
        if (!grid[r + dr]) grid[r + dr] = [];
        for (let dc = 0; dc < cell.colspan; dc += 1) {
          if (!grid[r + dr][c + dc]) grid[r + dr][c + dc] = entry;
        }
      }
      c += cell.colspan;
    }
  }

  return grid.map((row) => row.map((cell) => cell ?? { text: '', lines: [], rowspan: 1, colspan: 1, originRow: -1, originCol: -1 }));
}

function parseWeekdayHeader(text: string): number | null {
  const cleaned = text.replace(/\s+/g, '').trim();
  if (!cleaned || cleaned.length > 14) return null;

  const zh = cleaned.match(/^(?:星期|周|礼拜)([一二三四五六日天])$/);
  if (zh && ZH_DAY_MAP[zh[1]] !== undefined) return ZH_DAY_MAP[zh[1]];

  const zhLoose = cleaned.match(/(?:星期|周|礼拜)([一二三四五六日天])/);
  if (zhLoose && !/第/.test(cleaned) && ZH_DAY_MAP[zhLoose[1]] !== undefined) {
    return ZH_DAY_MAP[zhLoose[1]];
  }

  const en = cleaned.toLowerCase().replace(/[^a-z]/g, '');
  if (EN_DAY_MAP[en] !== undefined) return EN_DAY_MAP[en];

  return null;
}

function parsePeriodRangeText(text: string): { start: number; end: number } | null {
  const cleaned = text.replace(/\s+/g, '').replace(/[－–—～~至到]/g, '-');
  // e.g. "1-2节", "1-2", "第1-2节", "(3-4节)", "[5-6]"
  const rangeMatch = cleaned.match(/(?:第|\[|\(|（)?(\d{1,2})-(\d{1,2})(?:节|\]|\)|）)?/);
  if (rangeMatch && !/周/.test(cleaned.slice(Math.max(0, (rangeMatch.index ?? 0) - 1), (rangeMatch.index ?? 0) + rangeMatch[0].length + 1))) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (start >= 1 && end >= start && end <= 20) return { start, end };
  }
  const singleZh = cleaned.match(/第([一二三四五六七八九十]{1,3})节/);
  if (singleZh && ZH_NUM_MAP[singleZh[1]]) {
    const n = ZH_NUM_MAP[singleZh[1]];
    return { start: n, end: n };
  }
  const singleMatch = cleaned.match(/^第?(\d{1,2})节?$/);
  if (singleMatch) {
    const n = Number(singleMatch[1]);
    if (n >= 1 && n <= 20) return { start: n, end: n };
  }
  return null;
}

function splitCellIntoCourseBlocks(lines: string[]): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[-─—=*·•]{3,}$/.test(line)) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current);

  // Also split when a single block clearly contains multiple courses separated by a repeated week line
  const refined: string[][] = [];
  for (const block of blocks) {
    if (block.length <= 3) {
      refined.push(block);
      continue;
    }
    let weekSeen = false;
    let chunk: string[] = [];
    for (let i = 0; i < block.length; i += 1) {
      const line = block[i];
      const hasWeek = /(?:\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)\s*\(?(?:单|双)?周\)?/.test(line);
      if (hasWeek && weekSeen && chunk.length >= 2) {
        // Peek: if previous line looks like a course title (not teacher/room/week), split before it
        const prev = chunk[chunk.length - 1];
        const prevLooksMeta =
          /^(?:教师|老师|教室|地点|周次|节次|@)|(?:楼|室|馆|\d{3,4})$/.test(prev) ||
          isTeacherLine(prev);
        if (!prevLooksMeta) {
          const titleLine = chunk.pop()!;
          refined.push(chunk);
          chunk = [titleLine, line];
          continue;
        }
        refined.push(chunk);
        chunk = [line];
        continue;
      }
      if (hasWeek) weekSeen = true;
      chunk.push(line);
    }
    if (chunk.length > 0) refined.push(chunk);
  }

  return refined;
}

function cleanCourseTitle(raw: string): string {
  return raw
    .replace(/^(?:课程|课程名称)[:：]\s*/, '')
    .replace(/[（(](?:必修|选修|限选|任选|公选|通识|专业|实验|理论|实践)[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPureNoiseLine(line: string): boolean {
  return /^(?:上午|下午|晚上|晚间|中午|休息|午休|无课|空闲|必修|选修|考试|考查|\[?\d+(?:\.\d+)?学分\]?|学分[:：]?\d+(?:\.\d+)?|总学时[:：]?\d+)$/.test(
    line.trim()
  );
}

function looksLikeLocation(line: string): boolean {
  return /^(?:教室|地点|上课地点)[:：]/.test(line) ||
    /(?:教学楼|实验楼|综合楼|逸夫楼|教[一二三四五六七八九十\d]|体育馆|操场|机房|实验室|\b[A-Za-z]-?\d{3,4}\b|\d{1,2}-\d{3,4})/.test(line);
}

function looksLikeTeacher(line: string): boolean {
  return isTeacherLine(line);
}

function extractCourseFromBlock(
  block: string[],
  day: number,
  fallbackPeriod: { start: number; end: number }
): EduCourseEntry | null {
  const meaningful = block.map((l) => l.trim()).filter((l) => l && !isPureNoiseLine(l));
  if (meaningful.length === 0) return null;

  let name = '';
  const teacherParts: string[] = [];
  let location: string | undefined;
  let weeks: number[] | undefined;
  let periodRange = { ...fallbackPeriod };

  for (const rawLine of meaningful) {
    let line = rawLine;
    // Explicit bracketed metadata e.g. "1-16(周) [01-02节]" or "3-12周"
    const pMatch = line.match(/[[(（]\s*(\d{1,2})-(\d{1,2})\s*节\s*[\])）]/);
    if (pMatch) {
      const s = Number(pMatch[1]);
      const e = Number(pMatch[2]);
      if (s >= 1 && e >= s && e <= 20) periodRange = { start: s, end: e };
    }

    if (!weeks) {
      const wToken = line.match(/(?:周次[:：]\s*)?(第?[\d,，、\-－–—～~至到]+\s*[（(]?(?:单|双)?周[)）]?)/);
      if (wToken) {
        const parsed = parseWeekRanges(wToken[1]);
        if (parsed) weeks = parsed;
      }
    }

    if (looksLikeTeacher(line)) {
      const cleaned = cleanTeacherNames(line);
      if (cleaned) teacherParts.push(cleaned);
      continue;
    }

    if (/^(?:教室|地点|上课地点)[:：]/.test(line)) {
      location = line.replace(/^(?:教室|地点|上课地点)[:：]\s*/, '').trim() || location;
      continue;
    }

    // Handle course title + bracketed teacher on the same line
    const inline = extractInlineTeacher(line);
    if (inline.teacher) {
      teacherParts.push(inline.teacher);
      line = inline.rest;
    }

    if (!name) {
      // Remove inline trailing week/period tokens if stuck onto title line
      const cleaned = cleanCourseTitle(
        line
          .replace(/[[(（]\s*\d{1,2}-\d{1,2}\s*节\s*[\])）]/g, '')
          .replace(/第?[\d,，、\-－–—～~]+\s*[（(]?(?:单|双)?周[)）]?/g, '')
      );
      if (cleaned.length >= 2 && !looksLikeTeacher(cleaned)) {
        name = cleaned;
        continue;
      }
    }

    if (!location && looksLikeLocation(line)) {
      location = line
        .replace(/^@/, '')
        .replace(/^(?:教室|地点|上课地点)[:：]\s*/, '')
        .trim();
      continue;
    }

    // Short 2-4 Chinese char line that isn't a week/room is often teacher name (zfsoft / qz style)
    if (teacherParts.length === 0 && /^[\u4e00-\u9fa5·]{2,4}(?:[,，][\u4e00-\u9fa5·]{2,4})*$/.test(line) && !/周|节|楼|室/.test(line)) {
      teacherParts.push(line);
    }
  }

  if (!name || name.length < 2) return null;
  if (/^(?:星期|周)[一二三四五六日天]$/.test(name)) return null;
  if (looksLikeTeacher(name)) return null;

  const teacher = [...new Set(teacherParts.flatMap((p) => p.split(',').filter(Boolean)))].join(',') || undefined;

  return {
    name,
    day,
    startPeriod: periodRange.start,
    endPeriod: periodRange.end,
    weeks,
    teacher,
    location,
    rawText: meaningful.join(' / '),
  };
}

/**
 * Pure-TS heuristic HTML table parser for Chinese university academic portals.
 * Works identically in Vitest, browsers, and after Android WebView extracts table HTML.
 */
export function parseGenericEduHtml(html: string, sourceUrl?: string): EduParseResult {
  const tables = extractTopLevelTables(html);
  if (tables.length === 0) {
    return {
      ok: false,
      adapterId: 'generic-table',
      courses: [],
      sourceUrl,
      message: '未在页面内容中找到表格（<table>）',
    };
  }

  let bestCourses: EduCourseEntry[] = [];
  let bestScore = -1;

  for (const tableHtml of tables) {
    const matrix = extractTableMatrix(tableHtml);
    if (matrix.length < 2) continue;

    // Locate header row mapping colIndex -> weekday (0..6)
    let headerRowIdx = -1;
    let dayCols = new Map<number, number>();
    for (let r = 0; r < Math.min(matrix.length, 4); r += 1) {
      const candidate = new Map<number, number>();
      const seenDays = new Set<number>();
      for (let c = 0; c < matrix[r].length; c += 1) {
        const cell = matrix[r][c];
        if (cell.originRow !== r || cell.originCol !== c) continue;
        const wd = parseWeekdayHeader(cell.text);
        if (wd !== null && !seenDays.has(wd)) {
          candidate.set(c, wd);
          seenDays.add(wd);
        }
      }
      if (candidate.size >= 3 && candidate.size > dayCols.size) {
        headerRowIdx = r;
        dayCols = candidate;
      }
    }
    if (headerRowIdx < 0 || dayCols.size < 3) continue;

    const firstDayCol = Math.min(...dayCols.keys());
    const courses: EduCourseEntry[] = [];
    let autoPeriodCursor = 1;

    for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
      const row = matrix[r];
      // Detect period range from columns to the left of the first weekday column
      let rowPeriod: { start: number; end: number } | null = null;
      for (let c = 0; c < firstDayCol; c += 1) {
        const cell = row[c];
        if (!cell) continue;
        const parsed = parsePeriodRangeText(cell.text);
        if (parsed) {
          rowPeriod = parsed;
          break;
        }
      }
      if (!rowPeriod) {
        // Fallback: skip pure divider rows like "午休"
        const leftText = row.slice(0, firstDayCol).map((c) => c.text).join(' ');
        if (/午休|休息|中午|上午|下午|晚上/.test(leftText) && row.slice(firstDayCol).every((c) => !c.text.trim())) {
          continue;
        }
        rowPeriod = { start: autoPeriodCursor, end: autoPeriodCursor };
      }
      autoPeriodCursor = Math.max(autoPeriodCursor, rowPeriod.end + 1);

      for (const [colIdx, day] of dayCols.entries()) {
        const cell = row[colIdx];
        if (!cell || cell.originRow !== r || cell.originCol !== colIdx) continue;
        if (!cell.lines.length) continue;

        const spanEnd = Math.max(
          rowPeriod.end,
          rowPeriod.start + Math.max(1, cell.rowspan) - 1
        );
        const fallbackPeriod = { start: rowPeriod.start, end: spanEnd };
        const blocks = splitCellIntoCourseBlocks(cell.lines);
        for (const block of blocks) {
          const entry = extractCourseFromBlock(block, day, fallbackPeriod);
          if (entry) courses.push(entry);
        }
      }
    }

    const score = dayCols.size * 10 + courses.length * 5;
    if (score > bestScore && courses.length > 0) {
      bestScore = score;
      bestCourses = courses;
    }
  }

  if (bestCourses.length === 0) {
    return {
      ok: false,
      adapterId: 'generic-table',
      courses: [],
      sourceUrl,
      message: '已找到表格，但未能识别出星期表头或有效课程信息',
    };
  }

  return {
    ok: true,
    adapterId: 'generic-table',
    courses: bestCourses,
    sourceUrl,
  };
}

function normalizeWeekdayNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw === 7) return 0;
    if (raw >= 0 && raw <= 6) return Math.round(raw);
    return null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^[0-7]$/.test(trimmed)) {
      const n = Number(trimmed);
      return n === 7 ? 0 : n;
    }
    return parseWeekdayHeader(trimmed);
  }
  return null;
}

function normalizeWeeksArray(raw: unknown): number[] | undefined {
  if (Array.isArray(raw)) {
    const nums = [...new Set(raw.map(Number).filter((n) => Number.isFinite(n) && n >= 1 && n <= 30))].sort(
      (a, b) => a - b
    );
    return nums.length > 0 ? nums : undefined;
  }
  if (typeof raw === 'string') {
    return parseWeekRanges(raw);
  }
  return undefined;
}

/**
 * Parses JSON output returned by either our WebView extract script, a custom remote adapter,
 * or a WakeUp-compatible DxParseBean / DxClassItem[] payload.
 */
export function parseEduScriptResult(rawPayload: string, fallbackUrl?: string): EduParseResult {
  const trimmed = rawPayload.trim();
  if (!trimmed) {
    return { ok: false, adapterId: 'unknown', courses: [], sourceUrl: fallbackUrl, message: '提取结果为空' };
  }

  // If the user pasted raw HTML directly, run the generic HTML table parser
  if (/<table\b/i.test(trimmed) && !trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return parseGenericEduHtml(trimmed, fallbackUrl);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      adapterId: 'unknown',
      courses: [],
      sourceUrl: fallbackUrl,
      message: '返回内容既不是有效 JSON，也不包含课表 <table> HTML',
    };
  }

  // Case 1: { ok, html, url, adapterId } from GENERIC_EDU_EXTRACT_SCRIPT
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (obj.ok === false) {
      return {
        ok: false,
        adapterId: typeof obj.adapterId === 'string' ? obj.adapterId : 'script',
        courses: [],
        sourceUrl: typeof obj.url === 'string' ? obj.url : fallbackUrl,
        message: typeof obj.error === 'string' ? obj.error : typeof obj.message === 'string' ? obj.message : '页面提取失败',
      };
    }

    if (typeof obj.html === 'string' && obj.html.includes('<table')) {
      const htmlRes = parseGenericEduHtml(obj.html, typeof obj.url === 'string' ? obj.url : fallbackUrl);
      if (typeof obj.adapterId === 'string') htmlRes.adapterId = obj.adapterId;
      return htmlRes;
    }

    // Case 2: WakeUp DxParseBean { errNo, data / dataArray }
    if ('dataArray' in obj || ('errNo' in obj && 'data' in obj)) {
      const arr = Array.isArray(obj.dataArray)
        ? obj.dataArray
        : typeof obj.data === 'string'
          ? (() => {
              try {
                return JSON.parse(obj.data as string);
              } catch {
                return [];
              }
            })()
          : Array.isArray(obj.data)
            ? obj.data
            : [];
      const courses = parseDxClassItems(arr);
      return {
        ok: courses.length > 0,
        adapterId: 'dx-compat',
        courses,
        sourceUrl: fallbackUrl,
        message: courses.length > 0 ? undefined : 'DxParseBean 中未解析到有效课程',
      };
    }

    // Case 3: { courses: EduCourseEntry[], adapterId?, url? }
    if (Array.isArray(obj.courses)) {
      const courses = normalizeCourseEntries(obj.courses);
      return {
        ok: courses.length > 0,
        adapterId: typeof obj.adapterId === 'string' ? obj.adapterId : 'custom-script',
        courses,
        sourceUrl: typeof obj.url === 'string' ? obj.url : fallbackUrl,
        message: courses.length > 0 ? undefined : '脚本未返回有效课程数据',
      };
    }
  }

  // Case 4: Raw array (either EduCourseEntry[] or DxClassItem[])
  if (Array.isArray(parsed)) {
    const looksLikeDx = parsed.some(
      (item) => item && typeof item === 'object' && 'classTimeLoc' in (item as Record<string, unknown>)
    );
    const courses = looksLikeDx ? parseDxClassItems(parsed) : normalizeCourseEntries(parsed);
    return {
      ok: courses.length > 0,
      adapterId: looksLikeDx ? 'dx-compat' : 'custom-script',
      courses,
      sourceUrl: fallbackUrl,
      message: courses.length > 0 ? undefined : '数组中未解析到有效课程数据',
    };
  }

  return {
    ok: false,
    adapterId: 'unknown',
    courses: [],
    sourceUrl: fallbackUrl,
    message: '无法识别的数据结构',
  };
}

function normalizeCourseEntries(arr: unknown[]): EduCourseEntry[] {
  const out: EduCourseEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const name = typeof o.name === 'string' ? o.name.trim() : typeof o.courseName === 'string' ? o.courseName.trim() : '';
    const day = normalizeWeekdayNumber(o.day ?? o.weekDay);
    if (!name || day === null) continue;

    let startPeriod = Number(o.startPeriod ?? o.startNode ?? 1);
    let endPeriod = Number(o.endPeriod ?? o.endNode ?? startPeriod);
    if (!Number.isFinite(startPeriod) || startPeriod < 1) startPeriod = 1;
    if (!Number.isFinite(endPeriod) || endPeriod < startPeriod) endPeriod = startPeriod;

    out.push({
      name,
      day,
      startPeriod: Math.round(startPeriod),
      endPeriod: Math.round(endPeriod),
      weeks: normalizeWeeksArray(o.weeks ?? o.weekNums),
      teacher: typeof o.teacher === 'string' && o.teacher.trim() ? o.teacher.trim() : undefined,
      location:
        typeof o.location === 'string' && o.location.trim()
          ? o.location.trim()
          : typeof o.room === 'string' && o.room.trim()
            ? o.room.trim()
            : undefined,
    });
  }
  return out;
}

function parseDxClassItems(arr: unknown[]): EduCourseEntry[] {
  const out: EduCourseEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const cls = item as Record<string, unknown>;
    const name = typeof cls.courseName === 'string' ? cls.courseName.trim() : '';
    const locs = Array.isArray(cls.classTimeLoc) ? cls.classTimeLoc : [];
    if (!name || locs.length === 0) continue;

    for (const locRaw of locs) {
      if (!locRaw || typeof locRaw !== 'object') continue;
      const loc = locRaw as Record<string, unknown>;
      const day = normalizeWeekdayNumber(loc.weekDay);
      if (day === null) continue;
      const dailyIdx = Array.isArray(loc.classTimeDailyIdxList)
        ? loc.classTimeDailyIdxList.map(Number).filter((n) => Number.isFinite(n) && n >= 1)
        : [];
      const startPeriod = dailyIdx.length > 0 ? Math.min(...dailyIdx) : 1;
      const endPeriod = dailyIdx.length > 0 ? Math.max(...dailyIdx) : startPeriod;
      out.push({
        name,
        day,
        startPeriod,
        endPeriod,
        weeks: normalizeWeeksArray(loc.weekNums),
        teacher: typeof loc.teacher === 'string' && loc.teacher.trim() ? loc.teacher.trim() : undefined,
        location: typeof loc.location === 'string' && loc.location.trim() ? loc.location.trim() : undefined,
      });
    }
  }
  return out;
}

/** Converts normalized EduCourseEntry items into ImportDraftItems ready for markDuplicates + merge. */
export function eduCoursesToDrafts(
  courses: EduCourseEntry[],
  periodSlots: PeriodSlot[]
): ImportDraftItem[] {
  return courses.map((c) => {
    const periodRange = { start: c.startPeriod, end: c.endPeriod };
    const resolved = resolvePeriodTime(periodRange, periodSlots);
    return {
      id: makeId('dr'),
      selected: true,
      title: c.name,
      kind: 'daily',
      difficulty: inferDifficulty(c.name, 90),
      stat: inferStat(`${c.name} ${c.location || ''}`),
      startTime: resolved?.startTime,
      endTime: resolved?.endTime,
      location: c.location,
      teacher: c.teacher,
      repeatDays: [c.day],
      activeWeeks: c.weeks && c.weeks.length > 0 ? [...c.weeks].sort((a, b) => a - b) : undefined,
      periodRange,
      tag: '课程',
      isDuplicate: false,
      source: 'edu',
    };
  });
}

/**
 * Validates and sanitizes an optional remote HTTPS adapter manifest JSON.
 * Strictly requires https:// URLs on school entries to stay safe.
 */
export function validateEduManifest(raw: unknown): EduAdapterManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('适配清单格式无效：根节点必须是 JSON 对象');
  }
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'number' && Number.isFinite(obj.version) ? Math.round(obj.version) : 1;

  const schools: EduSchoolPreset[] = [];
  if (Array.isArray(obj.schools)) {
    for (const s of obj.schools) {
      if (!s || typeof s !== 'object') continue;
      const o = s as Record<string, unknown>;
      if (typeof o.id !== 'string' || typeof o.name !== 'string' || typeof o.url !== 'string') continue;
      if (!/^https?:\/\//i.test(o.url.trim())) continue;
      schools.push({
        id: o.id.trim(),
        name: o.name.trim(),
        url: o.url.trim(),
        adapterId: typeof o.adapterId === 'string' && o.adapterId.trim() ? o.adapterId.trim() : 'generic-table',
        desktopMode: Boolean(o.desktopMode),
        note: typeof o.note === 'string' ? o.note.trim() : undefined,
      });
    }
  }

  const adapters: RemoteEduAdapterDef[] = [];
  if (Array.isArray(obj.adapters)) {
    for (const a of obj.adapters) {
      if (!a || typeof a !== 'object') continue;
      const o = a as Record<string, unknown>;
      if (typeof o.id !== 'string' || typeof o.name !== 'string' || typeof o.script !== 'string') continue;
      if (!o.script.trim()) continue;
      adapters.push({
        id: o.id.trim(),
        name: o.name.trim(),
        description: typeof o.description === 'string' ? o.description.trim() : undefined,
        urlPatterns: Array.isArray(o.urlPatterns)
          ? o.urlPatterns.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          : undefined,
        script: o.script,
      });
    }
  }

  return {
    version,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    schools,
    adapters,
  };
}

export async function fetchEduManifestFromHttps(url: string): Promise<EduAdapterManifest> {
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) {
    throw new Error('为了安全，远程适配清单只允许使用 https:// 协议地址');
  }
  const resp = await fetch(trimmed, { method: 'GET', cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`拉取失败：HTTP ${resp.status}`);
  }
  const json = await resp.json();
  return validateEduManifest(json);
}

/**
 * Self-contained JS snippet injected into Android WebView.
 * Scans main document and same-origin iframes/frames, scores candidate <table> elements
 * by weekday headers and content density, and returns the best table HTML as JSON.
 */
export const GENERIC_EDU_EXTRACT_SCRIPT = `(function () {
  try {
    var docs = [document];
    function collectFrames(win, depth) {
      if (depth > 4) return;
      try {
        var frames = win.frames || [];
        for (var i = 0; i < frames.length; i++) {
          try {
            if (frames[i].document) {
              docs.push(frames[i].document);
              collectFrames(frames[i], depth + 1);
            }
          } catch (crossErr) {}
        }
      } catch (err) {}
    }
    collectFrames(window, 0);

    var dayRe = /(?:星期|周|礼拜)[一二三四五六日天]|\\b(?:mon|tue|wed|thu|fri|sat|sun)\\b/i;
    var bestHtml = '';
    var bestScore = -1;
    var bestUrl = location.href;

    for (var d = 0; d < docs.length; d++) {
      var tables = docs[d].querySelectorAll('table');
      for (var t = 0; t < tables.length; t++) {
        var tbl = tables[t];
        var rows = tbl.rows || [];
        if (rows.length < 2) continue;
        var dayHits = 0;
        var limit = Math.min(rows.length, 4);
        for (var r = 0; r < limit; r++) {
          var rowText = (rows[r].innerText || rows[r].textContent || '').trim();
          var m = rowText.match(/(?:星期|周|礼拜)[一二三四五六日天]/g);
          if (m && m.length > dayHits) dayHits = m.length;
        }
        if (dayHits < 3) {
          var hdrText = (tbl.innerText || '').slice(0, 600);
          if (!dayRe.test(hdrText)) continue;
        }
        var textLen = Math.min((tbl.innerText || '').trim().length, 8000);
        var score = dayHits * 1000 + rows.length * 40 + textLen;
        if (dayHits >= 3 && score > bestScore) {
          bestScore = score;
          bestHtml = tbl.outerHTML;
          try {
            bestUrl = docs[d].location ? docs[d].location.href : location.href;
          } catch (uErr) {}
        }
      }
    }

    if (!bestHtml) {
      return JSON.stringify({
        ok: false,
        adapterId: 'generic-table',
        url: location.href,
        error: '未在当前页面（含同源 iframe）中找到包含星期表头的课表表格，请确认已切换到个人课表完整视图。'
      });
    }

    return JSON.stringify({
      ok: true,
      adapterId: 'generic-table',
      url: bestUrl,
      frameCount: docs.length,
      html: bestHtml
    });
  } catch (e) {
    return JSON.stringify({
      ok: false,
      adapterId: 'generic-table',
      url: location.href,
      error: e && e.message ? String(e.message) : String(e)
    });
  }
})();`;
