import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { formatRs } from '../../lib/pricing';
import { EASE_OUT } from './MotionPrimitives';

export interface SalesBarDatum {
  label: string;
  value: number;
  count?: number;
}

interface SalesBarChartProps {
  data: SalesBarDatum[];
  heightPx?: number;
}

export const SalesBarChart: React.FC<SalesBarChartProps> = ({ data, heightPx = 180 }) => {
  const reduced = useReducedMotion();
  const maxValue = Math.max(1, ...data.map((d) => d.value));
  const peakIndex = data.reduce(
    (best, d, i) => (d.value > data[best].value ? i : best),
    0
  );
  const needsScroll = data.length > 10;

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className={needsScroll ? 'min-w-[640px]' : 'w-full'}>
        <div
          className="flex items-end gap-2 sm:gap-3 border-b border-hairline pt-6 pb-2"
          style={{ height: `${heightPx + 36}px` }}
        >
          {data.map((d, i) => {
            const isPeak = d.value > 0 && i === peakIndex;
            const pct = Math.max(4, Math.round((d.value / maxValue) * 100));
            return (
              <div
                key={d.label}
                className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
              >
                <div className="text-xs text-muted tabular-nums mb-1 truncate max-w-full">
                  {d.value > 0 ? formatRs(d.value).replace('Rs ', '') : '0'}
                </div>
                <motion.div
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{
                    duration: reduced ? 0 : 0.6,
                    delay: reduced ? 0 : Math.min(i, 12) * 0.025,
                    ease: EASE_OUT,
                  }}
                  className={`w-full max-w-[36px] rounded-t-[4px] origin-bottom ${
                    isPeak ? 'bg-sunshine border border-forest' : 'bg-forest'
                  }`}
                  style={{ height: `${pct}%` }}
                  title={`${d.label}: ${formatRs(d.value)}${
                    d.count !== undefined ? ` (${d.count} orders)` : ''
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 pt-2">
          {data.map((d, i) => {
            const isPeak = d.value > 0 && i === peakIndex;
            return (
              <div
                key={d.label}
                className={`flex-1 text-center text-xs tabular-nums truncate ${
                  isPeak
                    ? 'font-semibold text-ink underline decoration-sunshine decoration-2 underline-offset-4'
                    : 'text-muted'
                }`}
              >
                {d.label}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
