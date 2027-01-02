import { AlertTriangle, Check, Clock, MapPin, Play, Plus } from 'lucide-react';
import { formatActiveWeeks } from '../domain/academic';
import { DIFFICULTY_META } from '../domain/balance';
import { STAT_META } from '../domain/catalogs';
import { getNowMinutes, parseTimeToMinutes } from '../domain/dates';
import { getScheduledQuestsForDate, isQuestCompletedOnDate } from '../domain/quests';
import { findDayTimeConflicts, layoutDayTimelineColumns } from '../domain/scheduleAudit';
import type { AcademicConfig, Quest } from '../domain/types';
import { getPaletteColor } from '../registries/themeRegistry';
import { useViewport } from '../utils/useViewport';

interface DayTimelineViewProps {
  dateKey: string;
  isToday: boolean;
  quests: Quest[];
  academic?: AcademicConfig;
  dayStartHour: number;
  dayEndHour: number;
  showCompleted: boolean;
  compact?: boolean;
  onComplete: (id: string) => void;
  onUncomplete: (id: string) => void;
  onStartFocus: (quest: Quest) => void;
  onQuickAdd: (presetTime?: string) => void;
  onOpenImport: () => void;
}

export function DayTimelineView({
  dateKey,
  isToday,
  quests,
  academic,
  dayStartHour,
  dayEndHour,
  showCompleted,
  compact = false,
  onComplete,
  onUncomplete,
  onStartFocus,
  onQuickAdd,
  onOpenImport,
}: DayTimelineViewProps) {
  const items = getScheduledQuestsForDate(quests, dateKey, showCompleted, academic);
  const dayConflicts = findDayTimeConflicts(items);
  const colLayout = layoutDayTimelineColumns(items);
  const nowMin = getNowMinutes();
  const minHour = Math.min(dayStartHour, ...items.map((q) => Math.floor((parseTimeToMinutes(q.startTime) ?? 23 * 60) / 60)));
  const maxHour = Math.max(dayEndHour, minHour + 4);

  const viewport = useViewport();
  const effectiveCompact = compact || viewport.isShortLandscape;
  const hourMarks = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i);
  const hourHeight = viewport.isShortLandscape ? 40 : effectiveCompact ? 42 : 52;
  const totalHeight = (maxHour - minHour + 1) * hourHeight;
  const nowTopPx = ((nowMin - minHour * 60) / 60) * hourHeight;
  const showNowLine = isToday && nowMin >= minHour * 60 && nowMin <= (maxHour + 1) * 60;

  if (items.length === 0) {
    return (
      <div className="card-surface p-5 text-center space-y-3">
        <div className="text-3xl">🗓️</div>
        <div className="font-bold text-sm">这一天还没有带时间的安排</div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          你可以手动添加日程，或直接导入课表截图 / <code>.ics</code> 文件，课程会自动落在这里。
        </p>
        <div className="flex gap-2 justify-center pt-1">
          <button type="button" onClick={onOpenImport} className="btn-soft px-3.5 py-2 text-xs font-semibold">
            导入课表
          </button>
          <button type="button" onClick={() => onQuickAdd('09:00')} className="btn-accent px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1">
            <Plus size={14} /> 添加日程
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card-surface overflow-hidden">
      <div
        className="flex items-center justify-between px-3.5 py-2 border-b text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text)' }}>
          <Clock size={13} /> 当日时间轴
        </span>
        <span>
          已完成 {items.filter((q) => isQuestCompletedOnDate(q, dateKey)).length}/{items.length}
        </span>
      </div>

      {dayConflicts.size > 0 && (
        <div
          className="flex items-center gap-2 px-3.5 py-2 border-b text-[11px] font-medium"
          style={{
            borderColor: 'var(--border)',
            background: 'rgba(239, 68, 68, 0.08)',
            color: '#dc2626',
          }}
        >
          <AlertTriangle size={14} className="shrink-0" />
          <span>
            今日有 <strong>{dayConflicts.size}</strong> 项日程存在时间冲突（已并排显示，请核对是否需要去重或调整时间）
          </span>
        </div>
      )}

      <div className="relative px-2 py-2.5" style={{ height: `${totalHeight + 20}px` }}>
        {/* Hour gridlines */}
        {hourMarks.map((h, i) => (
          <div
            key={h}
            className="absolute left-2 right-2 flex items-start pointer-events-none"
            style={{ top: `${i * hourHeight + 10}px` }}
          >
            <span
              className="w-10 text-[10px] tabular-nums -mt-1.5 shrink-0"
              style={{ color: 'var(--text-muted)' }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
            <div className="flex-1 border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
          </div>
        ))}

        {/* Current time indicator (line behind cards so text stays crisp) */}
        {showNowLine && (
          <>
            <span
              className="absolute left-[40px] w-2.5 h-2.5 rounded-full bg-red-500 z-20 pointer-events-none -translate-y-1/2"
              style={{ top: `${nowTopPx + 10}px` }}
            />
            <div
              className="absolute left-11 right-2 h-[1.5px] bg-red-500/75 z-[5] pointer-events-none -translate-y-1/2"
              style={{ top: `${nowTopPx + 10}px` }}
            />
          </>
        )}

        {/* Scheduled cards */}
        {items.map((quest) => {
          const startMin = parseTimeToMinutes(quest.startTime) ?? minHour * 60;
          const endMin = parseTimeToMinutes(quest.endTime) ?? startMin + 55;
          const duration = Math.max(35, endMin - startMin);
          const topPx = Math.max(0, ((startMin - minHour * 60) / 60) * hourHeight) + 10;
          const heightPx = Math.max(compact ? 42 : 48, (duration / 60) * hourHeight - 4);
          const done = isQuestCompletedOnDate(quest, dateKey);
          const accent = getPaletteColor(quest.color);
          const diff = DIFFICULTY_META[quest.difficulty];
          const stat = STAT_META[quest.stat];
          const conflicts = dayConflicts.get(quest.id) || [];
          const hasConflict = conflicts.length > 0;
          const slot = colLayout.get(quest.id) || { col: 0, totalCols: 1 };
          const isSplit = slot.totalCols > 1;
          const widthExpr = isSplit
            ? `calc((100% - 56px) / ${slot.totalCols} - 3px)`
            : 'calc(100% - 56px)';
          const leftExpr = isSplit
            ? `calc(48px + ((100% - 56px) / ${slot.totalCols}) * ${slot.col})`
            : '48px';

          return (
            <div
              key={quest.id}
              className="absolute z-10 flex items-center gap-2 px-2.5 py-1.5 border transition-all"
              style={{
                top: `${topPx}px`,
                left: leftExpr,
                width: widthExpr,
                minHeight: `${heightPx}px`,
                borderRadius: 'var(--btn-radius)',
                background: done
                  ? 'var(--bg-subtle)'
                  : hasConflict
                    ? 'color-mix(in srgb, #ef4444 10%, var(--bg-elevated))'
                    : `color-mix(in srgb, ${accent} 12%, var(--bg-elevated))`,
                borderColor: done
                  ? 'var(--border)'
                  : hasConflict
                    ? 'rgba(239, 68, 68, 0.55)'
                    : `color-mix(in srgb, ${accent} 40%, var(--border))`,
                borderLeftWidth: '4px',
                borderLeftColor: done ? 'var(--border)' : hasConflict ? '#ef4444' : accent,
                opacity: done ? 0.72 : 1,
              }}
            >
              <button
                type="button"
                onClick={() => (done ? onUncomplete(quest.id) : onComplete(quest.id))}
                aria-label={done ? '取消完成' : '完成任务'}
                className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-transform active:scale-90"
                style={{
                  borderColor: done ? 'var(--success)' : accent,
                  background: done ? 'var(--success)' : 'transparent',
                  color: '#fff',
                }}
              >
                {done && <Check size={12} strokeWidth={3} />}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className={`text-xs font-bold truncate ${done ? 'line-through' : ''}`}>
                    {quest.title}
                  </span>
                  {hasConflict && (
                    <span className="text-[9px] font-bold px-1 rounded shrink-0 bg-red-500/15 text-red-600">
                      冲突
                    </span>
                  )}
                  <span
                    className="text-[9px] font-bold px-1 rounded shrink-0"
                    style={{ background: `color-mix(in srgb, ${diff.color} 18%, transparent)`, color: diff.color }}
                  >
                    {diff.short}
                  </span>
                </div>
                <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span className="tabular-nums font-medium">
                    {quest.startTime}{quest.endTime ? `–${quest.endTime}` : ''}
                  </span>
                  {quest.location && (
                    <span className="inline-flex items-center gap-0.5 truncate max-w-[110px]">
                      <MapPin size={9} /> {quest.location}
                    </span>
                  )}
                  {quest.activeWeeks && quest.activeWeeks.length > 0 && (
                    <span className="opacity-85">{formatActiveWeeks(quest.activeWeeks)}</span>
                  )}
                  <span style={{ color: stat.color }}>{stat.label}</span>
                </div>
              </div>

              {!done && (
                <button
                  type="button"
                  onClick={() => onStartFocus(quest)}
                  title="开始专注"
                  className="p-1.5 rounded-lg shrink-0 transition-transform active:scale-90"
                  style={{ background: 'var(--bg-elevated)', color: accent }}
                >
                  <Play size={13} fill="currentColor" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
