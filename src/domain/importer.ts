import { addDays, pad2, toLocalDateKey } from './dates';
import { makeId } from './quests';
import type { Difficulty, ImportDraftItem, Quest, StatKey } from './types';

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

const ICS_DAY_MAP: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

export function inferStat(text: string): StatKey {
  const lower = text.toLowerCase();
  if (/跑|健身|力量|泳|球|运动|操|瑜伽|体测|拉伸|俯卧撑|run|gym|sport/.test(lower)) return 'STR';
  if (/实验|设计|画|写作|论文|剪辑|项目|代码|编程|开发|创作|code|design|lab/.test(lower)) return 'CRT';
  if (/开会|汇报|答辩|聚餐|面试|社交|联系|沟通|英语口语|展示|talk|meet/.test(lower)) return 'CHR';
  if (/番茄|专注|冥想|复盘|深度|自习|focus/.test(lower)) return 'FOC';
  if (/早起|早睡|喝水|整理|断舍离|打卡|记账|作息|sleep|clean/.test(lower)) return 'DIS';
  return 'INT';
}

export function inferDifficulty(text: string, hasDurationMin = 0): Difficulty {
  const explicit = text.match(/(?:^|\s)([SABCD])\s*$/i);
  if (explicit) return explicit[1].toUpperCase() as Difficulty;
  if (/答辩|考试|期末|大作业|论文|答辩|项目上线/.test(text)) return 'S';
  if (/报告|实验|复习|模拟卷|演讲|比赛/.test(text)) return 'A';
  if (/课程|课|作业|习题|跑步|健身|阅读/.test(text) || hasDurationMin >= 60) return 'B';
  if (/喝水|早起|打卡|签到|背单词/.test(text)) return 'D';
  return 'C';
}

function normalizeTitle(t: string): string {
  return t.replace(/\s+/g, '').toLowerCase();
}

export function markDuplicates(drafts: ImportDraftItem[], existing: Quest[]): ImportDraftItem[] {
  const existingKeys = new Set(
    existing.map((q) => `${normalizeTitle(q.title)}|${q.startTime || ''}|${(q.repeatDays || []).join(',')}`)
  );
  return drafts.map((d) => {
    const k = `${normalizeTitle(d.title)}|${d.startTime || ''}|${(d.repeatDays || []).join(',')}`;
    const isDuplicate = existingKeys.has(k);
    return { ...d, isDuplicate, selected: isDuplicate ? false : d.selected };
  });
}

function parseTimeRange(line: string): { startTime?: string; endTime?: string; rest: string } {
  const rangeMatch = line.match(/(\d{1,2})[:：](\d{2})\s*[-~～至到]\s*(\d{1,2})[:：](\d{2})/);
  if (rangeMatch) {
    const startTime = `${pad2(Number(rangeMatch[1]))}:${rangeMatch[2]}`;
    const endTime = `${pad2(Number(rangeMatch[3]))}:${rangeMatch[4]}`;
    return { startTime, endTime, rest: line.replace(rangeMatch[0], ' ') };
  }
  const singleMatch = line.match(/(\d{1,2})[:：](\d{2})/);
  if (singleMatch) {
    const h = Number(singleMatch[1]);
    if (h >= 0 && h <= 23) {
      const startTime = `${pad2(h)}:${singleMatch[2]}`;
      return { startTime, endTime: undefined, rest: line.replace(singleMatch[0], ' ') };
    }
  }
  return { rest: line };
}

