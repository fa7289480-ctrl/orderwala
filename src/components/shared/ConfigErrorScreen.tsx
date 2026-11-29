import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { getMissingFirebaseEnvKeys } from '../../lib/firebase';

/**
 * Shown when required Firebase environment variables are missing.
 * Lists exact variable names so deployers can fix configuration quickly.
 */
export const ConfigErrorScreen: React.FC = () => {
  const missing = getMissingFirebaseEnvKeys();

  return (
    <div className="min-h-dvh flex items-center justify-center bg-cream p-6">
      <div className="max-w-md w-full bg-card border border-hairline rounded-[10px] p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold text-ink">
              Configuration required
            </h1>
            <p className="text-sm text-muted mt-1 leading-relaxed">
              OrderWala cannot start because required Firebase environment variables are missing.
              Set them in your deployment environment (Cloudflare Pages / Vite) and redeploy.
            </p>
          </div>
        </div>

        {missing.length > 0 && (
          <div className="bg-cream/80 border border-hairline rounded-[6px] p-3">
            <p className="text-xs font-medium text-ink mb-2">Missing variables:</p>
            <ul className="space-y-1 font-mono text-xs text-forest">
              {missing.map((key) => (
                <li key={key} className="break-all">
                  {key}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-muted leading-relaxed">
          Optional: <code className="font-mono">VITE_FIREBASE_DATABASE_ID</code> for a non-default
          Firestore database. Never commit secrets or fall back to committed config files.
        </p>
      </div>
    </div>
  );
};
