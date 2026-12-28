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
          className={`fixed inset-0 z-50 overflow-y-auto bg-black/50 flex items-end justify-center sm:items-start sm:p-4 ${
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
            className={`bg-card border border-hairline rounded-t-[14px] sm:rounded-[6px] w-full ${maxWidthClass} sm:my-8 max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto ${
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

interface InteractiveButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  success?: boolean;
  children: React.ReactNode;
}

/**
 * Tactile button with spring press, loading state, and success feedback.
 */
export const InteractiveButton: React.FC<InteractiveButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  success = false,
  disabled,
  className = '',
  children,
  ...props
}) => {
  const reduced = useReducedMotion();
  const isDisabled = disabled || loading;

  const variantClasses = {
    primary: 'bg-forest text-white hover:bg-forest/90 border border-transparent',
    secondary: 'bg-card text-ink border border-hairline hover:bg-cream',
    ghost: 'bg-transparent text-ink hover:bg-cream border border-transparent',
    danger: 'bg-tomato text-white hover:bg-tomato/90 border border-transparent',
  }[variant];

  const sizeClasses = {
    sm: 'min-h-[36px] px-3 text-xs',
    md: 'min-h-[44px] px-4 text-sm',
    lg: 'min-h-[48px] px-6 text-base',
  }[size];

  return (
    <motion.button
      whileTap={reduced || isDisabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.12, ease: EASE_OUT }}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:opacity-50 disabled:pointer-events-none ${variantClasses} ${sizeClasses} ${className}`}
      {...(props as any)}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0"
        />
      )}
      {success && !loading && (
        <span aria-hidden="true" className="text-current font-bold">✓</span>
      )}
      {children}
    </motion.button>
  );
};

interface InteractiveCardProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/**
 * Card with subtle hover lift and tactile press state when interactive.
 */
export const InteractiveCard: React.FC<InteractiveCardProps> = ({
  children,
  onClick,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const isInteractive = Boolean(onClick);

  if (isInteractive) {
    return (
      <motion.div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick?.();
          }
        }}
        whileHover={reduced ? undefined : { y: -2 }}
        whileTap={reduced ? undefined : { scale: 0.99 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        className={`bg-card border border-hairline rounded-[6px] transition-colors hover:border-forest/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest cursor-pointer ${className}`}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div className={`bg-card border border-hairline rounded-[6px] ${className}`}>
      {children}
    </div>
  );
};

export const StaggerList: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : 'hidden'}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduced ? 0 : 0.04,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: reduced ? 0 : 0.22, ease: EASE_OUT },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface DropdownMenuProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}

export const DropdownMenu: React.FC<DropdownMenuProps> = ({
  open,
  onClose,
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          className={`bg-card border border-hairline rounded-[6px] shadow-lg z-40 ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface SlideDrawerProps {
  open: boolean;
  onClose: () => void;
  side?: 'left' | 'right' | 'bottom';
  ariaLabel: string;
  children: React.ReactNode;
  className?: string;
}

export const SlideDrawer: React.FC<SlideDrawerProps> = ({
  open,
  onClose,
  side = 'right',
  ariaLabel,
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const posClasses = {
    left: 'inset-y-0 left-0 w-72 max-w-[85vw] border-r',
    right: 'inset-y-0 right-0 w-80 max-w-[90vw] border-l',
    bottom: 'inset-x-0 bottom-0 max-h-[85dvh] border-t rounded-t-[12px]',
  }[side];

  const initialAnim = reduced
    ? false
    : side === 'left'
    ? { x: '-100%' }
    : side === 'right'
    ? { x: '100%' }
    : { y: '100%' };

  const exitAnim = reduced
    ? undefined
    : side === 'left'
    ? { x: '-100%' }
    : side === 'right'
    ? { x: '100%' }
    : { y: '100%' };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.18 }}
          className="fixed inset-0 z-50 bg-black/50"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            initial={initialAnim}
            animate={{ x: 0, y: 0 }}
            exit={exitAnim}
            transition={{ duration: reduced ? 0 : 0.24, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed ${posClasses} bg-card border-hairline overflow-y-auto ${className}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
