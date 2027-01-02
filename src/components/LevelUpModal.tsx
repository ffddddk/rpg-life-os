import { Crown, Sparkles } from 'lucide-react';
import { titleForLevel } from '../domain/balance';
import { useGameStore } from '../state/useGameStore';

export function LevelUpModal() {
  const modal = useGameStore((s) => s.levelUpModal);
  const dismiss = useGameStore((s) => s.dismissLevelUp);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  if (!modal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      style={{
        paddingTop: 'calc(var(--safe-top) + 12px)',
        paddingBottom: 'calc(var(--safe-bottom) + 12px)',
        paddingLeft: 'calc(var(--safe-left) + 12px)',
        paddingRight: 'calc(var(--safe-right) + 12px)',
      }}
    >
      <div className="card-surface p-5 sm:p-6 w-full max-w-xs sm:max-w-sm max-h-[90dvh] overflow-y-auto text-center space-y-4 animate-pop">
        <div
          className="mx-auto w-16 h-16 rounded-full flex items-center justify-center animate-float"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Crown size={32} />
        </div>
        <div>
          <div className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full mb-2"
               style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            <Sparkles size={12} /> LEVEL UP
          </div>
          <h2 className="text-2xl font-extrabold">Lv.{modal.level}</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            新称号：<strong>{titleForLevel(modal.level)}</strong>
          </p>
        </div>
        <div className="p-3 rounded-xl text-xs space-y-1" style={{ background: 'var(--bg-subtle)' }}>
          <div>HP 已全部回满</div>
          <div>获得技能点 +{modal.levelsGained}（当前可用 {modal.skillPoints}）</div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              dismiss();
              setActiveTab('hero');
            }}
            className="btn-soft flex-1 py-2.5 text-sm font-semibold"
          >
            去加技能点
          </button>
          <button type="button" onClick={dismiss} className="btn-accent flex-1 py-2.5 text-sm font-bold">
            继续冒险
          </button>
        </div>
      </div>
    </div>
  );
}
