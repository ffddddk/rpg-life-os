import { describe, expect, it } from 'vitest';
import { exportBackupJson, importBackupJson, validateAndMigrateSave } from '../src/domain/migrations';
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
    expect(migrated.hero.level).toBe(3);
    expect(migrated.preferences.layoutPreset).toBe('classic');
    expect(migrated.preferences.portalLinks[0].url).toBe('https://antigravity.google');
  });

  it('rejects corrupt save JSON', () => {
    expect(() => importBackupJson('{"bad": true}')).toThrow();
  });
});