/** Smart free-text & OCR line parser */
export function parseFreeTextToDrafts(
  rawText: string,
  todayKey = toLocalDateKey(),
  source: 'text' | 'ocr' = 'text'
): ImportDraftItem[] {
  const lines = rawText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/^[\s\-*•·\d.、()（）]+/, '').trim())
    .filter((l) => l.length >= 2 && l.length <= 120);

  const drafts: ImportDraftItem[] = [];

  for (const rawLine of lines) {
    // Skip pure header lines commonly found in course schedule screenshots
    if (/^(星期[一二三四五六日天]\s*){3,}$/.test(rawLine)) continue;
    if (/^(节次|时间|周[一二三四五六日天]|上午|下午|晚上|课表|课程表)$/.test(rawLine)) continue;

    let working = rawLine;

    // 1. Extract weekday(s)
    const repeatDays: number[] = [];
    const dayMatches = working.match(/(?:星期|周|礼拜)([一二三四五六日天])/g);
    if (dayMatches) {
      for (const dm of dayMatches) {
        const ch = dm[dm.length - 1];
        const wd = ZH_DAY_MAP[ch];
        if (wd !== undefined && !repeatDays.includes(wd)) repeatDays.push(wd);
      }
      working = working.replace(/(?:星期|周|礼拜)[一二三四五六日天]/g, ' ');
    }

    // 2. Relative due date
    let dueDate: string | undefined;
    if (/今天|今日/.test(working)) {
      dueDate = todayKey;
      working = working.replace(/今天|今日/g, ' ');
    } else if (/明天|明日/.test(working)) {
      dueDate = addDays(todayKey, 1);
      working = working.replace(/明天|明日/g, ' ');
    } else if (/后天/.test(working)) {
      dueDate = addDays(todayKey, 2);
      working = working.replace(/后天/g, ' ');
    } else {
      const dm = working.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
      if (dm) {
        dueDate = `${dm[1]}-${pad2(Number(dm[2]))}-${pad2(Number(dm[3]))}`;
        working = working.replace(dm[0], ' ');
      }
    }

    // 3. Time range
    const timeRes = parseTimeRange(working);
    working = timeRes.rest;

    // 4. Location (@room or 教三201 / A302 / 综合楼...)
    let location: string | undefined;
    const atLoc = working.match(/@([^\s,;，；]+)/);
    if (atLoc) {
      location = atLoc[1];
      working = working.replace(atLoc[0], ' ');
    } else {
      const roomMatch = working.match(/([A-Za-z]\d{3,4}|[一二三四五六七八九十\d]+教[A-Za-z]?\d{2,4}|(?:教学楼|实验楼|综合楼|逸夫楼)[^\s,;，；]{1,8})/);
      if (roomMatch) {
        location = roomMatch[1];
        working = working.replace(roomMatch[0], ' ');
      }
    }

    // 5. Tag (#tag)
    let tag: string | undefined;
    const tagMatch = working.match(/#([^\s#]+)/);
    if (tagMatch) {
      tag = tagMatch[1];
      working = working.replace(tagMatch[0], ' ');
    } else if (repeatDays.length > 0 && timeRes.startTime) {
      tag = '课程';
    }

    // 6. Explicit trailing difficulty
    const diffMatch = working.match(/\s+([SABCD])$/i);
    const difficulty = diffMatch ? (diffMatch[1].toUpperCase() as Difficulty) : inferDifficulty(rawLine);
    if (diffMatch) {
      working = working.slice(0, -diffMatch[0].length);
    }

    const title = working
      .replace(/截止|截至|需要|完成|记得|提醒/g, (m) => (working.length > 8 ? ' ' : m))
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s,;，；:：-]+|[\s,;，；:：-]+$/g, '')
      .trim();

    if (title.length < 2) continue;

    const kind = repeatDays.length > 0 ? 'daily' : 'side';
    drafts.push({
      id: makeId('dr'),
      selected: true,
      title,
      kind,
      difficulty,
      stat: inferStat(rawLine),
      dueDate: kind === 'side' ? dueDate || todayKey : undefined,
      startTime: timeRes.startTime,
      endTime: timeRes.endTime,
      location,
      repeatDays: repeatDays.length > 0 ? repeatDays.sort() : undefined,
      tag,
      isDuplicate: false,
      source,
    });
  }

  return drafts;
}

function parseIcsDateTime(rawVal: string): { dateKey: string; time?: string; weekday: number } | null {
  // Formats: 20261229T080000Z or 20261229T080000 or 20261229
  const m = rawVal.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d, 12, 0, 0);
  const dateKey = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] && m[5] ? `${m[4]}:${m[5]}` : undefined;
  return { dateKey, time, weekday: dt.getDay() };
}

/** RFC 5545 .ics parser for WakeUp / SuperCourse / Apple / Google Calendar */
export function parseIcsToDrafts(icsText: string): ImportDraftItem[] {
  // Unfold continuation lines
  const unfolded = icsText.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const events = unfolded.split('BEGIN:VEVENT').slice(1);
  const drafts: ImportDraftItem[] = [];

  for (const ev of events) {
    const body = ev.split('END:VEVENT')[0];
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);

    let summary = '';
    let location = '';
    let dtStart = '';
    let dtEnd = '';
    let rrule = '';

    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon === -1) continue;
      const key = line.slice(0, colon).split(';')[0].toUpperCase();
      const val = line.slice(colon + 1).replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
      if (key === 'SUMMARY') summary = val;
      else if (key === 'LOCATION') location = val;
      else if (key === 'DTSTART') dtStart = val;
      else if (key === 'DTEND') dtEnd = val;
      else if (key === 'RRULE') rrule = val;
    }

    if (!summary) continue;
    const startParsed = parseIcsDateTime(dtStart);
    const endParsed = parseIcsDateTime(dtEnd);

    const repeatDays: number[] = [];
    const byDay = rrule.match(/BYDAY=([^;]+)/i);
    if (byDay) {
      for (const tok of byDay[1].split(',')) {
        const key = tok.replace(/^[+-]?\d+/, '').toUpperCase();
        if (ICS_DAY_MAP[key] !== undefined && !repeatDays.includes(ICS_DAY_MAP[key])) {
          repeatDays.push(ICS_DAY_MAP[key]);
        }
      }
    } else if (/FREQ=WEEKLY/i.test(rrule) && startParsed) {
      repeatDays.push(startParsed.weekday);
    }

    const isRecurring = repeatDays.length > 0 || /FREQ=DAILY/i.test(rrule);
    drafts.push({
      id: makeId('dr'),
      selected: true,
      title: summary,
      kind: isRecurring ? 'daily' : 'side',
      difficulty: inferDifficulty(summary, 90),
      stat: inferStat(summary),
      dueDate: isRecurring ? undefined : startParsed?.dateKey,
      startTime: startParsed?.time,
      endTime: endParsed?.time,
      location: location || undefined,
      repeatDays: repeatDays.length > 0 ? repeatDays.sort() : undefined,
      tag: isRecurring ? '课程' : '日程',
      isDuplicate: false,
      source: 'ics',
    });
  }

  return drafts;
}

