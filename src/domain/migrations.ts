import { DEFAULT_ACADEMIC_CONFIG, sanitizePeriodSlots } from './academic';
import { ANTIGRAVITY_WEB_APP_URL, DEFAULT_PORTAL_LINKS } from './catalogs';
import { toLocalDateKey } from './dates';
import { validateEduManifest } from './eduImport';
import {
  createSeedSave,
  DEFAULT_HOME_WIDGET_ORDER,
  DEFAULT_NAV_ORDER,
  DEFAULT_PREFERENCES,
} from './seed';
import type { HomeWidgetId, NavTabId, SaveData } from './types';

export const CURRENT_SCHEMA_VERSION = 3;

const LEGACY_ANTIGRAVITY_LANDING_RE = /^https?:\/\/(?:www\.)?antigravity\.google\/?$/i;

/**
 * Upgrades the legacy Antigravity marketing landing URL (`https://antigravity.google`)
 * to the direct Antigravity Web App URL (`https://antigravity.google.com`),
 * while leaving any custom subpaths (e.g. `/docs`) or other bookmarks untouched.
 */
export function upgradeAntigravityPortalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return ANTIGRAVITY_WEB_APP_URL;
  if (LEGACY_ANTIGRAVITY_LANDING_RE.test(trimmed)) {
    return ANTIGRAVITY_WEB_APP_URL;
  }
  return trimmed;
}

function mergeUniqueOrder<T extends string>(candidate: unknown, defaults: T[]): T[] {
  const validSet = new Set<string>(defaults);
  const out: T[] = [];
  if (Array.isArray(candidate)) {
    for (const item of candidate) {
      if (typeof item === 'string' && validSet.has(item) && !out.includes(item as T)) {
        out.push(item as T);
      }
    }
  }
  for (const d of defaults) {
    if (!out.includes(d)) out.push(d);
  }
  return out;
}

