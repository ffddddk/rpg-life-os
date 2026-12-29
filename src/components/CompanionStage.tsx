import { useState } from 'react';
import { getStageLabel } from '../domain/balance';
import { DECOR_CATALOG } from '../domain/catalogs';
import { useGameStore } from '../state/useGameStore';

export function CompanionStage({ compact = false }: { compact?: boolean }) {
  const companion = useGameStore((s) => s.save.companion);
  const activeDecorIds = useGameStore((s) => s.save.hero.activeDecorIds);
  const petCompanion = useGameStore((s) => s.petCompanion);
  const [imgFailed, setImgFailed] = useState(false);
  const [bounce, setBounce] = useState(false);

  const items = DECOR_CATALOG.filter((d) => activeDecorIds.includes(d.id));
  const petSkins = items.filter((d) => d.slot === 'petSkin');
  const roomItems = items.filter((d) => d.slot === 'item');

  const handlePet = () => {
    setBounce(true);
    petCompanion();
    window.setTimeout(() => setBounce(false), 380);
  };

  return (
    <button
      type="button"
      onClick={handlePet}
      className={`card-surface w-full text-left flex items-center gap-3 transition-transform active:scale-[0.985] ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div
        className={`relative shrink-0 overflow-hidden flex items-center justify-center rounded-2xl border ${
          compact ? 'w-12 h-12' : 'w-16 h-16'
        }`}
        style={{
          background: 'var(--accent-soft)',
          borderColor: 'var(--border)',
          transform: bounce ? 'scale(1.12) rotate(-3deg)' : 'scale(1)',
          transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {!imgFailed ? (
          <img
            src="./assets/companion-star.svg"
            alt={companion.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover animate-float"
          />
        ) : (
          <span className={compact ? 'text-2xl animate-float' : 'text-3xl animate-float'}>
            {companion.stage === 1 ? '🥚' : companion.stage === 2 ? '🐣' : companion.stage === 3 ? '🦊' : '🐉'}
          </span>
        )}
        {petSkins.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 text-sm drop-shadow">
            {petSkins[petSkins.length - 1].emoji}
          </span>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm truncate">{companion.name}</span>
          <span
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {getStageLabel(companion.stage)}
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1.5">
          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${companion.mood}%`,
                background: 'var(--accent)',
              }}
            />
          </div>
          <span className="text-[10px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
            心情 {companion.mood}
          </span>
        </div>
        {!compact && (
          <div className="flex items-center justify-between mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>轻点摸头互动</span>
            {roomItems.length > 0 && (
              <span className="tracking-widest">{roomItems.map((i) => i.emoji).join('')}</span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}
