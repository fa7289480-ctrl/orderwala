import React, { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { PLATFORM_NAME } from '../../lib/mock';

interface BrandLogoProps {
  title?: string;
  tagline?: string;
  logoUrl?: string;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  title = PLATFORM_NAME,
  tagline = 'Restaurant Management Platform',
  logoUrl,
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const showLogoImg = Boolean(logoUrl && logoUrl.trim() && !imgError);

  return (
    <div className="flex items-center gap-3 min-w-0">
      {showLogoImg ? (
        <img
          src={logoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-10 h-10 rounded-full object-cover border border-hairline shrink-0 bg-card"
        />
      ) : (
        <div
          className="w-10 h-10 rounded-full bg-forest text-white flex items-center justify-center shrink-0 border border-hairline"
          aria-hidden="true"
        >
          <Utensils className="w-4 h-4" />
        </div>
      )}
      <div className="min-w-0">
        <div className="font-display font-semibold text-base sm:text-lg text-ink leading-tight truncate">
          {title}
        </div>
        {!compact && (
          <div className="text-xs text-muted leading-tight truncate">{tagline}</div>
        )}
      </div>
    </div>
  );
};
