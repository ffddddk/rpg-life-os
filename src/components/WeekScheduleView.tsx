import { AlertTriangle, Calendar, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { formatActiveWeeks, formatTermWeekBadge } from '../domain/academic';
import {
  formatMonthDay,
  getWeekday,
  getWeekDates,
  WEEKDAY_LABELS_ZH,
  WEEKDAY_SHORT_ZH,
} from '../domain/dates';
import { getScheduledQuestsForDate, isQuestCompletedOnDate } from '../domain/quests';
import { findDayTimeConflicts } from '../domain/scheduleAudit';
import type { AcademicConfig, Quest, WeekStart } from '../domain/types';
import { getPaletteColor } from '../registries/themeRegistry';

interface WeekScheduleViewProps {
  todayKey: string;
  weekAnchorDate: string;
  selectedDate: string;
  weekStart: WeekStart;
  quests: Quest[];
  academic?: AcademicConfig;
  onShiftWeek: (deltaWeeks: number) => void;
  onResetToThisWeek: () => void;
  onSelectDay: (dateKey: string) => void;
  onJumpToDayView: (dateKey: string) => void;
}

export function WeekScheduleView({
  todayKey,
  weekAnchorDate,
  selectedDate,
  weekStart,
  quests,
  academic,
  onShiftWeek,
  onResetToThisWeek,
  onSelectDay,
  onJumpToDayView,
}: WeekScheduleViewProps) {
  const weekDates = getWeekDates(weekAnchorDate, weekStart);
  const currentWeekDates = getWeekDates(todayKey, weekStart);
  const isCurrentWeek = weekDates[0] === currentWeekDates[0];
  const weekBadge = formatTermWeekBadge(weekDates[3] || weekDates[0], academic);
  const totalWeekItems = weekDates.reduce(
    (sum, dk) => sum + getScheduledQuestsForDate(quests, dk, true, academic).length,
    0
  );
  const weekConflictDays = weekDates.filter(
    (dk) => findDayTimeConflicts(getScheduledQuestsForDate(quests, dk, true, academic)).size > 0
  ).length;

  return (
    <div className="space-y-3">
      {/* Week strip header */}
      <div className="card-surface p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar size={14} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <span className="font-bold truncate">
              {weekBadge ? `${weekBadge} · ` : ''}
              {formatMonthDay(weekDates[0])}–{formatMonthDay(weekDates[6])}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onShiftWeek(-1)}
              aria-label="上一周"
              className="p-1 rounded-lg border"
              style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <ChevronLeft size={13} />
            </button>
            {!isCurrentWeek && (
              <button
                type="button"
                onClick={onResetToThisWeek}
                className="px-2 py-0.5 rounded-lg text-[10px] font-bold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                本周
              </button>
            )}
            <button
              type="button"
              onClick={() => onShiftWeek(1)}
              aria-label="下一周"
              className="p-1 rounded-lg border"
              style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {weekDates.map((dk) => {
            const wd = getWeekday(dk);
            const dayNum = Number(dk.slice(8, 10));
            const dayItems = getScheduledQuestsForDate(quests, dk, true, academic);
            const isToday = dk === todayKey;
            const isSelected = dk === selectedDate;

            return (
              <button
                key={dk}
                type="button"
                onClick={() => onSelectDay(dk)}
                className="flex flex-col items-center py-2 px-0.5 rounded-xl border transition-all active:scale-95"
                style={{
                  borderColor: isSelected ? 'var(--accent)' : 'transparent',
                  background: isSelected
                    ? 'var(--accent)'
                    : isToday
                      ? 'var(--accent-soft)'
                      : 'var(--bg-subtle)',
                  color: isSelected ? 'var(--accent-fg)' : 'var(--text)',
                }}
              >
                <span className="text-[10px] opacity-80">{WEEKDAY_SHORT_ZH[wd]}</span>
                <span className="text-sm font-extrabold mt-0.5 tabular-nums">{dayNum}</span>
                <div className="flex gap-0.5 mt-1 h-1.5">
                  {dayItems.slice(0, 3).map((q) => (
                    <span
                      key={q.id}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        background: isSelected ? 'var(--accent-fg)' : getPaletteColor(q.color),
                      }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 7-day timetable grid */}
      <div className="card-surface p-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">一周总览课表（共 {totalWeekItems} 节）</span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>点日期列展开当日时间轴</span>
        </div>

        {weekConflictDays > 0 && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium"
            style={{ background: 'rgba(239, 68, 68, 0.08)', color: '#dc2626' }}
          >
            <AlertTriangle size={13} className="shrink-0" />
            <span>本周有 {weekConflictDays} 天存在时间冲突，请留意标红课程</span>
          </div>
        )}

        <div className="space-y-2">
          {weekDates.map((dk) => {
            const wd = getWeekday(dk);
            const items = getScheduledQuestsForDate(quests, dk, true, academic);
            const dayConflicts = findDayTimeConflicts(items);
            const isToday = dk === todayKey;

            return (
              <div
                key={dk}
                onClick={() => onJumpToDayView(dk)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') onJumpToDayView(dk); }}
                className="flex items-start gap-2.5 p-2 rounded-xl border cursor-pointer transition-colors"
                style={{
                  borderColor: isToday ? 'var(--accent)' : 'var(--border)',
                  background: isToday ? 'var(--accent-soft)' : 'var(--bg)',
                }}
              >
                <div className="w-12 shrink-0 text-center pt-0.5">
                  <div className="text-[11px] font-bold" style={{ color: isToday ? 'var(--accent)' : 'var(--text)' }}>
                    {WEEKDAY_LABELS_ZH[wd]}
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {dk.slice(5)}
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  {items.length === 0 ? (
                    <div className="text-[11px] py-1" style={{ color: 'var(--text-muted)' }}>
                      暂无定时安排
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {items.map((q) => {
                        const done = isQuestCompletedOnDate(q, dk);
                        const accent = getPaletteColor(q.color);
                        const hasConflict = dayConflicts.has(q.id);
                        return (
                          <div
                            key={q.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px]"
                            style={{
                              background: hasConflict ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-elevated)',
                              borderLeft: `3px solid ${done ? 'var(--border)' : hasConflict ? '#ef4444' : accent}`,
                              opacity: done ? 0.65 : 1,
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1">
                                <span className={`font-semibold truncate ${done ? 'line-through' : ''}`}>
                                  {q.title}
                                </span>
                                {hasConflict && (
                                  <span className="text-[9px] font-bold px-1 rounded shrink-0 bg-red-500/15 text-red-600">
                                    时间冲突
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center flex-wrap gap-x-2 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                                {q.location && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <MapPin size={8} /> {q.location}
                                  </span>
                                )}
                                {q.activeWeeks && q.activeWeeks.length > 0 && (
                                  <span>{formatActiveWeeks(q.activeWeeks)}</span>
                                )}
                                {q.teacher && <span className="truncate max-w-[100px]">{q.teacher}</span>}
                              </div>
                            </div>
                            <span className="text-[10px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {q.startTime}{q.endTime ? `–${q.endTime}` : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
