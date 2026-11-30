import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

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
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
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
