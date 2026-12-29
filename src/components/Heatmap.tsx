import { getLastNDays, toLocalDateKey } from '../domain/dates';
import type { ActivityLog } from '../domain/types';

export function Heatmap({ activityByDate }: { activityByDate: Record<string, ActivityLog> }) {
  const days = getLastNDays(toLocalDateKey(), 84); // 12 weeks
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }

  const levelOf = (log?: ActivityLog) => {
    if (!log) return 0;
    const score = log.questsDone + Math.floor(log.focusMinutes / 25);
    if (score >= 6) return 4;
    if (score >= 4) return 3;
    if (score >= 2) return 2;
    if (score >= 1) return 1;
    return 0;
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-1 justify-between overflow-x-auto no-scrollbar pb-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1 shrink-0">
            {week.map((dateKey) => {
              const lv = levelOf(activityByDate[dateKey]);
              const bg =
                lv === 0
                  ? 'var(--bg-subtle)'
                  : lv === 1
                    ? 'color-mix(in srgb, var(--accent) 26%, var(--bg-subtle))'
                    : lv === 2
                      ? 'color-mix(in srgb, var(--accent) 48%, var(--bg-subtle))'
                      : lv === 3
                        ? 'color-mix(in srgb, var(--accent) 72%, var(--bg-subtle))'
                        : 'var(--accent)';
              return (
                <div
                  key={dateKey}
                  title={`${dateKey}: ${activityByDate[dateKey]?.questsDone || 0} 任务 · ${activityByDate[dateKey]?.focusMinutes || 0}m`}
                  className="w-3.5 h-3.5 rounded-[4px]"
                  style={{ background: bg }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
        <span>近 12 周</span>
        <div className="flex items-center gap-1">
          <span>少</span>
          {[0, 0.28, 0.52, 0.76, 1].map((a, idx) => (
            <span
              key={idx}
              className="w-2.5 h-2.5 rounded-[3px] inline-block"
              style={{
                background: a === 0 ? 'var(--bg-subtle)' : `color-mix(in srgb, var(--accent) ${a * 100}%, var(--bg-subtle))`,
              }}
            />
          ))}
          <span>多</span>
        </div>
      </div>
    </div>
  );
}
