import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { BottomSheetModal } from './MotionPrimitives';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="btn-secondary text-xs whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        Install app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="btn-secondary text-xs whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          Install
        </button>
        <BottomSheetModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          ariaLabel="Install on iPhone or iPad"
          maxWidthClass="sm:max-w-sm"
        >
          <div
            className="p-4 sm:p-6 space-y-3"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-ink">
                Install on iPhone or iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="text-sm text-muted space-y-2 list-decimal list-inside">
              <li>Tap the Share icon in the Safari bar.</li>
              <li>Scroll down and tap Add to Home Screen.</li>
            </ol>
          </div>
        </BottomSheetModal>
      </>
    );
  }

  return null;
};
