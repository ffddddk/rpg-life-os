import {
  cleanLocationLine,
  cleanTeacherNames,
  extractInlineLocation,
  extractInlineTeacher,
  isBareTeacherNameLine,
  isLocationLine,
  isTeacherLine,
  parseWeekRanges,
  resolvePeriodTime,
} from './academic';
import { inferDifficulty, inferStat } from './importer';
import { makeId } from './quests';
import type { ImportDraftItem, PeriodSlot } from './types';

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

const EXPLICIT_WEEK_RE = /第?[\d,\s\-–—－～~至到lI|Oo]{1,24}[(（]?\s*(?:单|双)?\s*(?:周|用|同)\s*[)）]?/;
const DASH_LINE_RE = /^[\s\-—–－_=~·.•·*]{4,}$/;

interface Span {
  start: number;
  end: number;
}

export interface DetectedGrid {
  colSpans: Span[];
  rowSpans: Span[];
}

function clusterIndices(indices: number[], maxGap = 3): number[] {
  if (indices.length === 0) return [];
  const centers: number[] = [];
  let start = indices[0];
  let prev = indices[0];
  for (let i = 1; i < indices.length; i += 1) {
    const cur = indices[i];
    if (cur - prev <= maxGap) {
      prev = cur;
    } else {
      centers.push(Math.round((start + prev) / 2));
      start = cur;
      prev = cur;
    }
  }
  centers.push(Math.round((start + prev) / 2));
  return centers;
}

function regionHasInk(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  threshold = 215,
  minDarkPixels = 16
): boolean {
  const sx = Math.max(0, x0);
  const sy = Math.max(0, y0);
  const ex = Math.min(w, x1);
  const ey = Math.min(h, y1);
  let dark = 0;
  for (let y = sy; y < ey; y += 1) {
    const rowOff = y * w;
    for (let x = sx; x < ex; x += 1) {
      if (gray[rowOff + x] < threshold) {
        dark += 1;
        if (dark >= minDarkPixels) return true;
      }
    }
  }
  return false;
}

function buildSpans(lines: number[], minSize: number): Span[] {
  const spans: Span[] = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const s = lines[i];
    const e = lines[i + 1];
    if (e - s >= minSize) spans.push({ start: s, end: e });
  }
  return spans;
}

/**
 * Detects table horizontal and vertical border lines on a grayscale buffer.
 * Works even for faint 1px university timetable borders (e.g. #dce2ee / #e6e6e6).
 */
export function detectTableGridFromGray(
  gray: Uint8ClampedArray,
  w: number,
  h: number
): DetectedGrid | null {
  if (w < 240 || h < 180) return null;

  const borderThreshold = 242;
  const minCoverage = 0.58;

  const hCandidates: number[] = [];
  for (let y = 0; y < h; y += 1) {
    const rowOff = y * w;
    let nonWhite = 0;
    for (let x = 0; x < w; x += 1) {
      if (gray[rowOff + x] < borderThreshold) nonWhite += 1;
    }
    if (nonWhite / w >= minCoverage) hCandidates.push(y);
  }

  const vCandidates: number[] = [];
  for (let x = 0; x < w; x += 1) {
    let nonWhite = 0;
    for (let y = 0; y < h; y += 1) {
      if (gray[y * w + x] < borderThreshold) nonWhite += 1;
    }
    if (nonWhite / h >= minCoverage) vCandidates.push(x);
  }

  let yLines = clusterIndices(hCandidates, 3);
  let xLines = clusterIndices(vCandidates, 3);

  // Infer missing outer top/bottom/left/right edges when screenshots clip table borders
  if (yLines.length >= 2) {
    const first = yLines[0];
    if (first >= 16 && first <= 140 && regionHasInk(gray, w, h, 40, 2, w - 40, first - 2, 200, 30)) {
      yLines = [0, ...yLines];
    }
    const last = yLines[yLines.length - 1];
    if (h - 1 - last >= 24 && h - 1 - last <= 220 && regionHasInk(gray, w, h, 40, last + 2, w - 40, h - 2, 200, 24)) {
      yLines = [...yLines, h - 1];
    }
  }

  if (xLines.length >= 2) {
    const first = xLines[0];
    if (first >= 36 && first <= 180 && regionHasInk(gray, w, h, 2, 20, first - 2, h - 20, 200, 24)) {
      xLines = [0, ...xLines];
    }
    const last = xLines[xLines.length - 1];
    if (w - 1 - last >= 48 && w - 1 - last <= 320 && regionHasInk(gray, w, h, last + 2, 20, w - 2, h - 20, 200, 24)) {
      xLines = [...xLines, w - 1];
    }
  }

  const colSpans = buildSpans(xLines, 32);
  const rowSpans = buildSpans(yLines, 16);

  // Valid timetable grid: at least (period label col + 3 weekday cols) and (header + 2 rows)
  if (colSpans.length < 4 || colSpans.length > 12) return null;
  if (rowSpans.length < 3 || rowSpans.length > 20) return null;

  return { colSpans, rowSpans };
}

