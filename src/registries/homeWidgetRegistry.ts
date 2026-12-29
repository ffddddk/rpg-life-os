import type { HomeWidgetId } from '../domain/types';

export interface HomeWidgetDef {
  id: HomeWidgetId;
  label: string;
  description: string;
  defaultVisible: boolean;
}

/**
 * Home schedule widget registry.
 * Adding a widget here automatically exposes visibility toggle + ordering in Settings.
 */
export const HOME_WIDGET_REGISTRY: HomeWidgetDef[] = [
  { id: 'statusBar', label: 'RPG 状态栏', description: '等级、XP、HP、金币与连胜火焰', defaultVisible: true },
  { id: 'companion', label: '伙伴互动卡', description: '可点击摸头提升心情与形态展示', defaultVisible: true },
  { id: 'portal', label: 'Antigravity 传送门', description: 'App 内一键直达 Google Antigravity', defaultVisible: true },
  { id: 'bossBar', label: '本周讨伐 Boss', description: '展示本周 Boss 剩余血量与进度', defaultVisible: true },
  { id: 'quote', label: '今日系统寄语', description: '随语气偏好切换的每日激励/吐槽', defaultVisible: true },
  { id: 'unscheduledTodos', label: '无时间待办快捷卡', description: '未设定具体时刻的今日任务勾选', defaultVisible: true },
];

export const HOME_WIDGET_MAP = new Map<HomeWidgetId, HomeWidgetDef>(
  HOME_WIDGET_REGISTRY.map((w) => [w.id, w])
);
