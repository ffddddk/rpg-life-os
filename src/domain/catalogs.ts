import type {
  AchievementDef,
  BossDef,
  DecorItem,
  EquipmentItem,
  EquipSlot,
  PortalLink,
  Rarity,
  RewardItem,
  SkillNode,
  StatKey,
} from './types';

export const STAT_META: Record<
  StatKey,
  { key: StatKey; label: string; short: string; color: string; hint: string }
> = {
  INT: { key: 'INT', label: '智力', short: '智', color: '#4f7cff', hint: '课程 / 阅读 / 学习' },
  STR: { key: 'STR', label: '体力', short: '体', color: '#ef5350', hint: '运动 / 健身 / 拉伸' },
  FOC: { key: 'FOC', label: '专注', short: '专', color: '#8b5cf6', hint: '番茄 / 深度工作' },
  CHR: { key: 'CHR', label: '魅力', short: '魅', color: '#ec4899', hint: '沟通 / 社交 / 表达' },
  CRT: { key: 'CRT', label: '创造', short: '创', color: '#f59e0b', hint: '实验 / 写作 / 项目' },
  DIS: { key: 'DIS', label: '自律', short: '律', color: '#10b981', hint: '早起 / 复盘 / 作息' },
};

export const SKILL_TREE: SkillNode[] = [
  // Scholar branch
  {
    id: 'sch_1',
    name: '速记灵感',
    branch: 'scholar',
    description: '所有任务 XP 获取 +10%，智力 +2',
    cost: 1,
    xpBonusPct: 10,
    statBoost: { INT: 2 },
  },
  {
    id: 'sch_2',
    name: '举一反三',
    branch: 'scholar',
    description: '所有任务 XP 获取再 +12%，专注 +2',
    cost: 1,
    requires: 'sch_1',
    xpBonusPct: 12,
    statBoost: { FOC: 2 },
  },
  {
    id: 'sch_3',
    name: '真理学者',
    branch: 'scholar',
    description: '暴击概率 +8%，创造 +3，智力 +3',
    cost: 2,
    requires: 'sch_2',
    critChanceBonus: 0.08,
    statBoost: { CRT: 3, INT: 3 },
  },
  // Ascetic branch
  {
    id: 'asc_1',
    name: '晨昏节律',
    branch: 'ascetic',
    description: '连胜 XP 加成提升 +5%，自律 +2',
    cost: 1,
    streakBonusPct: 5,
    statBoost: { DIS: 2 },
  },
  {
    id: 'asc_2',
    name: '坚韧体魄',
    branch: 'ascetic',
    description: '专注伤害与收益 +12%，体力 +3',
    cost: 1,
    requires: 'asc_1',
    focusBonusPct: 12,
    statBoost: { STR: 3 },
  },
  {
    id: 'asc_3',
    name: '自律宗师',
    branch: 'ascetic',
    description: '连胜 XP 加成再 +10%，自律 +4',
    cost: 2,
    requires: 'asc_2',
    streakBonusPct: 10,
    statBoost: { DIS: 4 },
  },
  // Adventurer branch
  {
    id: 'adv_1',
    name: '寻宝嗅觉',
    branch: 'adventurer',
    description: '金币收益 +15%，魅力 +2',
    cost: 1,
    goldBonusPct: 15,
    statBoost: { CHR: 2 },
  },
  {
    id: 'adv_2',
    name: '幸运骰子',
    branch: 'adventurer',
    description: '任务奖励暴击率 +10%（1.5x XP/金币）',
    cost: 1,
    requires: 'adv_1',
    critChanceBonus: 0.1,
  },
  {
    id: 'adv_3',
    name: '传奇领主',
    branch: 'adventurer',
    description: '金币收益再 +20%，专注收益 +10%',
    cost: 2,
    requires: 'adv_2',
    goldBonusPct: 20,
    focusBonusPct: 10,
    statBoost: { CHR: 3, FOC: 2 },
  },
];

