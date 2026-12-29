import { getTermWeekNumber, isCourseActiveInWeek } from './academic';
import {
  aggregateBonuses,
  applyXpAndLevelUp,
  computeCompanionStage,
  computeStreakBonusPct,
  DIFFICULTY_META,
  evaluateAchievements,
  getHeroMaxHp,
  titleForLevel,
} from './balance';
import { BOSS_CATALOG, createEquipment } from './catalogs';
import { diffDays, getWeekday, getWeekKey, parseTimeToMinutes } from './dates';
import { getCompleteMessage } from './persona';
import type {
  AcademicConfig,
  ActivityLog,
  Difficulty,
  LootResult,
  PaletteId,
  Quest,
  QuestKind,
  Rarity,
  SaveData,
  StatKey,
} from './types';

export interface CreateQuestInput {
  title: string;
  description?: string;
  kind: QuestKind;
  difficulty: Difficulty;
  stat: StatKey;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  repeatDays?: number[];
  activeWeeks?: number[];
  teacher?: string;
  periodRange?: { start: number; end: number };
  tag?: string;
  color?: PaletteId;
  subtasks?: string[];
}

export function makeId(prefix = 'q'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createQuest(input: CreateQuestInput, nowIso = new Date().toISOString()): Quest {
  return {
    id: makeId('q'),
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    kind: input.kind,
    difficulty: input.difficulty,
    stat: input.stat,
    dueDate: input.dueDate || undefined,
    startTime: input.startTime || undefined,
    endTime: input.endTime || undefined,
    location: input.location?.trim() || undefined,
    repeatDays: input.repeatDays && input.repeatDays.length > 0 ? [...new Set(input.repeatDays)].sort() : undefined,
    activeWeeks:
      input.activeWeeks && input.activeWeeks.length > 0
        ? [...new Set(input.activeWeeks)].sort((a, b) => a - b)
        : undefined,
    teacher: input.teacher?.trim() || undefined,
    periodRange: input.periodRange ? { start: input.periodRange.start, end: input.periodRange.end } : undefined,
    tag: input.tag?.trim() || undefined,
    color: input.color,
    subtasks: (input.subtasks || [])
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title) => ({ id: makeId('sub'), title, done: false })),
    completed: false,
    streak: 0,
    createdAt: nowIso,
  };
}

export function isQuestCompletedOnDate(quest: Quest, dateKey: string): boolean {
  if (quest.kind === 'daily') {
    return quest.lastCompletedDate === dateKey;
  }
  return quest.completed;
}

/** Determine whether a quest applies to a specific calendar date */
export function isQuestOnDate(quest: Quest, dateKey: string, academic?: AcademicConfig): boolean {
  const wd = getWeekday(dateKey);
  if (quest.kind === 'daily') {
    if (quest.repeatDays && quest.repeatDays.length > 0) {
      if (!quest.repeatDays.includes(wd)) return false;
    }
    if (quest.activeWeeks && quest.activeWeeks.length > 0 && academic?.semesterStartDate) {
      const weekNum = getTermWeekNumber(dateKey, academic.semesterStartDate);
      return isCourseActiveInWeek(quest.activeWeeks, weekNum);
    }
    return true;
  }
  if (quest.dueDate) {
    return quest.dueDate === dateKey;
  }
  return false;
}

/** Scheduled items with startTime for Day / Week timetable views */
export function getScheduledQuestsForDate(
  quests: Quest[],
  dateKey: string,
  includeCompleted = true,
  academic?: AcademicConfig
): Quest[] {
  return quests
    .filter((q) => Boolean(q.startTime) && isQuestOnDate(q, dateKey, academic))
    .filter((q) => includeCompleted || !isQuestCompletedOnDate(q, dateKey))
    .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0));
}

/** Unscheduled todos relevant for today (side/main due today or without dueDate, or dailies without time) */
export function getUnscheduledTodayQuests(
  quests: Quest[],
  todayKey: string,
  academic?: AcademicConfig
): Quest[] {
  return quests.filter((q) => {
    if (q.startTime) return false;
    if (q.kind === 'daily') return isQuestOnDate(q, todayKey, academic);
    if (q.completed) return q.completedAt?.slice(0, 10) === todayKey;
    return !q.dueDate || q.dueDate <= todayKey;
  });
}

export function ensureActivityLog(save: SaveData, dateKey: string): ActivityLog {
  if (!save.activityByDate[dateKey]) {
    save.activityByDate[dateKey] = {
      date: dateKey,
      questsDone: 0,
      focusMinutes: 0,
      xpEarned: 0,
      goldEarned: 0,
    };
  }
  return save.activityByDate[dateKey];
}

