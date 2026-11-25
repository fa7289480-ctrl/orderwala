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