/** Checks if a cropped cell (with border inset) actually contains visible ink */
export function cellHasContent(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  const pad = 4;
  const sx = Math.max(0, x0 + pad);
  const sy = Math.max(0, y0 + pad);
  const ex = Math.min(w, x1 - pad);
  const ey = Math.min(h, y1 - pad);
  const area = (ex - sx) * (ey - sy);
  if (area <= 0) return false;
  let dark = 0;
  for (let y = sy; y < ey; y += 1) {
    const off = y * w;
    for (let x = sx; x < ex; x += 1) {
      if (gray[off + x] < 205) dark += 1;
    }
  }
  return dark >= 18 && dark / area >= 0.0015;
}

/**
 * Splits a timetable cell vertically whenever a thin horizontal dashed separator
 * (like `-----------------------`) separates multiple courses in the same cell.
 */
export function splitCellByDashedDividers(
  gray: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Span[] {
  const pad = 4;
  const sx = x0 + pad;
  const ex = x1 - pad;
  const sy = y0 + pad;
  const ey = y1 - pad;
  const innerW = ex - sx;
  const innerH = ey - sy;
  if (innerW <= 12 || innerH <= 24) return [{ start: y0, end: y1 }];

  const darkPerRow = new Int32Array(innerH);
  const spanPerRow = new Int32Array(innerH);
  const segPerRow = new Int32Array(innerH);
  for (let ry = 0; ry < innerH; ry += 1) {
    const off = (sy + ry) * w;
    let cnt = 0;
    let minX = -1;
    let maxX = -1;
    let segs = 0;
    let inRun = false;
    for (let x = sx; x < ex; x += 1) {
      // Use 222 threshold so anti-aliased thin 1px dashed lines remain detectable after scaling
      if (gray[off + x] < 222) {
        cnt += 1;
        if (minX === -1) minX = x;
        maxX = x;
        if (!inRun) {
          segs += 1;
          inRun = true;
        }
      } else {
        inRun = false;
      }
    }
    darkPerRow[ry] = cnt;
    spanPerRow[ry] = minX >= 0 ? maxX - minX + 1 : 0;
    segPerRow[ry] = segs;
  }

  // Find thin horizontal bands with concentrated dashes & whitespace above and below
  // (Wide columns like multi-teacher cells have shorter centered dashes relative to innerW,
  // so check either >= 25% dark coverage, OR >= 5 horizontal dash segments spanning >= 22% width,
  // OR >= 40px dark pixels spanning >= 24% width with thin height <= 7px.)
  const dividerCenters: number[] = [];
  let ry = 0;
  while (ry < innerH) {
    const isDashRow =
      darkPerRow[ry] / innerW >= 0.25 ||
      (segPerRow[ry] >= 4 && spanPerRow[ry] >= Math.max(30, innerW * 0.22)) ||
      (darkPerRow[ry] >= 30 && spanPerRow[ry] >= innerW * 0.24);
    if (isDashRow) {
      const bandStart = ry;
      while (ry < innerH && darkPerRow[ry] > 4) ry += 1;
      const bandEnd = ry - 1;
      const bandHeight = bandEnd - bandStart + 1;

      if (bandHeight <= 6) {
        // Check whitespace gap above and below (at least 4 quiet rows with very little ink)
        let quietAbove = true;
        for (let k = 1; k <= 4; k += 1) {
          if (bandStart - k >= 0 && darkPerRow[bandStart - k] > 4) {
            quietAbove = false;
            break;
          }
        }
        let quietBelow = true;
        for (let k = 1; k <= 4; k += 1) {
          if (bandEnd + k < innerH && darkPerRow[bandEnd + k] > 4) {
            quietBelow = false;
            break;
          }
        }
        if (quietAbove && quietBelow && bandStart > 10 && innerH - bandEnd > 10) {
          dividerCenters.push(sy + Math.round((bandStart + bandEnd) / 2));
        }
      }
    } else {
      ry += 1;
    }
  }

  if (dividerCenters.length === 0) return [{ start: y0, end: y1 }];

  const parts: Span[] = [];
  let curStart = y0;
  for (const cut of dividerCenters) {
    if (cut - 2 - curStart >= 18) parts.push({ start: curStart, end: cut - 2 });
    curStart = cut + 2;
  }
  if (y1 - curStart >= 18) parts.push({ start: curStart, end: y1 });

  return parts.length > 0 ? parts : [{ start: y0, end: y1 }];
}

/** Parses a header cell like "星期日", "星期一", "周一" -> 0..6 */
export function parseWeekdayHeader(text: string): number | null {
  const cleaned = text.replace(/\s+/g, '');
  const m = cleaned.match(/(?:星期|周|礼拜)([日天一二三四五六])/);
  if (m && ZH_DAY_MAP[m[1]] !== undefined) return ZH_DAY_MAP[m[1]];
  if (/^[日天一二三四五六]$/.test(cleaned)) return ZH_DAY_MAP[cleaned];
  if (/星.{0,2}[日天]/.test(cleaned)) return 0;
  return null;
}

/** Fills in any OCR-missed weekday headers by checking Sunday-first vs Monday-first sequence */
export function inferWeekdayColumns(rawHeaders: Array<number | null>): number[] {
  const n = rawHeaders.length;
  const sunFirst = Array.from({ length: n }, (_, i) => i % 7);
  const monFirst = Array.from({ length: n }, (_, i) => (i + 1) % 7);

  let sunScore = 0;
  let monScore = 0;
  for (let i = 0; i < n; i += 1) {
    if (rawHeaders[i] === sunFirst[i]) sunScore += 1;
    if (rawHeaders[i] === monFirst[i]) monScore += 1;
  }

  const bestSeq = sunScore >= monScore ? sunFirst : monFirst;
  return rawHeaders.map((val, i) => (val !== null ? val : bestSeq[i]));
}

/** Parses left column period labels like "1 - 2", "3-4", "11 - 12" */
export function parsePeriodLabel(text: string, rowIndex: number): { start: number; end: number } {
  const normalized = text
    .replace(/[lI|]/g, '1')
    .replace(/[Oo]/g, '0')
    .replace(/[－–—～~]/g, '-')
    .replace(/\s+/g, '');
  const m = normalized.match(/(\d{1,2})-(\d{1,2})/);
  if (m) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (start >= 1 && end >= start && end <= 16) {
      return { start, end };
    }
  }
  const single = normalized.match(/(\d{1,2})/);
  if (single) {
    const p = Number(single[1]);
    if (p >= 1 && p <= 16) return { start: p, end: p };
  }
  // Safe sequential fallback: row 0 -> 1-2, row 1 -> 3-4, ...
  const s = rowIndex * 2 + 1;
  return { start: s, end: s + 1 };
}

