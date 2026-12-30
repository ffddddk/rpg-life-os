import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  exportBackupJson,
  importBackupJson,
  upgradeAntigravityPortalUrl,
  validateAndMigrateSave,
} from '../src/domain/migrations';
import { createSeedSave } from '../src/domain/seed';

describe('save migrations & backup', () => {
  it('roundtrips JSON export and import safely', () => {
    const save = createSeedSave('2026-12-29');
    save.hero.gold = 777;
    const json = exportBackupJson(save);
    const restored = importBackupJson(json, '2026-12-29');
    expect(restored.hero.gold).toBe(777);
    expect(restored.preferences.navOrder[0]).toBe('home');
  });

  it('fills missing preference fields when migrating older save', () => {
    const partial = { hero: { level: 3, xp: 10, gold: 50 }, quests: [] };
    const migrated = validateAndMigrateSave(partial, '2026-12-29');
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.hero.level).toBe(3);
    expect(migrated.preferences.layoutPreset).toBe('classic');
    expect(migrated.preferences.portalLinks[0].url).toBe('https://antigravity.google.com');
    expect(migrated.preferences.eduImport.desktopMode).toBe(false);
    expect(migrated.preferences.eduImport.manifestUrl).toBeUndefined();
  });

  it('upgrades legacy antigravity.google landing URL to direct web app while keeping custom bookmarks & data', () => {
    const v2Save = {
      schemaVersion: 2,
      hero: { level: 5, xp: 120, gold: 420 },
      quests: [
        {
          id: 'q_keep',
          title: '大学物理B',
          kind: 'daily',
          difficulty: 'B',
          stat: 'INT',
          startTime: '08:00',
          endTime: '09:40',
          repeatDays: [2],
          subtasks: [],
          completed: false,
          streak: 6,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      preferences: {
        portalLinks: [
          {
            id: 'portal_antigravity',
            label: 'Google Antigravity',
            url: 'https://antigravity.google',
            isPrimary: true,
          },
          {
            id: 'portal_docs',
            label: 'Antigravity Docs',
            url: 'https://antigravity.google/docs',
          },
          {
            id: 'portal_custom',
            label: '校内门户',
            url: 'https://portal.example.edu.cn',
          },
        ],
      },
    };

    const migrated = validateAndMigrateSave(v2Save, '2026-12-31');
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.hero.gold).toBe(420);
    expect(migrated.quests).toHaveLength(1);
    expect(migrated.quests[0].streak).toBe(6);
    expect(migrated.preferences.portalLinks[0].url).toBe('https://antigravity.google.com');
    expect(migrated.preferences.portalLinks[1].url).toBe('https://antigravity.google/docs');
    expect(migrated.preferences.portalLinks[2].url).toBe('https://portal.example.edu.cn');

    // Idempotent second migration
    const migratedAgain = validateAndMigrateSave(migrated, '2026-12-31');
    expect(migratedAgain.preferences.portalLinks[0].url).toBe('https://antigravity.google.com');
    expect(upgradeAntigravityPortalUrl('https://www.antigravity.google/')).toBe(
      'https://antigravity.google.com'
    );
  });

  it('drops non-https manifestUrl when validating migrated save', () => {
    const partial = {
      hero: { level: 1, xp: 0, gold: 0 },
      quests: [],
      preferences: { eduImport: { desktopMode: true, manifestUrl: 'http://insecure.example/m.json' } },
    };
    const migrated = validateAndMigrateSave(partial, '2026-12-29');
    expect(migrated.preferences.eduImport.desktopMode).toBe(true);
    expect(migrated.preferences.eduImport.manifestUrl).toBeUndefined();
  });

  it('rejects corrupt save JSON', () => {
    expect(() => importBackupJson('{"bad": true}')).toThrow();
  });
});
