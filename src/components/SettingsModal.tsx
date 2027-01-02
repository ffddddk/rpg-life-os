import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bug,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clonePeriodSlots,
  formatTermWeekBadge,
  PERIOD_PRESETS,
} from '../domain/academic';
import { exportBackupJson } from '../domain/migrations';
import { toLocalDateKey } from '../domain/dates';
import type { PeriodSlot, PersonaTone } from '../domain/types';
import { HOME_WIDGET_MAP } from '../registries/homeWidgetRegistry';
import { NAV_MAP } from '../registries/navRegistry';
import {
  DENSITIES,
  LAYOUT_PRESETS,
  PALETTES,
  RADII,
  TEXTURES,
  THEME_MODES,
} from '../registries/themeRegistry';
import { useGameStore } from '../state/useGameStore';
import { exportJsonFile, openInAppBrowser } from '../utils/native';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

type SettingsSection = 'layout' | 'academic' | 'persona' | 'portal' | 'data';

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const save = useGameStore((s) => s.save);
  const updatePreferences = useGameStore((s) => s.updatePreferences);
  const updateAcademicConfig = useGameStore((s) => s.updateAcademicConfig);
  const syncCourseTimesWithPeriods = useGameStore((s) => s.syncCourseTimesWithPeriods);
  const moveHomeWidget = useGameStore((s) => s.moveHomeWidget);
  const toggleHomeWidget = useGameStore((s) => s.toggleHomeWidget);
  const moveNavTab = useGameStore((s) => s.moveNavTab);
  const renameCompanion = useGameStore((s) => s.renameCompanion);
  const renameHero = useGameStore((s) => s.renameHero);
  const upsertPortalLink = useGameStore((s) => s.upsertPortalLink);
  const removePortalLink = useGameStore((s) => s.removePortalLink);
  const resetPreferences = useGameStore((s) => s.resetPreferences);
  const importFullBackup = useGameStore((s) => s.importFullBackup);
  const resetAllData = useGameStore((s) => s.resetAllData);
  const showToast = useGameStore((s) => s.showToast);

  const [section, setSection] = useState<SettingsSection>('layout');
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [heroInput, setHeroInput] = useState(save.hero.name);
  const [petInput, setPetInput] = useState(save.companion.name);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const p = save.preferences;

  const handleExport = async () => {
    const json = exportBackupJson(save);
    const name = `LifeRPG-backup-${toLocalDateKey()}.json`;
    const how = await exportJsonFile(name, json);
    showToast(how === 'shared' ? '已调起系统分享备份' : '备份 JSON 已下载', name, 'loot');
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      importFullBackup(text);
    } catch (err) {
      showToast('恢复失败', err instanceof Error ? err.message : '文件损坏', 'warn');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-3"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md sm:max-w-lg md:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border overflow-hidden animate-pop"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          paddingBottom: 'var(--safe-bottom)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h3 className="font-bold text-base">个性化与控制台设置</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full" style={{ background: 'var(--bg-subtle)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Section tabs */}
        <div className="grid grid-cols-5 gap-1 px-2.5 py-2 border-b text-[11px]" style={{ borderColor: 'var(--border)' }}>
          {[
            { id: 'layout', label: '外观' },
            { id: 'academic', label: '课表学期' },
            { id: 'persona', label: '偏好' },
            { id: 'portal', label: '传送门' },
            { id: 'data', label: '备份' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id as SettingsSection)}
              className="py-1.5 rounded-xl font-semibold transition-colors whitespace-nowrap"
              style={{
                background: section === s.id ? 'var(--accent)' : 'transparent',
                color: section === s.id ? 'var(--accent-fg)' : 'var(--text-muted)',
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
          {section === 'layout' && (
            <>
              {/* Layout presets */}
              <div className="space-y-2">
                <div className="font-bold text-sm">首页布局预设</div>
                <div className="space-y-2">
                  {LAYOUT_PRESETS.map((lp) => {
                    const active = p.layoutPreset === lp.id;
                    return (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() => updatePreferences({ layoutPreset: lp.id })}
                        className="w-full text-left p-3 rounded-2xl border flex items-center justify-between transition-all"
                        style={{
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          background: active ? 'var(--accent-soft)' : 'var(--bg)',
                        }}
                      >
                        <div>
                          <div className="font-bold text-xs flex items-center gap-1.5">
                            {lp.name}
                            <span
                              className="text-[9px] px-1.5 py-0.5 rounded-full"
                              style={{ background: 'var(--bg-elevated)', color: 'var(--accent)' }}
                            >
                              {lp.badge}
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {lp.description}
                          </div>
                        </div>
                        <span
                          className="w-4 h-4 rounded-full border-2 shrink-0"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent)' : 'transparent',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Theme mode */}
              <div className="space-y-2">
                <div className="font-bold">明暗模式</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {THEME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePreferences({ themeMode: m.id })}
                      className="py-2 rounded-xl border font-semibold"
                      style={{
                        background: p.themeMode === m.id ? 'var(--accent)' : 'var(--bg)',
                        color: p.themeMode === m.id ? 'var(--accent-fg)' : 'var(--text)',
                        borderColor: p.themeMode === m.id ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Palettes */}
              <div className="space-y-2">
                <div className="font-bold">主题色盘</div>
                <div className="grid grid-cols-3 gap-2">
                  {PALETTES.map((pal) => {
                    const active = p.palette === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => updatePreferences({ palette: pal.id })}
                        className="flex items-center gap-2 p-2 rounded-xl border font-semibold"
                        style={{
                          borderColor: active ? pal.accent : 'var(--border)',
                          background: active ? 'var(--accent-soft)' : 'var(--bg)',
                        }}
                      >
                        <span className="w-4 h-4 rounded-full shrink-0" style={{ background: pal.accent }} />
                        <span>{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Texture */}
              <div className="space-y-2">
                <div className="font-bold">背景纹理</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TEXTURES.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => updatePreferences({ texture: tx.id })}
                      className="py-2 rounded-xl border font-semibold"
                      style={{
                        background: p.texture === tx.id ? 'var(--accent-soft)' : 'var(--bg)',
                        color: p.texture === tx.id ? 'var(--accent)' : 'var(--text)',
                        borderColor: p.texture === tx.id ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {tx.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Radius & Density */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="font-bold">卡片圆角</div>
                  <div className="flex flex-col gap-1">
                    {RADII.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => updatePreferences({ radius: r.id })}
                        className="py-1.5 px-2 rounded-lg border font-medium text-left"
                        style={{
                          background: p.radius === r.id ? 'var(--accent-soft)' : 'var(--bg)',
                          borderColor: p.radius === r.id ? 'var(--accent)' : 'var(--border)',
                          color: p.radius === r.id ? 'var(--accent)' : 'var(--text)',
                        }}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="font-bold">字号与密度</div>
                  <div className="flex flex-col gap-1">
                    {DENSITIES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => updatePreferences({ density: d.id })}
                        className="py-1.5 px-2 rounded-lg border font-medium text-left"
                        style={{
                          background: p.density === d.id ? 'var(--accent-soft)' : 'var(--bg)',
                          borderColor: p.density === d.id ? 'var(--accent)' : 'var(--border)',
                          color: p.density === d.id ? 'var(--accent)' : 'var(--text)',
                        }}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={resetPreferences}
                className="btn-subtle w-full py-2 font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={13} /> 恢复默认外观与布局
              </button>
            </>
          )}

          {section === 'academic' && (() => {
            const ac = p.academic;
            const todayKey = toLocalDateKey();
            const todayWeekBadge = formatTermWeekBadge(todayKey, ac);
            const updateSlot = (idx: number, patch: Partial<PeriodSlot>) => {
              const next = ac.periodSlots.map((s, i) => (i === idx ? { ...s, ...patch } : s));
              updateAcademicConfig({ periodSlots: next });
            };
            const removeSlot = (idx: number) => {
              if (ac.periodSlots.length <= 1) return;
              updateAcademicConfig({ periodSlots: ac.periodSlots.filter((_, i) => i !== idx) });
            };
            const addSlot = () => {
              const last = ac.periodSlots[ac.periodSlots.length - 1];
              const nextStart = last ? last.endPeriod + 1 : 1;
              const nextEnd = nextStart + 1;
              updateAcademicConfig({
                periodSlots: [
                  ...ac.periodSlots,
                  {
                    id: `${nextStart}-${nextEnd}`,
                    label: `${nextStart}-${nextEnd}节`,
                    startPeriod: nextStart,
                    endPeriod: nextEnd,
                    startTime: '20:00',
                    endTime: '21:40',
                  },
                ],
              });
            };

            return (
              <div className="space-y-4">
                {/* Semester week 1 */}
                <div className="p-3 rounded-2xl border space-y-2.5" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm">学期第一周设置</div>
                    {todayWeekBadge && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        今天 · {todayWeekBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    选择开学第 1 周的任意一天（自动对齐至该周周一），系统会持续计算后续所有日期的周次，并按课程周次（如 3-12周、8,12周）自动筛选显示。
                  </p>
                  <div className="grid grid-cols-[1fr_76px] gap-2">
                    <div>
                      <label className="text-[10px] font-semibold block mb-1" style={{ color: 'var(--text-muted)' }}>
                        第 1 周起始日（周一）
                      </label>
                      <input
                        type="date"
                        value={ac.semesterStartDate || ''}
                        onChange={(e) =>
                          updateAcademicConfig({ semesterStartDate: e.target.value || undefined })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border text-xs"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold block mb-1" style={{ color: 'var(--text-muted)' }}>
                        总周数
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={ac.totalWeeks}
                        onChange={(e) =>
                          updateAcademicConfig({
                            totalWeeks: Math.max(1, Math.min(30, Number(e.target.value) || 20)),
                          })
                        }
                        className="w-full px-2 py-2 rounded-xl border text-xs tabular-nums"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      />
                    </div>
                  </div>
                  {ac.semesterStartDate && (
                    <button
                      type="button"
                      onClick={() => updateAcademicConfig({ semesterStartDate: undefined })}
                      className="text-[10px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      清除第 1 周设置（显示全部周次课程）
                    </button>
                  )}
                </div>

                {/* Period time presets */}
                <div className="space-y-2">
                  <div className="font-bold text-sm">预设课程节次时间</div>
                  <div className="space-y-1.5">
                    {PERIOD_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          updateAcademicConfig({ periodSlots: clonePeriodSlots(preset.slots) });
                          showToast(`已切换为「${preset.name}」`, '可点下方按钮同步更新已有课程', 'info');
                        }}
                        className="w-full text-left p-2.5 rounded-xl border transition-colors"
                        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <div className="font-bold text-xs" style={{ color: 'var(--accent)' }}>
                          {preset.name}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {preset.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editable period rows */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">自定义各节时间</span>
                    <button
                      type="button"
                      onClick={addSlot}
                      className="text-[11px] font-semibold inline-flex items-center gap-1"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Plus size={12} /> 新增节次
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {ac.periodSlots.map((slot, idx) => (
                      <div
                        key={`${slot.id}_${idx}`}
                        className="flex items-center gap-1.5 p-2 rounded-xl border"
                        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <input
                          value={slot.label}
                          onChange={(e) => updateSlot(idx, { label: e.target.value })}
                          className="w-16 px-1.5 py-1 rounded-lg border text-[11px] font-bold shrink-0"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                        />
                        <input
                          type="time"
                          value={slot.startTime}
                          onChange={(e) => updateSlot(idx, { startTime: e.target.value })}
                          className="flex-1 min-w-0 px-1.5 py-1 rounded-lg border text-[11px] tabular-nums"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                        />
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>–</span>
                        <input
                          type="time"
                          value={slot.endTime}
                          onChange={(e) => updateSlot(idx, { endTime: e.target.value })}
                          className="flex-1 min-w-0 px-1.5 py-1 rounded-lg border text-[11px] tabular-nums"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                        />
                        <button
                          type="button"
                          onClick={() => removeSlot(idx)}
                          disabled={ac.periodSlots.length <= 1}
                          className="p-1 text-red-500 disabled:opacity-30 shrink-0"
                          aria-label="删除节次"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => syncCourseTimesWithPeriods()}
                    className="btn-accent w-full py-2.5 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw size={13} /> 同步更新已导入课程时间（保留原记录）
                  </button>
                </div>
              </div>
            );
          })()}

          {section === 'persona' && (
            <>
              {/* Names */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">玩家昵称</label>
                  <input
                    value={heroInput}
                    onChange={(e) => setHeroInput(e.target.value)}
                    onBlur={() => renameHero(heroInput)}
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">伙伴昵称</label>
                  <input
                    value={petInput}
                    onChange={(e) => setPetInput(e.target.value)}
                    onBlur={() => renameCompanion(petInput)}
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
              </div>

              {/* Persona tone */}
              <div className="space-y-1.5">
                <div className="font-bold">系统文案语气</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'cozy', label: '治愈系' },
                    { id: 'buddy', label: '幽默搭子' },
                    { id: 'system', label: '硬核系统' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updatePreferences({ personaTone: t.id as PersonaTone })}
                      className="py-2 rounded-xl border font-semibold"
                      style={{
                        background: p.personaTone === t.id ? 'var(--accent)' : 'var(--bg)',
                        color: p.personaTone === t.id ? 'var(--accent-fg)' : 'var(--text)',
                        borderColor: p.personaTone === t.id ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Schedule settings */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold block mb-1">一周起始</label>
                  <select
                    value={p.weekStart}
                    onChange={(e) => updatePreferences({ weekStart: Number(e.target.value) as 0 | 1 })}
                    className="w-full px-2 py-2 rounded-xl border"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    <option value={1}>周一</option>
                    <option value={0}>周日</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">日程开始</label>
                  <select
                    value={p.dayStartHour}
                    onChange={(e) => updatePreferences({ dayStartHour: Number(e.target.value) })}
                    className="w-full px-2 py-2 rounded-xl border"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    {[5, 6, 7, 8, 9].map((h) => <option key={h} value={h}>{h}:00</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">日程结束</label>
                  <select
                    value={p.dayEndHour}
                    onChange={(e) => updatePreferences({ dayEndHour: Number(e.target.value) })}
                    className="w-full px-2 py-2 rounded-xl border"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    {[20, 21, 22, 23].map((h) => <option key={h} value={h}>{h}:00</option>)}
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                {[
                  { key: 'soundEnabled', label: '合成音效与白噪音' },
                  { key: 'hapticsEnabled', label: '按键与完成震动反馈' },
                  { key: 'autoUseFreezeTicket', label: '漏打一天自动使用豁免券' },
                  { key: 'showNavLabels', label: '显示底部快捷栏文字' },
                  { key: 'showCompletedInSchedule', label: '在时间轴显示已完成安排' },
                ].map((item) => {
                  const val = p[item.key as keyof typeof p] as boolean;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => updatePreferences({ [item.key]: !val })}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border"
                      style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <span className="font-medium">{item.label}</span>
                      <span
                        className="w-9 h-5 rounded-full p-0.5 transition-colors flex items-center"
                        style={{ background: val ? 'var(--accent)' : 'var(--border)' }}
                      >
                        <span
                          className="w-4 h-4 rounded-full bg-white shadow transition-transform"
                          style={{ transform: val ? 'translateX(16px)' : 'translateX(0)' }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Home widgets ordering & toggle */}
              <div className="space-y-1.5">
                <div className="font-bold">首页模块显隐与顺序</div>
                <div className="space-y-1.5">
                  {p.homeWidgetOrder.map((id, idx) => {
                    const meta = HOME_WIDGET_MAP.get(id);
                    if (!meta) return null;
                    const hidden = p.hiddenHomeWidgets.includes(id);
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl border"
                        style={{ background: 'var(--bg)', borderColor: 'var(--border)', opacity: hidden ? 0.55 : 1 }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold">{meta.label}</div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveHomeWidget(id, -1)} disabled={idx === 0} className="p-1 rounded disabled:opacity-30">
                            <ArrowUp size={13} />
                          </button>
                          <button type="button" onClick={() => moveHomeWidget(id, 1)} disabled={idx === p.homeWidgetOrder.length - 1} className="p-1 rounded disabled:opacity-30">
                            <ArrowDown size={13} />
                          </button>
                          <button type="button" onClick={() => toggleHomeWidget(id)} className="p-1 rounded" style={{ color: hidden ? 'var(--text-muted)' : 'var(--accent)' }}>
                            {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom nav ordering */}
              <div className="space-y-1.5">
                <div className="font-bold">底部快捷栏排序（日程固定首位）</div>
                <div className="space-y-1.5">
                  {p.navOrder.map((id, idx) => {
                    const meta = NAV_MAP.get(id);
                    if (!meta) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl border"
                        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <span className="font-semibold">{meta.label}</span>
                        {id === 'home' ? (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>固定</span>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => moveNavTab(id, -1)} disabled={idx <= 1} className="p-1 rounded disabled:opacity-30">
                              <ArrowUp size={13} />
                            </button>
                            <button type="button" onClick={() => moveNavTab(id, 1)} disabled={idx === p.navOrder.length - 1} className="p-1 rounded disabled:opacity-30">
                              <ArrowDown size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {section === 'portal' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl leading-relaxed" style={{ background: 'var(--accent-soft)', color: 'var(--text)' }}>
                点击传送门会通过 <strong>Chrome Custom Tabs</strong> 在 App 内直接打开网页（保留 Google 登录态，点关闭一键返回），不会影响离线核心功能。
              </div>

              {p.portalLinks.map((link) => (
                <div key={link.id} className="p-3 rounded-xl border space-y-1.5" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm truncate">{link.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openInAppBrowser(link.url)}
                        className="btn-soft px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink size={11} /> 打开
                      </button>
                      {!link.isPrimary && (
                        <button
                          type="button"
                          onClick={() => removePortalLink(link.id)}
                          className="p-1 text-red-500"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {link.url}
                  </div>
                </div>
              ))}

              <div className="p-3 rounded-xl border space-y-2" style={{ borderColor: 'var(--border)' }}>
                <div className="font-bold">新增快捷传送门</div>
                <input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="名称（如 教务系统 / GitHub）"
                  className="w-full px-2.5 py-2 rounded-xl border"
                  style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
                <input
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="网址（如 https://antigravity.google.com）"
                  className="w-full px-2.5 py-2 rounded-xl border"
                  style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLabel.trim() || !newUrl.trim()) return;
                    upsertPortalLink({
                      id: `portal_${Date.now().toString(36)}`,
                      label: newLabel.trim(),
                      url: newUrl.trim(),
                    });
                    setNewLabel('');
                    setNewUrl('');
                  }}
                  className="btn-accent w-full py-2 font-bold inline-flex items-center justify-center gap-1"
                >
                  <Plus size={14} /> 添加书签
                </button>
              </div>
            </div>
          )}

          {section === 'data' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="btn-accent py-2.5 font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Download size={14} /> 导出备份
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="btn-soft py-2.5 font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Upload size={14} /> 导入恢复
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleRestoreFile(f);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Diagnostics viewer */}
              <div className="p-3 rounded-xl border space-y-2" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between">
                  <span className="font-bold inline-flex items-center gap-1.5">
                    <Bug size={14} style={{ color: 'var(--accent)' }} /> 诊断日志（Schema v{save.schemaVersion}）
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const text = JSON.stringify({ version: '1.6.0', schema: save.schemaVersion, logs: save.diagnostics }, null, 2);
                      navigator.clipboard?.writeText(text).catch(() => {});
                      showToast('诊断日志已复制', undefined, 'info');
                    }}
                    className="inline-flex items-center gap-1 font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Copy size={11} /> 复制
                  </button>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {save.diagnostics.length === 0 ? (
                    <div>暂无异常记录</div>
                  ) : (
                    save.diagnostics.slice(0, 12).map((d) => (
                      <div key={d.id} className="truncate">
                        [{d.level.toUpperCase()}] {d.message}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('确定清空当前所有进度并恢复初始存档吗？建议先导出备份。')) {
                    resetAllData();
                    onClose();
                  }
                }}
                className="w-full py-2.5 rounded-xl border border-red-500/40 text-red-500 font-semibold"
              >
                重置全部存档数据
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