/** Backup text splitter if a dashed divider survived inside OCR output, or when Tesseract dropped dashes between 2+ courses. */
export function splitBlockTextByDashes(text: string): string[] {
  const lines = text.replace(/\r/g, '').split('\n');
  const dashChunks: string[][] = [];
  let buf: string[] = [];
  for (const line of lines) {
    if (DASH_LINE_RE.test(line.trim())) {
      if (buf.length > 0) {
        dashChunks.push(buf);
        buf = [];
      }
    } else if (line.trim()) {
      buf.push(line.trim());
    }
  }
  if (buf.length > 0) dashChunks.push(buf);

  // Further split any chunk that contains 2+ explicit week lines (handles cases where OCR drops thin dashed dividers)
  const finalBlocks: string[] = [];
  for (const chunk of dashChunks) {
    const weekIndices: number[] = [];
    for (let i = 0; i < chunk.length; i += 1) {
      const compact = chunk[i].replace(/\s+/g, '');
      if (EXPLICIT_WEEK_RE.test(compact) && parseWeekRanges(compact)) {
        weekIndices.push(i);
      }
    }
    if (weekIndices.length <= 1) {
      finalBlocks.push(chunk.join('\n'));
      continue;
    }

    let start = 0;
    for (let k = 0; k < weekIndices.length - 1; k += 1) {
      const wCur = weekIndices[k];
      const wNext = weekIndices[k + 1];
      // Trailing metadata immediately after wCur (e.g. "B座517", optional post-week teacher) belongs to current course
      let splitAt = wCur + 1;
      while (splitAt < wNext) {
        const candidate = chunk[splitAt];
        if (isLocationLine(candidate)) {
          splitAt += 1;
          continue;
        }
        // Only absorb a teacher line after wCur if current course had no teacher before wCur AND there is still a title before wNext
        const hadTeacherBefore = chunk.slice(start, wCur).some((l) => isTeacherLine(l));
        if (!hadTeacherBefore && isTeacherLine(candidate) && splitAt + 1 < wNext) {
          splitAt += 1;
          continue;
        }
        break;
      }
      if (splitAt > start) {
        finalBlocks.push(chunk.slice(start, splitAt).join('\n'));
        start = splitAt;
      }
    }
    if (start < chunk.length) {
      finalBlocks.push(chunk.slice(start).join('\n'));
    }
  }

  return finalBlocks;
}

