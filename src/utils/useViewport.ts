import { useEffect, useState } from 'react';
import { computeViewportLayout, type ViewportLayout } from '../domain/responsive';

function readViewport(): ViewportLayout {
  if (typeof window === 'undefined') {
    return computeViewportLayout(390, 844);
  }
  const vv = window.visualViewport;
  const w = vv ? vv.width : window.innerWidth;
  const h = vv ? vv.height : window.innerHeight;
  return computeViewportLayout(w || window.innerWidth, h || window.innerHeight);
}

/**
 * Reactive viewport hook that responds smoothly to window resize,
 * Android/iOS orientation rotation, foldable posture changes, and split-screen resizing.
 */
export function useViewport(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(readViewport);

  useEffect(() => {
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = readViewport();
        setLayout((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.orientation === next.orientation &&
          prev.navMode === next.navMode
            ? prev
            : next
        );
      });
    };

    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('orientationchange', scheduleUpdate);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleUpdate);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      vv?.removeEventListener('resize', scheduleUpdate);
    };
  }, []);

  return layout;
}
