import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import {
  applyServiceWorkerUpdate,
  getWaitingServiceWorker,
  subscribePwaState,
} from '@/utils/pwa';

export function PwaStatusBar() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [hasUpdate, setHasUpdate] = useState(Boolean(getWaitingServiceWorker()));

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    const unsub = subscribePwaState(() => {
      setHasUpdate(Boolean(getWaitingServiceWorker()));
    });

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      unsub();
    };
  }, []);

  if (!isOffline && !hasUpdate) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 sm:max-w-sm">
      {isOffline && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-obsidian/95 px-4 py-3 text-xs text-rose-100 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-4 w-4 shrink-0 text-rose-300" />
            <div>
              <p className="font-semibold text-white">You're currently offline.</p>
              <p className="text-[11px] text-slate-300">
                Live campus data requires an internet connection.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {hasUpdate && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/45 bg-obsidian/95 px-4 py-3 text-xs text-cyan-100 shadow-2xl backdrop-blur-xl"
        >
          <div>
            <p className="font-semibold text-white">New version available</p>
            <p className="text-[11px] text-slate-300">Refresh to apply the latest Smart Campus update.</p>
          </div>
          <button
            type="button"
            onClick={applyServiceWorkerUpdate}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-400/20 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Update
          </button>
        </div>
      )}
    </div>
  );
}
