import { useEffect, useState } from 'react';
import { CheckCircle2, Flame, Square, Swords, Volume2, VolumeX } from 'lucide-react';
import { BOSS_CATALOG } from '../domain/catalogs';
import { formatCountdown } from '../domain/dates';
import { getFocusRemainingMs } from '../domain/dungeon';
import type { ActiveFocus } from '../domain/types';
import { useGameStore } from '../state/useGameStore';
import { sound } from '../utils/sound';
import { useViewport } from '../utils/useViewport';

const DURATIONS = [15, 25, 45, 60];
const AMBIENTS: Array<{ id: ActiveFocus['ambientSound']; label: string }> = [
  { id: 'none', label: '静音' },
  { id: 'rain', label: '雨声' },
  { id: 'campfire', label: '营火' },
  { id: 'brown', label: '棕噪' },
];

export function FocusPage() {
  const save = useGameStore((s) => s.save);
  const startFocus = useGameStore((s) => s.startFocus);
  const finishFocus = useGameStore((s) => s.finishFocus);
  const cancelFocus = useGameStore((s) => s.cancelFocus);

  const [duration, setDuration] = useState(25);
  const [ambient, setAmbient] = useState<ActiveFocus['ambientSound']>('rain');
  const [selectedQuestId, setSelectedQuestId] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());
  const viewport = useViewport();
  const isRail = viewport.navMode === 'rail';
  const isTwoCol = viewport.isTwoColumn;

  const active = save.activeFocus;
  const bossDef = BOSS_CATALOG.find((b) => b.id === save.weeklyBoss.bossId) ?? BOSS_CATALOG[0];

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [active]);

  const remainingMs = getFocusRemainingMs(active, nowMs);
  const isFinished = Boolean(active && remainingMs === 0);
  const totalMs = active ? active.durationMin * 60 * 1000 : duration * 60 * 1000;
  const progress = active ? Math.min(1, 1 - remainingMs / Math.max(totalMs, 1)) : 0;
  const ringR = 88;
  const circumference = 2 * Math.PI * ringR;

  const openQuests = save.quests.filter((q) => !q.completed);

  return (
    <div className={`px-3.5 sm:px-4 pt-3 ${isRail ? 'pb-8' : 'pb-24'} space-y-3.5 swipe-lock-page`}>
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>番茄远征副本（切后台不丢时间）</div>
          <h1 className="text-lg font-extrabold">专注讨伐</h1>
        </div>
        <span className="btn-soft px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 shrink-0">
          <Flame size={13} /> 累计 {save.hero.totalFocusMinutes} min
        </span>
      </header>

      <div className={isTwoCol ? 'grid grid-cols-2 gap-3.5 items-start' : 'space-y-4'}>
        <div className="space-y-3">
          {/* Boss banner */}
          <div className="card-surface p-3 flex items-center gap-3">
            <div className="text-3xl">{bossDef.emoji}</div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">{bossDef.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {save.weeklyBoss.defeated ? '已击败' : `${save.weeklyBoss.hp}/${save.weeklyBoss.maxHp}`}
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.round((save.weeklyBoss.hp / save.weeklyBoss.maxHp) * 100)}%`,
                    background: bossDef.accent,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Timer Ring */}
          <div className={`card-surface ${viewport.isShortLandscape ? 'p-4' : 'p-6'} flex flex-col items-center space-y-3`}>
            <div
              className={`relative flex items-center justify-center ${
                viewport.isShortLandscape ? 'w-40 h-40' : 'w-52 h-52'
              }`}
            >
              <svg viewBox="0 0 210 210" className="w-full h-full -rotate-90">
                <circle cx="105" cy="105" r={ringR} fill="none" stroke="var(--bg-subtle)" strokeWidth="12" />
                <circle
                  cx="105"
                  cy="105"
                  r={ringR}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - progress)}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                <div className={`${viewport.isShortLandscape ? 'text-3xl' : 'text-4xl'} font-extrabold tabular-nums tracking-tight`}>
                  {active ? formatCountdown(remainingMs) : `${duration}:00`}
                </div>
                <div className="text-[11px] mt-1 font-medium truncate max-w-full" style={{ color: 'var(--text-muted)' }}>
                  {active
                    ? isFinished
                      ? '远征完成！领取战利品'
                      : active.questTitle || '讨伐进行中...'
                    : `预计造成 ${Math.round(duration * 4.5)} 伤害`}
                </div>
              </div>
            </div>

            {!isTwoCol && !active && (
              <div className="w-full space-y-3">
                {/* Duration picker */}
                <div className="grid grid-cols-4 gap-2">
                  {DURATIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDuration(m)}
                      className="py-2 rounded-xl text-xs font-bold border"
                      style={{
                        background: duration === m ? 'var(--accent)' : 'var(--bg)',
                        color: duration === m ? 'var(--accent-fg)' : 'var(--text)',
                        borderColor: duration === m ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {m} min
                    </button>
                  ))}
                </div>

                {/* Quest link */}
                <select
                  value={selectedQuestId}
                  onChange={(e) => setSelectedQuestId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value="">不绑定任务（自由专注）</option>
                  {openQuests.map((q) => (
                    <option key={q.id} value={q.id}>{q.title}</option>
                  ))}
                </select>

                {/* Ambient */}
                <div className="grid grid-cols-4 gap-1.5">
                  {AMBIENTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAmbient(a.id)}
                      className="py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1"
                      style={{
                        background: ambient === a.id ? 'var(--accent-soft)' : 'var(--bg)',
                        color: ambient === a.id ? 'var(--accent)' : 'var(--text-muted)',
                        borderColor: ambient === a.id ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {a.id === 'none' ? <VolumeX size={11} /> : <Volume2 size={11} />}
                      {a.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const q = openQuests.find((x) => x.id === selectedQuestId);
                    startFocus({
                      durationMin: duration,
                      questId: q?.id,
                      questTitle: q?.title,
                      ambientSound: ambient,
                    });
                  }}
                  className="btn-accent w-full py-3 font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Swords size={16} /> 开启专注远征
                </button>
              </div>
            )}

            {active && (
              <div className="w-full flex gap-2">
                <button
                  type="button"
                  onClick={cancelFocus}
                  className="btn-subtle flex-1 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Square size={13} /> 提前撤退 (-8 HP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.stopAmbient();
                    finishFocus();
                  }}
                  className="btn-accent flex-1 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 size={14} /> {isFinished ? '领取战利品' : '提前结算(演示)'}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {isTwoCol && !active && (
            <div className="card-surface p-4 space-y-3">
              <div className="font-bold text-xs">远征配置</div>
              <div className="grid grid-cols-4 gap-2">
                {DURATIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDuration(m)}
                    className="py-2 rounded-xl text-xs font-bold border"
                    style={{
                      background: duration === m ? 'var(--accent)' : 'var(--bg)',
                      color: duration === m ? 'var(--accent-fg)' : 'var(--text)',
                      borderColor: duration === m ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    {m} min
                  </button>
                ))}
              </div>

              <select
                value={selectedQuestId}
                onChange={(e) => setSelectedQuestId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <option value="">不绑定任务（自由专注）</option>
                {openQuests.map((q) => (
                  <option key={q.id} value={q.id}>{q.title}</option>
                ))}
              </select>

              <div className="grid grid-cols-4 gap-1.5">
                {AMBIENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAmbient(a.id)}
                    className="py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1"
                    style={{
                      background: ambient === a.id ? 'var(--accent-soft)' : 'var(--bg)',
                      color: ambient === a.id ? 'var(--accent)' : 'var(--text-muted)',
                      borderColor: ambient === a.id ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    {a.id === 'none' ? <VolumeX size={11} /> : <Volume2 size={11} />}
                    {a.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  const q = openQuests.find((x) => x.id === selectedQuestId);
                  startFocus({
                    durationMin: duration,
                    questId: q?.id,
                    questTitle: q?.title,
                    ambientSound: ambient,
                  });
                }}
                className="btn-accent w-full py-2.5 font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Swords size={16} /> 开启专注远征
              </button>
            </div>
          )}

          {/* History */}
          <div className="card-surface p-3.5 space-y-2">
            <div className="font-bold text-xs">最近远征记录</div>
            {save.focusHistory.length === 0 ? (
              <div className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>还没有专注记录</div>
            ) : (
              <div className="space-y-1.5">
                {save.focusHistory.slice(0, 6).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-xs px-2.5 py-2 rounded-xl"
                    style={{ background: 'var(--bg)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{h.questTitle || '自由专注'}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {h.durationMin} min · {h.completed ? `伤害 ${h.damageDealt}` : '已撤退'}
                      </div>
                    </div>
                    {h.completed ? (
                      <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--accent)' }}>
                        +{h.xpEarned} XP
                      </span>
                    ) : (
                      <span className="text-[10px] text-red-500 shrink-0">未完成</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
