import React from 'react';

export const PageSkeleton: React.FC = () => {
  return (
    <div className="min-h-dvh bg-cream text-ink flex flex-col md:flex-row">
      <div className="hidden md:block w-60 lg:w-64 shrink-0 border-r border-hairline bg-card p-4 space-y-4">
        <div className="h-10 rounded-[6px] skeleton-shimmer" />
        <div className="space-y-2 pt-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-11 rounded-[6px] skeleton-shimmer" />
          ))}
        </div>
      </div>
      <div className="flex-1 container-staff py-6 space-y-6">
        <div className="h-12 border border-hairline rounded-[6px] skeleton-shimmer" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 border border-hairline rounded-[6px] skeleton-shimmer" />
          ))}
        </div>
        <div className="h-64 border border-hairline rounded-[6px] skeleton-shimmer" />
      </div>
    </div>
  );
};

export const ContentSkeleton: React.FC = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="h-24 border border-hairline rounded-[6px] skeleton-shimmer" />
      ))}
    </div>
    <div className="h-64 border border-hairline rounded-[6px] skeleton-shimmer" />
  </div>
);

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => (
  <div
    className={`bg-card border border-hairline rounded-[6px] p-8 text-center flex flex-col items-center justify-center gap-3 ${className}`}
  >
    {icon && (
      <div className="w-11 h-11 rounded-[6px] bg-cream border border-hairline flex items-center justify-center text-muted">
        {icon}
      </div>
    )}
    <div className="space-y-1 max-w-sm">
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      {description && <p className="text-sm text-muted leading-relaxed">{description}</p>}
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message,
  onRetry,
  className = '',
}) => (
  <div
    role="alert"
    className={`bg-card border border-tomato/30 rounded-[6px] p-6 text-center flex flex-col items-center justify-center gap-3 ${className}`}
  >
    <div className="space-y-1 max-w-md">
      <h3 className="font-display text-lg font-semibold text-tomato">{title}</h3>
      <p className="text-sm text-muted leading-relaxed">{message}</p>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[40px] px-4 rounded-[6px] bg-forest text-white text-sm font-medium hover:bg-forest/90 active:scale-[0.97] transition-all focus-visible:outline-2 focus-visible:outline-forest"
      >
        Try again
      </button>
    )}
  </div>
);
