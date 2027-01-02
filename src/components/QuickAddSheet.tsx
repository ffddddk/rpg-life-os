import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { DIFFICULTY_META } from '../domain/balance';
import { STAT_META } from '../domain/catalogs';
import { toLocalDateKey, WEEKDAY_SHORT_ZH } from '../domain/dates';
import { findConflictsForCandidate } from '../domain/scheduleAudit';
import type { Difficulty, PaletteId, QuestKind, StatKey } from '../domain/types';
import { PALETTES } from '../registries/themeRegistry';
import { useGameStore } from '../state/useGameStore';

interface QuickAddSheetProps {
  open: boolean;
  presetTime?: string;
  defaultDate?: string;
  onClose: () => void;
}

const STAT_KEYS: StatKey[] = ['INT', 'STR', 'FOC', 'CHR', 'CRT', 'DIS'];
const DIFF_KEYS: Difficulty[] = ['D', 'C', 'B', 'A', 'S'];

export function QuickAddSheet({ open, presetTime, defaultDate, onClose }: QuickAddSheetProps) {
  const addQuest = useGameStore((s) => s.addQuest);
  const existingQuests = useGameStore((s) => s.save.quests);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<QuestKind>(presetTime ? 'daily' : 'side');
  const [difficulty, setDifficulty] = useState<Difficulty>('C');
  const [stat, setStat] = useState<StatKey>('INT');
  const [dueDate, setDueDate] = useState(defaultDate || toLocalDateKey());
  const [startTime, setStartTime] = useState(presetTime || '');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [color, setColor] = useState<PaletteId>('amber');
  const [subtaskText, setSubtaskText] = useState('');

  if (!open) return null;

  const liveConflicts = startTime
    ? findConflictsForCandidate(
        {
          title: title || '新日程',
          kind,
          dueDate: kind === 'daily' ? undefined : dueDate || undefined,
          startTime,
          endTime: endTime || undefined,
          repeatDays: kind === 'daily' ? repeatDays : undefined,
        },
        existingQuests
      )
    : [];

  const toggleDay = (d: number) => {
    setRepeatDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addQuest({
      title,
      kind,
      difficulty,
      stat,
      dueDate: kind === 'daily' ? undefined : dueDate || undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      location: location || undefined,
      repeatDays: kind === 'daily' ? repeatDays : undefined,
      color,
      subtasks: subtaskText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setTitle('');
    setStartTime('');
    setEndTime('');
    setLocation('');
    setRepeatDays([]);
    setSubtaskText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] sm:p-3"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md sm:max-w-lg rounded-t-3xl sm:rounded-3xl border p-4 pb-7 max-h-[90dvh] overflow-y-auto animate-pop"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          paddingBottom: 'calc(var(--safe-bottom) + 20px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-base">新增任务 / 日程</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-full" style={{ background: 'var(--bg-subtle)' }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：信号与系统 / 完成实验报告 / 跑步 3km"
            className="w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />

          {/* Kind */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'side', label: '支线待办' },
              { id: 'daily', label: '习惯 / 课程' },
              { id: 'main', label: '主线项目' },
            ].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id as QuestKind)}
                className="py-2 rounded-xl text-xs font-semibold border transition-colors"
                style={{
                  background: kind === k.id ? 'var(--accent)' : 'var(--bg)',
                  color: kind === k.id ? 'var(--accent-fg)' : 'var(--text)',
                  borderColor: kind === k.id ? 'var(--accent)' : 'var(--border)',
                }}
              >
                {k.label}
              </button>
            ))}
          </div>

          {/* Difficulty */}
          <div>
            <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              难度评级（决定 XP 与金币）
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {DIFF_KEYS.map((d) => {
                const m = DIFFICULTY_META[d];
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className="py-1.5 rounded-xl text-xs font-bold border"
                    style={{
                      background: active ? m.color : 'var(--bg)',
                      color: active ? '#fff' : m.color,
                      borderColor: active ? m.color : 'var(--border)',
                    }}
                  >
                    {d} · {m.xp}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stat */}
          <div>
            <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              关联属性
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {STAT_KEYS.map((sk) => {
                const active = stat === sk;
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setStat(sk)}
                    className="py-1.5 rounded-xl text-[11px] font-semibold border"
                    style={{
                      background: active ? STAT_META[sk].color : 'var(--bg)',
                      color: active ? '#fff' : 'var(--text)',
                      borderColor: active ? STAT_META[sk].color : 'var(--border)',
                    }}
                  >
                    {STAT_META[sk].label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time & Date */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>开始时间（可选，入日程轴）</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>结束时间</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
          </div>

          {kind === 'daily' ? (
            <div>
              <div className="text-[11px] mb-1.5" style={{ color: 'var(--text-muted)' }}>
                重复星期（不选 = 每天）
              </div>
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                  const active = repeatDays.includes(wd);
                  return (
                    <button
                      key={wd}
                      type="button"
                      onClick={() => toggleDay(wd)}
                      className="py-1.5 rounded-lg text-xs font-semibold border"
                      style={{
                        background: active ? 'var(--accent)' : 'var(--bg)',
                        color: active ? 'var(--accent-fg)' : 'var(--text)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {WEEKDAY_SHORT_ZH[wd]}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>截止 / 计划日期</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>地点 / 教室</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="如 教三 201"
                className="w-full px-2.5 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>日程块配色</label>
              <div className="flex items-center gap-1.5 h-[34px]">
                {PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setColor(p.id)}
                    aria-label={p.label}
                    className="w-6 h-6 rounded-full border-2 transition-transform"
                    style={{
                      background: p.accent,
                      borderColor: color === p.id ? 'var(--text)' : 'transparent',
                      transform: color === p.id ? 'scale(1.15)' : 'scale(1)',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {kind === 'main' && (
            <div>
              <label className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                子步骤（每行一条）
              </label>
              <textarea
                rows={3}
                value={subtaskText}
                onChange={(e) => setSubtaskText(e.target.value)}
                placeholder={'搜集资料\n完成初稿\n自查提交'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
          )}

          {liveConflicts.length > 0 && (
            <div
              className="flex items-start gap-2 p-2.5 rounded-xl border text-[11px] leading-snug"
              style={{
                background: 'rgba(239, 68, 68, 0.08)',
                borderColor: 'rgba(239, 68, 68, 0.35)',
                color: '#dc2626',
              }}
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">时间冲突提醒</div>
                <div>
                  与「{liveConflicts.slice(0, 2).map((c) => `${c.quest.title} (${c.dayLabel} ${c.timeLabel})`).join('、')}」
                  {liveConflicts.length > 2 ? ` 等 ${liveConflicts.length} 项` : ''}时间重叠
                </div>
              </div>
            </div>
          )}

          <button type="submit" className="btn-accent w-full py-3 font-bold text-sm">
            加入控制台
          </button>
        </form>
      </div>
    </div>
  );
}
