import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  refreshing: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '', refreshing: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error occurred.', refreshing: false };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  private refreshApplicationFiles = async (): Promise<void> => {
    if (this.state.refreshing) return;
    this.setState({ refreshing: true });

    try {
      // Remove only this app's navigation shell and Workbox precache entries.
      // Preserve customer-menu and image data caches.
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith('workbox-precache-') || key === 'orderwala-nav-shell-v2')
            .map((key) => window.caches.delete(key))
        );
      }

      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
    } catch (error) {
      console.warn('[OrderWala] Could not clear stale application cache:', error);
    }

    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    let displayMessage = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; path?: string; operationType?: string };
      if (parsed.error) {
        displayMessage = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'op'} on ${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }

    const staleArtifactReferenceError =
      /RECOVERY_PENDING_SEE_ARTIFACT is not defined/.test(this.state.message);

    return (
      <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-card border border-hairline rounded-[6px] p-6 space-y-4">
          <div className="flex items-center gap-3 text-tomato">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="font-display text-xl font-semibold text-ink">
              Something needs attention
            </h1>
          </div>
          <p className="text-sm text-muted leading-relaxed break-words">{displayMessage}</p>
          {staleArtifactReferenceError && (
            <div className="rounded-[6px] border border-hairline bg-cream p-3 space-y-2">
              <p className="text-xs text-muted">
                This identifier is not present in the current GitHub source. A stale cached application bundle may be loading. Refresh the app files and try again.
              </p>
              <button
                type="button"
                disabled={this.state.refreshing}
                onClick={() => void this.refreshApplicationFiles()}
                className="min-h-[44px] px-4 py-2 bg-forest text-white rounded-[6px] text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className="w-4 h-4" />
                {this.state.refreshing ? 'Refreshing app files...' : 'Refresh app files'}
              </button>
            </div>
          )}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '', refreshing: false });
                window.location.href = '/login';
              }}
              className="min-h-[44px] px-4 py-2 bg-forest text-white rounded-[6px] text-sm font-medium inline-flex items-center gap-2 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-forest"
            >
              <RotateCcw className="w-4 h-4" />
              Return to sign in
            </button>
          </div>
        </div>
      </div>
    );
  }
}
