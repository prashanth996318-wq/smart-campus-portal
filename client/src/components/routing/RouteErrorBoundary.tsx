import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, LayoutDashboard, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  routeName?: string;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class RouteErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-cosmic-radial flex min-h-screen items-center justify-center p-6 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-rose-400/35 bg-navy-900/90 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-4 flex items-center gap-3 text-rose-300">
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-2.5">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  {this.props.routeName ? `${this.props.routeName} Error` : 'Module Render Error'}
                </h2>
                <p className="text-xs text-slate-400">
                  The view encountered an unexpected runtime error.
                </p>
              </div>
            </div>

            <p className="mb-5 rounded-xl border border-slate-800 bg-obsidian/80 p-3 font-mono text-xs text-rose-200">
              {this.state.errorMessage}
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25"
              >
                <RotateCcw className="h-4 w-4" />
                Retry
              </button>
              <Link
                to="/portal"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <LayoutDashboard className="h-4 w-4" />
                Return to Dashboard
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