/** Removes OCR-inserted spaces strictly between CJK characters while keeping English/numbers spaced properly */
function cleanCjkSpaces(text: string): string {
  return text
    .replace(/([\u4e00-\u9fff《》【】（）()])\s+([\u4e00-\u9fff《》【】（）()])/g, '$1$2')
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanLocationText(raw: string): string {
  return cleanLocationLine(raw);
}

/**
 * Parses a single course cell block (3-4 lines typical of university timetables):
 *   复变函数与积分变换
 *   贺福利[副教授]
 *   3-12(周)
 *   C座311
 * When `weekday` or `periodRange` is omitted (e.g. cropped single-cell screenshot),
 * still extracts title, teacher, activeWeeks, and location cleanly.
 */
export function parseCourseCellBlock(
  rawBlockText: string,
  weekday: number | undefined,
  periodRange: { start: number; end: number } | undefined,
  periodSlots: PeriodSlot[]
): ImportDraftItem | null {
  const lines = rawBlockText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !DASH_LINE_RE.test(l));

  if (lines.length === 0) return null;

  let weekLineIdx = -1;
  let activeWeeks: number[] | undefined;
  const teacherLineIndices = new Set<number>();
  const teacherParts: string[] = [];
  const locationLineIndices = new Set<number>();
  const locationParts: string[] = [];

  // 1. Identify explicit week line (most reliable anchor)
  for (let i = 0; i < lines.length; i += 1) {
    const compact = lines[i].replace(/\s+/g, '');
    if (EXPLICIT_WEEK_RE.test(compact)) {
      const parsed = parseWeekRanges(compact);
      if (parsed && parsed.length > 0) {
        weekLineIdx = i;
        activeWeeks = parsed;
        break;
      }
    }
  }

  // 2. Identify ALL teacher lines (handles multi-line wrapped teacher lists & OCR title typos)
  for (let i = 0; i < lines.length; i += 1) {
    if (i === weekLineIdx) continue;
    if (isTeacherLine(lines[i])) {
      teacherLineIndices.add(i);
      const cleaned = cleanTeacherNames(lines[i]);
      if (cleaned) teacherParts.push(cleaned);
    }
  }

  // 3. Identify ALL location lines (handles campus prefixes, OCR typos, wrapped/duplicate rooms)
  for (let i = 0; i < lines.length; i += 1) {
    if (i === weekLineIdx || teacherLineIndices.has(i)) continue;
    if (isLocationLine(lines[i])) {
      locationLineIndices.add(i);
      const cleaned = cleanLocationText(lines[i]);
      if (cleaned) locationParts.push(cleaned);
    }
  }
  if (locationParts.length === 0 && weekLineIdx >= 0 && weekLineIdx + 1 < lines.length) {
    const nextIdx = weekLineIdx + 1;
    if (!teacherLineIndices.has(nextIdx) && lines[nextIdx].length <= 18 && /\d|座|楼|室|馆|场|房|厅/.test(lines[nextIdx])) {
      locationLineIndices.add(nextIdx);
      const cleaned = cleanLocationText(lines[nextIdx]);
      if (cleaned) locationParts.push(cleaned);
    }
  }

  // 4. Title = remaining lines (usually before teacher/week line)
  const titleLines: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (i === weekLineIdx || teacherLineIndices.has(i) || locationLineIndices.has(i)) continue;

    let candidateLine = lines[i];

    // Split inline teacher merged onto the same line as the course title
    const inlineTeacher = extractInlineTeacher(candidateLine);
    if (inlineTeacher.teacher) {
      teacherLineIndices.add(i);
      teacherParts.push(inlineTeacher.teacher);
      candidateLine = inlineTeacher.rest;
      if (candidateLine.length < 2 || isTeacherLine(candidateLine)) continue;
    }

    // Split inline location merged onto the same line as the course title
    const inlineLoc = extractInlineLocation(candidateLine);
    if (inlineLoc.location) {
      locationLineIndices.add(i);
      locationParts.push(inlineLoc.location);
      candidateLine = inlineLoc.rest;
      if (candidateLine.length < 2 || isLocationLine(candidateLine)) continue;
    }

    // Handle unlabeled bare Chinese teacher names (e.g. "贺福利") between title and week line,
    // or continuation line right after an already-detected teacher line ending with a comma
    const prevWasTeacher = teacherLineIndices.has(i - 1);
    const prevEndedWithComma = i > 0 && /[,，、]\s*$/.test(lines[i - 1]);
    if (titleLines.length > 0 && prevWasTeacher && (prevEndedWithComma || isBareTeacherNameLine(candidateLine))) {
      teacherLineIndices.add(i);
      const cleaned = cleanTeacherNames(candidateLine);
      if (cleaned) teacherParts.push(cleaned);
      continue;
    }
    if (weekLineIdx >= 0 && i === weekLineIdx - 1 && titleLines.length > 0 && candidateLine.length <= 24) {
      if (isBareTeacherNameLine(candidateLine)) {
        teacherLineIndices.add(i);
        const cleaned = cleanTeacherNames(candidateLine);
        if (cleaned) teacherParts.push(cleaned);
        continue;
      }
    }
    titleLines.push(candidateLine);
  }

  const title = cleanCjkSpaces(titleLines.join(' '));
  // Never emit a teacher-only or location-only block as a course
  if (title.length < 2 || isTeacherLine(title) || isLocationLine(title)) return null;

  const teacher = [...new Set(teacherParts.flatMap((p) => p.split(',').filter(Boolean)))].join(',') || undefined;
  const location = [...new Set(locationParts.filter(Boolean))].join(',') || undefined;
  const resolvedTime = periodRange ? resolvePeriodTime(periodRange, periodSlots) : null;

  return {
    id: makeId('dr'),
    selected: true,
    title,
    kind: 'daily',
    difficulty: inferDifficulty(title, 90),
    stat: inferStat(title),
    startTime: resolvedTime?.startTime,
    endTime: resolvedTime?.endTime,
    location,
    repeatDays: weekday !== undefined ? [weekday] : undefined,
    activeWeeks,
    teacher,
    periodRange: periodRange ? { start: periodRange.start, end: periodRange.end } : undefined,
    tag: '课程',
    isDuplicate: false,
    conflictAction: 'add',
    source: 'ocr',
  };
}

