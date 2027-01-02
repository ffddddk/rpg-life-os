import { useState } from 'react';
import { Coins, Plus, Settings, ShieldCheck, Trash2 } from 'lucide-react';
import { DECOR_CATALOG } from '../domain/catalogs';
import { useGameStore } from '../state/useGameStore';
import { useViewport } from '../utils/useViewport';

export function ShopPage({ onOpenSettings }: { onOpenSettings: () => void }) {
  const save = useGameStore((s) => s.save);
  const addRewardWish = useGameStore((s) => s.addRewardWish);
  const deleteRewardWish = useGameStore((s) => s.deleteRewardWish);
  const redeemReward = useGameStore((s) => s.redeemReward);
  const contributeGoal = useGameStore((s) => s.contributeGoal);
  const buyFreezeTicket = useGameStore((s) => s.buyFreezeTicket);
  const buyDecor = useGameStore((s) => s.buyDecor);
  const toggleDecor = useGameStore((s) => s.toggleDecor);

  const [newTitle, setNewTitle] = useState('');
  const [newCost, setNewCost] = useState('120');
  const [newIcon, setNewIcon] = useState('🎁');
  const [newCat, setNewCat] = useState<'wish' | 'goal'>('wish');

  const wishes = save.rewards.filter((r) => r.category !== 'goal');
  const goals = save.rewards.filter((r) => r.category === 'goal');
  const viewport = useViewport();
  const isRail = viewport.navMode === 'rail';

  return (
    <div className={`px-3.5 sm:px-4 pt-3 ${isRail ? 'pb-8' : 'pb-24'} space-y-3 swipe-lock-page`}>
      <header className="flex items-center justify-between">
        <div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>赚金币换取现实快乐</div>
          <h1 className="text-lg font-extrabold">冒险商店</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="btn-soft px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1">
            <Coins size={14} className="text-amber-500" /> {save.hero.gold} G
          </span>
          <button type="button" onClick={onOpenSettings} className="btn-subtle p-2" aria-label="个性化设置">
            <Settings size={17} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
      <div className="space-y-3">
      {/* Freeze ticket */}
      <div className="card-surface p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            <ShieldCheck size={20} />
          </span>
          <div>
            <div className="font-bold text-xs">摸鱼豁免券（连胜冻结）</div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              漏打一天自动保住连胜 · 持有 {save.hero.freezeTickets} 张
            </div>
          </div>
        </div>
        <button type="button" onClick={buyFreezeTicket} className="btn-accent px-3 py-1.5 text-xs font-bold shrink-0">
          80 G
        </button>
      </div>

      {/* Real-life wishes */}
      <div className="card-surface p-3.5 space-y-2">
        <div className="font-bold text-xs">现实心愿奖励（可自定义）</div>
        <div className="space-y-2">
          {wishes.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl">{w.icon}</span>
                <div className="min-w-0">
                  <div className="font-bold text-xs truncate">{w.title}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>已兑现 {w.redeemedCount} 次</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => deleteRewardWish(w.id)} className="p-1 text-red-400">
                  <Trash2 size={12} />
                </button>
                <button type="button" onClick={() => redeemReward(w.id)} className="btn-accent px-2.5 py-1.5 text-[11px] font-bold">
                  {w.costGold} G
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>

      <div className="space-y-3">
      {/* Saving goals */}
      {goals.length > 0 && (
        <div className="card-surface p-3.5 space-y-2">
          <div className="font-bold text-xs">攒钱小目标</div>
          {goals.map((g) => {
            const saved = g.savedGold ?? 0;
            const pct = Math.min(100, Math.round((saved / g.costGold) * 100));
            return (
              <div key={g.id} className="p-2.5 rounded-xl border space-y-2" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs">{g.icon} {g.title}</span>
                  <span className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>{saved}/{g.costGold} G</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
                </div>
                <div className="flex gap-1.5 justify-end">
                  <button type="button" onClick={() => contributeGoal(g.id, 50)} className="btn-soft px-2.5 py-1 text-[10px] font-bold">存 50G</button>
                  <button type="button" onClick={() => contributeGoal(g.id, 100)} className="btn-accent px-2.5 py-1 text-[10px] font-bold">存 100G</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add custom wish */}
      <div className="card-surface p-3.5 space-y-2 text-xs">
        <div className="font-bold">自定义新奖励 / 攒钱目标</div>
        <div className="flex gap-1.5">
          <input
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value.slice(0, 2))}
            className="w-11 text-center py-2 rounded-xl border"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="例如：买一束花 / 睡到自然醒"
            className="flex-1 px-2.5 py-2 rounded-xl border"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <input
            type="number"
            value={newCost}
            onChange={(e) => setNewCost(e.target.value)}
            placeholder="金币"
            className="px-2.5 py-2 rounded-xl border"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as 'wish' | 'goal')}
            className="px-2 py-2 rounded-xl border"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <option value="wish">单次兑换</option>
            <option value="goal">攒钱罐</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (!newTitle.trim()) return;
              addRewardWish(newTitle, Number(newCost) || 100, newIcon, newCat);
              setNewTitle('');
            }}
            className="btn-accent font-bold inline-flex items-center justify-center gap-1"
          >
            <Plus size={13} /> 添加
          </button>
        </div>
      </div>
      </div>
      </div>

      {/* Camp Decor */}
      <div className="card-surface p-3.5 space-y-2">
        <div className="font-bold text-xs">营地小屋装饰 & 伙伴配饰</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {DECOR_CATALOG.map((d) => {
            const owned = save.hero.ownedDecorIds.includes(d.id);
            const active = save.hero.activeDecorIds.includes(d.id);
            return (
              <div key={d.id} className="p-2.5 rounded-xl border space-y-1.5" style={{ background: 'var(--bg)', borderColor: active ? 'var(--accent)' : 'var(--border)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{d.emoji}</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {d.slot === 'petSkin' ? '伙伴' : '摆件'}
                  </span>
                </div>
                <div className="font-bold text-xs">{d.name}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{d.description}</div>
                <button
                  type="button"
                  onClick={() => (owned ? toggleDecor(d.id) : buyDecor(d.id))}
                  className={`w-full py-1.5 text-[11px] font-bold ${owned ? (active ? 'btn-soft' : 'btn-subtle') : 'btn-accent'}`}
                >
                  {owned ? (active ? '摆放中' : '已拥有·启用') : `${d.costGold} G`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
