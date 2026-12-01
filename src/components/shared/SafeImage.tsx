import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { UtensilsCrossed } from 'lucide-react';
import { EASE_OUT } from './MotionPrimitives';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  hideOnError?: boolean;
  loading?: 'lazy' | 'eager';
  fallbackIcon?: React.ReactNode;
  /** Subtle zoom on hover (desktop). Disabled under reduced-motion. */
  zoomOnHover?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  hideOnError = false,
  loading = 'lazy',
  fallbackIcon,
  zoomOnHover = false,
}) => {
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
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
    <div className={`relative overflow-hidden shrink-0 ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 bg-cream animate-pulse" aria-hidden="true" />
      )}
      <motion.img
        src={cleanSrc}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: loaded ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : 0.28, ease: EASE_OUT }}
        whileHover={zoomOnHover && !reduced ? { scale: 1.06 } : undefined}
        className="w-full h-full object-cover"
        style={{ transformOrigin: 'center' }}
      />
    </div>
  );
};
