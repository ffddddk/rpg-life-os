import { useState } from 'react';
import { Award, RotateCcw, Shield, Sparkles, Trophy } from 'lucide-react';
import { Heatmap } from '../components/Heatmap';
import { RadarChart } from '../components/RadarChart';
import { getEffectiveStats, xpRequiredForLevel } from '../domain/balance';
import { ACHIEVEMENTS, RARITY_META, SKILL_TREE, STAT_META } from '../domain/catalogs';
import type { EquipSlot } from '../domain/types';
import { useGameStore } from '../state/useGameStore';
import { useViewport } from '../utils/useViewport';

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '武器',
  armor: '防具',
  accessory: '饰品',
  charm: '挂件',
};

export function HeroPage() {
  const save = useGameStore((s) => s.save);
  const unlockSkill = useGameStore((s) => s.unlockSkill);
  const resetSkills = useGameStore((s) => s.resetSkills);
  const equipItem = useGameStore((s) => s.equipItem);
  const unequipSlot = useGameStore((s) => s.unequipSlot);

  const [tab, setTab] = useState<'stats' | 'skills' | 'gear' | 'ach'>('stats');
  const effectiveStats = getEffectiveStats(save);
  const xpNeed = xpRequiredForLevel(save.hero.level);
  const viewport = useViewport();
  const isRail = viewport.navMode === 'rail';

  return (
    <div className={`px-3.5 sm:px-4 pt-3 ${isRail ? 'pb-8' : 'pb-24'} space-y-3 swipe-lock-page`}>
      {/* Hero Header */}
      <div className="card-surface p-4 flex items-center gap-3">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-extrabold shrink-0"
          style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          Lv.{save.hero.level}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-base truncate">{save.hero.name}</h1>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {save.hero.title}
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round((save.hero.xp / xpNeed) * 100))}%`, background: 'var(--accent)' }} />
          </div>
          <div className="flex justify-between text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
            <span>经验 {save.hero.xp}/{xpNeed}</span>
            <span>可用技能点：{save.hero.skillPoints}</span>
          </div>
        </div>
      </div>

      {/* Sub tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl border" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}>
        {[
          { id: 'stats', label: '雷达' },
          { id: 'skills', label: '技能树' },
          { id: 'gear', label: '装备' },
          { id: 'ach', label: '成就' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className="py-1.5 rounded-xl text-xs font-bold"
            style={{
              background: tab === t.id ? 'var(--bg-elevated)' : 'transparent',
              color: tab === t.id ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start animate-pop">
          <div className="card-surface p-3.5">
            <RadarChart stats={effectiveStats} />
            <div className="grid grid-cols-3 gap-2 mt-2">
              {Object.values(STAT_META).map((m) => (
                <div key={m.key} className="p-2 rounded-xl text-center" style={{ background: 'var(--bg)' }}>
                  <div className="text-[10px] font-semibold" style={{ color: m.color }}>{m.label}</div>
                  <div className="text-base font-extrabold tabular-nums">{effectiveStats[m.key]}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-3.5 space-y-2.5">
            <div className="font-bold text-xs flex items-center gap-1.5">
              <Sparkles size={14} style={{ color: 'var(--accent)' }} /> 活跃热力图与生涯统计
            </div>
            <Heatmap activityByDate={save.activityByDate} />
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl" style={{ background: 'var(--bg)' }}>
                <div className="text-sm font-extrabold">{save.hero.totalQuestsCompleted}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>累计完成</div>
              </div>
              <div className="p-2 rounded-xl" style={{ background: 'var(--bg)' }}>
                <div className="text-sm font-extrabold">{save.hero.bestStreakDays} 天</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最长连胜</div>
              </div>
              <div className="p-2 rounded-xl" style={{ background: 'var(--bg)' }}>
                <div className="text-sm font-extrabold">{save.hero.totalGoldEarned}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>累计金币</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'skills' && (
        <div className="space-y-3 animate-pop">
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-bold">可用技能点：{save.hero.skillPoints}</span>
            <button type="button" onClick={resetSkills} className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--text-muted)' }}>
              <RotateCcw size={12} /> 免费洗点
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
          {[
            { branch: 'scholar', title: '学者系（经验与暴击）' },
            { branch: 'ascetic', title: '苦行系（连胜与专注）' },
            { branch: 'adventurer', title: '冒险家系（金币与掉宝）' },
          ].map((b) => (
            <div key={b.branch} className="card-surface p-3 space-y-2">
              <div className="font-bold text-xs">{b.title}</div>
              {SKILL_TREE.filter((s) => s.branch === b.branch).map((node) => {
                const unlocked = save.hero.unlockedSkillIds.includes(node.id);
                const reqMet = !node.requires || save.hero.unlockedSkillIds.includes(node.requires);
                return (
                  <div
                    key={node.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border"
                    style={{
                      background: unlocked ? 'var(--accent-soft)' : 'var(--bg)',
                      borderColor: unlocked ? 'var(--accent)' : 'var(--border)',
                      opacity: reqMet || unlocked ? 1 : 0.55,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs">{node.name}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{node.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={unlocked || !reqMet}
                      onClick={() => unlockSkill(node.id)}
                      className={`px-2.5 py-1 text-[11px] font-bold shrink-0 ${unlocked ? 'btn-soft' : 'btn-accent'} disabled:opacity-45`}
                    >
                      {unlocked ? '已点亮' : `${node.cost} 点`}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          </div>
        </div>
      )}

      {tab === 'gear' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start animate-pop">
          <div className="card-surface p-3 space-y-2">
            <div className="font-bold text-xs flex items-center gap-1.5">
              <Shield size={14} style={{ color: 'var(--accent)' }} /> 已穿戴装备
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {(['weapon', 'armor', 'accessory', 'charm'] as EquipSlot[]).map((slot) => {
                const eqId = save.hero.equipped[slot];
                const item = save.hero.inventory.find((i) => i.id === eqId);
                return (
                  <div
                    key={slot}
                    className="p-2.5 rounded-xl border space-y-1"
                    style={{ background: 'var(--bg)', borderColor: item ? RARITY_META[item.rarity].color : 'var(--border)' }}
                  >
                    <div className="flex justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{SLOT_LABELS[slot]}</span>
                      {item && (
                        <button type="button" onClick={() => unequipSlot(slot)} className="text-red-400">
                          卸下
                        </button>
                      )}
                    </div>
                    {item ? (
                      <>
                        <div className="font-bold text-xs truncate" style={{ color: RARITY_META[item.rarity].color }}>
                          {item.name}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          +{item.statBonus} {STAT_META[item.stat].label} · +{item.xpBonusPct}%XP
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] py-1" style={{ color: 'var(--text-muted)' }}>空槽位</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card-surface p-3 space-y-2">
            <div className="font-bold text-xs">背包物品（{save.hero.inventory.length}）</div>
            {save.hero.inventory.map((item) => {
              const isEquipped = save.hero.equipped[item.slot] === item.id;
              return (
                <div key={item.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs" style={{ color: RARITY_META[item.rarity].color }}>{item.name}</span>
                      <span className="text-[9px] px-1 rounded" style={{ background: 'var(--bg-subtle)' }}>{RARITY_META[item.rarity].label}</span>
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {SLOT_LABELS[item.slot]} · +{item.statBonus} {STAT_META[item.stat].label} · +{item.xpBonusPct}%XP / +{item.goldBonusPct}%G
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isEquipped}
                    onClick={() => equipItem(item.id)}
                    className={`px-2.5 py-1 text-[11px] font-bold shrink-0 ${isEquipped ? 'btn-subtle' : 'btn-soft'}`}
                  >
                    {isEquipped ? '穿戴中' : '装备'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'ach' && (
        <div className="card-surface p-3.5 space-y-2.5 animate-pop">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold inline-flex items-center gap-1.5">
              <Trophy size={14} style={{ color: 'var(--accent)' }} /> 成就勋章墙
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {save.hero.unlockedAchievementIds.length}/{ACHIEVEMENTS.length}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = save.hero.unlockedAchievementIds.includes(a.id);
              return (
                <div
                  key={a.id}
                  className="p-2.5 rounded-xl border space-y-1"
                  style={{
                    background: unlocked ? 'var(--accent-soft)' : 'var(--bg)',
                    borderColor: unlocked ? 'var(--accent)' : 'var(--border)',
                    opacity: unlocked ? 1 : 0.58,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{a.icon}</span>
                    <span className="text-[10px] font-bold inline-flex items-center gap-0.5 text-amber-600">
                      <Award size={10} /> {a.rewardGold}G
                    </span>
                  </div>
                  <div className="font-bold text-xs">{a.name}</div>
                  <div className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {a.description}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