/**
 * Parses multi-line university course card text (e.g. from a cropped single-cell screenshot
 * or pasted cell text containing dashed dividers / week lines) into structured drafts.
 */
export function parseMultiCourseCardText(
  rawText: string,
  periodSlots: PeriodSlot[]
): ImportDraftItem[] {
  const blocks = splitBlockTextByDashes(rawText);
  const drafts: ImportDraftItem[] = [];
  for (const block of blocks) {
    const draft = parseCourseCellBlock(block, undefined, undefined, periodSlots);
    if (draft) drafts.push(draft);
  }
  return drafts;
}

/** Extracts grayscale values from an HTMLCanvasElement */
function canvasToGray(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(0);
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return gray;
}

/** Crops a sub-region, removes border noise, pads cleanly, and upscales 2x for crisp Tesseract OCR */
function cropRegionToDataUrl(
  srcCanvas: HTMLCanvasElement,
  gray: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  padTrim = 4,
  scaleFactor = 2
): string {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sx = Math.max(0, x0 + padTrim);
  const sy = Math.max(0, y0 + padTrim);
  const ex = Math.min(w, x1 - padTrim);
  const ey = Math.min(h, y1 - padTrim);

  // Tightly crop around ink to speed up OCR and avoid stray edge pixels
  let minX = ex;
  let maxX = sx;
  let minY = ey;
  let maxY = sy;
  for (let y = sy; y < ey; y += 1) {
    const off = y * w;
    for (let x = sx; x < ex; x += 1) {
      if (gray[off + x] < 215) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (minX > maxX || minY > maxY) {
    minX = sx;
    maxX = Math.max(sx + 1, ex - 1);
    minY = sy;
    maxY = Math.max(sy + 1, ey - 1);
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);
  const margin = 12;
  const effScale = cropH < 32 ? Math.max(scaleFactor, 2.5) : scaleFactor;

  const outW = Math.round((cropW + margin * 2) * effScale);
  const outH = Math.round((cropH + margin * 2) * effScale);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return srcCanvas.toDataURL('image/png');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    srcCanvas,
    minX,
    minY,
    cropW,
    cropH,
    margin * effScale,
    margin * effScale,
    cropW * effScale,
    cropH * effScale
  );

  // Clean mild grayscale + contrast boost for crisp black text on pure white
  const imgData = ctx.getImageData(0, 0, outW, outH);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, g > 225 ? 255 : (g - 132) * 1.45 + 132));
    d[i] = d[i + 1] = d[i + 2] = boosted;
  }
  ctx.putImageData(imgData, 0, 0);
  return out.toDataURL('image/png');
}