/** Validates and migrates any legacy or imported save safely without crashing */
export function validateAndMigrateSave(raw: unknown, todayKey = toLocalDateKey()): SaveData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('存档格式无效：不是有效的 JSON 对象');
  }
  const obj = raw as Partial<SaveData>;
  if (!obj.hero || !Array.isArray(obj.quests)) {
    throw new Error('存档缺少核心字段（hero 或 quests）');
  }

  const fallback = createSeedSave(todayKey);

  // Future schema migrations can be appended sequentially:
  // if (version < 2) { ... }
  const prefs = {
    ...DEFAULT_PREFERENCES,
    ...(obj.preferences || {}),
  };

  prefs.navOrder = mergeUniqueOrder<NavTabId>(prefs.navOrder, DEFAULT_NAV_ORDER);
  // Keep 'home' pinned first for muscle memory
  prefs.navOrder = ['home', ...prefs.navOrder.filter((id) => id !== 'home')];
  prefs.homeWidgetOrder = mergeUniqueOrder<HomeWidgetId>(
    prefs.homeWidgetOrder,
    DEFAULT_HOME_WIDGET_ORDER
  );
  prefs.hiddenHomeWidgets = Array.isArray(prefs.hiddenHomeWidgets)
    ? prefs.hiddenHomeWidgets.filter((id): id is HomeWidgetId =>
        DEFAULT_HOME_WIDGET_ORDER.includes(id)
      )
    : [];
  if (!Array.isArray(prefs.portalLinks) || prefs.portalLinks.length === 0) {
    prefs.portalLinks = DEFAULT_PORTAL_LINKS.map((l) => ({ ...l }));
  } else {
    prefs.portalLinks = prefs.portalLinks.map((link) => ({
      ...link,
      url: upgradeAntigravityPortalUrl(link.url || ''),
    }));
  }
  const rawAcademic = obj.preferences?.academic;
  prefs.academic = {
    semesterStartDate:
      rawAcademic?.semesterStartDate && /^\d{4}-\d{2}-\d{2}$/.test(rawAcademic.semesterStartDate)
        ? rawAcademic.semesterStartDate
        : undefined,
    totalWeeks:
      typeof rawAcademic?.totalWeeks === 'number' && rawAcademic.totalWeeks >= 1 && rawAcademic.totalWeeks <= 30
        ? Math.round(rawAcademic.totalWeeks)
        : DEFAULT_ACADEMIC_CONFIG.totalWeeks,
    periodSlots: sanitizePeriodSlots(rawAcademic?.periodSlots),
  };

  const rawEdu = obj.preferences?.eduImport;
  let cachedManifest = undefined;
  if (rawEdu?.cachedManifest) {
    try {
      cachedManifest = validateEduManifest(rawEdu.cachedManifest);
    } catch {
      cachedManifest = undefined;
    }
  }
  prefs.eduImport = {
    lastUrl: typeof rawEdu?.lastUrl === 'string' ? rawEdu.lastUrl : undefined,
    lastSchoolName: typeof rawEdu?.lastSchoolName === 'string' ? rawEdu.lastSchoolName : undefined,
    lastAdapterId: typeof rawEdu?.lastAdapterId === 'string' ? rawEdu.lastAdapterId : undefined,
    desktopMode: Boolean(rawEdu?.desktopMode),
    manifestUrl:
      typeof rawEdu?.manifestUrl === 'string' && /^https:\/\//i.test(rawEdu.manifestUrl.trim())
        ? rawEdu.manifestUrl.trim()
        : undefined,
    cachedManifest,
    manifestFetchedAt: typeof rawEdu?.manifestFetchedAt === 'string' ? rawEdu.manifestFetchedAt : undefined,
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lastActiveDate: typeof obj.lastActiveDate === 'string' ? obj.lastActiveDate : todayKey,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : fallback.createdAt,
    hero: {
      ...fallback.hero,
      ...obj.hero,
      stats: { ...fallback.hero.stats, ...(obj.hero.stats || {}) },
      equipped: obj.hero.equipped || {},
      inventory: Array.isArray(obj.hero.inventory) ? obj.hero.inventory : [],
      unlockedSkillIds: Array.isArray(obj.hero.unlockedSkillIds) ? obj.hero.unlockedSkillIds : [],
      unlockedAchievementIds: Array.isArray(obj.hero.unlockedAchievementIds)
        ? obj.hero.unlockedAchievementIds
        : [],
      ownedDecorIds: Array.isArray(obj.hero.ownedDecorIds) ? obj.hero.ownedDecorIds : [],
      activeDecorIds: Array.isArray(obj.hero.activeDecorIds) ? obj.hero.activeDecorIds : [],
    },
    companion: { ...fallback.companion, ...(obj.companion || {}) },
    weeklyBoss: { ...fallback.weeklyBoss, ...(obj.weeklyBoss || {}) },
    quests: obj.quests,
    activeFocus: obj.activeFocus ?? null,
    focusHistory: Array.isArray(obj.focusHistory) ? obj.focusHistory : [],
    rewards: Array.isArray(obj.rewards) && obj.rewards.length > 0 ? obj.rewards : fallback.rewards,
    activityByDate:
      obj.activityByDate && typeof obj.activityByDate === 'object' ? obj.activityByDate : {},
    preferences: prefs,
    diagnostics: Array.isArray(obj.diagnostics) ? obj.diagnostics.slice(0, 50) : [],
    streakUsedFreezeOn: obj.streakUsedFreezeOn,
    lastEventMessage: obj.lastEventMessage,
  };
}

export function exportBackupJson(save: SaveData): string {
  return JSON.stringify(
    {
      app: 'LifeRPG-Console',
      exportedAt: new Date().toISOString(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      data: save,
    },
    null,
    2
  );
}

export function importBackupJson(jsonText: string, todayKey = toLocalDateKey()): SaveData {
  const parsed = JSON.parse(jsonText);
  const payload = parsed?.data ? parsed.data : parsed;
  return validateAndMigrateSave(payload, todayKey);
}
