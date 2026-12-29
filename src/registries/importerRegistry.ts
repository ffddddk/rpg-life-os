import { DEFAULT_ACADEMIC_CONFIG } from '../domain/academic';
import { eduCoursesToDrafts, parseGenericEduHtml } from '../domain/eduImport';
import {
  parseCsvToDrafts,
  parseFreeTextToDrafts,
  parseIcsToDrafts,
  parseJsonDrafts,
} from '../domain/importer';
import { toLocalDateKey } from '../domain/dates';
import type { ImportDraftItem } from '../domain/types';

export interface ImporterStrategy {
  id: string;
  label: string;
  extensions?: string[];
  description: string;
  parse: (input: string, todayKey?: string) => ImportDraftItem[];
}

/**
 * Pluggable importer strategy registry.
 * To add a university-specific schedule format, just register one new ImporterStrategy here.
 */
export const IMPORTER_REGISTRY: ImporterStrategy[] = [
  {
    id: 'edu-html',
    label: '教务网页表格 (.html)',
    extensions: ['.html', '.htm'],
    description: '通用教务课表 HTML <table> 启发式解析',
    parse: (input) => {
      const res = parseGenericEduHtml(input);
      return res.ok ? eduCoursesToDrafts(res.courses, DEFAULT_ACADEMIC_CONFIG.periodSlots) : [];
    },
  },
  {
    id: 'ics',
    label: '日历 / 课表文件 (.ics)',
    extensions: ['.ics'],
    description: '兼容 WakeUp 课程表、超级课程表、高校教务、Apple/Google 日历导出',
    parse: (input) => parseIcsToDrafts(input),
  },
  {
    id: 'csv',
    label: '表格课表 (.csv)',
    extensions: ['.csv'],
    description: '列顺序参考：课程,星期,开始时间,结束时间,地点',
    parse: (input) => parseCsvToDrafts(input),
  },
  {
    id: 'json',
    label: '结构化 JSON',
    extensions: ['.json'],
    description: '支持 AI 整理的课表/任务 JSON 数组',
    parse: (input) => parseJsonDrafts(input),
  },
  {
    id: 'text',
    label: '智能自由文本 / OCR 结果',
    description: '自动识别星期、时间段、地点 @教室、#标签 与难度',
    parse: (input, todayKey = toLocalDateKey()) => parseFreeTextToDrafts(input, todayKey, 'text'),
  },
];

export function autoDetectAndParse(
  content: string,
  fileName = '',
  todayKey = toLocalDateKey()
): ImportDraftItem[] {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();
  if (lower.endsWith('.ics') || trimmed.includes('BEGIN:VEVENT')) {
    return parseIcsToDrafts(content);
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm') || /<table\b/i.test(trimmed)) {
    const res = parseGenericEduHtml(content);
    if (res.ok) return eduCoursesToDrafts(res.courses, DEFAULT_ACADEMIC_CONFIG.periodSlots);
  }
  if (lower.endsWith('.json') || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return parseJsonDrafts(content);
    } catch {
      // fall through to text parser
    }
  }
  if (lower.endsWith('.csv')) {
    return parseCsvToDrafts(content);
  }
  return parseFreeTextToDrafts(content, todayKey, 'text');
}
