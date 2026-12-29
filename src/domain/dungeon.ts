import {
  aggregateBonuses,
  applyXpAndLevelUp,
  computeCompanionStage,
  evaluateAchievements,
  getHeroMaxHp,
  titleForLevel,
} from './balance';
import { BOSS_CATALOG, createEquipment } from './catalogs';
import { getFocusAbandonMessage, getFocusDoneMessage } from './persona';
import { ensureActivityLog, makeId } from './quests';
import type { ActiveFocus, FocusSession, LootResult, Rarity, SaveData } from './types';

export function startFocusSession(
  save: SaveData,
  params: {
    durationMin: number;
    questId?: string;
    questTitle?: string;
    ambientSound?: ActiveFocus['ambientSound'];
  },
  nowMs = Date.now()
): SaveData {
  const next: SaveData = structuredClone(save);
  const durationMin = Math.max(1, Math.min(180, Math.round(params.durationMin)));
  next.activeFocus = {
    id: makeId('foc'),
    startedAtMs: nowMs,
    endAtMs: nowMs + durationMin * 60 * 1000,
    durationMin,
    questId: params.questId,
    questTitle: params.questTitle,
    bossId: next.weeklyBoss.bossId,
    ambientSound: params.ambientSound ?? 'none',
  };
  return next;
}

export function getFocusRemainingMs(active: ActiveFocus | null, nowMs = Date.now()): number {
  if (!active) return 0;
  return Math.max(0, active.endAtMs - nowMs);
}

export function completeFocusSession(
  save: SaveData,
  todayKey: string,
  nowMs = Date.now(),
  rand: () => number = Math.random
): { save: SaveData; session: FocusSession; loot: LootResult } | null {
  if (!save.activeFocus) return null;
  const next: SaveData = structuredClone(save);
  const active = next.activeFocus!;
  const bonuses = aggregateBonuses(next);

  const mult = 1 + bonuses.focusBonusPct / 100;
  const xpEarned = Math.round(active.durationMin * 2.4 * (1 + bonuses.xpBonusPct / 100) * mult);
  const goldEarned = Math.round(active.durationMin * 1.4 * (1 + bonuses.goldBonusPct / 100) * mult);
  const damageDealt = Math.round(active.durationMin * 4.5 * mult);

  const lv = applyXpAndLevelUp(next.hero.level, next.hero.xp, xpEarned);
  next.hero.level = lv.level;
  next.hero.xp = lv.xp;
  next.hero.maxHp = getHeroMaxHp(next.hero.level);
  if (lv.levelsGained > 0) {
    next.hero.skillPoints += lv.levelsGained;
    next.hero.hp = next.hero.maxHp;
    next.hero.title = titleForLevel(next.hero.level);
  }
  next.hero.gold += goldEarned;
  next.hero.totalGoldEarned += goldEarned;
  next.hero.totalFocusMinutes += active.durationMin;
  next.hero.stats.FOC += Math.max(1, Math.round(active.durationMin / 15));
  next.companion.stage = computeCompanionStage(next.hero.level);
  next.companion.mood = Math.min(100, next.companion.mood + 5);

  const log = ensureActivityLog(next, todayKey);
  if (log.questsDone === 0 && log.focusMinutes === 0) {
    next.hero.streakDays += 1;
    next.hero.bestStreakDays = Math.max(next.hero.bestStreakDays, next.hero.streakDays);
  }
  log.focusMinutes += active.durationMin;
  log.xpEarned += xpEarned;
  log.goldEarned += goldEarned;

  let bossDefeatedNow = false;
  if (!next.weeklyBoss.defeated) {
    next.weeklyBoss.hp = Math.max(0, next.weeklyBoss.hp - damageDealt);
    if (next.weeklyBoss.hp === 0) {
      next.weeklyBoss.defeated = true;
      bossDefeatedNow = true;
      const bossDef = BOSS_CATALOG.find((b) => b.id === next.weeklyBoss.bossId);
      if (bossDef) {
        next.hero.gold += bossDef.rewardGold;
        next.hero.totalGoldEarned += bossDef.rewardGold;
      }
    }
  }

  let droppedItem;
  const dropChance = active.durationMin >= 45 ? 0.55 : active.durationMin >= 25 ? 0.35 : 0.18;
  if (bossDefeatedNow || rand() < dropChance) {
    const r = rand();
    const rarity: Rarity =
      active.durationMin >= 45 && r < 0.2 ? 'epic' : r < 0.5 ? 'rare' : 'common';
    droppedItem = createEquipment(undefined, rarity, new Date(nowMs).toISOString(), rand);
    next.hero.inventory.unshift(droppedItem);
  }

  const session: FocusSession = {
    id: active.id,
    startedAt: new Date(active.startedAtMs).toISOString(),
    endedAt: new Date(nowMs).toISOString(),
    durationMin: active.durationMin,
    questId: active.questId,
    questTitle: active.questTitle,
    bossId: active.bossId,
    completed: true,
    xpEarned,
    goldEarned,
    damageDealt,
    lootDropped: droppedItem?.name,
  };
  next.focusHistory.unshift(session);
  next.focusHistory = next.focusHistory.slice(0, 120);
  next.activeFocus = null;
  next.lastActiveDate = todayKey;

  const ach = evaluateAchievements(next);
  if (ach.unlockedIds.length > 0) {
    next.hero.unlockedAchievementIds.push(...ach.unlockedIds);
    next.hero.gold += ach.bonusGold;
    next.hero.totalGoldEarned += ach.bonusGold;
  }

  return {
    save: next,
    session,
    loot: {
      xpGained: xpEarned,
      goldGained: goldEarned + ach.bonusGold,
      statKey: 'FOC',
      statGain: Math.max(1, Math.round(active.durationMin / 15)),
      crit: false,
      leveledUp: lv.levelsGained > 0,
      newLevel: next.hero.level,
      levelsGained: lv.levelsGained,
      droppedItem,
      unlockedAchievements: ach.unlockedIds,
      bossDamage: damageDealt,
      bossDefeatedNow,
      message: getFocusDoneMessage(next.preferences.personaTone, rand),
    },
  };
}

export function abandonFocusSession(
  save: SaveData,
  nowMs = Date.now(),
  rand: () => number = Math.random
): { save: SaveData; hpPenalty: number; message: string } | null {
  if (!save.activeFocus) return null;
  const next: SaveData = structuredClone(save);
  const active = next.activeFocus!;
  const hpPenalty = 8;
  next.hero.hp = Math.max(10, next.hero.hp - hpPenalty);
  next.focusHistory.unshift({
    id: active.id,
    startedAt: new Date(active.startedAtMs).toISOString(),
    endedAt: new Date(nowMs).toISOString(),
    durationMin: active.durationMin,
    questId: active.questId,
    questTitle: active.questTitle,
    bossId: active.bossId,
    completed: false,
    xpEarned: 0,
    goldEarned: 0,
    damageDealt: 0,
  });
  next.activeFocus = null;
  return {
    save: next,
    hpPenalty,
    message: getFocusAbandonMessage(next.preferences.personaTone, rand),
  };
}
