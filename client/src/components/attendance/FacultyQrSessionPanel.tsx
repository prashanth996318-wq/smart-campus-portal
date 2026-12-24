import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Clock, Play, QrCode, RefreshCw, Square, Users } from 'lucide-react';
import {
  qrAttendanceService,
  type QrCheckInItem,
  type QrSessionRecord,
} from '@/services/qrAttendanceService';
import { useNotifications } from '@/context/NotificationContext';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Course } from '@/types/campus';

export function FacultyQrSessionPanel({
  courses,
  onAttendanceChanged,
}: {
  courses: Course[];
  onAttendanceChanged: () => void;
}) {
  const toast = useToast();
  const { lastQrCheckIn, realtimeConnected } = useNotifications();

  const [courseId, setCourseId] = useState(courses[0]?._id || '');
  const [section, setSection] = useState('A');
  const [sessionLabel, setSessionLabel] = useState('Lecture Session');
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [rotationSeconds, setRotationSeconds] = useState(20);
  const [allowCodeFallback, setAllowCodeFallback] = useState(true);

  const [activeSession, setActiveSession] = useState<QrSessionRecord | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [checkIns, setCheckIns] = useState<QrCheckInItem[]>([]);
  const [totalCheckIns, setTotalCheckIns] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!courseId && courses.length > 0) setCourseId(courses[0]._id);
  }, [courses, courseId]);

  const loadLatestActive = useCallback(async () => {
    try {
      const list = await qrAttendanceService.listSessions();
      const active = list.find((s) => s.status === 'active');
      if (active) {
        const details = await qrAttendanceService.getSessionDetails(active._id);
        setActiveSession(details.session);
        setQrToken(details.qrToken);
        setCheckIns(details.checkIns || []);
        setTotalCheckIns(details.totalCheckIns || 0);
      }
    } catch {
      // Ignore initial load error
    }
  }, []);

  useEffect(() => {
    loadLatestActive();
  }, [loadLatestActive, realtimeConnected]);

  // Real-time Socket.IO check-in updates for this faculty session
  useEffect(() => {
    if (!lastQrCheckIn || !activeSession) return;
    if (lastQrCheckIn.sessionId === activeSession._id) {
      setTotalCheckIns(lastQrCheckIn.totalCheckIns);
      const incomingCheckIn = lastQrCheckIn.checkIn;
      if (incomingCheckIn) {
        setCheckIns((prev) => {
          if (prev.some((c) => c._id === incomingCheckIn._id)) return prev;
          return [incomingCheckIn, ...prev];
        });
      }
      onAttendanceChanged();
    }
  }, [lastQrCheckIn, activeSession, onAttendanceChanged]);

  // Countdown timer
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activeSession.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
      if (diff === 0) {
        setActiveSession((prev) => (prev ? { ...prev, status: 'expired' } : null));
        setQrToken(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  // Automatic QR token rotation
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const intervalMs = Math.max(10, activeSession.rotationIntervalSeconds) * 1000;
    const id = window.setInterval(async () => {
      try {
        const res = await qrAttendanceService.rotateToken(activeSession._id);
        setQrToken(res.qrToken);
        setActiveSession((prev) => (prev ? { ...prev, tokenVersion: res.tokenVersion } : null));
      } catch {
        // Session may have closed or expired
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) return;
    setStarting(true);
    try {
      const res = await qrAttendanceService.startSession({
        course: courseId,
        section,
        sessionLabel,
        durationMinutes: Number(durationMinutes),
        rotationIntervalSeconds: Number(rotationSeconds),
        allowCodeFallback,
      });
      setActiveSession(res.session);
      setQrToken(res.qrToken);
      setCheckIns(res.checkIns || []);
      setTotalCheckIns(res.totalCheckIns || 0);
      toast.success('QR Attendance Session Started');
    } catch (err) {
      toast.error('Unable to start session', extractApiErrorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const handleManualRotate = async () => {
    if (!activeSession) return;
    try {
      const res = await qrAttendanceService.rotateToken(activeSession._id);
      setQrToken(res.qrToken);
      setActiveSession((prev) => (prev ? { ...prev, tokenVersion: res.tokenVersion } : null));
    } catch (err) {
      toast.error('Rotation failed', extractApiErrorMessage(err));
    }
  };

  const handleClose = async () => {
    if (!activeSession) return;
    try {
      const closed = await qrAttendanceService.closeSession(activeSession._id);
      setActiveSession(closed);
      setQrToken(null);
      toast.info('QR Session Closed');
      onAttendanceChanged();
    } catch (err) {
      toast.error('Close failed', extractApiErrorMessage(err));
    }
  };

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Left: Start / QR Display */}
      <div className="glass-panel rounded-2xl p-5">
        {!activeSession || activeSession.status !== 'active' ? (
          <form onSubmit={handleStart} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <QrCode className="h-5 w-5 text-cyan-300" />
              <h2 className="font-display text-base font-bold text-white">
                Start Dynamic QR Attendance Session
              </h2>
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] uppercase text-slate-400">
                Assigned Course
              </label>
              <select
                required
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="cyber-input text-xs"
              >
                <option value="">Select course</option>
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase text-slate-400">Section</span>
                <input
                  type="text"
                  maxLength={10}
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="cyber-input py-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase text-slate-400">Session Label</span>
                <input
                  type="text"
                  maxLength={100}
                  value={sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  className="cyber-input py-2 text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase text-slate-400">
                  Duration (Minutes)
                </span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="cyber-input py-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase text-slate-400">
                  QR Rotate Interval (Sec)
                </span>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={rotationSeconds}
                  onChange={(e) => setRotationSeconds(Number(e.target.value))}
                  className="cyber-input py-2 text-xs"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={allowCodeFallback}
                onChange={(e) => setAllowCodeFallback(e.target.checked)}
                className="rounded border-slate-600"
              />
              Allow accessible Session Code fallback for students without cameras
            </label>

            <button
              type="submit"
              disabled={starting || !courseId}
              className="btn-cyber-primary w-full justify-center py-2.5 text-xs"
            >
              <Play className="h-4 w-4" />
              {starting ? 'Starting Session...' : 'Start Dynamic QR Session'}
            </button>
          </form>
        ) : (
          <div className="flex flex-col items-center text-center">
            <div className="flex w-full items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="text-left">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                  Active • Token v{activeSession.tokenVersion}
                </span>
                <h3 className="mt-1 font-display text-sm font-bold text-white">
                  {activeSession.course?.code} — {activeSession.sessionLabel} (Sec{' '}
                  {activeSession.section})
                </h3>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-navy-950/80 px-3 py-1.5 font-mono text-sm font-bold text-cyan-200">
                <Clock className="h-4 w-4 text-cyan-300" />
                {fmtTime(secondsLeft)}
              </div>
            </div>

            {/* High-Contrast QR Code on crisp white background for reliable mobile scanning */}
            {qrToken && (
              <div className="my-5 rounded-2xl bg-white p-4 shadow-glow">
                <QRCodeSVG value={qrToken} size={230} level="M" includeMargin />
              </div>
            )}

            {activeSession.allowCodeFallback && (
              <p className="mb-3 font-mono text-xs text-slate-300">
                Accessible Session Code:{' '}
                <span className="rounded bg-navy-950 px-2 py-1 font-bold text-cyan-300">
                  {activeSession.sessionCode}
                </span>
              </p>
            )}

            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={handleManualRotate}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate QR Now
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Square className="h-3.5 w-3.5" />
                Close Session
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Live Check-Ins */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-violet-300" />
            <h3 className="font-display text-base font-bold text-white">Live Student Check-Ins</h3>
          </div>
          <span
            aria-label="Verified check-in count"
            className="rounded-lg border border-cyan-400/35 bg-cyan-400/15 px-2.5 py-1 font-mono text-xs font-bold text-cyan-200"
          >
            {totalCheckIns} Verified
          </span>
        </div>

        <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
          {checkIns.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              Waiting for students to scan the dynamic QR code...
            </p>
          ) : (
            checkIns.map((item) => (
              <div
                key={item._id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/75 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{item.student?.name}</p>
                  <p className="text-[11px] text-slate-400">{item.student?.email}</p>
                </div>
                <div className="text-right">
                  <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                    Present ({item.method === 'qr_camera' ? 'QR' : 'Code'})
                  </span>
                  <p className="mt-1 font-mono text-[10px] text-slate-400">
                    {new Date(item.checkedInAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
