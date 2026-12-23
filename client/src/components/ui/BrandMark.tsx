import React from 'react';
import { motion } from 'framer-motion';

interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 items-center justify-center">
        <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-cyan-400/35 via-blue-500/25 to-violet-500/35 blur-md" />
        <svg viewBox="0 0 64 64" className="relative h-9 w-9" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="bmGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="55%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <polygon points="32,4 58,19 58,45 32,60 6,45 6,19" stroke="url(#bmGrad)" strokeWidth="3.2" fill="#071127" />
          <polygon points="32,14 48,23 48,41 32,50 16,41 16,23" stroke="#22D3EE" strokeWidth="1.5" fill="rgba(34,211,238,0.12)" />
          <path d="M32 14V32M32 32L48 23M32 32L16 23M32 32V50" stroke="url(#bmGrad)" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="32" cy="32" r="4" fill="#22D3EE" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <p className="font-display text-base font-bold tracking-[0.14em] text-slate-100">
            SMART <span className="text-cyan-400">CAMPUS</span>
          </p>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.22em] text-slate-400">
            Portal OS v1.0
          </p>
        </div>
      )}
    </div>
  );
}

export function GlassCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`glass-panel rounded-3xl ${className}`}>{children}</div>;
}

export function LoadingScreen({ label = 'Initializing Smart Campus...' }: { label?: string }) {
  return (
    <div className="bg-cosmic-radial flex min-h-screen flex-col items-center justify-center gap-5 px-4">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 2.2, ease: 'linear' }}
        className="h-14 w-14 rounded-full border-2 border-cyan-400/20 border-t-cyan-400 border-r-violet-400"
      />
      <p className="font-mono text-xs uppercase tracking-[0.28em] text-cyan-200/80">{label}</p>
    </div>
  );
}
