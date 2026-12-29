export type StatKey = 'INT' | 'STR' | 'FOC' | 'CHR' | 'CRT' | 'DIS';
export type Difficulty = 'D' | 'C' | 'B' | 'A' | 'S';
export type QuestKind = 'main' | 'side' | 'daily';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type EquipSlot = 'weapon' | 'armor' | 'accessory' | 'charm';
export type PersonaTone = 'cozy' | 'buddy' | 'system';

export type LayoutPreset = 'classic' | 'minimal' | 'dashboard';
export type ThemeMode = 'light' | 'dark' | 'system';
export type PaletteId = 'amber' | 'sage' | 'ocean' | 'sakura' | 'nebula' | 'ink';
export type TextureId = 'plain' | 'dots' | 'grid' | 'grain';
export type RadiusId = 'pixel' | 'soft' | 'pill';
export type DensityId = 'compact' | 'normal' | 'comfortable';
export type WeekStart = 1 | 0; // 1 = Monday, 0 = Sunday

export type NavTabId = 'home' | 'quests' | 'focus' | 'hero' | 'shop';

export type HomeWidgetId =
  | 'statusBar'
  | 'companion'
  | 'portal'
  | 'bossBar'
  | 'quote'
  | 'unscheduledTodos';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Quest {
  id: string;
  title: string;
  description?: string;
  kind: QuestKind;
  difficulty: Difficulty;
  stat: StatKey;
  /** YYYY-MM-DD for one-off quests or due date */
  dueDate?: string;
  /** Optional HH:mm start time so it appears on the Day/Week schedule */
  startTime?: string;
  /** Optional HH:mm end time */
  endTime?: string;
  /** Optional classroom / location */
  location?: string;
  /** Weekdays for recurring daily/course quests (0=Sun..6=Sat). Empty/undefined = every day for daily */
  repeatDays?: number[];
  /** Optional teaching weeks this course is active (e.g. [3..12]). Empty/undefined = every week */
  activeWeeks?: number[];
  /** Optional teacher name(s) for course quests */
  teacher?: string;
  /** Optional class period range (e.g. { start: 1, end: 2 }) so period time changes can resync courses */
  periodRange?: { start: number; end: number };
  /** Tag/category label (e.g. "课程", "作业", "运动") */
  tag?: string;
  /** Color accent key for schedule blocks */
  color?: PaletteId;
  subtasks: Subtask[];
  completed: boolean;
  /** YYYY-MM-DD when last completed (for dailies) */
  lastCompletedDate?: string;
  completedAt?: string;
  streak: number;
  createdAt: string;
}

export interface SkillNode {
  id: string;
  name: string;
  branch: 'scholar' | 'ascetic' | 'adventurer';
  description: string;
  cost: number;
  requires?: string;
  xpBonusPct?: number;
  goldBonusPct?: number;
  streakBonusPct?: number;
  critChanceBonus?: number;
  focusBonusPct?: number;
  statBoost?: Partial<Record<StatKey, number>>;
}

export interface EquipmentItem {
  id: string;
  templateId: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  stat: StatKey;
  statBonus: number;
  xpBonusPct: number;
  goldBonusPct: number;
  description: string;
  obtainedAt: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  rewardGold: number;
  check: (save: SaveData) => boolean;
}

export interface BossDef {
  id: string;
  name: string;
  title: string;
  maxHp: number;
  rewardGold: number;
  rewardXp: number;
  accent: string;
  emoji: string;
}

export interface FocusSession {
  id: string;
  startedAt: string;
  endedAt: string;
  durationMin: number;
  questId?: string;
  questTitle?: string;
  bossId: string;
  completed: boolean;
  xpEarned: number;
  goldEarned: number;
  damageDealt: number;
  lootDropped?: string;
}

export interface ActiveFocus {
  id: string;
  startedAtMs: number;
  endAtMs: number;
  durationMin: number;
  questId?: string;
  questTitle?: string;
  bossId: string;
  ambientSound: 'none' | 'rain' | 'campfire' | 'brown';
}

export interface RewardItem {
  id: string;
  title: string;
  costGold: number;
  icon: string;
  category: 'wish' | 'supply' | 'goal';
  redeemedCount: number;
  /** For saving goals */
  savedGold?: number;
  isBuiltin?: boolean;
}

export interface DecorItem {
  id: string;
  name: string;
  description: string;
  costGold: number;
  slot: 'bg' | 'item' | 'petSkin';
  emoji: string;
}

export interface PortalLink {
  id: string;
  label: string;
  url: string;
  description?: string;
  isPrimary?: boolean;
}

