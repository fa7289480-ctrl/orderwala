import React, { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  hideOnError?: boolean;
  loading?: 'lazy' | 'eager';
  fallbackIcon?: React.ReactNode;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  hideOnError = false,
  loading = 'lazy',
  fallbackIcon,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const cleanSrc = src?.trim();
  if (!cleanSrc || failed) {
    if (hideOnError) return null;
    return (
      <div
        className={`flex items-center justify-center bg-cream border border-hairline text-muted shrink-0 ${fallbackClassName || className}`}
        aria-hidden="true"
      >
        {fallbackIcon || <UtensilsCrossed className="w-4 h-4 opacity-70" />}
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
