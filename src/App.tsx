import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { LevelUpModal } from './components/LevelUpModal';
import { LootToast } from './components/LootToast';
import { QuickAddSheet } from './components/QuickAddSheet';
import { QuickImportModal } from './components/QuickImportModal';
import { SettingsModal } from './components/SettingsModal';
import { FocusPage } from './pages/FocusPage';
import { HeroPage } from './pages/HeroPage';
import { HomeSchedulePage } from './pages/HomeSchedulePage';
import { QuestsPage } from './pages/QuestsPage';
import { ShopPage } from './pages/ShopPage';
import { resolveEffectiveMode } from './registries/themeRegistry';
import { useGameStore } from './state/useGameStore';
import { registerBackButton, syncStatusBar } from './utils/native';
import { useViewport } from './utils/useViewport';

export default function App() {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const prefs = useGameStore((s) => s.save.preferences);
  const logDiagnostic = useGameStore((s) => s.logDiagnostic);
  const viewport = useViewport();

  const [addOpen, setAddOpen] = useState(false);
  const [addPresetTime, setAddPresetTime] = useState<string | undefined>();
  const [addPresetDate, setAddPresetDate] = useState<string | undefined>();
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Sync theme design tokens onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const effective = resolveEffectiveMode(prefs.themeMode);
    root.dataset.mode = effective;
    root.dataset.palette = prefs.palette;
    root.dataset.texture = prefs.texture;
    root.dataset.radius = prefs.radius;
    root.dataset.density = prefs.density;
    syncStatusBar(effective, effective === 'dark' ? '#161412' : '#f6f1e7');
  }, [prefs.themeMode, prefs.palette, prefs.texture, prefs.radius, prefs.density]);

  // Sync responsive layout metadata onto <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.orientation = viewport.orientation;
    root.dataset.sizeClass = viewport.sizeClass;
    root.dataset.navMode = viewport.navMode;
    root.style.setProperty('--nav-rail-width', `${viewport.railWidth}px`);
  }, [viewport.orientation, viewport.sizeClass, viewport.navMode, viewport.railWidth]);

  // Android hardware back button handling
  useEffect(() => {
    return registerBackButton(() => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (importOpen) {
        setImportOpen(false);
        return true;
      }
      if (addOpen) {
        setAddOpen(false);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
  }, [settingsOpen, importOpen, addOpen, activeTab, setActiveTab]);

  // Capture uncaught runtime errors into diagnostics panel
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      logDiagnostic('error', ev.message || 'Runtime error', ev.error?.stack);
    };
    window.addEventListener('error', onError);
    return () => window.removeEventListener('error', onError);
  }, [logDiagnostic]);

  const openAdd = (presetTime?: string, dateKey?: string) => {
    setAddPresetTime(presetTime);
    setAddPresetDate(dateKey);
    setAddOpen(true);
  };

  const isRail = viewport.navMode === 'rail';

  return (
    <div
      className="min-h-[100dvh] app-bg flex justify-center"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: isRail ? 'calc(var(--safe-left) + var(--nav-rail-width))' : 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
        paddingBottom: isRail ? 'var(--safe-bottom)' : '0px',
      }}
    >
      <main
        className={`w-full min-h-[100dvh] relative overflow-x-clip ${
          isRail ? 'max-w-6xl' : 'max-w-2xl'
        }`}
      >
        {activeTab === 'home' && (
          <HomeSchedulePage
            onOpenAdd={openAdd}
            onOpenImport={() => setImportOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {activeTab === 'quests' && (
          <QuestsPage
            onOpenAdd={() => openAdd()}
            onOpenImport={() => setImportOpen(true)}
          />
        )}
        {activeTab === 'focus' && <FocusPage />}
        {activeTab === 'hero' && <HeroPage />}
        {activeTab === 'shop' && <ShopPage onOpenSettings={() => setSettingsOpen(true)} />}
      </main>

      <BottomNav />
      <LootToast />
      <LevelUpModal />
      <QuickAddSheet
        open={addOpen}
        presetTime={addPresetTime}
        defaultDate={addPresetDate}
        onClose={() => setAddOpen(false)}
      />
      <QuickImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
