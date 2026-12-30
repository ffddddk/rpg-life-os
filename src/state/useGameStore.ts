import { create } from 'zustand';
import { normalizeToMonday, syncQuestsWithPeriodSlots } from '../domain/academic';
import { DECOR_CATALOG, SKILL_TREE } from '../domain/catalogs';
import { toLocalDateKey } from '../domain/dates';
import { abandonFocusSession, completeFocusSession, startFocusSession } from '../domain/dungeon';
import { applyMergeDraftsToQuests } from '../domain/importer';
import { importBackupJson, validateAndMigrateSave } from '../domain/migrations';
import { getPetMessage } from '../domain/persona';
import {
  completeQuestInSave,
  createQuest,
  makeId,
  runDailyRollover,
  uncompleteQuestInSave,
} from '../domain/quests';
import type { CreateQuestInput } from '../domain/quests';
import { deduplicateQuests } from '../domain/scheduleAudit';
import { createSeedSave, DEFAULT_PREFERENCES } from '../domain/seed';
import type {
  AcademicConfig,
  ActiveFocus,
  EduImportConfig,
  EquipSlot,
  HomeWidgetId,
  ImportDraftItem,
  LootResult,
  NavTabId,
  PortalLink,
  SaveData,
  UserPreferences,
} from '../domain/types';
import { hapticSuccess, hapticTap } from '../utils/native';
import { sound } from '../utils/sound';

const STORAGE_KEY = 'liferpg_console_save_v1';

function loadInitialSave(): SaveData {
  const today = toLocalDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedSave(today);
    const parsed = JSON.parse(raw);
    return runDailyRollover(validateAndMigrateSave(parsed, today), today);
  } catch (err) {
    const fallback = createSeedSave(today);
    fallback.diagnostics.unshift({
      id: makeId('diag'),
      timestamp: new Date().toISOString(),
      level: 'warn',
      message: `读取存档异常，已回退至初始存档：${err instanceof Error ? err.message : String(err)}`,
    });
    return fallback;
  }
}

let persistTimer: number | undefined;
let latestPendingSave: SaveData | null = null;

function flushPersist() {
  if (typeof window === 'undefined' || !latestPendingSave) return;
  if (persistTimer) {
    window.clearTimeout(persistTimer);
    persistTimer = undefined;
  }
  const toWrite = latestPendingSave;
  latestPendingSave = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toWrite));
  } catch {
    // storage full or restricted
  }
}

function persistSave(save: SaveData, immediate = false) {
  if (typeof window === 'undefined') return;
  latestPendingSave = save;
  if (immediate) {
    flushPersist();
    return;
  }
  if (persistTimer) window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    flushPersist();
  }, 120);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPersist);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPersist();
  });
}

export interface ToastNotice {
  id: string;
  text: string;
  subtext?: string;
  tone?: 'loot' | 'info' | 'warn' | 'crit';
}

interface GameStore {
  save: SaveData;
  activeTab: NavTabId;
  toast: ToastNotice | null;
  levelUpModal: { level: number; levelsGained: number; skillPoints: number } | null;
  setActiveTab: (tab: NavTabId) => void;
  showToast: (text: string, subtext?: string, tone?: ToastNotice['tone']) => void;
  dismissToast: () => void;
  dismissLevelUp: () => void;
  logDiagnostic: (level: 'info' | 'warn' | 'error', message: string, stack?: string) => void;

  // Quests
  addQuest: (input: CreateQuestInput) => void;
  updateQuest: (id: string, patch: Partial<CreateQuestInput>) => void;
  deleteQuest: (id: string) => void;
  toggleSubtask: (questId: string, subtaskId: string) => void;
  completeQuest: (questId: string) => LootResult | null;
  uncompleteQuest: (questId: string) => void;
  importDrafts: (drafts: ImportDraftItem[]) => { added: number; updated: number; skipped: number };
  deduplicateSavedQuests: () => { removedCount: number; groupsMerged: number };

  // Companion
  petCompanion: () => string;
  renameCompanion: (name: string) => void;
  renameHero: (name: string) => void;

