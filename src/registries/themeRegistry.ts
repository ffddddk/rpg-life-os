import type {
  DensityId,
  LayoutPreset,
  PaletteId,
  RadiusId,
  TextureId,
  ThemeMode,
} from '../domain/types';

export interface LayoutPresetDef {
  id: LayoutPreset;
  name: string;
  description: string;
  badge: string;
}

export const LAYOUT_PRESETS: LayoutPresetDef[] = [
  { id: 'classic', name: '经典手账', description: '温暖层次感、伙伴卡片 + 舒适时间轴', badge: '默认' },
  { id: 'minimal', name: '极简日程', description: '时间表绝对优先、紧凑高信息密度', badge: '高效' },
  { id: 'dashboard', name: '仪表盘 HUD', description: '双列模块化数据卡片 + 掌控感时间轴', badge: '硬核' },
];

export const THEME_MODES: Array<{ id: ThemeMode; label: string }> = [
  { id: 'light', label: '浅色纸感' },
  { id: 'dark', label: '深色护眼' },
  { id: 'system', label: '跟随系统' },
];

export interface PaletteDef {
  id: PaletteId;
  label: string;
  accent: string;
  accentSoft: string;
  accentDark: string;
}

export const PALETTES: PaletteDef[] = [
  { id: 'amber', label: '暖琥珀', accent: '#c97a2b', accentSoft: '#f6e7d1', accentDark: '#e39a4b' },
  { id: 'sage', label: '鼠尾草', accent: '#3e7c59', accentSoft: '#dfeee4', accentDark: '#63b083' },
  { id: 'ocean', label: '海盐蓝', accent: '#2f6fa5', accentSoft: '#dceaf6', accentDark: '#5ca3de' },
  { id: 'sakura', label: '樱花桃', accent: '#c65a7b', accentSoft: '#f8e1e8', accentDark: '#e580a0' },
  { id: 'nebula', label: '星云紫', accent: '#6d4fc2', accentSoft: '#e8e2f9', accentDark: '#9a80e6' },
  { id: 'ink', label: '极简墨', accent: '#2e2b27', accentSoft: '#e6e2dc', accentDark: '#d6d1c8' },
];

export const TEXTURES: Array<{ id: TextureId; label: string; desc: string }> = [
  { id: 'plain', label: '纯色', desc: '干净无纹理' },
  { id: 'dots', label: '点阵', desc: '手账圆点底纹' },
  { id: 'grid', label: '方格', desc: '工程坐标方格' },
  { id: 'grain', label: '微噪', desc: '温润纸张颗粒' },
];

export const RADII: Array<{ id: RadiusId; label: string; cardPx: string; btnPx: string }> = [
  { id: 'pixel', label: '硬朗方角', cardPx: '4px', btnPx: '4px' },
  { id: 'soft', label: '柔和圆角', cardPx: '16px', btnPx: '12px' },
  { id: 'pill', label: '胶囊大圆角', cardPx: '24px', btnPx: '999px' },
];

export const DENSITIES: Array<{ id: DensityId; label: string; scale: string }> = [
  { id: 'compact', label: '紧凑', scale: '0.92' },
  { id: 'normal', label: '标准', scale: '1' },
  { id: 'comfortable', label: '宽松', scale: '1.08' },
];

export function resolveEffectiveMode(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode === 'dark' ? 'dark' : 'light';
}

export function getPaletteColor(id?: PaletteId): string {
  return PALETTES.find((p) => p.id === id)?.accent ?? PALETTES[0].accent;
}
