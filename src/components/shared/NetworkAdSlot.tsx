import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
  }
}

interface NetworkAdSlotProps {
  className?: string;
}

export const NetworkAdSlot: React.FC<NetworkAdSlotProps> = ({ className = '' }) => {
  const client = (import.meta.env.VITE_ADSENSE_CLIENT || '').trim();
  const slot = (import.meta.env.VITE_ADSENSE_SLOT || '').trim();
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!client || !slot || pushedRef.current) return;
    pushedRef.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense initialization errors when blocked by browser/ad-blocker
    }
  }, [client, slot]);

  if (!client || !slot) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`bg-card border border-hairline rounded-[6px] p-4 space-y-2 ${className}`}
    >
      <div className="text-[11px] font-medium text-muted">Advertisement</div>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
