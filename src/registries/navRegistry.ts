import { CalendarDays, CheckSquare, Shield, ShoppingBag, Timer } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { NavTabId } from '../domain/types';

export interface NavRegistryItem {
  id: NavTabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  pinned?: boolean;
  description: string;
}

/**
 * Bottom navigation registry.
 * Adding a new top-level page only requires adding an entry here + mapping it in App.tsx.
 * NOTE: Pages are strictly switched via tapping the bottom bar (no horizontal swipe).
 */
export const NAV_REGISTRY: NavRegistryItem[] = [
  { id: 'home', label: '日程', shortLabel: '日程', icon: CalendarDays, pinned: true, description: '当日与当周时间安排' },
  { id: 'quests', label: '任务', shortLabel: '任务', icon: CheckSquare, description: '主线、支线、习惯与导入' },
  { id: 'focus', label: '专注', shortLabel: '专注', icon: Timer, description: '番茄远征讨伐 Boss' },
  { id: 'hero', label: '角色', shortLabel: '角色', icon: Shield, description: '属性、技能、装备与周报' },
  { id: 'shop', label: '商店', shortLabel: '商店', icon: ShoppingBag, description: '现实奖励、装饰与设置' },
];

export const NAV_MAP = new Map<NavTabId, NavRegistryItem>(NAV_REGISTRY.map((i) => [i.id, i]));
