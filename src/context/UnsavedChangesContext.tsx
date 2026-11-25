import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BottomSheetModal } from '../components/shared/MotionPrimitives';

interface UnsavedChangesContextValue {
  isDirty: boolean;
  setDirtyKey: (key: string, dirty: boolean) => void;
  clearAllDirty: () => void;
  confirmLeave: (onProceed: () => void) => void;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextValue | null>(null);

export const UnsavedChangesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dirtyKeysRef = useRef<Set<string>>(new Set());
  const [isDirty, setIsDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const syncFlag = useCallback(() => {
    setIsDirty(dirtyKeysRef.current.size > 0);
  }, []);

  const setDirtyKey = useCallback(
    (key: string, dirty: boolean) => {
      const had = dirtyKeysRef.current.has(key);
      if (dirty && !had) {
        dirtyKeysRef.current.add(key);
        syncFlag();
      } else if (!dirty && had) {
        dirtyKeysRef.current.delete(key);
        syncFlag();
      }
    },
    [syncFlag]
  );

  const clearAllDirty = useCallback(() => {
    if (dirtyKeysRef.current.size > 0) {
      dirtyKeysRef.current.clear();
      syncFlag();
    }
  }, [syncFlag]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const confirmLeave = useCallback((onProceed: () => void) => {
    if (dirtyKeysRef.current.size === 0) {
      onProceed();
      return;
    }
    setPendingAction(() => onProceed);
  }, []);

  const handleStay = () => {
    setPendingAction(null);
  };

  const handleDiscard = () => {
    const action = pendingAction;
    setPendingAction(null);
    dirtyKeysRef.current.clear();
    setIsDirty(false);
    action?.();
  };

  return (
    <UnsavedChangesContext.Provider
      value={{ isDirty, setDirtyKey, clearAllDirty, confirmLeave }}
    >
      {children}
      <BottomSheetModal
        open={Boolean(pendingAction)}
        onClose={handleStay}
        ariaLabelledBy="unsaved-title"
        maxWidthClass="sm:max-w-md"
      >
        <div
          className="p-4 sm:p-6 space-y-4"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <div className="space-y-2">
            <h2 id="unsaved-title" className="font-display text-lg font-semibold text-ink">
              Discard unsaved changes?
            </h2>
            <p className="text-sm text-muted">
              You have unsaved edits on this form. Leaving now will discard them.
            </p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button type="button" onClick={handleStay} className="btn-secondary w-full sm:w-auto">
              Keep editing
            </button>
            <button
              type="button"
              onClick={handleDiscard}
              className="btn-primary bg-tomato border-tomato w-full sm:w-auto"
            >
              Discard & leave
            </button>
          </div>
        </div>
      </BottomSheetModal>
    </UnsavedChangesContext.Provider>
  );
};

export function useUnsavedChanges(): UnsavedChangesContextValue {
  const ctx = useContext(UnsavedChangesContext);
  if (!ctx) throw new Error('useUnsavedChanges must be used inside UnsavedChangesProvider');
  return ctx;
}
