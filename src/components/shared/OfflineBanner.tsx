import React from 'react';
import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EASE_OUT } from './MotionPrimitives';

export const OfflineBanner: React.FC<{ message?: string }> = ({
  message = 'You are offline. Changes will sync when connection returns.',
}) => {
  const isOnline = useOnlineStatus();
  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -12 }}
          transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
          role="status"
          className="bg-tomato text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 no-print"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
