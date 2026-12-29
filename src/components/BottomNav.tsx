import { NAV_MAP } from '../registries/navRegistry';
import { useGameStore } from '../state/useGameStore';

/**
 * Bottom shortcut bar — the ONLY navigation mechanism between top-level pages.
 * Horizontal swiping never changes activeTab.
 */
export function BottomNav() {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const navOrder = useGameStore((s) => s.save.preferences.navOrder);
  const showLabels = useGameStore((s) => s.save.preferences.showNavLabels);
  const activeFocus = useGameStore((s) => s.save.activeFocus);

  return (
    <nav
      aria-label="底部快捷导航"
      className="fixed bottom-0 left-0 right-0 z-30 border-t"
      style={{
        background: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)',
        backdropFilter: 'blur(12px)',
        borderColor: 'var(--border)',
        paddingBottom: 'var(--safe-bottom)',
      }}
    >
      <div className="max-w-md mx-auto flex items-stretch justify-around px-1.5 h-[62px]">
        {navOrder.map((tabId) => {
          const item = NAV_MAP.get(tabId);
          if (!item) return null;
          const Icon = item.icon;
          const isActive = activeTab === tabId;
          const showDot = tabId === 'focus' && Boolean(activeFocus);
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex-1 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl"
              style={{
                color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <span
                className="relative flex items-center justify-center px-3.5 py-1 transition-colors duration-100"
                style={{
                  borderRadius: 'var(--btn-radius)',
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <Icon size={20} strokeWidth={isActive ? 2.4 : 1.9} />
                {showDot && (
                  <span
                    className="absolute top-0.5 right-2 w-2 h-2 rounded-full animate-pulse"
                    style={{ background: 'var(--danger)' }}
                  />
                )}
              </span>
              {showLabels && (
                <span className={`text-[11px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