function rollLootRarity(rand: () => number, boosted: boolean): Rarity {
  const r = rand();
  if (boosted) {
    if (r < 0.08) return 'legendary';
    if (r < 0.28) return 'epic';
    if (r < 0.65) return 'rare';
    return 'common';
  }
  if (r < 0.02) return 'legendary';
  if (r < 0.12) return 'epic';
  if (r < 0.38) return 'rare';
  return 'common';
}

export function completeQuestInSave(
  save: SaveData,
  questId: string,
  todayKey: string,
  nowIso = new Date().toISOString(),
  rand: () => number = Math.random
): { save: SaveData; loot: LootResult } | null {
  const next: SaveData = structuredClone(save);
  const quest = next.quests.find((q) => q.id === questId);
  if (!quest) return null;
  if (isQuestCompletedOnDate(quest, todayKey)) return null;

  const meta = DIFFICULTY_META[quest.difficulty];
  const bonuses = aggregateBonuses(next);
  const streakPct = computeStreakBonusPct(next.hero.streakDays, bonuses.streakBonusPct);
  const crit = rand() < bonuses.critChance;
  const critMult = crit ? 1.5 : 1;

  const xpGained = Math.round(meta.xp * (1 + (bonuses.xpBonusPct + streakPct) / 100) * critMult);
  const goldGained = Math.round(meta.gold * (1 + bonuses.goldBonusPct / 100) * critMult);
  const statGain = meta.statGain;

  // Update quest
  if (quest.kind === 'daily') {
    const yesterday = quest.lastCompletedDate ? diffDays(quest.lastCompletedDate, todayKey) : 999;
    quest.streak = yesterday === 1 || yesterday === 0 ? quest.streak + 1 : 1;
    quest.lastCompletedDate = todayKey;
  } else {
    quest.completed = true;
    quest.completedAt = nowIso;
    quest.streak = 1;
  }

  // Update hero streak on first completion today
  const log = ensureActivityLog(next, todayKey);
  const firstActionToday = log.questsDone === 0 && log.focusMinutes === 0;
  if (firstActionToday && next.hero.streakDays === 0) {
    next.hero.streakDays = 1;
  } else if (firstActionToday) {
    next.hero.streakDays += 1;
  }
  if (next.hero.streakDays > next.hero.bestStreakDays) {
    next.hero.bestStreakDays = next.hero.streakDays;
  }

  // Apply XP / level / stats / gold
  const lvResult = applyXpAndLevelUp(next.hero.level, next.hero.xp, xpGained);
  next.hero.level = lvResult.level;
  next.hero.xp = lvResult.xp;
  next.hero.maxHp = getHeroMaxHp(next.hero.level);
  if (lvResult.levelsGained > 0) {
    next.hero.skillPoints += lvResult.levelsGained;
    next.hero.hp = next.hero.maxHp;
    next.hero.title = titleForLevel(next.hero.level);
  }
  next.hero.gold += goldGained;
  next.hero.totalGoldEarned += goldGained;
  next.hero.totalQuestsCompleted += 1;
  next.hero.stats[quest.stat] += statGain;
  next.companion.stage = computeCompanionStage(next.hero.level);
  next.companion.mood = Math.min(100, next.companion.mood + 3);

  // Weekly Boss damage
  let bossDamage = 0;
  let bossDefeatedNow = false;
  if (!next.weeklyBoss.defeated) {
    bossDamage = Math.round(meta.damage * critMult);
    next.weeklyBoss.hp = Math.max(0, next.weeklyBoss.hp - bossDamage);
    if (next.weeklyBoss.hp === 0) {
      next.weeklyBoss.defeated = true;
      bossDefeatedNow = true;
      const bossDef = BOSS_CATALOG.find((b) => b.id === next.weeklyBoss.bossId);
      if (bossDef) {
        next.hero.gold += bossDef.rewardGold;
        next.hero.totalGoldEarned += bossDef.rewardGold;
        const bossLv = applyXpAndLevelUp(next.hero.level, next.hero.xp, bossDef.rewardXp);
        next.hero.level = bossLv.level;
        next.hero.xp = bossLv.xp;
        if (bossLv.levelsGained > 0) {
          lvResult.levelsGained += bossLv.levelsGained;
          next.hero.skillPoints += bossLv.levelsGained;
          next.hero.title = titleForLevel(next.hero.level);
        }
      }
    }
  }

  // Equipment drop chance
  let droppedItem;
  const dropChance = quest.difficulty === 'S' ? 0.45 : quest.difficulty === 'A' ? 0.25 : 0.1;
  if (bossDefeatedNow || rand() < dropChance) {
    const rarity = rollLootRarity(rand, bossDefeatedNow || quest.difficulty === 'S');
    droppedItem = createEquipment(undefined, rarity, nowIso, rand);
    next.hero.inventory.unshift(droppedItem);
  }

  // Activity log
  log.questsDone += 1;
  log.xpEarned += xpGained;
  log.goldEarned += goldGained;

  // Achievements
  const ach = evaluateAchievements(next);
  if (ach.unlockedIds.length > 0) {
    next.hero.unlockedAchievementIds.push(...ach.unlockedIds);
    next.hero.gold += ach.bonusGold;
    next.hero.totalGoldEarned += ach.bonusGold;
  }

  next.lastActiveDate = todayKey;

  return {
    save: next,
    loot: {
      xpGained,
      goldGained: goldGained + ach.bonusGold,
      statKey: quest.stat,
      statGain,
      crit,
      leveledUp: lvResult.levelsGained > 0,
      newLevel: next.hero.level,
      levelsGained: lvResult.levelsGained,
      droppedItem,
      unlockedAchievements: ach.unlockedIds,
      bossDamage,
      bossDefeatedNow,
      message: getCompleteMessage(next.preferences.personaTone, crit, rand),
    },
  };
}