export interface GridOcrResult {
  isGrid: boolean;
  drafts: ImportDraftItem[];
  rawText: string;
  stats: {
    rows: number;
    cols: number;
    cellsRead: number;
  };
}

/**
 * Recognizes a structured university timetable screenshot by detecting grid lines,
 * reading header weekdays & period labels, splitting multi-course cells on dashed
 * dividers, and running a single reusable Tesseract worker on non-empty blocks only.
 */
export async function recognizeTimetableGridFromCanvas(
  srcCanvas: HTMLCanvasElement,
  periodSlots: PeriodSlot[],
  onProgress?: (status: string, progress: number) => void
): Promise<GridOcrResult> {
  const gray = canvasToGray(srcCanvas);
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const grid = detectTableGridFromGray(gray, w, h);

  if (!grid) {
    return {
      isGrid: false,
      drafts: [],
      rawText: '',
      stats: { rows: 0, cols: 0, cellsRead: 0 },
    };
  }

  const { colSpans, rowSpans } = grid;
  const headerRow = rowSpans[0];
  const periodCol = colSpans[0];
  const dayCols = colSpans.slice(1);
  const dataRows = rowSpans.slice(1);

  // Pre-collect non-empty course blocks before spinning up OCR worker
  interface Job {
    rowIdx: number;
    colIdx: number;
    subIdx: number;
    spanY: Span;
    spanX: Span;
  }
  const jobs: Job[] = [];
  for (let r = 0; r < dataRows.length; r += 1) {
    const rSpan = dataRows[r];
    for (let c = 0; c < dayCols.length; c += 1) {
      const cSpan = dayCols[c];
      if (!cellHasContent(gray, w, h, cSpan.start, rSpan.start, cSpan.end, rSpan.end)) continue;
      const subSpans = splitCellByDashedDividers(gray, w, cSpan.start, rSpan.start, cSpan.end, rSpan.end);
      subSpans.forEach((sub, subIdx) => {
        if (cellHasContent(gray, w, h, cSpan.start, sub.start, cSpan.end, sub.end)) {
          jobs.push({ rowIdx: r, colIdx: c, subIdx, spanY: sub, spanX: cSpan });
        }
      });
    }
  }

  if (jobs.length === 0) {
    return {
      isGrid: false,
      drafts: [],
      rawText: '',
      stats: { rows: dataRows.length, cols: dayCols.length, cellsRead: 0 },
    };
  }

  onProgress?.(`检测到 ${dataRows.length}×${dayCols.length} 课表网格，正在加载 OCR 引擎...`, 10);

  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('chi_sim+eng');

  try {
    const totalSteps = dayCols.length + dataRows.length + jobs.length;
    let doneSteps = 0;
    const tick = (label: string) => {
      doneSteps += 1;
      onProgress?.(label, Math.min(98, Math.round(12 + (doneSteps / Math.max(totalSteps, 1)) * 86)));
    };

    // 1. Read weekday column headers
    const rawHeaders: Array<number | null> = [];
    for (let c = 0; c < dayCols.length; c += 1) {
      const cSpan = dayCols[c];
      const url = cropRegionToDataUrl(srcCanvas, gray, cSpan.start, headerRow.start, cSpan.end, headerRow.end, 2, 2.5);
      const res = await worker.recognize(url);
      rawHeaders.push(parseWeekdayHeader(res.data.text || ''));
      tick('正在识别星期表头...');
    }
    const weekdays = inferWeekdayColumns(rawHeaders);

    // 2. Read period labels on left column
    const periodRanges: Array<{ start: number; end: number }> = [];
    for (let r = 0; r < dataRows.length; r += 1) {
      const rSpan = dataRows[r];
      const url = cropRegionToDataUrl(srcCanvas, gray, periodCol.start, rSpan.start, periodCol.end, rSpan.end, 2, 2.5);
      const res = await worker.recognize(url);
      periodRanges.push(parsePeriodLabel(res.data.text || '', r));
      tick('正在识别节次栏...');
    }

    // 3. Read each non-empty course block
    const drafts: ImportDraftItem[] = [];
    const rawLines: string[] = [];
    const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    for (const job of jobs) {
      const url = cropRegionToDataUrl(
        srcCanvas,
        gray,
        job.spanX.start,
        job.spanY.start,
        job.spanX.end,
        job.spanY.end,
        3,
        2
      );
      const res = await worker.recognize(url);
      const blockText = (res.data.text || '').trim();
      tick(`正在识别课程 (${job.colIdx + 1}/${dayCols.length})...`);
      if (!blockText) continue;

      const wd = weekdays[job.colIdx];
      const pr = periodRanges[job.rowIdx];
      const subBlocks = splitBlockTextByDashes(blockText);
      for (const sb of subBlocks) {
        const draft = parseCourseCellBlock(sb, wd, pr, periodSlots);
        if (draft) {
          drafts.push(draft);
          rawLines.push(
            `${weekdayNames[wd]} ${draft.startTime ? `${draft.startTime}-${draft.endTime || ''}` : `${pr.start}-${pr.end}节`} ${draft.title}${draft.location ? ` @${draft.location}` : ''}`
          );
        }
      }
    }

    return {
      isGrid: drafts.length > 0,
      drafts,
      rawText: rawLines.join('\n'),
      stats: {
        rows: dataRows.length,
        cols: dayCols.length,
        cellsRead: jobs.length,
      },
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

/**
 * Fallback OCR for cropped single-cell / partial timetable screenshots (no full table border grid).
 * Detects horizontal dashed dividers inside the cropped cell, upscales each course block cleanly,
 * runs Tesseract with a single reused worker, and parses structured course cards (title, teacher,
 * activeWeeks, location). Returns empty drafts if the image does not contain structured course cards.
 */
export async function recognizeSingleCellCourseCardsFromCanvas(
  srcCanvas: HTMLCanvasElement,
  periodSlots: PeriodSlot[],
  onProgress?: (status: string, progress: number) => void
): Promise<{ drafts: ImportDraftItem[]; rawText: string }> {
  const gray = canvasToGray(srcCanvas);
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const subSpans = splitCellByDashedDividers(gray, w, 0, 0, w, h).filter((sp) =>
    cellHasContent(gray, w, h, 0, sp.start, w, sp.end)
  );
  const spans = subSpans.length > 0 ? subSpans : [{ start: 0, end: h }];

  onProgress?.(
    spans.length > 1 ? `检测到 ${spans.length} 段课程卡片，正在加载 OCR 引擎...` : '正在加载中英文字库...',
    18
  );

  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('chi_sim+eng');

  try {
    const rawBlocks: string[] = [];
    const drafts: ImportDraftItem[] = [];

    for (let i = 0; i < spans.length; i += 1) {
      const sp = spans[i];
      const scale = w < 600 ? 2.5 : 2;
      const url = cropRegionToDataUrl(srcCanvas, gray, 0, sp.start, w, sp.end, 2, scale);
      onProgress?.(
        `正在识别第 ${i + 1}/${spans.length} 段课程...`,
        Math.min(95, Math.round(25 + ((i + 1) / spans.length) * 70))
      );
      const res = await worker.recognize(url);
      const text = (res.data.text || '').trim();
      if (!text) continue;
      rawBlocks.push(text);

      // Parse as structured course card only when it carries timetable cues (week line, teacher, or location)
      const subBlocks = splitBlockTextByDashes(text);
      for (const sb of subBlocks) {
        const lines = sb.split('\n').map((l) => l.trim()).filter(Boolean);
        const hasCardCue = lines.some(
          (l) =>
            (EXPLICIT_WEEK_RE.test(l.replace(/\s+/g, '')) && Boolean(parseWeekRanges(l))) ||
            isTeacherLine(l) ||
            isLocationLine(l)
        );
        if (hasCardCue) {
          const parsed = parseCourseCellBlock(sb, undefined, undefined, periodSlots);
          if (parsed) drafts.push(parsed);
        }
      }
    }

    return {
      drafts,
      rawText: rawBlocks.join('\n---------------------\n'),
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}
