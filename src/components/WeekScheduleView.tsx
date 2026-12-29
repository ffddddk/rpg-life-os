import { Calendar, MapPin } from 'lucide-react';
import {
  formatMonthDay,
  getWeekday,
  getWeekDates,
  WEEKDAY_LABELS_ZH,
  WEEKDAY_SHORT_ZH,
} from '../domain/dates';
import { getScheduledQuestsForDate, isQuestCompletedOnDate } from '../domain/quests';
import type { Quest, WeekStart } from '../domain/types';
import { getPaletteColor } from '../registries/themeRegistry';

interface WeekScheduleViewProps {
  todayKey: string;
  selectedDate: string;
  weekStart: WeekStart;
  quests: Quest[];
  onSelectDay: (dateKey: string) => void;
  onJumpToDayView: (dateKey: string) => void;
}

export function WeekScheduleView({
  todayKey,
  selectedDate,
  weekStart,
  quests,
  onSelectDay,
  onJumpToDayView,
}: WeekScheduleViewProps) {
  const weekDates = getWeekDates(todayKey, weekStart);
  const totalWeekItems = weekDates.reduce(
    (sum, dk) => sum + getScheduledQuestsForDate(quests, dk, true).length,
    0
  );

  return (
    <div className="space-y-3">
      {/* Week strip header */}
      <div className="card-surface p-3">
        <div className="flex items-center justify-between mb-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <Calendar size={14} style={{ color: 'var(--accent)' }} />
            当周安排（{formatMonthDay(weekDates[0])} – {formatMonthDay(weekDates[6])}）
          </span>
          <span style={{ color: 'var(--text-muted)' }}>共 {totalWeekItems} 节</span>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {weekDates.map((dk) => {
            const wd = getWeekday(dk);
            const dayNum = Number(dk.slice(8, 10));
            const dayItems = getScheduledQuestsForDate(quests, dk, true);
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
          <span className="font-bold">一周总览课表</span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>点日期列展开当日时间轴</span>
        </div>

        <div className="space-y-2">
          {weekDates.map((dk) => {
            const wd = getWeekday(dk);
            const items = getScheduledQuestsForDate(quests, dk, true);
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
                        return (
                          <div
                            key={q.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px]"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderLeft: `3px solid ${done ? 'var(--border)' : accent}`,
                              opacity: done ? 0.65 : 1,
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <span className={`font-semibold truncate block ${done ? 'line-through' : ''}`}>
                                {q.title}
                              </span>
                              {q.location && (
                                <span className="inline-flex items-center gap-0.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                                  <MapPin size={8} /> {q.location}
                                </span>
                              )}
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
