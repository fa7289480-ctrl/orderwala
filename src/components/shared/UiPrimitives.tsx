import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { CountUpNumber, EASE_OUT } from './MotionPrimitives';

interface KpiCardProps {
  label: string;
  value: number | string;
  formatter?: (val: number) => string;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'forest' | 'carrot' | 'tomato';
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  formatter,
  hint,
  icon: Icon,
  tone = 'default',
  className = '',
}) => {
  const valueColorClass =
    tone === 'carrot'
      ? 'text-carrot'
      : tone === 'tomato'
      ? 'text-tomato'
      : tone === 'forest'
      ? 'text-forest dark:text-kiwi'
      : 'text-ink';

  return (
    <div className={`surface-card p-4 md:p-5 flex flex-col justify-between gap-2 min-w-0 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted truncate">{label}</span>
        {Icon && <Icon className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />}
      </div>
      <div className={`font-display text-2xl sm:text-[26px] leading-tight font-semibold tabular-nums truncate ${valueColorClass}`}>
        {typeof value === 'number' ? (
          <CountUpNumber value={value} formatter={formatter} />
        ) : (
          value
        )}
      </div>
      {hint && <div className="text-xs text-muted truncate">{hint}</div>}
    </div>
  );
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const groupId = useId();
  const reduced = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded-[8px] bg-cream border border-hairline max-w-full overflow-x-auto ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative min-h-[36px] px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors ${
              active ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`${groupId}-seg`}
                className="absolute inset-0 rounded-[6px] bg-card border border-hairline shadow-sm"
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {opt.label}
              {typeof opt.count === 'number' && (
                <span className={`tabular-nums ${active ? 'text-muted' : 'text-muted/70'}`}>
                  {opt.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface StatusTagProps {
  tone: 'forest' | 'carrot' | 'tomato' | 'sunshine' | 'neutral';
  label: string;
  icon?: LucideIcon;
  className?: string;
}

export const StatusTag: React.FC<StatusTagProps> = ({
  tone,
  label,
  icon: Icon,
  className = '',
}) => {
  const styles =
    tone === 'forest'
      ? 'bg-forest/10 text-forest dark:bg-kiwi/15 dark:text-kiwi border-forest/20 dark:border-kiwi/30'
      : tone === 'carrot'
      ? 'bg-carrot/10 text-carrot border-carrot/25'
      : tone === 'tomato'
      ? 'bg-tomato/10 text-tomato border-tomato/25'
      : tone === 'sunshine'
      ? 'bg-sunshine/30 text-ink border-sunshine/60'
      : 'bg-cream text-muted border-hairline';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-[11px] font-semibold whitespace-nowrap shrink-0 ${styles} ${className}`}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
};

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) => (
  <div className={`surface-card p-8 md:p-10 text-center space-y-3 ${className}`}>
    <div className="w-11 h-11 rounded-[10px] bg-cream border border-hairline mx-auto flex items-center justify-center text-muted">
      <Icon className="w-5 h-5" aria-hidden="true" />
    </div>
    <div className="space-y-1 max-w-md mx-auto">
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="text-xs sm:text-sm text-muted leading-relaxed">{description}</p>
    </div>
    {action && <div className="pt-1 flex justify-center">{action}</div>}
  </div>
);

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  action,
  className = '',
}) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
    <div className="min-w-0 space-y-0.5">
      <h2 className="font-display text-lg font-semibold text-ink truncate">{title}</h2>
      {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
    </div>
    {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
  </div>
);
