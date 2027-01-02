import { NAV_MAP } from '../registries/navRegistry';
import { useGameStore } from '../state/useGameStore';
import { useViewport } from '../utils/useViewport';

/**
 * Adaptive primary navigation:
 * - Portrait / compact screens: Bottom navigation bar.
 * - Landscape phones / tablets / desktops: Left Navigation Rail (or expanded sidebar)
 *   so vertical space is maximized and screen rotation feels seamless.
 * Horizontal swiping never changes activeTab.
 */
export function BottomNav() {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const navOrder = useGameStore((s) => s.save.preferences.navOrder);
  const showLabels = useGameStore((s) => s.save.preferences.showNavLabels);
  const activeFocus = useGameStore((s) => s.save.activeFocus);
  const viewport = useViewport();

  if (viewport.navMode === 'rail') {
    const isExpandedSidebar = viewport.railWidth >= 160;
    return (
      <nav
        aria-label="侧边快捷导航"
        className="fixed top-0 bottom-0 left-0 z-30 border-r flex flex-col overflow-y-auto no-scrollbar"
        style={{
          width: `calc(var(--safe-left) + ${viewport.railWidth}px)`,
          paddingLeft: 'var(--safe-left)',
          paddingTop: 'calc(var(--safe-top) + 10px)',
          paddingBottom: 'calc(var(--safe-bottom) + 10px)',
          background: 'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
          backdropFilter: 'blur(12px)',
          borderColor: 'var(--border)',
        }}
      >
        {isExpandedSidebar && (
          <div className="px-4 pt-2 pb-4 border-b mb-2" style={{ borderColor: 'var(--border)' }}>
            <div className="font-extrabold text-sm tracking-tight">LifeRPG</div>
            <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              人生控制台
            </div>
          </div>
        )}

        <div
          className={`flex-1 flex flex-col ${
            isExpandedSidebar ? 'gap-1.5 px-2.5' : 'justify-center gap-1.5 px-1.5'
          }`}
        >
          {navOrder.map((tabId) => {
            const item = NAV_MAP.get(tabId);
            if (!item) return null;
            const Icon = item.icon;
            const isActive = activeTab === tabId;
            const showDot = tabId === 'focus' && Boolean(activeFocus);

            if (isExpandedSidebar) {
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative w-full flex items-center gap-3 px-3 py-2.5 transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  style={{
                    borderRadius: 'var(--btn-radius)',
                    background: isActive ? 'var(--accent-soft)' : 'transparent',
                    color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <span className="relative shrink-0">
                    <Icon size={19} strokeWidth={isActive ? 2.4 : 1.9} />
                    {showDot && (
                      <span
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-pulse"
                        style={{ background: 'var(--danger)' }}
                      />
                    )}
                  </span>
                  <span className={`text-xs truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl"
                style={{
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <span
                  className="relative flex items-center justify-center px-3 py-1 transition-colors duration-100"
                  style={{
                    borderRadius: 'var(--btn-radius)',
                    background: isActive ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  <Icon size={19} strokeWidth={isActive ? 2.4 : 1.9} />
                  {showDot && (
                    <span
                      className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full animate-pulse"
                      style={{ background: 'var(--danger)' }}
                    />
                  )}
                </span>
                {showLabels && (
                  <span className={`text-[10px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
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

  return (
    <nav
      aria-label="底部快捷导航"
      className="fixed bottom-0 left-0 right-0 z-30 border-t"
      style={{
        background: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)',
        backdropFilter: 'blur(12px)',
        borderColor: 'var(--border)',
        paddingBottom: 'var(--safe-bottom)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      <div className="max-w-xl mx-auto flex items-stretch justify-around px-1.5 h-[62px]">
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
