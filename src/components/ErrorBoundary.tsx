import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-600 dark:text-red-400" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
            Something went wrong in this workspace
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 hover:opacity-90"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
