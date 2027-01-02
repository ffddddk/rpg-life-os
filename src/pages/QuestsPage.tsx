import { useState } from 'react';
import { Check, MapPin, Play, Plus, Trash2, Upload } from 'lucide-react';
import { DIFFICULTY_META } from '../domain/balance';
import { STAT_META } from '../domain/catalogs';
import { toLocalDateKey, WEEKDAY_SHORT_ZH } from '../domain/dates';
import { isQuestCompletedOnDate } from '../domain/quests';
import type { QuestKind, StatKey } from '../domain/types';
import { useGameStore } from '../state/useGameStore';
import { useViewport } from '../utils/useViewport';

interface QuestsPageProps {
  onOpenAdd: () => void;
  onOpenImport: () => void;
}

export function QuestsPage({ onOpenAdd, onOpenImport }: QuestsPageProps) {
  const quests = useGameStore((s) => s.save.quests);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const uncompleteQuest = useGameStore((s) => s.uncompleteQuest);
  const deleteQuest = useGameStore((s) => s.deleteQuest);
  const toggleSubtask = useGameStore((s) => s.toggleSubtask);
  const startFocus = useGameStore((s) => s.startFocus);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const [kindFilter, setKindFilter] = useState<'all' | QuestKind>('all');
  const [statFilter, setStatFilter] = useState<'all' | StatKey>('all');
  const todayKey = toLocalDateKey();
  const viewport = useViewport();
  const isRail = viewport.navMode === 'rail';

  const filtered = quests
    .filter((q) => (kindFilter === 'all' ? true : q.kind === kindFilter))
    .filter((q) => (statFilter === 'all' ? true : q.stat === statFilter))
    .sort((a, b) => Number(isQuestCompletedOnDate(a, todayKey)) - Number(isQuestCompletedOnDate(b, todayKey)));

  return (
    <div className={`px-3.5 sm:px-4 pt-3 ${isRail ? 'pb-8' : 'pb-24'} space-y-3 swipe-lock-page`}>
      <header className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>悬赏榜与课表管理</div>
          <h1 className="text-lg font-extrabold">任务清单（{quests.length}）</h1>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onOpenImport}
            className="btn-soft px-3 py-2 text-xs font-bold inline-flex items-center gap-1"
          >
            <Upload size={14} /> 导入
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="btn-accent px-3 py-2 text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus size={14} /> 新建
          </button>
        </div>
      </header>

      {/* Kind pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: 'all', label: '全部' },
          { id: 'main', label: '主线' },
          { id: 'daily', label: '课程/习惯' },
          { id: 'side', label: '支线' },
        ].map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKindFilter(k.id as 'all' | QuestKind)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 border"
            style={{
              background: kindFilter === k.id ? 'var(--accent)' : 'var(--bg-elevated)',
              color: kindFilter === k.id ? 'var(--accent-fg)' : 'var(--text-muted)',
              borderColor: kindFilter === k.id ? 'var(--accent)' : 'var(--border)',
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      {/* Stat filter */}
      <div className="flex gap-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setStatFilter('all')}
          className="px-2 py-1 rounded-lg text-[10px] font-semibold shrink-0"
          style={{
            background: statFilter === 'all' ? 'var(--bg-subtle)' : 'transparent',
            color: 'var(--text-muted)',
          }}
        >
          全属性
        </button>
        {Object.values(STAT_META).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setStatFilter(s.key)}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold shrink-0"
            style={{
              background: statFilter === s.key ? `color-mix(in srgb, ${s.color} 18%, transparent)` : 'transparent',
              color: statFilter === s.key ? s.color : 'var(--text-muted)',
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {filtered.length === 0 ? (
          <div className="card-surface p-6 text-center space-y-2 md:col-span-2 xl:col-span-3">
            <div className="text-3xl">📜</div>
            <div className="font-bold text-sm">没有匹配的任务</div>
            <button type="button" onClick={onOpenImport} className="btn-soft px-4 py-2 text-xs font-semibold">
              试试导入课表或待办
            </button>
          </div>
        ) : (
          filtered.map((q) => {
            const done = isQuestCompletedOnDate(q, todayKey);
            const diff = DIFFICULTY_META[q.difficulty];
            const stat = STAT_META[q.stat];
            return (
              <div
                key={q.id}
                className="card-surface p-3 space-y-2 transition-opacity"
                style={{ opacity: done ? 0.68 : 1 }}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => (done ? uncompleteQuest(q.id) : completeQuest(q.id))}
                    className="w-5 h-5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-transform active:scale-90"
                    style={{
                      borderColor: done ? 'var(--success)' : diff.color,
                      background: done ? 'var(--success)' : 'transparent',
                      color: '#fff',
                    }}
                  >
                    {done && <Check size={12} strokeWidth={3} />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`font-bold text-sm ${done ? 'line-through' : ''}`}>{q.title}</span>
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.2 rounded"
                        style={{ background: `color-mix(in srgb, ${diff.color} 16%, transparent)`, color: diff.color }}
                      >
                        {diff.short} · +{diff.xp}XP
                      </span>
                    </div>
                    {q.description && (
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {q.description}
                      </p>
                    )}
                    <div className="flex items-center flex-wrap gap-1.5 mt-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="font-semibold" style={{ color: stat.color }}>{stat.label}</span>
                      {q.kind === 'daily' && (
                        <span>
                          {q.repeatDays?.length
                            ? `周${q.repeatDays.map((w) => WEEKDAY_SHORT_ZH[w]).join('/')}`
                            : '每日'}
                        </span>
                      )}
                      {q.startTime && (
                        <span className="tabular-nums">
                          {q.startTime}{q.endTime ? `–${q.endTime}` : ''}
                        </span>
                      )}
                      {q.location && (
                        <span className="inline-flex items-center gap-0.5"><MapPin size={9} /> {q.location}</span>
                      )}
                      {q.dueDate && q.kind !== 'daily' && <span>截止 {q.dueDate.slice(5)}</span>}
                      {q.streak > 0 && q.kind === 'daily' && <span className="text-orange-500">🔥 {q.streak}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!done && (
                      <button
                        type="button"
                        onClick={() => {
                          startFocus({ durationMin: 25, questId: q.id, questTitle: q.title });
                          setActiveTab('focus');
                        }}
                        className="p-1.5 rounded-lg"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        title="去专注"
                      >
                        <Play size={13} fill="currentColor" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteQuest(q.id)}
                      className="p-1.5 rounded-lg text-red-400 hover:text-red-500"
                      title="删除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Subtasks */}
                {q.subtasks.length > 0 && (
                  <div className="pl-7 space-y-1 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                    {q.subtasks.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleSubtask(q.id, st.id)}
                        className="w-full flex items-center gap-2 text-left text-[11px] py-0.5"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0"
                          style={{
                            borderColor: st.done ? 'var(--success)' : 'var(--border)',
                            background: st.done ? 'var(--success)' : 'transparent',
                            color: '#fff',
                          }}
                        >
                          {st.done && <Check size={9} strokeWidth={3} />}
                        </span>
                        <span className={st.done ? 'line-through opacity-60' : ''}>{st.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