export const EQUIP_TEMPLATES: Array<{
  templateId: string;
  name: string;
  slot: EquipSlot;
  stat: StatKey;
  description: string;
}> = [
  { templateId: 'pen_oak', name: '橡木灵感笔', slot: 'weapon', stat: 'INT', description: '书写流畅，思路不易打结' },
  { templateId: 'stylus_star', name: '星辉触控笔', slot: 'weapon', stat: 'CRT', description: '划过屏幕时自带灵感火花' },
  { templateId: 'sword_deadline', name: '斩ddl轻剑', slot: 'weapon', stat: 'FOC', description: '专克拖延症与半夜焦虑' },
  { templateId: 'hoodie_cozy', name: '暖绒自习卫衣', slot: 'armor', stat: 'DIS', description: '坐得住冷板凳的秘密武器' },
  { templateId: 'coat_lab', name: '白净实验袍', slot: 'armor', stat: 'INT', description: '自带三分严谨气质' },
  { templateId: 'jacket_wind', name: '破风运动夹克', slot: 'armor', stat: 'STR', description: '出门跑步阻力减半' },
  { templateId: 'mug_coffee', name: '续命咖啡杯', slot: 'accessory', stat: 'FOC', description: '每一口都是专注 Buff' },
  { templateId: 'watch_chrono', name: '流光计时表', slot: 'accessory', stat: 'DIS', description: '把零碎时间串成珍珠' },
  { templateId: 'badge_smile', name: '元气徽章', slot: 'accessory', stat: 'CHR', description: '让人更愿意主动开口' },
  { templateId: 'bell_pet', name: '清脆小铃铛', slot: 'charm', stat: 'CHR', description: '伙伴最喜欢的挂件' },
  { templateId: 'leaf_clover', name: '四叶幸运草', slot: 'charm', stat: 'CRT', description: '据说能提高掉落好运' },
  { templateId: 'stone_focus', name: '静心黑曜石', slot: 'charm', stat: 'FOC', description: '屏蔽消息弹窗的诱惑' },
];

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; mult: number }
> = {
  common: { label: '普通', color: '#78716c', mult: 1 },
  rare: { label: '稀有', color: '#2563eb', mult: 1.7 },
  epic: { label: '史诗', color: '#9333ea', mult: 2.6 },
  legendary: { label: '传说', color: '#d97706', mult: 3.8 },
};

export function createEquipment(
  templateId: string | undefined,
  rarity: Rarity,
  nowIso: string,
  rand: () => number = Math.random
): EquipmentItem {
  const tpl =
    EQUIP_TEMPLATES.find((t) => t.templateId === templateId) ||
    EQUIP_TEMPLATES[Math.floor(rand() * EQUIP_TEMPLATES.length)];
  const mult = RARITY_META[rarity].mult;
  return {
    id: `eq_${Date.now().toString(36)}_${Math.floor(rand() * 10000).toString(36)}`,
    templateId: tpl.templateId,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    stat: tpl.stat,
    statBonus: Math.max(1, Math.round(mult * 2)),
    xpBonusPct: rarity === 'common' ? 2 : rarity === 'rare' ? 5 : rarity === 'epic' ? 9 : 14,
    goldBonusPct: rarity === 'common' ? 2 : rarity === 'rare' ? 4 : rarity === 'epic' ? 8 : 13,
    description: tpl.description,
    obtainedAt: nowIso,
  };
}

