import { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Download,
  Send,
  Smartphone,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import {
  pushService,
  type PushConfigStatus,
  type PushDevice,
} from '@/services/pushService';
import {
  getDeferredInstallPrompt,
  isIosSafari,
  isStandaloneMode,
  subscribePwaState,
  triggerPwaInstall,
} from '@/utils/pwa';
import { extractApiErrorMessage } from '@/utils/validation';

export function PushAndInstallSection() {
  const toast = useToast();
  const [browserSupported] = useState(
    typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
  );
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'denied'
  );
  const [serverStatus, setServerStatus] = useState<PushConfigStatus | null>(null);
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [currentSubEndpoint, setCurrentSubEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [standalone, setStandalone] = useState(isStandaloneMode());
  const [canPromptInstall, setCanPromptInstall] = useState(Boolean(getDeferredInstallPrompt()));
  const iosSafari = isIosSafari();

  const loadPushState = useCallback(async () => {
    try {
      const [status, list, currentSub] = await Promise.all([
        pushService.getStatus(),
        pushService.listDevices(),
        pushService.getCurrentBrowserSubscription(),
      ]);
      setServerStatus(status);
      setDevices(list);
      setCurrentSubEndpoint(currentSub?.endpoint || null);
      if ('Notification' in window) {
        setPermission(Notification.permission);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    loadPushState();
    const unsub = subscribePwaState(() => {
      setStandalone(isStandaloneMode());
      setCanPromptInstall(Boolean(getDeferredInstallPrompt()));
    });
    return unsub;
  }, [loadPushState]);

  const handleEnablePush = async () => {
    setBusy(true);
    try {
      await pushService.enableCurrentDevice();
      await loadPushState();
      toast.success('Push notifications enabled for this device');
    } catch (err) {
      if ('Notification' in window) setPermission(Notification.permission);
      toast.error('Unable to enable push', extractApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setBusy(true);
    try {
      await pushService.disableCurrentDevice();
      await loadPushState();
      toast.success('Push notifications disabled for this device');
    } catch (err) {
      toast.error('Unable to disable push', extractApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    setBusy(true);
    try {
      const res = await pushService.sendTestNotification();
      toast.success(`Test notification sent (${res.sent} delivered, ${res.failed} failed)`);
    } catch (err) {
      toast.error('Test notification failed', extractApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDevice = async (id: string) => {
    setBusy(true);
    try {
      await pushService.removeDevice(id);
      await loadPushState();
      toast.success('Device removed');
    } catch (err) {
      toast.error('Failed to remove device', extractApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleInstall = async () => {
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      toast.success('Smart Campus installation started');
    } else if (outcome === 'unavailable') {
      toast.info('Use your browser menu ("Install App" or "Add to Home Screen") to install.');
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6 lg:col-span-2 space-y-6">
      {/* App Installation */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Smartphone className="h-4 w-4 text-cyan-300" />
            Install Smart Campus App (PWA)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {standalone
              ? 'Running in standalone Smart Campus app window.'
              : iosSafari
                ? 'On iPhone/iPad Safari, tap Share and choose "Add to Home Screen" to install.'
                : 'Install Smart Campus on your desktop or mobile home screen for quick standalone access.'}
          </p>
        </div>

        {standalone ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Installed
          </span>
        ) : canPromptInstall ? (
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-400/15 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25"
          >
            <Download className="h-4 w-4" />
            Install Smart Campus
          </button>
        ) : (
          <span className="rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300">
            {iosSafari ? 'Safari: Share -> Add to Home Screen' : 'Browser Menu -> Install App'}
          </span>
        )}
      </div>

      {/* Push Notifications & Devices */}
      <div>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <BellRing className="h-4 w-4 text-violet-300" />
              Push Notifications & Devices
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Receive background attendance and campus updates when the portal is closed.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {browserSupported && serverStatus?.configured && (
              <>
                {!currentSubEndpoint ? (
                  <button
                    type="button"
                    disabled={busy || permission === 'denied'}
                    onClick={handleEnablePush}
                    className="btn-cyber-primary text-xs disabled:opacity-50"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    Enable Push Notifications
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSendTest}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send Test Notification
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDisablePush}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      Disable Push Notifications
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Status Pills */}
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-obsidian/60 p-3 text-xs">
            <span className="text-slate-400">Browser Support</span>
            <p className="mt-1 font-semibold text-white">
              {browserSupported ? 'Supported' : 'Not Supported'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-obsidian/60 p-3 text-xs">
            <span className="text-slate-400">Permission State</span>
            <p className="mt-1 font-semibold capitalize text-cyan-200">{permission}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-obsidian/60 p-3 text-xs">
            <span className="text-slate-400">Server Web Push</span>
            <p className="mt-1 font-semibold text-white">
              {serverStatus?.configured ? 'Configured' : 'Unavailable'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-obsidian/60 p-3 text-xs">
            <span className="text-slate-400">This Device</span>
            <p className="mt-1 font-semibold text-emerald-300">
              {currentSubEndpoint ? 'Registered' : 'Not Registered'}
            </p>
          </div>
        </div>

        {permission === 'denied' && (
          <p className="mb-4 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            Notifications are blocked in your browser settings. Click the lock/tune icon in the address bar and allow Notifications to re-enable.
          </p>
        )}

        {serverStatus && !serverStatus.configured && (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 p-3 text-xs text-slate-300">
            <WifiOff className="h-4 w-4 text-slate-400" />
            {serverStatus.reason}
          </p>
        )}

        {/* Registered Devices List */}
        {devices.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-300">Registered Devices ({devices.length})</p>
            {devices.map((d) => (
              <div
                key={d._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-obsidian/60 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{d.deviceLabel}</p>
                  <p className="text-[11px] text-slate-400">
                    Service: {d.endpointHost} · Last active:{' '}
                    {new Date(d.lastUsedAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemoveDevice(d._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No push devices registered for this account yet.</p>
        )}
      </div>
    </div>
  );
}