export function uncompleteQuestInSave(
  save: SaveData,
  questId: string,
  todayKey: string
): SaveData | null {
  const next: SaveData = structuredClone(save);
  const quest = next.quests.find((q) => q.id === questId);
  if (!quest || !isQuestCompletedOnDate(quest, todayKey)) return null;

  const meta = DIFFICULTY_META[quest.difficulty];
  if (quest.kind === 'daily') {
    quest.lastCompletedDate = undefined;
    quest.streak = Math.max(0, quest.streak - 1);
  } else {
    quest.completed = false;
    quest.completedAt = undefined;
  }
  next.hero.xp = Math.max(0, next.hero.xp - meta.xp);
  next.hero.gold = Math.max(0, next.hero.gold - meta.gold);
  next.hero.stats[quest.stat] = Math.max(1, next.hero.stats[quest.stat] - meta.statGain);
  next.hero.totalQuestsCompleted = Math.max(0, next.hero.totalQuestsCompleted - 1);
  const log = ensureActivityLog(next, todayKey);
  log.questsDone = Math.max(0, log.questsDone - 1);
  log.xpEarned = Math.max(0, log.xpEarned - meta.xp);
  log.goldEarned = Math.max(0, log.goldEarned - meta.gold);
  return next;
}

/** Handles daily rollover, streak freeze tickets, and weekly Boss rotation */
export function runDailyRollover(save: SaveData, todayKey: string): SaveData {
  const next: SaveData = structuredClone(save);
  const gap = diffDays(next.lastActiveDate, todayKey);

  if (gap > 0) {
    next.companion.petCountToday = 0;

    // Check missed days (gap >= 2 means at least 1 full day without any activity)
    if (gap >= 2 && next.hero.streakDays > 0) {
      const yesterdayKey = (() => {
        const d = new Date(
          Number(todayKey.slice(0, 4)),
          Number(todayKey.slice(5, 7)) - 1,
          Number(todayKey.slice(8, 10))
        );
        d.setDate(d.getDate() - 1);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      })();

      if (gap === 2 && next.preferences.autoUseFreezeTicket && next.hero.freezeTickets > 0) {
        next.hero.freezeTickets -= 1;
        next.streakUsedFreezeOn = yesterdayKey;
        next.lastEventMessage = '昨日未打卡，已自动消耗 1 张摸鱼豁免券保住连胜！';
      } else {
        next.hero.streakDays = 0;
        next.companion.mood = Math.max(30, next.companion.mood - 12);
        next.lastEventMessage = '新的一天重新起航，完成 1 个任务就能点亮连胜火焰。';
      }
    }

    // Small daily HP recovery
    next.hero.hp = Math.min(next.hero.maxHp, next.hero.hp + 15);
    next.lastActiveDate = todayKey;
  }

  // Rotate weekly Boss if week changed
  const thisWeek = getWeekKey(todayKey);
  if (next.weeklyBoss.weekKey !== thisWeek) {
    const idx = Math.abs(thisWeek.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % BOSS_CATALOG.length;
    const bossDef = BOSS_CATALOG[idx];
    next.weeklyBoss = {
      weekKey: thisWeek,
      bossId: bossDef.id,
      hp: bossDef.maxHp,
      maxHp: bossDef.maxHp,
      defeated: false,
    };
  }

  return next;
}