  // Focus dungeon
  startFocus: (params: {
    durationMin: number;
    questId?: string;
    questTitle?: string;
    ambientSound?: ActiveFocus['ambientSound'];
  }) => void;
  finishFocus: () => LootResult | null;
  cancelFocus: () => void;

  // Hero / Skills / Equipment
  unlockSkill: (skillId: string) => boolean;
  resetSkills: () => void;
  equipItem: (itemId: string) => void;
  unequipSlot: (slot: EquipSlot) => void;

  // Shop / Rewards / Decor
  addRewardWish: (title: string, costGold: number, icon: string, category?: 'wish' | 'goal') => void;
  deleteRewardWish: (id: string) => void;
  redeemReward: (id: string) => boolean;
  contributeGoal: (id: string, amount: number) => boolean;
  buyFreezeTicket: () => boolean;
  buyDecor: (decorId: string) => boolean;
  toggleDecor: (decorId: string) => void;

  // Preferences & Portal & Backup
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateAcademicConfig: (patch: Partial<AcademicConfig>) => void;
  updateEduImportConfig: (patch: Partial<EduImportConfig>) => void;
  syncCourseTimesWithPeriods: () => number;
  moveHomeWidget: (id: HomeWidgetId, dir: -1 | 1) => void;
  toggleHomeWidget: (id: HomeWidgetId) => void;
  moveNavTab: (id: NavTabId, dir: -1 | 1) => void;
  upsertPortalLink: (link: PortalLink) => void;
  removePortalLink: (id: string) => void;
  resetPreferences: () => void;
  importFullBackup: (jsonText: string) => void;
  resetAllData: () => void;
}