export const BOSS_CATALOG: BossDef[] = [
  {
    id: 'boss_sloth',
    name: '拖延史莱姆',
    title: '「明天再说吧」之王',
    maxHp: 600,
    rewardGold: 160,
    rewardXp: 200,
    accent: '#10b981',
    emoji: '🟢',
  },
  {
    id: 'boss_scroll',
    name: '刷屏魔偶',
    title: '短视频漩涡守护者',
    maxHp: 800,
    rewardGold: 220,
    rewardXp: 260,
    accent: '#8b5cf6',
    emoji: '👾',
  },
  {
    id: 'boss_ddl',
    name: 'DDL 巨龙',
    title: '午夜红灯终结者',
    maxHp: 1000,
    rewardGold: 300,
    rewardXp: 340,
    accent: '#ef4444',
    emoji: '🐉',
  },
  {
    id: 'boss_fog',
    name: '迷雾幽灵',
    title: '计划混乱低语者',
    maxHp: 750,
    rewardGold: 200,
    rewardXp: 240,
    accent: '#3b82f6',
    emoji: '👻',
  },
];

export const DECOR_CATALOG: DecorItem[] = [
  { id: 'bg_lamp', name: '暖黄台灯', description: '给营地角落点亮温暖夜光', costGold: 80, slot: 'item', emoji: '🪔' },
  { id: 'bg_plant', name: '桌边龟背竹', description: '提升学习氛围与眼部舒适度', costGold: 90, slot: 'item', emoji: '🪴' },
  { id: 'bg_books', name: '口袋小书架', description: '摆满想读完的宝藏书', costGold: 120, slot: 'item', emoji: '📚' },
  { id: 'bg_tea', name: '热茶手冲壶', description: '专注前先泡一杯温热茶', costGold: 140, slot: 'item', emoji: '🫖' },
  { id: 'skin_scarf', name: '小红围巾', description: '给你的伙伴戴上冬日围巾', costGold: 160, slot: 'petSkin', emoji: '🧣' },
  { id: 'skin_crown', name: '迷你纸皇冠', description: '自律王者专属仪式感', costGold: 240, slot: 'petSkin', emoji: '👑' },
];

export const DEFAULT_REWARDS: RewardItem[] = [
  { id: 'rew_tea', title: '喝一杯喜欢的奶茶/咖啡', costGold: 100, icon: '🧋', category: 'wish', redeemedCount: 0 },
  { id: 'rew_game', title: '毫无愧疚地玩 1 小时游戏', costGold: 130, icon: '🎮', category: 'wish', redeemedCount: 0 },
  { id: 'rew_snack', title: '夜宵/甜品自由额度一次', costGold: 160, icon: '🍰', category: 'wish', redeemedCount: 0 },
  { id: 'rew_movie', title: '窝着看一部好电影', costGold: 180, icon: '🎬', category: 'wish', redeemedCount: 0 },
  { id: 'goal_gadget', title: '心仪数码/好物攒钱罐', costGold: 1000, savedGold: 0, icon: '🎁', category: 'goal', redeemedCount: 0 },
];

export const ANTIGRAVITY_WEB_APP_URL = 'https://antigravity.google.com';

