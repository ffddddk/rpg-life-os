export type ScreenOrientation = 'portrait' | 'landscape';
export type WindowSizeClass = 'compact' | 'medium' | 'expanded';
export type NavLayoutMode = 'bottom' | 'rail';

export interface WeekGridMetrics {
  axisWidth: number;
  rowHeight: number;
  compactText: boolean;
  showTeacher: boolean;
}

export interface ViewportLayout {
  width: number;
  height: number;
  orientation: ScreenOrientation;
  sizeClass: WindowSizeClass;
  navMode: NavLayoutMode;
  /** Rail width in px (0 when navMode === 'bottom') */
  railWidth: number;
  /** True on narrow phones or split-screen panes (<= 360px wide) */
  isUltraCompact: boolean;
  /** True on rotated phones with limited vertical height */
  isShortLandscape: boolean;
  /** True when the viewport is wide enough for 2-column content layouts */
  isTwoColumn: boolean;
  weekGrid: WeekGridMetrics;
}

/**
 * Pure responsive layout resolver based on Material 3 Window Size Classes
 * and mobile orientation heuristics.
 */
export function computeViewportLayout(rawWidth: number, rawHeight: number): ViewportLayout {
  const width = Math.max(280, Math.round(rawWidth || 390));
  const height = Math.max(280, Math.round(rawHeight || 844));
  const orientation: ScreenOrientation = width > height ? 'landscape' : 'portrait';
  const sizeClass: WindowSizeClass =
    width >= 840 ? 'expanded' : width >= 600 ? 'medium' : 'compact';

  const isUltraCompact = width <= 360;
  const isShortLandscape = orientation === 'landscape' && height <= 560;

  // Use a left navigation rail on tablets/desktops (>= 768px) or landscape phones (>= 560px wide)
  // so landscape height is never wasted by a 62px bottom tab bar.
  const navMode: NavLayoutMode =
    width >= 768 || (orientation === 'landscape' && width >= 560) ? 'rail' : 'bottom';

  const railWidth =
    navMode === 'bottom'
      ? 0
      : width >= 1024 && !isShortLandscape
        ? 188
        : 72;

  const contentWidth = Math.max(280, width - railWidth);
  const isTwoColumn = contentWidth >= 600;

  let weekGrid: WeekGridMetrics;
  if (isUltraCompact) {
    weekGrid = { axisWidth: 33, rowHeight: 52, compactText: true, showTeacher: false };
  } else if (isShortLandscape) {
    weekGrid = {
      axisWidth: 44,
      rowHeight: height <= 390 ? 44 : 48,
      compactText: false,
      showTeacher: contentWidth >= 680,
    };
  } else if (contentWidth >= 720) {
    weekGrid = {
      axisWidth: 50,
      rowHeight: 64,
      compactText: false,
      showTeacher: true,
    };
  } else if (contentWidth >= 520) {
    weekGrid = {
      axisWidth: 44,
      rowHeight: 60,
      compactText: false,
      showTeacher: false,
    };
  } else {
    weekGrid = {
      axisWidth: 38,
      rowHeight: 58,
      compactText: false,
      showTeacher: false,
    };
  }

  return {
    width,
    height,
    orientation,
    sizeClass,
    navMode,
    railWidth,
    isUltraCompact,
    isShortLandscape,
    isTwoColumn,
    weekGrid,
  };
}
