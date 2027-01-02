import { STAT_META } from '../domain/catalogs';
import type { StatKey } from '../domain/types';

const KEYS: StatKey[] = ['INT', 'FOC', 'CRT', 'CHR', 'DIS', 'STR'];

export function RadarChart({ stats, size = 210 }: { stats: Record<StatKey, number>; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const values = KEYS.map((k) => stats[k]);
  const maxVal = Math.max(20, ...values, 1);

  const pt = (idx: number, ratio: number) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / KEYS.length;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const polyPoints = KEYS.map((k, i) => pt(i, Math.min(1, stats[k] / maxVal)).join(',')).join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block w-full max-w-[220px] h-auto">
      {rings.map((r) => (
        <polygon
          key={r}
          points={KEYS.map((_, i) => pt(i, r).join(',')).join(' ')}
          fill="none"
          stroke="var(--border)"
          strokeWidth={r === 1 ? 1.2 : 0.8}
        />
      ))}
      {KEYS.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border)" strokeWidth="0.8" />;
      })}
      <polygon
        points={polyPoints}
        fill="color-mix(in srgb, var(--accent) 28%, transparent)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      {KEYS.map((k, i) => {
        const [vx, vy] = pt(i, Math.min(1, stats[k] / maxVal));
        const [lx, ly] = pt(i, 1.27);
        return (
          <g key={k}>
            <circle cx={vx} cy={vy} r="3.5" fill="var(--accent)" />
            <text
              x={lx}
              y={ly - 3}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--text)"
            >
              {STAT_META[k].label}
            </text>
            <text
              x={lx}
              y={ly + 10}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="10"
              fill="var(--text-muted)"
            >
              {stats[k]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