export interface CompanionState {
  name: string;
  mood: number; // 0-100
  stage: 1 | 2 | 3 | 4;
  equippedSkinId?: string;
  lastPetDate?: string;
  petCountToday: number;
}

export interface HeroState {
  name: string;
  title: string;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  gold: number;
  skillPoints: number;
  stats: Record<StatKey, number>;
  unlockedSkillIds: string[];
  equipped: Partial<Record<EquipSlot, string>>;
  inventory: EquipmentItem[];
  freezeTickets: number;
  streakDays: number;
  bestStreakDays: number;
  totalQuestsCompleted: number;
  totalFocusMinutes: number;
  totalGoldEarned: number;
  unlockedAchievementIds: string[];
  ownedDecorIds: string[];
  activeDecorIds: string[];
}

export interface WeeklyBossState {
  weekKey: string;
  bossId: string;
  hp: number;
  maxHp: number;
  defeated: boolean;
}

export interface ActivityLog {
  date: string; // YYYY-MM-DD
  questsDone: number;
  focusMinutes: number;
  xpEarned: number;
  goldEarned: number;
}

export interface PeriodSlot {
  id: string;
  label: string;
  startPeriod: number;
  endPeriod: number;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
}

export interface AcademicConfig {
  /** Monday YYYY-MM-DD of semester Week 1 (undefined = not configured yet) */
  semesterStartDate?: string;
  /** Total teaching weeks in the semester (default 20) */
  totalWeeks: number;
  /** Class period time presets (e.g. 1-2 = 08:00-09:40) */
  periodSlots: PeriodSlot[];
}

export interface EduSchoolPreset {
  id: string;
  name: string;
  url: string;
  adapterId: string;
  desktopMode?: boolean;
  note?: string;
}

export interface RemoteEduAdapterDef {
  id: string;
  name: string;
  description?: string;
  urlPatterns?: string[];
  script: string;
}

export interface EduAdapterManifest {
  version: number;
  updatedAt?: string;
  schools?: EduSchoolPreset[];
  adapters?: RemoteEduAdapterDef[];
}

export interface EduImportConfig {
  lastUrl?: string;
  lastSchoolName?: string;
  lastAdapterId?: string;
  desktopMode: boolean;
  manifestUrl?: string;
  cachedManifest?: EduAdapterManifest;
  manifestFetchedAt?: string;
}

export interface UserPreferences {
  layoutPreset: LayoutPreset;
  themeMode: ThemeMode;
  palette: PaletteId;
  texture: TextureId;
  radius: RadiusId;
  density: DensityId;
  weekStart: WeekStart;
  dayStartHour: number;
  dayEndHour: number;
  personaTone: PersonaTone;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  autoUseFreezeTicket: boolean;
  showNavLabels: boolean;
  navOrder: NavTabId[];
  homeWidgetOrder: HomeWidgetId[];
  hiddenHomeWidgets: HomeWidgetId[];
  portalLinks: PortalLink[];
  showCompletedInSchedule: boolean;
  academic: AcademicConfig;
  eduImport: EduImportConfig;
}

export interface DiagnosticEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  stack?: string;
}

export interface SaveData {
  schemaVersion: number;
  lastActiveDate: string; // YYYY-MM-DD
  createdAt: string;
  hero: HeroState;
  companion: CompanionState;
  weeklyBoss: WeeklyBossState;
  quests: Quest[];
  activeFocus: ActiveFocus | null;
  focusHistory: FocusSession[];
  rewards: RewardItem[];
  activityByDate: Record<string, ActivityLog>;
  preferences: UserPreferences;
  diagnostics: DiagnosticEntry[];
  streakUsedFreezeOn?: string;
  lastEventMessage?: string;
}

export interface LootResult {
  xpGained: number;
  goldGained: number;
  statKey: StatKey;
  statGain: number;
  crit: boolean;
  leveledUp: boolean;
  newLevel: number;
  levelsGained: number;
  droppedItem?: EquipmentItem;
  unlockedAchievements: string[];
  bossDamage: number;
  bossDefeatedNow: boolean;
  message: string;
}

export interface ImportDraftItem {
  id: string;
  selected: boolean;
  title: string;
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
  isDuplicate: boolean;
  /** Matched existing quest id when importing into an existing schedule */
  matchedQuestId?: string;
  /** exact = same title + startTime + repeatDays; similar = same title with different time/day */
  matchType?: 'exact' | 'similar';
  /** Conflict handling policy: keep existing unchanged, merge metadata keeping records, or add new */
  conflictAction?: 'skip' | 'update' | 'add';
  /** Short readable summary of the matched original record */
  existingSummary?: string;
  source: 'ocr' | 'ics' | 'csv' | 'text' | 'json' | 'edu';
}
