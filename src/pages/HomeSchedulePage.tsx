import { useRef, useState } from 'react';
import {
  Check,
  Coins,
  CopyCheck,
  ExternalLink,
  Flame,
  Heart,
  Plus,
  Rocket,
  Settings,
  Sparkles,
  Swords,
  Upload,
} from 'lucide-react';
import { CompanionStage } from '../components/CompanionStage';
import { DayTimelineView } from '../components/DayTimelineView';
import { WeekScheduleView } from '../components/WeekScheduleView';
import { formatTermWeekBadge } from '../domain/academic';
import { xpRequiredForLevel } from '../domain/balance';
import { BOSS_CATALOG } from '../domain/catalogs';
import { addDays, formatDayHeader, toLocalDateKey } from '../domain/dates';
import { getDailyQuote } from '../domain/persona';
import { getUnscheduledTodayQuests, isQuestCompletedOnDate } from '../domain/quests';
import { findDuplicateQuestGroups } from '../domain/scheduleAudit';
import type { HomeWidgetId, Quest } from '../domain/types';
import { useGameStore } from '../state/useGameStore';
import { openInAppBrowser } from '../utils/native';
import { useViewport } from '../utils/useViewport';

interface HomeSchedulePageProps {
  onOpenAdd: (presetTime?: string, dateKey?: string) => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
}

