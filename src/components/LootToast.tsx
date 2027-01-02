import { Sparkles, X } from 'lucide-react';
import { useGameStore } from '../state/useGameStore';

export function LootToast() {
  const toast = useGameStore((s) => s.toast);
  const dismiss = useGameStore((s) => s.dismissToast);
  if (!toast) return null;

  const isCrit = toast.tone === 'crit';
  const isLoot = toast.tone === 'loot';
  const isWarn = toast.tone === 'warn';

  return (
    <div
      className="fixed z-50 mx-auto max-w-sm animate-pop"
      style={{
        top: 'calc(var(--safe-top) + 12px)',
        left: 'calc(var(--safe-left) + var(--nav-rail-width) + 12px)',
        right: 'calc(var(--safe-right) + 12px)',
      }}
    >
      <div
        className="flex items-start gap-2.5 px-3.5 py-2.5 shadow-lg border"
        style={{
          borderRadius: 'var(--card-radius)',
          background: isCrit
            ? 'linear-gradient(135deg, #f59e0b, #ea580c)'
            : isLoot
              ? 'var(--accent)'
              : isWarn
                ? '#7f1d1d'
                : 'var(--bg-elevated)',
          color: isCrit || isLoot || isWarn ? '#fff' : 'var(--text)',
          borderColor: isCrit || isLoot || isWarn ? 'transparent' : 'var(--border)',
        }}
      >
        <Sparkles size={16} className="shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold leading-snug">{toast.text}</div>
          {toast.subtext && (
            <div className="text-[11px] opacity-90 mt-0.5 leading-snug">{toast.subtext}</div>
          )}
        </div>
        <button type="button" onClick={dismiss} className="opacity-80 hover:opacity-100 p-0.5" aria-label="关闭提示">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
