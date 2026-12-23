import React from 'react';
import { isWebGLAvailable } from '@/utils/webgl';

interface Props {
  children: React.ReactNode;
  variant?: 'campus' | 'auth';
}

interface State {
  hasError: boolean;
}

export function SceneFallback({ variant = 'campus' }: { variant?: 'campus' | 'auth' }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-cosmic-radial"
    >
      <div className="bg-cyber-grid absolute inset-0 bg-[size:64px_64px] opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div
        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${
          variant === 'campus'
            ? 'h-[520px] w-[520px] bg-gradient-to-tr from-cyan-500/20 via-blue-600/20 to-violet-600/25'
            : 'h-[420px] w-[420px] bg-gradient-to-br from-violet-500/25 via-blue-500/20 to-cyan-400/20'
        }`}
      />
      <div className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-400/25" />
      <div className="absolute left-1/2 top-1/2 h-[480px] w-[480px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-400/15" />
    </div>
  );
}

export class SceneErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully downgrade to CSS cosmic fallback on WebGL failure
  }

  render() {
    if (this.state.hasError || (typeof window !== 'undefined' && !isWebGLAvailable())) {
      return <SceneFallback variant={this.props.variant} />;
    }
    return this.props.children;
  }
}