export function HomeSchedulePage({
  onOpenAdd,
  onOpenImport,
  onOpenSettings,
}: HomeSchedulePageProps) {
  const save = useGameStore((s) => s.save);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const uncompleteQuest = useGameStore((s) => s.uncompleteQuest);
  const deduplicateSavedQuests = useGameStore((s) => s.deduplicateSavedQuests);
  const startFocus = useGameStore((s) => s.startFocus);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const todayKey = toLocalDateKey();
  const viewport = useViewport();
  const isRail = viewport.navMode === 'rail';
  const isTwoCol = viewport.isTwoColumn;
  const [subView, setSubView] = useState<'day' | 'week'>('day');
  const [activeDate, setActiveDate] = useState(todayKey);
  const [weekAnchorDate, setWeekAnchorDate] = useState(todayKey);

  // Strict gesture isolation: ONLY swiping inside this Home container toggles Day <-> Week.
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!swipeStart.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStart.current.x;
    const dy = t.clientY - swipeStart.current.y;
    swipeStart.current = null;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && subView === 'day') {
      setSubView('week'); // Left swipe -> Week schedule
    } else if (dx > 0 && subView === 'week') {
      setSubView('day'); // Right swipe -> Day schedule
    }
  };

  // Also support mouse drag for desktop browser verification
  const dragStartX = useRef<number | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    dragStartX.current = e.clientX;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(dx) < 70) return;
    if (dx < 0 && subView === 'day') setSubView('week');
    else if (dx > 0 && subView === 'week') setSubView('day');
  };

  const p = save.preferences;
  const hero = save.hero;
  const xpNeed = xpRequiredForLevel(hero.level);
  const xpPct = Math.min(100, Math.round((hero.xp / xpNeed) * 100));
  const bossDef = BOSS_CATALOG.find((b) => b.id === save.weeklyBoss.bossId) ?? BOSS_CATALOG[0];
  const bossPct = Math.min(100, Math.round((save.weeklyBoss.hp / save.weeklyBoss.maxHp) * 100));
  const primaryPortal = p.portalLinks[0] || { id: 'ag', label: 'Google Antigravity', url: 'https://antigravity.google.com' };
  const unscheduled = getUnscheduledTodayQuests(save.quests, todayKey, p.academic);
  const duplicateGroups = findDuplicateQuestGroups(save.quests);
  const removableDuplicateCount = duplicateGroups.reduce((sum, g) => sum + g.removeIds.length, 0);
  const activeWeekBadge = formatTermWeekBadge(
    subView === 'day' ? activeDate : weekAnchorDate,
    p.academic
  );
  const isMinimal = p.layoutPreset === 'minimal';
  const isDashboard = p.layoutPreset === 'dashboard';

  const handleStartFocus = (quest: Quest) => {
    startFocus({ durationMin: 25, questId: quest.id, questTitle: quest.title, ambientSound: 'rain' });
    setActiveTab('focus');
  };

  const renderWidget = (id: HomeWidgetId) => {
    if (p.hiddenHomeWidgets.includes(id)) return null;

    switch (id) {
      case 'statusBar':
        return (
          <div key={id} className="card-surface p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-2 py-0.5 text-xs font-extrabold rounded-lg shrink-0"
                  style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Lv.{hero.level}
                </span>
                <span className="font-bold text-sm truncate">{hero.name}</span>
                <span className="text-[11px] truncate hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                  {hero.title}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-xs font-bold shrink-0">
                <span className="inline-flex items-center gap-0.5 text-amber-600">
                  <Coins size={13} /> {hero.gold}
                </span>
                <span className="inline-flex items-center gap-0.5 text-orange-500">
                  <Flame size={13} /> {hero.streakDays}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <div className="flex justify-between mb-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span>XP</span>
                  <span>{hero.xp}/{xpNeed}</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="h-full rounded-full transition-all" style={{ width: `${xpPct}%`, background: 'var(--accent)' }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span className="inline-flex items-center gap-0.5"><Heart size={9} className="text-red-500" /> HP</span>
                  <span>{hero.hp}/{hero.maxHp}</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="h-full rounded-full bg-red-500 transition-all" style={{ width: `${Math.round((hero.hp / hero.maxHp) * 100)}%` }} />
                </div>
              </div>
            </div>
          </div>
        );

      case 'companion':
        return <CompanionStage key={id} compact={isMinimal || isDashboard} />;

      case 'portal':
        return isDashboard ? (
          <button
            key={id}
            type="button"
            onClick={() => openInAppBrowser(primaryPortal.url)}
            className="card-surface w-full h-full p-2.5 flex flex-col justify-between gap-2 text-left transition-transform active:scale-[0.985]"
            style={{
              background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 18%, var(--bg-elevated)), var(--bg-elevated))',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Rocket size={16} />
              </span>
              <span className="btn-soft px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0">
                打开 <ExternalLink size={10} />
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs leading-tight truncate">
                {primaryPortal.label.replace(/^Google\s+/i, '')}
              </div>
              <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                一键直达工作台
              </div>
            </div>
          </button>
        ) : (
          <button
            key={id}
            type="button"
            onClick={() => openInAppBrowser(primaryPortal.url)}
            className="card-surface w-full p-3 flex items-center justify-between gap-2 text-left transition-transform active:scale-[0.985]"
            style={{
              background: 'linear-gradient(125deg, color-mix(in srgb, var(--accent) 16%, var(--bg-elevated)), var(--bg-elevated))',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Rocket size={18} />
              </span>
              <div className="min-w-0">
                <div className="font-bold text-xs truncate">{primaryPortal.label}</div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {primaryPortal.description || '点击在 App 内快速打开'}
                </div>
              </div>
            </div>
            <span className="btn-soft px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
              打开 <ExternalLink size={11} />
            </span>
          </button>
        );

      case 'bossBar':
        return (
          <div key={id} className="card-surface p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Swords size={14} style={{ color: bossDef.accent }} />
                {bossDef.emoji} {bossDef.name}
              </span>
              <span className="text-[10px] font-semibold" style={{ color: save.weeklyBoss.defeated ? 'var(--success)' : 'var(--text-muted)' }}>
                {save.weeklyBoss.defeated ? '本周已击败!' : `HP ${save.weeklyBoss.hp}/${save.weeklyBoss.maxHp}`}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${bossPct}%`, background: save.weeklyBoss.defeated ? 'var(--success)' : bossDef.accent }}
              />
            </div>
          </div>
        );

      case 'quote':
        return (
          <div
            key={id}
            className="px-3 py-2 rounded-xl border text-[11px] flex items-center gap-2"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <Sparkles size={13} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <span className="leading-snug">{getDailyQuote(p.personaTone, Number(todayKey.slice(8)))}</span>
          </div>
        );

      case 'unscheduledTodos':
        if (unscheduled.length === 0) return null;
        return (
          <div key={id} className="card-surface p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">无具体时刻的今日待办</span>
              <button
                type="button"
                onClick={() => setActiveTab('quests')}
                className="text-[11px] font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                全部任务 →
              </button>
            </div>
            <div className="space-y-1.5">
              {unscheduled.slice(0, 4).map((q) => {
                const done = isQuestCompletedOnDate(q, todayKey);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => (done ? uncompleteQuest(q.id) : completeQuest(q.id))}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-all active:scale-[0.99]"
                    style={{
                      background: done ? 'var(--bg-subtle)' : 'var(--bg)',
                      borderColor: 'var(--border)',
                      opacity: done ? 0.65 : 1,
                    }}
                  >
                    <span
                      className="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0"
                      style={{
                        borderColor: done ? 'var(--success)' : 'var(--accent)',
                        background: done ? 'var(--success)' : 'transparent',
                        color: '#fff',
                      }}
                    >
                      {done && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span className={`text-xs font-medium flex-1 truncate ${done ? 'line-through' : ''}`}>
                      {q.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className={`px-3 sm:px-4 pt-3 ${isRail ? 'pb-8' : 'pb-24'} space-y-3 select-none swipe-lock-page`}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      {/* Top header */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            {subView === 'day'
              ? activeDate === todayKey
                ? '今天 · 左滑查看本周'
                : '指定日期 · 左滑查看本周'
              : '当周总览 · 右滑返回今日'}
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight truncate">
              {subView === 'day' ? formatDayHeader(activeDate) : '当周时间安排'}
            </h1>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border"
              style={{
                background: activeWeekBadge ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                color: activeWeekBadge ? 'var(--accent)' : 'var(--text-muted)',
                borderColor: activeWeekBadge ? 'var(--accent)' : 'var(--border)',
              }}
            >
              {activeWeekBadge || '设置第1周'}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openInAppBrowser(primaryPortal.url)}
            title="打开 Google Antigravity"
            className="btn-soft p-2"
            aria-label="打开 Google Antigravity"
          >
            <Rocket size={17} />
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            title="智能导入课表"
            className="btn-subtle p-2"
            aria-label="智能导入课表"
          >
            <Upload size={17} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="布局与个性化设置"
            className="btn-subtle p-2"
            aria-label="设置"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Day / Week indicator pill */}
      <div
        className="flex items-center p-1 rounded-2xl border"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => { setSubView('day'); setActiveDate(todayKey); setWeekAnchorDate(todayKey); }}
          className="flex-1 py-1.5 rounded-xl text-xs font-bold transition-all"
          style={{
            background: subView === 'day' ? 'var(--bg-elevated)' : 'transparent',
            color: subView === 'day' ? 'var(--accent)' : 'var(--text-muted)',
            boxShadow: subView === 'day' ? 'var(--shadow-card)' : 'none',
          }}
        >
          当日时间安排
        </button>
        <button
          type="button"
          onClick={() => setSubView('week')}
          className="flex-1 py-1.5 rounded-xl text-xs font-bold transition-all"
          style={{
            background: subView === 'week' ? 'var(--bg-elevated)' : 'transparent',
            color: subView === 'week' ? 'var(--accent)' : 'var(--text-muted)',
            boxShadow: subView === 'week' ? 'var(--shadow-card)' : 'none',
          }}
        >
          当周时间安排
        </button>
      </div>

      {/* Saved duplicate courses/tasks one-click dedup bar */}
      {removableDuplicateCount > 0 && (
        <div
          className="card-surface px-3 py-2 flex items-center justify-between gap-2 text-xs"
          style={{
            background: 'color-mix(in srgb, #f59e0b 10%, var(--bg-elevated))',
            borderColor: 'rgba(245, 158, 11, 0.4)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CopyCheck size={15} className="shrink-0 text-amber-600" />
            <span className="truncate font-medium">
              检测到 <strong>{removableDuplicateCount}</strong> 条同时间重复项目
            </span>
          </div>
          <button
            type="button"
            onClick={() => deduplicateSavedQuests()}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0"
            style={{ background: '#f59e0b', color: '#fff' }}
          >
            一键去重
          </button>
        </div>
      )}

      {/* Main swipeable area: ONLY Day <-> Week */}
      {subView === 'day' ? (
        isTwoCol ? (
          <div className="grid grid-cols-[minmax(240px,350px)_minmax(0,1fr)] gap-3 items-start animate-pop">
            <div className="space-y-2.5 min-w-0">
              {isDashboard ? (
                <div className="grid grid-cols-1 gap-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {p.homeWidgetOrder
                      .filter((w) => w === 'companion' || w === 'portal')
                      .map((w) => renderWidget(w))}
                  </div>
                  {p.homeWidgetOrder
                    .filter((w) => w !== 'companion' && w !== 'portal')
                    .map((w) => renderWidget(w))}
                </div>
              ) : (
                p.homeWidgetOrder.map((w) => renderWidget(w))
              )}
            </div>
            <div className="min-w-0">
              <DayTimelineView
                dateKey={activeDate}
                isToday={activeDate === todayKey}
                quests={save.quests}
                academic={p.academic}
                dayStartHour={p.dayStartHour}
                dayEndHour={p.dayEndHour}
                showCompleted={p.showCompletedInSchedule}
                compact={isMinimal}
                onComplete={completeQuest}
                onUncomplete={uncompleteQuest}
                onStartFocus={handleStartFocus}
                onQuickAdd={(t) => onOpenAdd(t, activeDate)}
                onOpenImport={onOpenImport}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 animate-pop">
            {/* Minimal layout puts timeline FIRST */}
            {isMinimal && (
              <DayTimelineView
                dateKey={activeDate}
                isToday={activeDate === todayKey}
                quests={save.quests}
                academic={p.academic}
                dayStartHour={p.dayStartHour}
                dayEndHour={p.dayEndHour}
                showCompleted={p.showCompletedInSchedule}
                compact
                onComplete={completeQuest}
                onUncomplete={uncompleteQuest}
                onStartFocus={handleStartFocus}
                onQuickAdd={(t) => onOpenAdd(t, activeDate)}
                onOpenImport={onOpenImport}
              />
            )}

            {/* Widgets in user-configured order */}
            {isDashboard ? (
              <div className="grid grid-cols-1 gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  {p.homeWidgetOrder
                    .filter((w) => w === 'companion' || w === 'portal')
                    .map((w) => renderWidget(w))}
                </div>
                {p.homeWidgetOrder
                  .filter((w) => w !== 'companion' && w !== 'portal' && w !== 'unscheduledTodos')
                  .map((w) => renderWidget(w))}
              </div>
            ) : (
              p.homeWidgetOrder
                .filter((w) => w !== 'unscheduledTodos')
                .map((w) => renderWidget(w))
            )}

            {/* Classic & Dashboard show timeline prominently right after top cards */}
            {!isMinimal && (
              <DayTimelineView
                dateKey={activeDate}
                isToday={activeDate === todayKey}
                quests={save.quests}
                academic={p.academic}
                dayStartHour={p.dayStartHour}
                dayEndHour={p.dayEndHour}
                showCompleted={p.showCompletedInSchedule}
                onComplete={completeQuest}
                onUncomplete={uncompleteQuest}
                onStartFocus={handleStartFocus}
                onQuickAdd={(t) => onOpenAdd(t, activeDate)}
                onOpenImport={onOpenImport}
              />
            )}

            {renderWidget('unscheduledTodos')}
          </div>
        )
      ) : (
        <div className={`${!isRail && viewport.width < 600 ? '-mx-2' : ''} animate-pop`}>
          <WeekScheduleView
            todayKey={todayKey}
            weekAnchorDate={weekAnchorDate}
            selectedDate={activeDate}
            weekStart={p.weekStart}
            quests={save.quests}
            academic={p.academic}
            onShiftWeek={(delta) => {
              const nextAnchor = addDays(weekAnchorDate, delta * 7);
              setWeekAnchorDate(nextAnchor);
              setActiveDate(nextAnchor);
            }}
            onResetToThisWeek={() => {
              setWeekAnchorDate(todayKey);
              setActiveDate(todayKey);
            }}
            onSelectDay={(dk) => setActiveDate(dk)}
            onJumpToDayView={(dk) => {
              setActiveDate(dk);
              setSubView('day');
            }}
            onComplete={completeQuest}
            onUncomplete={uncompleteQuest}
            onStartFocus={handleStartFocus}
            onOpenImport={onOpenImport}
            onOpenSettings={onOpenSettings}
          />
        </div>
      )}

      {/* Floating quick-add button */}
      <button
        type="button"
        onClick={() => onOpenAdd(undefined, activeDate)}
        aria-label="新增任务"
        className="btn-accent fixed z-20 w-12 h-12 sm:w-13 sm:h-13 rounded-full shadow-lg flex items-center justify-center transition-transform active:scale-90"
        style={{
          bottom: isRail ? 'calc(var(--safe-bottom) + 18px)' : 'calc(var(--safe-bottom) + 76px)',
          right: 'calc(var(--safe-right) + 16px)',
        }}
      >
        <Plus size={24} strokeWidth={2.5} />
      </button>
    </div>
  );
}
