import type { WeekStart } from './types';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local timezone YYYY-MM-DD */
export function toLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toLocalDateKey(d);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

export function getWeekday(dateKey: string): number {
  return parseDateKey(dateKey).getDay(); // 0=Sun..6=Sat
}

export const WEEKDAY_LABELS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
export const WEEKDAY_SHORT_ZH = ['日', '一', '二', '三', '四', '五', '六'] as const;

export function getWeekDates(anchorDateKey: string, weekStart: WeekStart = 1): string[] {
  const wd = getWeekday(anchorDateKey);
  const offset = weekStart === 1 ? (wd === 0 ? -6 : 1 - wd) : -wd;
  const start = addDays(anchorDateKey, offset);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getWeekKey(dateKey: string): string {
  const week = getWeekDates(dateKey, 1);
  return week[0];
}

export function formatMonthDay(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}月${d}日`;
}

export function formatDayHeader(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  const wd = WEEKDAY_LABELS_ZH[getWeekday(dateKey)];
  return `${m}月${d}日 ${wd}`;
}

export function parseTimeToMinutes(time?: string): number | null {
  if (!time) return null;
  const m = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function getNowMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

export function getLastNDays(endDateKey: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(endDateKey, i - (n - 1)));
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${pad2(min)}:${pad2(sec)}`;
}