export const DEFAULT_PORTAL_LINKS: PortalLink[] = [
  {
    id: 'portal_antigravity',
    label: 'Google Antigravity',
    url: ANTIGRAVITY_WEB_APP_URL,
    description: '直达 Antigravity Web 应用工作台',
    isPrimary: true,
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'a_first_q', name: '冒险启程', description: '完成第 1 个任务', icon: '🌱', rewardGold: 30, check: (s) => s.hero.totalQuestsCompleted >= 1 },
  { id: 'a_q10', name: '小有成效', description: '累计完成 10 个任务', icon: '✅', rewardGold: 60, check: (s) => s.hero.totalQuestsCompleted >= 10 },
  { id: 'a_q50', name: '行动派', description: '累计完成 50 个任务', icon: '⚡', rewardGold: 150, check: (s) => s.hero.totalQuestsCompleted >= 50 },
  { id: 'a_q100', name: '任务收割机', description: '累计完成 100 个任务', icon: '🏆', rewardGold: 300, check: (s) => s.hero.totalQuestsCompleted >= 100 },
  { id: 'a_lv3', name: '初露锋芒', description: '角色达到 3 级', icon: '⭐', rewardGold: 50, check: (s) => s.hero.level >= 3 },
  { id: 'a_lv5', name: '进阶旅人', description: '角色达到 5 级', icon: '🌟', rewardGold: 100, check: (s) => s.hero.level >= 5 },
  { id: 'a_lv10', name: '十级大师', description: '角色达到 10 级', icon: '👑', rewardGold: 260, check: (s) => s.hero.level >= 10 },
  { id: 'a_str3', name: '三日连胜', description: '连续活跃 3 天', icon: '🔥', rewardGold: 50, check: (s) => s.hero.bestStreakDays >= 3 },
  { id: 'a_str7', name: '一周不断签', description: '连续活跃 7 天', icon: '🕯️', rewardGold: 120, check: (s) => s.hero.bestStreakDays >= 7 },
  { id: 'a_str21', name: '习惯养成', description: '连续活跃 21 天', icon: '💎', rewardGold: 300, check: (s) => s.hero.bestStreakDays >= 21 },
  { id: 'a_foc1', name: '初次入定', description: '完成第 1 次专注远征', icon: '⏱️', rewardGold: 40, check: (s) => s.focusHistory.some((f) => f.completed) },
  { id: 'a_foc120', name: '心流两小时', description: '累计专注 120 分钟', icon: '🧠', rewardGold: 100, check: (s) => s.hero.totalFocusMinutes >= 120 },
  { id: 'a_foc600', name: '深海潜水者', description: '累计专注 600 分钟', icon: '🌊', rewardGold: 240, check: (s) => s.hero.totalFocusMinutes >= 600 },
  { id: 'a_gold500', name: '小金库', description: '累计赚取 500 金币', icon: '🪙', rewardGold: 60, check: (s) => s.hero.totalGoldEarned >= 500 },
  { id: 'a_gold2000', name: '财富自由', description: '累计赚取 2000 金币', icon: '💰', rewardGold: 180, check: (s) => s.hero.totalGoldEarned >= 2000 },
  { id: 'a_skill1', name: '天赋觉醒', description: '点亮第 1 个技能节点', icon: '✨', rewardGold: 40, check: (s) => s.hero.unlockedSkillIds.length >= 1 },
  { id: 'a_skill4', name: '多面手', description: '点亮 4 个技能节点', icon: '🔮', rewardGold: 140, check: (s) => s.hero.unlockedSkillIds.length >= 4 },
  { id: 'a_eq4', name: '全副武装', description: '同时穿戴 4 件装备', icon: '🛡️', rewardGold: 120, check: (s) => Object.values(s.hero.equipped).filter(Boolean).length >= 4 },
  { id: 'a_boss', name: '屠龙勇者', description: '击败 1 次本周 Boss', icon: '⚔️', rewardGold: 150, check: (s) => s.weeklyBoss.defeated },
  { id: 'a_decor2', name: '温馨角落', description: '购买 2 件营地装饰', icon: '🏡', rewardGold: 70, check: (s) => s.hero.ownedDecorIds.length >= 2 },
  { id: 'a_wish1', name: '懂赏赐自己', description: '兑换 1 次现实心愿奖励', icon: '🎉', rewardGold: 50, check: (s) => s.rewards.some((r) => r.redeemedCount > 0) },
  { id: 'a_subtask', name: '拆分大师', description: '完成带子步骤的主线任务', icon: '🧩', rewardGold: 60, check: (s) => s.quests.some((q) => q.completed && q.subtasks.length >= 2) },
  { id: 'a_pet', name: '摸头专家', description: '伙伴心情达到 95+', icon: '🐾', rewardGold: 40, check: (s) => s.companion.mood >= 95 },
  { id: 'a_sched', name: '时间管理', description: '日程中拥有 5 个带时间的安排', icon: '📅', rewardGold: 60, check: (s) => s.quests.filter((q) => q.startTime).length >= 5 },
];
