import { ACHIEVEMENTS, SKILL_TREE } from './catalogs';
import type { Difficulty, EquipmentItem, SaveData, StatKey } from './types';

export const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; short: string; xp: number; gold: number; statGain: number; damage: number; color: string }
> = {
  D: { label: '微习惯 (5min)', short: 'D', xp: 15, gold: 8, statGain: 1, damage: 12, color: '#78716c' },
  C: { label: '常规任务', short: 'C', xp: 30, gold: 16, statGain: 1, damage: 24, color: '#10b981' },
  B: { label: '中等挑战', short: 'B', xp: 55, gold: 30, statGain: 2, damage: 45, color: '#3b82f6' },
  A: { label: '高难突破', short: 'A', xp: 95, gold: 55, statGain: 3, damage: 75, color: '#8b5cf6' },
  S: { label: '里程碑', short: 'S', xp: 160, gold: 100, statGain: 4, damage: 120, color: '#f59e0b' },
};

export function xpRequiredForLevel(level: number): number {
  const safeLv = Math.max(1, Math.floor(level));
  return Math.round(100 * Math.pow(safeLv, 1.38));
}

export function getHeroMaxHp(level: number): number {
  return 100 + Math.max(0, level - 1) * 10;
}

export interface AggregatedBonuses {
  xpBonusPct: number;
  goldBonusPct: number;
  streakBonusPct: number;
  focusBonusPct: number;
  critChance: number;
  statBonuses: Record<StatKey, number>;
}

export function getEquippedItems(save: SaveData): EquipmentItem[] {
  const ids = new Set(Object.values(save.hero.equipped).filter(Boolean) as string[]);
  return save.hero.inventory.filter((item) => ids.has(item.id));
}

export function aggregateBonuses(save: SaveData): AggregatedBonuses {
  const result: AggregatedBonuses = {
    xpBonusPct: 0,
    goldBonusPct: 0,
    streakBonusPct: 0,
    focusBonusPct: 0,
    critChance: 0.08,
    statBonuses: { INT: 0, STR: 0, FOC: 0, CHR: 0, CRT: 0, DIS: 0 },
  };

  for (const id of save.hero.unlockedSkillIds) {
    const node = SKILL_TREE.find((s) => s.id === id);
    if (!node) continue;
    result.xpBonusPct += node.xpBonusPct ?? 0;
    result.goldBonusPct += node.goldBonusPct ?? 0;
    result.streakBonusPct += node.streakBonusPct ?? 0;
    result.focusBonusPct += node.focusBonusPct ?? 0;
    result.critChance += node.critChanceBonus ?? 0;
    if (node.statBoost) {
      for (const [k, v] of Object.entries(node.statBoost)) {
        result.statBonuses[k as StatKey] += v ?? 0;
      }
    }
  }

  for (const item of getEquippedItems(save)) {
    result.xpBonusPct += item.xpBonusPct;
    result.goldBonusPct += item.goldBonusPct;
    result.statBonuses[item.stat] += item.statBonus;
  }

  result.critChance = Math.min(0.45, result.critChance);
  return result;
}

export function getEffectiveStats(save: SaveData): Record<StatKey, number> {
  const bonuses = aggregateBonuses(save);
  return {
    INT: save.hero.stats.INT + bonuses.statBonuses.INT,
    STR: save.hero.stats.STR + bonuses.statBonuses.STR,
    FOC: save.hero.stats.FOC + bonuses.statBonuses.FOC,
    CHR: save.hero.stats.CHR + bonuses.statBonuses.CHR,
    CRT: save.hero.stats.CRT + bonuses.statBonuses.CRT,
    DIS: save.hero.stats.DIS + bonuses.statBonuses.DIS,
  };
}

export function computeStreakBonusPct(streakDays: number, extraPct: number): number {
  const base = Math.min(45, Math.max(0, streakDays) * 3);
  return base + extraPct;
}

export function applyXpAndLevelUp(
  currentLevel: number,
  currentXp: number,
  xpGain: number
): { level: number; xp: number; levelsGained: number } {
  let level = Math.max(1, currentLevel);
  let xp = Math.max(0, currentXp + Math.round(xpGain));
  let levelsGained = 0;
  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
    levelsGained += 1;
  }
  return { level, xp, levelsGained };
}

export function titleForLevel(level: number): string {
  if (level >= 25) return '传说领主';
  if (level >= 18) return '星辉贤者';
  if (level >= 12) return '破晓指挥官';
  if (level >= 8) return '自律骑士';
  if (level >= 5) return '进阶旅人';
  if (level >= 3) return '见习冒险家';
  return '启程新手';
}

export function evaluateAchievements(save: SaveData): { unlockedIds: string[]; bonusGold: number } {
  const newly: string[] = [];
  let bonusGold = 0;
  for (const ach of ACHIEVEMENTS) {
    if (!save.hero.unlockedAchievementIds.includes(ach.id) && ach.check(save)) {
      newly.push(ach.id);
      bonusGold += ach.rewardGold;
    }
  }
  return { unlockedIds: newly, bonusGold };
}

export function computeCompanionStage(level: number): 1 | 2 | 3 | 4 {
  if (level >= 10) return 4;
  if (level >= 6) return 3;
  if (level >= 3) return 2;
  return 1;
}

export function getStageLabel(stage: 1 | 2 | 3 | 4): string {
  return stage === 1 ? '星蛋期' : stage === 2 ? '绒芽幼体' : stage === 3 ? '行者形态' : '星辉完全体';
}
