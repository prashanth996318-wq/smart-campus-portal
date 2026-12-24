import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, KeyRound, ShieldAlert, StopCircle } from 'lucide-react';
import { qrAttendanceService } from '@/services/qrAttendanceService';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';

export function StudentQrScannerPanel({
  onCheckedIn,
  onViewHistory,
}: {
  onCheckedIn: () => void;
  onViewHistory: () => void;
}) {
  const toast = useToast();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const submittingRef = useRef(false);

  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [scanning, setScanning] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [sessionCode, setSessionCode] = useState('');

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        await inst.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  // Always stop camera stream when component unmounts
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const submitQrToken = useCallback(
    async (qrToken: string) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setScanError(null);
      setSuccessMsg(null);
      try {
        const res = await qrAttendanceService.scanCheckIn({ qrToken });
        setSuccessMsg(res.message || 'Attendance marked Present!');
        toast.success('Attendance Recorded', res.message);
        await stopCamera();
        onCheckedIn();
      } catch (err) {
        const msg = extractApiErrorMessage(err, 'QR check-in failed.');
        setScanError(msg);
        toast.error('QR Check-In Failed', msg);
      } finally {
        setSubmitting(false);
        window.setTimeout(() => {
          submittingRef.current = false;
        }, 1500);
      }
    },
    [onCheckedIn, stopCamera, toast]
  );

  const startCamera = async () => {
    setPermissionError(null);
    setScanError(null);
    setSuccessMsg(null);

    try {
      const devices = await Html5Qrcode.getCameras();
      if (!devices || devices.length === 0) {
        setPermissionError('No camera device was detected. You can use the accessible Session Code below.');
        return;
      }
      setCameras(devices);
      const camId = selectedCameraId || devices[devices.length - 1].id;
      setSelectedCameraId(camId);

      await stopCamera();
      const html5Qr = new Html5Qrcode('qr-reader-viewport');
      scannerRef.current = html5Qr;

      await html5Qr.start(
        camId,
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          submitQrToken(decodedText);
        },
        () => {
          // Per-frame scan miss is normal
        }
      );
      setScanning(true);
    } catch (err: any) {
      setPermissionError(
        err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings or use the Session Code fallback below.'
          : 'Unable to start camera stream. Ensure HTTPS or localhost is used, or use the Session Code fallback.'
      );
      setScanning(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionCode.trim() || submitting) return;
    setSubmitting(true);
    setScanError(null);
    setSuccessMsg(null);
    try {
      const res = await qrAttendanceService.scanCheckIn({ sessionCode: sessionCode.trim() });
      setSuccessMsg(res.message || 'Attendance marked Present!');
      toast.success('Attendance Recorded', res.message);
      setSessionCode('');
      onCheckedIn();
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Session code check-in failed.');
      setScanError(msg);
      toast.error('Check-In Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Camera Scanner */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-cyan-300" />
            <h2 className="font-display text-base font-bold text-white">Scan Attendance QR Code</h2>
          </div>
          {scanning ? (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200"
            >
              <StopCircle className="h-4 w-4" />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={startCamera}
              className="btn-cyber-primary px-3.5 py-1.5 text-xs"
            >
              <Camera className="h-4 w-4" />
              Start Camera
            </button>
          )}
        </div>

        {cameras.length > 1 && (
          <div className="mt-3">
            <select
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              className="cyber-input py-2 text-xs"
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label || 'Camera'}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-4 overflow-hidden rounded-2xl border border-cyan-400/30 bg-navy-950/80 p-3">
          <div
            id="qr-reader-viewport"
            className="mx-auto min-h-[240px] w-full max-w-[320px] rounded-xl"
          />
          {!scanning && (
            <p className="mt-2 text-center text-xs text-slate-400">
              Click <strong>Start Camera</strong> and point at your faculty&apos;s rotating QR code.
            </p>
          )}
        </div>

        {permissionError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{permissionError}</span>
          </div>
        )}
      </div>

      {/* Accessible Session Code Fallback & Status */}
      <div className="glass-panel flex flex-col justify-between rounded-2xl p-5">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-violet-300" />
            <h3 className="font-display text-base font-bold text-white">
              Accessible Session Code Check-In
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            If your device camera is unavailable, enter the short-lived Session Code displayed by
            your faculty (when enabled for the session).
          </p>

          <form onSubmit={handleCodeSubmit} className="space-y-3">
            <input
              type="text"
              placeholder="e.g. SC-123456"
              value={sessionCode}
              onChange={(e) => setSessionCode(e.target.value)}
              className="cyber-input font-mono uppercase"
            />
            <button
              type="submit"
              disabled={submitting || !sessionCode.trim()}
              className="btn-cyber-primary w-full justify-center py-2.5 text-xs"
            >
              {submitting ? 'Validating Check-In...' : 'Submit Session Code'}
            </button>
          </form>

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {scanError && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              {scanError}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onViewHistory}
          className="mt-4 w-full rounded-xl border border-slate-700 bg-navy-950/70 py-2 text-xs font-medium text-cyan-300 hover:border-cyan-400/50"
        >
          View My Attendance History →
        </button>
      </div>
    </div>
  );
}
