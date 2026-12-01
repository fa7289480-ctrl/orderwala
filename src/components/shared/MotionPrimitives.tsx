import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface CountUpNumberProps {
  value: number;
  formatter?: (val: number) => string;
  durationMs?: number;
  className?: string;
}

/**
 * Counts up a numeric KPI once on mount using rAF, then snaps cleanly on later live updates.
 */
export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  formatter = (v) => String(Math.round(v)),
  durationMs = 450,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(() => (reduced ? value : 0));
  const hasAnimatedMount = useRef(false);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      hasAnimatedMount.current = true;
      return;
    }

    if (hasAnimatedMount.current) {
      setDisplay(value);
      return;
    }

    if (value === 0) {
      setDisplay(0);
      return;
    }

    hasAnimatedMount.current = true;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, reduced]);

  return <span className={`tabular-nums ${className}`}>{formatter(display)}</span>;
};

interface RouteTransitionProps {
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}

export const RouteTransition: React.FC<RouteTransitionProps> = ({
  routeKey,
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      key={routeKey}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface BottomSheetModalProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  className?: string;
  isPrintSheet?: boolean;
  children: React.ReactNode;
}

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  open,
  onClose,
  ariaLabel,
  ariaLabelledBy,
  maxWidthClass = 'sm:max-w-md',
  className = '',
  isPrintSheet = false,
  children,
}) => {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    // Lock body scroll while any modal is open so background does not shift.
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarGap > 0) {
      document.body.style.paddingRight = `${scrollbarGap}px`;
    }
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.18 }}
          className={`fixed inset-0 z-50 overflow-y-auto bg-black/50 flex items-start justify-center p-4 ${
            isPrintSheet ? '' : 'no-print'
          }`}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            initial={reduced ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
            className={`bg-card border border-hairline rounded-[6px] w-full ${maxWidthClass} my-8 max-h-[90vh] overflow-y-auto ${
              isPrintSheet ? 'print-sheet' : ''
            } ${className}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  id,
}) => {
  const reduced = useReducedMotion();
  return (
    <label
      htmlFor={id}
      className="flex items-center justify-between gap-3 min-h-[44px] py-1 cursor-pointer select-none"
    >
      <span className="text-sm text-ink">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex items-center w-11 h-6 rounded-[6px] border transition-colors duration-200 shrink-0 focus-visible:outline-2 focus-visible:outline-forest ${
          checked
            ? 'bg-forest border-forest'
            : 'bg-cream border-hairline'
        }`}
      >
        <motion.span
          layout
          transition={
            reduced
              ? { duration: 0 }
              : { type: 'spring', stiffness: 500, damping: 32 }
          }
          className={`block w-4 h-4 rounded-[4px] bg-white border border-hairline/40 ${
            checked ? 'ms-6' : 'ms-1'
          }`}
        />
      </button>
    </label>
  );
};