/** Simple CSV parser supporting Chinese schedule exports (title, weekday/day, start, end, location) */
export function parseCsvToDrafts(csvText: string): ImportDraftItem[] {
  const rows = csvText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (rows.length === 0) return [];

  const splitRow = (row: string) =>
    row
      .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
      .map((c) => c.trim().replace(/^"|"$/g, ''));

  const header = splitRow(rows[0]).map((h) => h.toLowerCase());
  const hasHeader = header.some((h) => /课程|名称|标题|title|name|summary|星期|day|开始|start/.test(h));
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const findIdx = (patterns: RegExp, fallback: number) => {
    const idx = header.findIndex((h) => patterns.test(h));
    return hasHeader && idx >= 0 ? idx : fallback;
  };

  const titleIdx = findIdx(/课程|名称|标题|title|name|summary/, 0);
  const dayIdx = findIdx(/星期|周几|weekday|day/, 1);
  const startIdx = findIdx(/开始|start/, 2);
  const endIdx = findIdx(/结束|end/, 3);
  const locIdx = findIdx(/教室|地点|location|room/, 4);

  const drafts: ImportDraftItem[] = [];
  for (const row of dataRows) {
    const cols = splitRow(row);
    const title = cols[titleIdx]?.trim();
    if (!title) continue;

    const rawDay = cols[dayIdx] || '';
    const repeatDays: number[] = [];
    const zh = rawDay.match(/[一二三四五六日天]/);
    if (zh && ZH_DAY_MAP[zh[0]] !== undefined) repeatDays.push(ZH_DAY_MAP[zh[0]]);
    else if (/^[1-7]$/.test(rawDay.trim())) {
      const n = Number(rawDay.trim());
      repeatDays.push(n === 7 ? 0 : n);
    }

    const startTime = parseTimeRange(cols[startIdx] || '').startTime;
    const endTime = parseTimeRange(cols[endIdx] || '').startTime;
    const location = cols[locIdx]?.trim() || undefined;

    drafts.push({
      id: makeId('dr'),
      selected: true,
      title,
      kind: repeatDays.length > 0 ? 'daily' : 'side',
      difficulty: inferDifficulty(title, 90),
      stat: inferStat(title),
      startTime,
      endTime,
      location,
      repeatDays: repeatDays.length > 0 ? repeatDays : undefined,
      tag: repeatDays.length > 0 ? '课程' : '导入',
      isDuplicate: false,
      source: 'csv',
    });
  }

  return drafts;
}

/** Optional JSON draft array importer (friendly for AI-converted schedules) */
export function parseJsonDrafts(jsonText: string): ImportDraftItem[] {
  const parsed = JSON.parse(jsonText);
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
  const drafts: ImportDraftItem[] = [];
  for (const item of list) {
    if (!item || typeof item.title !== 'string' || !item.title.trim()) continue;
    const repeatDays = Array.isArray(item.repeatDays)
      ? item.repeatDays.filter((n: unknown) => typeof n === 'number' && n >= 0 && n <= 6)
      : undefined;
    drafts.push({
      id: makeId('dr'),
      selected: true,
      title: item.title.trim(),
      kind: item.kind === 'main' || item.kind === 'side' || item.kind === 'daily' ? item.kind : repeatDays?.length ? 'daily' : 'side',
      difficulty: ['D', 'C', 'B', 'A', 'S'].includes(item.difficulty) ? item.difficulty : inferDifficulty(item.title),
      stat: ['INT', 'STR', 'FOC', 'CHR', 'CRT', 'DIS'].includes(item.stat) ? item.stat : inferStat(item.title),
      dueDate: typeof item.dueDate === 'string' ? item.dueDate : undefined,
      startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
      endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
      location: typeof item.location === 'string' ? item.location : undefined,
      repeatDays: repeatDays && repeatDays.length > 0 ? repeatDays : undefined,
      tag: typeof item.tag === 'string' ? item.tag : undefined,
      isDuplicate: false,
      source: 'json',
    });
  }
  return drafts;
}