export const useGameStore = create<GameStore>((set, get) => {
  const commit = (next: SaveData, immediate = false) => {
    set({ save: next });
    persistSave(next, immediate);
  };

  return {
    save: loadInitialSave(),
    activeTab: 'home',
    toast: null,
    levelUpModal: null,

    setActiveTab: (tab) => {
      const prefs = get().save.preferences;
      sound.playTap(prefs.soundEnabled);
      hapticTap(prefs.hapticsEnabled);
      set({ activeTab: tab });
    },

    showToast: (text, subtext, tone = 'info') => {
      const id = makeId('t');
      set({ toast: { id, text, subtext, tone } });
      window.setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 2800);
    },

    dismissToast: () => set({ toast: null }),
    dismissLevelUp: () => set({ levelUpModal: null }),

    logDiagnostic: (level, message, stack) => {
      const cur = get().save;
      const next: SaveData = {
        ...cur,
        diagnostics: [
          { id: makeId('diag'), timestamp: new Date().toISOString(), level, message, stack },
          ...cur.diagnostics,
        ].slice(0, 50),
      };
      commit(next);
    },

    addQuest: (input) => {
      const cur = get().save;
      const q = createQuest(input);
      commit({ ...cur, quests: [q, ...cur.quests] });
      sound.playTap(cur.preferences.soundEnabled);
      get().showToast(`已添加「${q.title}」`, q.startTime ? `已排入 ${q.startTime} 日程` : undefined, 'info');
    },

    updateQuest: (id, patch) => {
      const cur = get().save;
      const nextQuests = cur.quests.map((q) => {
        if (q.id !== id) return q;
        return {
          ...q,
          ...patch,
          subtasks: patch.subtasks
            ? patch.subtasks.map((t) => ({ id: makeId('sub'), title: t, done: false }))
            : q.subtasks,
        };
      });
      commit({ ...cur, quests: nextQuests });
      get().showToast('任务已更新', undefined, 'info');
    },

    deleteQuest: (id) => {
      const cur = get().save;
      commit({ ...cur, quests: cur.quests.filter((q) => q.id !== id) });
      get().showToast('已删除任务', undefined, 'info');
    },

    toggleSubtask: (questId, subtaskId) => {
      const cur = get().save;
      const nextQuests = cur.quests.map((q) =>
        q.id !== questId
          ? q
          : {
              ...q,
              subtasks: q.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
            }
      );
      sound.playTap(cur.preferences.soundEnabled);
      hapticTap(cur.preferences.hapticsEnabled);
      commit({ ...cur, quests: nextQuests });
    },

    completeQuest: (questId) => {
      const cur = get().save;
      const res = completeQuestInSave(cur, questId, toLocalDateKey());
      if (!res) return null;
      commit(res.save);
      const { loot } = res;
      if (loot.leveledUp) {
        sound.playLevelUp(cur.preferences.soundEnabled);
        hapticSuccess(cur.preferences.hapticsEnabled);
        set({
          levelUpModal: {
            level: loot.newLevel,
            levelsGained: loot.levelsGained,
            skillPoints: res.save.hero.skillPoints,
          },
        });
      } else {
        sound.playComplete(cur.preferences.soundEnabled, loot.crit);
        hapticTap(cur.preferences.hapticsEnabled, loot.crit);
      }
      const extras = [
        loot.bossDamage > 0 ? `Boss -${loot.bossDamage}` : '',
        loot.droppedItem ? `掉落「${loot.droppedItem.name}」` : '',
        loot.unlockedAchievements.length > 0 ? `成就 +${loot.unlockedAchievements.length}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      get().showToast(
        `${loot.crit ? '暴击! ' : ''}+${loot.xpGained} XP · +${loot.goldGained} G`,
        extras || loot.message,
        loot.crit ? 'crit' : 'loot'
      );
      return loot;
    },

    uncompleteQuest: (questId) => {
      const cur = get().save;
      const next = uncompleteQuestInSave(cur, questId, toLocalDateKey());
      if (!next) return;
      commit(next);
      get().showToast('已撤回完成状态', undefined, 'info');
    },

    importDrafts: (drafts) => {
      const cur = get().save;
      const result = applyMergeDraftsToQuests(cur.quests, drafts);
      if (result.added === 0 && result.updated === 0) return result;
      commit({ ...cur, quests: result.quests }, true);
      sound.playCoin(cur.preferences.soundEnabled);
      hapticSuccess(cur.preferences.hapticsEnabled);
      const summary = [
        result.added > 0 ? `新增 ${result.added} 条` : '',
        result.updated > 0 ? `更新 ${result.updated} 条（原记录已保留）` : '',
        result.skipped > 0 ? `跳过 ${result.skipped} 条` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      get().showToast(`课表导入完成`, summary, 'loot');
      return result;
    },

    deduplicateSavedQuests: () => {
      const cur = get().save;
      const res = deduplicateQuests(cur.quests);
      if (res.removedCount === 0) {
        get().showToast('未发现重复项目', '当前所有同时间课程/日程均为独立记录', 'info');
        return { removedCount: 0, groupsMerged: 0 };
      }
      commit({ ...cur, quests: res.quests }, true);
      sound.playCoin(cur.preferences.soundEnabled);
      hapticSuccess(cur.preferences.hapticsEnabled);
      get().showToast(
        `一键去重完成：已清理 ${res.removedCount} 条重复项`,
        `已自动保留连胜最高与信息最完整的 ${res.groupsMerged} 组原记录`,
        'loot'
      );
      return { removedCount: res.removedCount, groupsMerged: res.groupsMerged };
    },

    petCompanion: () => {
      const cur = get().save;
      const msg = getPetMessage(cur.preferences.personaTone);
      const next: SaveData = {
        ...cur,
        companion: {
          ...cur.companion,
          mood: Math.min(100, cur.companion.mood + 4),
          petCountToday: cur.companion.petCountToday + 1,
          lastPetDate: toLocalDateKey(),
        },
      };
      commit(next);
      sound.playPet(cur.preferences.soundEnabled);
      hapticTap(cur.preferences.hapticsEnabled);
      get().showToast(`${cur.companion.name}：${msg}`, `心情 ${next.companion.mood}/100`, 'info');
      return msg;
    },

    renameCompanion: (name) => {
      const cur = get().save;
      if (!name.trim()) return;
      commit({ ...cur, companion: { ...cur.companion, name: name.trim().slice(0, 12) } });
    },

    renameHero: (name) => {
      const cur = get().save;
      if (!name.trim()) return;
      commit({ ...cur, hero: { ...cur.hero, name: name.trim().slice(0, 12) } });
    },

    startFocus: (params) => {
      const cur = get().save;
      const next = startFocusSession(cur, params);
      commit(next);
      sound.startAmbient(params.ambientSound ?? 'none', cur.preferences.soundEnabled);
      hapticTap(cur.preferences.hapticsEnabled, true);
    },

    finishFocus: () => {
      const cur = get().save;
      sound.stopAmbient();
      const res = completeFocusSession(cur, toLocalDateKey());
      if (!res) return null;
      commit(res.save);
      if (res.loot.leveledUp) {
        sound.playLevelUp(cur.preferences.soundEnabled);
        set({
          levelUpModal: {
            level: res.loot.newLevel,
            levelsGained: res.loot.levelsGained,
            skillPoints: res.save.hero.skillPoints,
          },
        });
      } else {
        sound.playComplete(cur.preferences.soundEnabled, true);
      }
      hapticSuccess(cur.preferences.hapticsEnabled);
      get().showToast(
        `专注通关! +${res.loot.xpGained} XP · +${res.loot.goldGained} G`,
        `Boss -${res.loot.bossDamage}${res.loot.droppedItem ? ` · 掉落「${res.loot.droppedItem.name}」` : ''}`,
        'loot'
      );
      return res.loot;
    },

    cancelFocus: () => {
      const cur = get().save;
      sound.stopAmbient();
      const res = abandonFocusSession(cur);
      if (!res) return;
      commit(res.save);
      get().showToast(`远征撤退 (HP -${res.hpPenalty})`, res.message, 'warn');
    },

    unlockSkill: (skillId) => {
      const cur = get().save;
      const node = SKILL_TREE.find((s) => s.id === skillId);
      if (!node) return false;
      if (cur.hero.unlockedSkillIds.includes(skillId)) return false;
      if (node.requires && !cur.hero.unlockedSkillIds.includes(node.requires)) return false;
      if (cur.hero.skillPoints < node.cost) {
        get().showToast('技能点不足', '升级可获得更多技能点', 'warn');
        return false;
      }
      const next: SaveData = structuredClone(cur);
      next.hero.skillPoints -= node.cost;
      next.hero.unlockedSkillIds.push(skillId);
      commit(next);
      sound.playCoin(cur.preferences.soundEnabled);
      hapticSuccess(cur.preferences.hapticsEnabled);
      get().showToast(`点亮技能「${node.name}」`, node.description, 'loot');
      return true;
    },

    resetSkills: () => {
      const cur = get().save;
      const refund = cur.hero.unlockedSkillIds.reduce((sum, id) => {
        const node = SKILL_TREE.find((s) => s.id === id);
        return sum + (node?.cost ?? 0);
      }, 0);
      const next: SaveData = structuredClone(cur);
      next.hero.skillPoints += refund;
      next.hero.unlockedSkillIds = [];
      commit(next);
      get().showToast(`已重置技能树，返还 ${refund} 点`, undefined, 'info');
    },

    equipItem: (itemId) => {
      const cur = get().save;
      const item = cur.hero.inventory.find((i) => i.id === itemId);
      if (!item) return;
      const next: SaveData = structuredClone(cur);
      next.hero.equipped[item.slot] = item.id;
      commit(next);
      sound.playTap(cur.preferences.soundEnabled);
      hapticTap(cur.preferences.hapticsEnabled);
      get().showToast(`已穿戴「${item.name}」`, `+${item.statBonus} ${item.stat}`, 'info');
    },

    unequipSlot: (slot) => {
      const cur = get().save;
      const next: SaveData = structuredClone(cur);
      delete next.hero.equipped[slot];
      commit(next);
    },

    addRewardWish: (title, costGold, icon, category = 'wish') => {
      const cur = get().save;
      const item = {
        id: makeId('rew'),
        title: title.trim(),
        costGold: Math.max(10, Math.round(costGold)),
        icon: icon || '🎁',
        category,
        redeemedCount: 0,
        savedGold: category === 'goal' ? 0 : undefined,
      };
      commit({ ...cur, rewards: [item, ...cur.rewards] });
      get().showToast(`已上架心愿「${item.title}」`, undefined, 'info');
    },

    deleteRewardWish: (id) => {
      const cur = get().save;
      commit({ ...cur, rewards: cur.rewards.filter((r) => r.id !== id) });
    },

    redeemReward: (id) => {
      const cur = get().save;
      const item = cur.rewards.find((r) => r.id === id);
      if (!item) return false;
      if (cur.hero.gold < item.costGold) {
        get().showToast('金币不足', `还差 ${item.costGold - cur.hero.gold} G`, 'warn');
        return false;
      }
      const next: SaveData = structuredClone(cur);
      next.hero.gold -= item.costGold;
      const target = next.rewards.find((r) => r.id === id)!;
      target.redeemedCount += 1;
      commit(next);
      sound.playCoin(cur.preferences.soundEnabled);
      hapticSuccess(cur.preferences.hapticsEnabled);
      get().showToast(`已兑换「${item.title}」`, '好好享受你的战利品吧！', 'loot');
      return true;
    },

    contributeGoal: (id, amount) => {
      const cur = get().save;
      const safeAmt = Math.max(1, Math.round(amount));
      if (cur.hero.gold < safeAmt) {
        get().showToast('金币不足', undefined, 'warn');
        return false;
      }
      const next: SaveData = structuredClone(cur);
      const target = next.rewards.find((r) => r.id === id);
      if (!target) return false;
      next.hero.gold -= safeAmt;
      target.savedGold = (target.savedGold ?? 0) + safeAmt;
      if (target.savedGold >= target.costGold) {
        target.redeemedCount += 1;
        target.savedGold = 0;
        get().showToast(`攒钱目标「${target.title}」达成!`, '已自动计入兑现次数', 'crit');
      } else {
        get().showToast(`已存入 ${safeAmt} G`, `进度 ${target.savedGold}/${target.costGold} G`, 'loot');
      }
      commit(next);
      sound.playCoin(cur.preferences.soundEnabled);
      return true;
    },

    buyFreezeTicket: () => {
      const cur = get().save;
      const cost = 80;
      if (cur.hero.gold < cost) {
        get().showToast('金币不足', `连胜冻结券需 ${cost} G`, 'warn');
        return false;
      }
      const next: SaveData = structuredClone(cur);
      next.hero.gold -= cost;
      next.hero.freezeTickets += 1;
      commit(next);
      sound.playCoin(cur.preferences.soundEnabled);
      get().showToast('购买「摸鱼豁免券」成功', `当前持有 ${next.hero.freezeTickets} 张`, 'loot');
      return true;
    },

    buyDecor: (decorId) => {
      const cur = get().save;
      const decor = DECOR_CATALOG.find((d) => d.id === decorId);
      if (!decor || cur.hero.ownedDecorIds.includes(decorId)) return false;
      if (cur.hero.gold < decor.costGold) {
        get().showToast('金币不足', `还差 ${decor.costGold - cur.hero.gold} G`, 'warn');
        return false;
      }
      const next: SaveData = structuredClone(cur);
      next.hero.gold -= decor.costGold;
      next.hero.ownedDecorIds.push(decorId);
      next.hero.activeDecorIds.push(decorId);
      commit(next);
      sound.playCoin(cur.preferences.soundEnabled);
      hapticSuccess(cur.preferences.hapticsEnabled);
      get().showToast(`解锁营地装饰「${decor.name}」`, '已自动摆放到你的首页营地', 'loot');
      return true;
    },

    toggleDecor: (decorId) => {
      const cur = get().save;
      if (!cur.hero.ownedDecorIds.includes(decorId)) return;
      const next: SaveData = structuredClone(cur);
      if (next.hero.activeDecorIds.includes(decorId)) {
        next.hero.activeDecorIds = next.hero.activeDecorIds.filter((id) => id !== decorId);
      } else {
        next.hero.activeDecorIds.push(decorId);
      }
      commit(next);
    },

    updatePreferences: (patch) => {
      const cur = get().save;
      commit({ ...cur, preferences: { ...cur.preferences, ...patch } });
    },

    updateEduImportConfig: (patch) => {
      const cur = get().save;
      commit({
        ...cur,
        preferences: {
          ...cur.preferences,
          eduImport: {
            ...cur.preferences.eduImport,
            ...patch,
          },
        },
      });
    },

    updateAcademicConfig: (patch) => {
      const cur = get().save;
      const nextAcademic: AcademicConfig = {
        ...cur.preferences.academic,
        ...patch,
      };
      if (patch.semesterStartDate !== undefined) {
        nextAcademic.semesterStartDate = patch.semesterStartDate
          ? normalizeToMonday(patch.semesterStartDate)
          : undefined;
      }
      commit(
        {
          ...cur,
          preferences: {
            ...cur.preferences,
            academic: nextAcademic,
          },
        },
        true
      );
    },

    syncCourseTimesWithPeriods: () => {
      const cur = get().save;
      const res = syncQuestsWithPeriodSlots(cur.quests, cur.preferences.academic.periodSlots);
      if (res.updated === 0) {
        get().showToast('课程时间已是最新', '没有需要同步节次时间的课程', 'info');
        return 0;
      }
      commit({ ...cur, quests: res.quests }, true);
      get().showToast(
        `已同步 ${res.updated} 门课程时间`,
        '原有打卡、连胜与子任务记录已完整保留',
        'loot'
      );
      return res.updated;
    },

    moveHomeWidget: (id, dir) => {
      const cur = get().save;
      const order = [...cur.preferences.homeWidgetOrder];
      const idx = order.indexOf(id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= order.length) return;
      [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
      commit({ ...cur, preferences: { ...cur.preferences, homeWidgetOrder: order } });
    },

    toggleHomeWidget: (id) => {
      const cur = get().save;
      const hidden = new Set(cur.preferences.hiddenHomeWidgets);
      if (hidden.has(id)) hidden.delete(id);
      else hidden.add(id);
      commit({ ...cur, preferences: { ...cur.preferences, hiddenHomeWidgets: [...hidden] } });
    },

    moveNavTab: (id, dir) => {
      if (id === 'home') return; // home stays pinned first
      const cur = get().save;
      const order = [...cur.preferences.navOrder];
      const idx = order.indexOf(id);
      const nextIdx = idx + dir;
      if (idx < 1 || nextIdx < 1 || nextIdx >= order.length) return;
      [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
      commit({ ...cur, preferences: { ...cur.preferences, navOrder: order } });
    },

    upsertPortalLink: (link) => {
      const cur = get().save;
      const list = [...cur.preferences.portalLinks];
      const idx = list.findIndex((l) => l.id === link.id);
      if (idx >= 0) list[idx] = link;
      else list.push(link);
      commit({ ...cur, preferences: { ...cur.preferences, portalLinks: list } });
      get().showToast('传送门已保存', link.label, 'info');
    },

    removePortalLink: (id) => {
      const cur = get().save;
      const list = cur.preferences.portalLinks.filter((l) => l.id !== id);
      if (list.length === 0) return;
      commit({ ...cur, preferences: { ...cur.preferences, portalLinks: list } });
    },

    resetPreferences: () => {
      const cur = get().save;
      commit({ ...cur, preferences: structuredClone(DEFAULT_PREFERENCES) });
      get().showToast('已恢复默认外观与布局', undefined, 'info');
    },

    importFullBackup: (jsonText) => {
      const today = toLocalDateKey();
      const restored = runDailyRollover(importBackupJson(jsonText, today), today);
      commit(restored);
      get().showToast('存档恢复成功', `共恢复 ${restored.quests.length} 条任务`, 'loot');
    },

    resetAllData: () => {
      const fresh = createSeedSave(toLocalDateKey());
      commit(fresh);
      set({ activeTab: 'home' });
      get().showToast('已重置为初始存档', undefined, 'warn');
    },
  };
});
