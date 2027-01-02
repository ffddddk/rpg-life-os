import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  MapPin,
  Play,
  Upload,
  X,
} from 'lucide-react';
import {
  formatActiveWeeks,
  formatPeriodRange,
  formatTermWeekBadge,
} from '../domain/academic';
import { DIFFICULTY_META } from '../domain/balance';
import { STAT_META } from '../domain/catalogs';
import {
  getWeekday,
  getWeekDates,
  WEEKDAY_LABELS_ZH,
  WEEKDAY_SHORT_ZH,
} from '../domain/dates';
import type { AcademicConfig, Quest, WeekStart } from '../domain/types';
import {
  buildWeekTimetableModel,
  formatTimetableLocation,
  type TimetableBlock,
} from '../domain/weekTimetable';
import { useViewport } from '../utils/useViewport';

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
  onComplete?: (questId: string) => void;
  onUncomplete?: (questId: string) => void;
  onStartFocus?: (quest: Quest) => void;
  onOpenImport?: () => void;
  onOpenSettings?: () => void;
}

function formatSlashDate(dateKey: string): string {
  return dateKey.replace(/-/g, '/');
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
  onComplete,
  onUncomplete,
  onStartFocus,
  onOpenImport,
  onOpenSettings,
}: WeekScheduleViewProps) {
  const [activeBlock, setActiveBlock] = useState<TimetableBlock | null>(null);
  const viewport = useViewport();
  const { axisWidth, rowHeight, compactText, showTeacher } = viewport.weekGrid;

  const weekDates = useMemo(
    () => getWeekDates(weekAnchorDate, weekStart),
    [weekAnchorDate, weekStart]
  );
  const currentWeekDates = useMemo(
    () => getWeekDates(todayKey, weekStart),
    [todayKey, weekStart]
  );
  const isCurrentWeek = weekDates[0] === currentWeekDates[0];

  // Anchor header date inside the currently viewed week
  const displayDateKey = weekDates.includes(selectedDate)
    ? selectedDate
    : weekDates.includes(todayKey)
      ? todayKey
      : weekDates[0];

  const displayMonth = Number(displayDateKey.slice(5, 7));
  const displayWeekdayLabel = WEEKDAY_LABELS_ZH[getWeekday(displayDateKey)];
  const weekBadge = formatTermWeekBadge(weekDates[3] || weekDates[0], academic);

  const model = useMemo(
    () => buildWeekTimetableModel(weekDates, quests, academic),
    [weekDates, quests, academic]
  );

  const totalGridHeight = model.rows.length * rowHeight;
  const allOffPeriod = useMemo(
    () =>
      model.columns.flatMap((col) =>
        col.offPeriodItems.map((item) => ({
          ...item,
          weekdayLabel: WEEKDAY_LABELS_ZH[getWeekday(col.dateKey)],
        }))
      ),
    [model.columns]
  );

  // Resolve live active block status (so toggling complete updates the modal immediately)
  const resolvedActiveBlock = useMemo(() => {
    if (!activeBlock) return null;
    const col = model.columns.find((c) => c.dateKey === activeBlock.dateKey);
    return col?.blocks.find((b) => b.quest.id === activeBlock.quest.id) ?? activeBlock;
  }, [activeBlock, model.columns]);

  return (
    <div className="space-y-2.5">
      {/* Main WakeUp-style timetable card */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{
          background: 'color-mix(in srgb, var(--accent) 4%, var(--bg-elevated))',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        {/* Top bar: Week title + date on left, week navigation on right */}
        <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-[17px] font-extrabold tracking-tight leading-tight text-left truncate"
                style={{ color: 'var(--text)' }}
              >
                {weekBadge ? weekBadge.replace(/\s+/g, '') : '本周课表'}
              </button>
              <span
                className="text-[16px] font-bold leading-tight shrink-0"
                style={{ color: 'var(--text)' }}
              >
                {displayWeekdayLabel}
              </span>
            </div>
            <div
              className="text-[11px] font-medium tabular-nums mt-0.5 flex items-center gap-2"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{formatSlashDate(displayDateKey)}</span>
              <span>·</span>
              <span>共 {model.totalItems} 项</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onShiftWeek(-1)}
              aria-label="上一周"
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-transform active:scale-90"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
            >
              <ChevronLeft size={14} />
            </button>
            {!isCurrentWeek ? (
              <button
                type="button"
                onClick={onResetToThisWeek}
                className="h-7 px-2 rounded-lg text-[11px] font-bold transition-transform active:scale-95"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                本周
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onJumpToDayView(displayDateKey)}
                className="h-7 px-2 rounded-lg text-[11px] font-semibold border transition-transform active:scale-95"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                当日轴
              </button>
            )}
            <button
              type="button"
              onClick={() => onShiftWeek(1)}
              aria-label="下一周"
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-transform active:scale-90"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Conflict notice bar (only shown when time conflicts exist this week) */}
        {model.conflictDays > 0 && (
          <div
            className="mx-2.5 mb-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium"
            style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}
          >
            <AlertTriangle size={13} className="shrink-0" />
            <span>本周有 {model.conflictDays} 天存在时间冲突（已并排分列，点击卡片可查看详情）</span>
          </div>
        )}

        {/* Weekday Header Row (Month stacked on left + Mon..Sun with Today dark pill) */}
        <div
          className="grid items-center px-1 pb-2 pt-0.5"
          style={{
            gridTemplateColumns: `${axisWidth}px repeat(7, minmax(0, 1fr))`,
          }}
        >
          <div
            className="flex flex-col items-center justify-center leading-tight select-none"
            style={{ color: 'var(--text)' }}
          >
            <span className="text-[11px] font-bold tabular-nums">{displayMonth}</span>
            <span className="text-[10px] font-semibold">月</span>
          </div>

          {weekDates.map((dk) => {
            const wd = getWeekday(dk);
            const dayNum = Number(dk.slice(8, 10));
            const isToday = dk === todayKey;
            const isSelected = dk === displayDateKey;

            return (
              <button
                key={dk}
                type="button"
                onClick={() => {
                  if (dk === displayDateKey) {
                    onJumpToDayView(dk);
                  } else {
                    onSelectDay(dk);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1 py-0.5 rounded-lg transition-transform active:scale-95"
              >
                <span
                  className={`text-[11px] leading-none ${
                    isToday || isSelected ? 'font-extrabold' : 'font-medium'
                  }`}
                  style={{
                    color: isToday || isSelected ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {WEEKDAY_SHORT_ZH[wd]}
                </span>
                <span
                  className="min-w-[22px] h-[22px] px-1 rounded-[7px] flex items-center justify-center text-[11px] tabular-nums leading-none transition-colors"
                  style={
                    isToday
                      ? {
                          background: 'var(--text)',
                          color: 'var(--bg-elevated)',
                          fontWeight: 800,
                        }
                      : isSelected
                        ? {
                            background: 'var(--accent-soft)',
                            color: 'var(--accent)',
                            fontWeight: 700,
                          }
                        : {
                            color: 'var(--text-muted)',
                            fontWeight: 500,
                          }
                  }
                >
                  {dayNum}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Period × 7-Day Grid Body */}
        <div
          className="grid px-1 pb-2.5"
          style={{
            gridTemplateColumns: `${axisWidth}px repeat(7, minmax(0, 1fr))`,
          }}
        >
          {/* Left Period & Time Axis */}
          <div className="relative" style={{ height: `${totalGridHeight}px` }}>
            {model.rows.map((row) => (
              <div
                key={row.period}
                className="flex flex-col items-center justify-center select-none"
                style={{ height: `${rowHeight}px` }}
              >
                <span
                  className={`${compactText ? 'text-[11px]' : 'text-[12px]'} font-bold leading-none mb-0.5 tabular-nums`}
                  style={{ color: 'var(--text)' }}
                >
                  {row.period}
                </span>
                <span
                  className={`${compactText ? 'text-[7.5px]' : 'text-[8.5px]'} leading-[1.2] tabular-nums`}
                  style={{ color: 'var(--text-muted)', opacity: 0.85 }}
                >
                  {row.startTime}
                </span>
                <span
                  className={`${compactText ? 'text-[7.5px]' : 'text-[8.5px]'} leading-[1.2] tabular-nums`}
                  style={{ color: 'var(--text-muted)', opacity: 0.85 }}
                >
                  {row.endTime}
                </span>
              </div>
            ))}
          </div>

          {/* 7 Day Columns */}
          {model.columns.map((col) => {
            const isTodayCol = col.dateKey === todayKey;
            return (
              <div
                key={col.dateKey}
                className="relative"
                style={{
                  height: `${totalGridHeight}px`,
                  background: isTodayCol
                    ? 'color-mix(in srgb, var(--accent) 4%, transparent)'
                    : 'transparent',
                  borderRadius: '8px',
                }}
              >
                {/* Ultra-subtle section separator lines after morning (4) and afternoon (8) */}
                {model.rows.map((row, idx) => {
                  const isSectionBreak = row.period === 4 || row.period === 8;
                  if (!isSectionBreak || idx === model.rows.length - 1) return null;
                  return (
                    <div
                      key={row.period}
                      className="absolute left-0.5 right-0.5 pointer-events-none"
                      style={{
                        top: `${(idx + 1) * rowHeight}px`,
                        borderTop: '1px dashed color-mix(in srgb, var(--border) 55%, transparent)',
                      }}
                    />
                  );
                })}

                {/* Course / Schedule Cards */}
                {col.blocks.map((block) => {
                  const spanRows = block.endRow - block.startRow + 1;
                  const topPx = block.startRow * rowHeight + 2;
                  const heightPx = spanRows * rowHeight - 4;
                  const isSplit = block.totalCols > 1;
                  const leftExpr = isSplit
                    ? `calc(${(block.col / block.totalCols) * 100}% + 1px)`
                    : '1.5px';
                  const widthExpr = isSplit
                    ? `calc(${100 / block.totalCols}% - 2px)`
                    : 'calc(100% - 3px)';
                  const locText = formatTimetableLocation(block.quest.location);
                  const titleClamp = spanRows >= 3 ? 6 : spanRows === 2 ? (viewport.isShortLandscape ? 3 : 5) : 2;

                  return (
                    <button
                      key={block.quest.id}
                      type="button"
                      onClick={() => setActiveBlock(block)}
                      className="absolute flex flex-col items-center justify-center text-center overflow-hidden transition-transform active:scale-[0.97]"
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        left: leftExpr,
                        width: widthExpr,
                        borderRadius: '8px',
                        padding: isSplit ? '3px 2px' : '4px 3px',
                        background: block.color,
                        color: '#ffffff',
                        opacity: block.done ? 0.72 : 1,
                        boxShadow: block.hasConflict
                          ? '0 0 0 1.5px #ef4444, 0 2px 6px rgba(0, 0, 0, 0.14)'
                          : '0 1px 3px rgba(0, 0, 0, 0.10), inset 0 0 0 0.5px rgba(255, 255, 255, 0.25)',
                      }}
                    >
                      {/* Completed badge */}
                      {block.done && (
                        <span
                          className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center"
                          style={{ background: 'rgba(255, 255, 255, 0.28)' }}
                        >
                          <Check size={9} strokeWidth={3} />
                        </span>
                      )}

                      {/* Conflict badge */}
                      {!block.done && block.hasConflict && (
                        <span
                          className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-red-600 text-white text-[8px] font-black flex items-center justify-center shadow-sm"
                          title="时间冲突"
                        >
                          !
                        </span>
                      )}

                      <span
                        className={`font-semibold break-all ${
                          isSplit || compactText
                            ? 'text-[9px] leading-[1.15]'
                            : showTeacher
                              ? 'text-[11.5px] leading-[1.25]'
                              : 'text-[10.5px] leading-[1.22]'
                        } ${block.done ? 'line-through' : ''}`}
                        style={{
                          display: '-webkit-box',
                          WebkitLineClamp: titleClamp,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {block.quest.title}
                      </span>

                      {locText && (
                        <span
                          className={`${spanRows >= 2 ? 'mt-1' : 'mt-0.5'} font-medium break-all opacity-95 ${
                            isSplit || spanRows === 1 || compactText
                              ? 'text-[8px] leading-[1.1]'
                              : showTeacher
                                ? 'text-[10px] leading-[1.2]'
                                : 'text-[9.5px] leading-[1.18]'
                          }`}
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: spanRows >= 2 ? 2 : 1,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {locText}
                        </span>
                      )}

                      {showTeacher && !isSplit && spanRows >= 2 && block.quest.teacher && (
                        <span className="mt-0.5 text-[9px] opacity-85 truncate max-w-full">
                          {block.quest.teacher}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Empty-week helper banner */}
        {model.totalItems === 0 && (
          <div
            className="mx-3 mb-3 px-3 py-2.5 rounded-xl border text-center space-y-2"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
          >
            <div className="text-xs font-bold">本周还没有带时间的课程或日程</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              点击上方导入课表，或点右下角 + 号添加安排
            </div>
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="btn-soft px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Upload size={13} /> 导入课表
              </button>
            )}
          </div>
        )}
      </div>

      {/* Off-period items (scheduled times strictly outside configured class periods, e.g. dawn run or lunch) */}
      {allOffPeriod.length > 0 && (
        <div className="card-surface p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold inline-flex items-center gap-1.5">
              <Calendar size={13} style={{ color: 'var(--accent)' }} />
              其他时段日程（非课表节次）
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              共 {allOffPeriod.length} 项
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {allOffPeriod.map((item) => (
              <button
                key={`${item.dateKey}_${item.quest.id}`}
                type="button"
                onClick={() => onJumpToDayView(item.dateKey)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition-transform active:scale-[0.99]"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--border)',
                  borderLeftWidth: '3.5px',
                  borderLeftColor: item.color,
                  opacity: item.done ? 0.65 : 1,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className={`text-xs font-semibold truncate ${item.done ? 'line-through' : ''}`}>
                    {item.quest.title}
                  </div>
                  <div className="text-[10px] flex items-center gap-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    <span>{item.weekdayLabel} ({item.dateKey.slice(5)})</span>
                    {item.quest.location && <span>{formatTimetableLocation(item.quest.location)}</span>}
                  </div>
                </div>
                <span className="text-[11px] font-medium tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {item.quest.startTime}{item.quest.endTime ? `–${item.quest.endTime}` : ''}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Subtle interaction tip */}
      <div className="text-center text-[10px] pb-1" style={{ color: 'var(--text-muted)' }}>
        点击课程卡片查看详情与打卡 · 再次点击已选日期可进入当日时间轴
      </div>

      {/* Course / Schedule Detail Modal */}
      {resolvedActiveBlock && (
        <div
          className={`fixed inset-0 z-50 flex ${
            viewport.isShortLandscape ? 'items-center' : 'items-end sm:items-center'
          } justify-center bg-black/50 backdrop-blur-[2px] p-3`}
          style={{
            paddingTop: 'calc(var(--safe-top) + 12px)',
            paddingBottom: 'calc(var(--safe-bottom) + 12px)',
            paddingLeft: 'calc(var(--safe-left) + 12px)',
            paddingRight: 'calc(var(--safe-right) + 12px)',
          }}
          onClick={() => setActiveBlock(null)}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
        >
          <div
            className="w-full max-w-sm sm:max-w-md max-h-[88dvh] flex flex-col rounded-3xl border overflow-hidden animate-pop"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Color Banner Header */}
            <div
              className="px-4 py-3.5 text-white flex items-start justify-between gap-2"
              style={{ background: resolvedActiveBlock.color }}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold opacity-90">
                  {weekBadge ? `${weekBadge.replace(/\s+/g, '')} · ` : ''}
                  {WEEKDAY_LABELS_ZH[getWeekday(resolvedActiveBlock.dateKey)]}{' '}
                  {formatSlashDate(resolvedActiveBlock.dateKey)}
                </div>
                <h3 className="text-base font-extrabold leading-snug mt-0.5 break-words">
                  {resolvedActiveBlock.quest.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveBlock(null)}
                aria-label="关闭详情"
                className="p-1.5 rounded-full shrink-0"
                style={{ background: 'rgba(255, 255, 255, 0.22)' }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Metadata Body */}
            <div className="p-4 space-y-3 text-xs overflow-y-auto">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Clock size={14} style={{ color: resolvedActiveBlock.color }} className="shrink-0" />
                  <span className="font-semibold tabular-nums">
                    {resolvedActiveBlock.quest.startTime}
                    {resolvedActiveBlock.quest.endTime ? `–${resolvedActiveBlock.quest.endTime}` : ''}
                  </span>
                  {resolvedActiveBlock.quest.periodRange && (
                    <span
                      className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                    >
                      {formatPeriodRange(resolvedActiveBlock.quest.periodRange)}
                    </span>
                  )}
                </div>

                {resolvedActiveBlock.quest.location && (
                  <div className="flex items-center gap-2">
                    <MapPin size={14} style={{ color: resolvedActiveBlock.color }} className="shrink-0" />
                    <span className="font-medium">
                      {formatTimetableLocation(resolvedActiveBlock.quest.location)}
                    </span>
                  </div>
                )}

                {resolvedActiveBlock.quest.teacher && (
                  <div className="flex items-center gap-2">
                    <GraduationCap size={14} style={{ color: resolvedActiveBlock.color }} className="shrink-0" />
                    <span className="font-medium">{resolvedActiveBlock.quest.teacher}</span>
                  </div>
                )}

                {resolvedActiveBlock.quest.activeWeeks && resolvedActiveBlock.quest.activeWeeks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Calendar size={14} style={{ color: resolvedActiveBlock.color }} className="shrink-0" />
                    <span className="font-medium">
                      {formatActiveWeeks(resolvedActiveBlock.quest.activeWeeks)}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-0.5">
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{
                      background: `color-mix(in srgb, ${DIFFICULTY_META[resolvedActiveBlock.quest.difficulty].color} 16%, transparent)`,
                      color: DIFFICULTY_META[resolvedActiveBlock.quest.difficulty].color,
                    }}
                  >
                    难度 {DIFFICULTY_META[resolvedActiveBlock.quest.difficulty].short}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{
                      background: `color-mix(in srgb, ${STAT_META[resolvedActiveBlock.quest.stat].color} 16%, transparent)`,
                      color: STAT_META[resolvedActiveBlock.quest.stat].color,
                    }}
                  >
                    {STAT_META[resolvedActiveBlock.quest.stat].label}
                  </span>
                  {resolvedActiveBlock.done && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={{ background: 'rgba(47, 133, 90, 0.14)', color: 'var(--success)' }}
                    >
                      已完成
                    </span>
                  )}
                </div>
              </div>

              {resolvedActiveBlock.hasConflict && (
                <div
                  className="flex items-start gap-2 p-2.5 rounded-xl text-[11px]"
                  style={{ background: 'rgba(239, 68, 68, 0.08)', color: '#dc2626' }}
                >
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    与以下安排存在时间重叠：
                    {resolvedActiveBlock.conflictTitles.length > 0
                      ? resolvedActiveBlock.conflictTitles.join('、')
                      : '同节次其他课程'}
                  </span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                {resolvedActiveBlock.dateKey === todayKey && onComplete && onUncomplete && (
                  <button
                    type="button"
                    onClick={() => {
                      if (resolvedActiveBlock.done) {
                        onUncomplete(resolvedActiveBlock.quest.id);
                      } else {
                        onComplete(resolvedActiveBlock.quest.id);
                      }
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 transition-transform active:scale-95"
                    style={
                      resolvedActiveBlock.done
                        ? { background: 'var(--bg-subtle)', color: 'var(--text)' }
                        : { background: resolvedActiveBlock.color, color: '#ffffff' }
                    }
                  >
                    <Check size={14} strokeWidth={2.8} />
                    {resolvedActiveBlock.done ? '取消完成' : '完成打卡'}
                  </button>
                )}

                {resolvedActiveBlock.dateKey === todayKey && !resolvedActiveBlock.done && onStartFocus && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = resolvedActiveBlock.quest;
                      setActiveBlock(null);
                      onStartFocus(q);
                    }}
                    className="py-2.5 px-3.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 transition-transform active:scale-95"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Play size={13} fill="currentColor" /> 专注
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const dk = resolvedActiveBlock.dateKey;
                    setActiveBlock(null);
                    onJumpToDayView(dk);
                  }}
                  className="w-full py-2 px-3 rounded-xl border font-semibold text-center transition-transform active:scale-95"
                  style={{
                    background: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  打开当日时间轴
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
