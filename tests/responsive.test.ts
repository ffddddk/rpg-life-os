import { describe, expect, it } from 'vitest';
import { computeViewportLayout } from '../src/domain/responsive';

describe('responsive viewport layout', () => {
  it('uses bottom nav and compact single-column layout on standard portrait phones', () => {
    const vp = computeViewportLayout(390, 844);
    expect(vp.orientation).toBe('portrait');
    expect(vp.sizeClass).toBe('compact');
    expect(vp.navMode).toBe('bottom');
    expect(vp.railWidth).toBe(0);
    expect(vp.isTwoColumn).toBe(false);
    expect(vp.isUltraCompact).toBe(false);
    expect(vp.weekGrid).toMatchObject({ axisWidth: 38, rowHeight: 58 });
  });

  it('switches to ultra-compact week metrics on small screens (<= 360px)', () => {
    const vp = computeViewportLayout(320, 640);
    expect(vp.isUltraCompact).toBe(true);
    expect(vp.navMode).toBe('bottom');
    expect(vp.weekGrid.axisWidth).toBe(33);
    expect(vp.weekGrid.compactText).toBe(true);
  });

  it('switches to left compact rail and two-column split on rotated landscape phones', () => {
    const vp = computeViewportLayout(844, 390);
    expect(vp.orientation).toBe('landscape');
    expect(vp.isShortLandscape).toBe(true);
    expect(vp.navMode).toBe('rail');
    expect(vp.railWidth).toBe(72);
    expect(vp.isTwoColumn).toBe(true);
    expect(vp.weekGrid.rowHeight).toBeLessThanOrEqual(48);
  });

  it('uses compact rail on medium portrait tablets (768x1024)', () => {
    const vp = computeViewportLayout(768, 1024);
    expect(vp.orientation).toBe('portrait');
    expect(vp.sizeClass).toBe('medium');
    expect(vp.navMode).toBe('rail');
    expect(vp.railWidth).toBe(72);
    expect(vp.isTwoColumn).toBe(true);
  });

  it('expands left sidebar and shows timetable teachers on large tablets & desktops (1280x800)', () => {
    const vp = computeViewportLayout(1280, 800);
    expect(vp.orientation).toBe('landscape');
    expect(vp.sizeClass).toBe('expanded');
    expect(vp.isShortLandscape).toBe(false);
    expect(vp.navMode).toBe('rail');
    expect(vp.railWidth).toBe(188);
    expect(vp.isTwoColumn).toBe(true);
    expect(vp.weekGrid.showTeacher).toBe(true);
  });
});
