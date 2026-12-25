import React, { useEffect, useState } from 'react';
import { Bell, Lock, Save, User as UserIcon } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { campusService } from '@/services/campusService';
import {
  notificationService,
  type NotificationPreferences,
} from '@/services/notificationService';
import { extractApiErrorMessage } from '@/utils/validation';
import { PushAndInstallSection } from '@/components/pwa/PushAndInstallSection';

const PREF_LABELS: Array<{ key: keyof NotificationPreferences; label: string; desc: string }> = [
  { key: 'attendance', label: 'Attendance Alerts', desc: 'Marks, corrections & QR check-ins' },
  { key: 'academic', label: 'Academic & Exam Alerts', desc: 'Exams, published results & support alerts' },
  { key: 'timetable', label: 'Timetable Updates', desc: 'New slots, room changes & cancellations' },
  { key: 'fees', label: 'Fee Reminders', desc: 'New fee assignments & due-date reminders' },
  { key: 'notices', label: 'Campus Notices', desc: 'General & department-specific notices' },
  { key: 'events', label: 'Campus Events', desc: 'New events & event schedule changes' },
  { key: 'complaints', label: 'Complaint Updates', desc: 'Status changes & administrative notes' },
];

export function ProfilePage() {
  const { user, profile, refreshSession } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState((profile as { phone?: string } | null)?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    attendance: true,
    academic: true,
    timetable: true,
    fees: true,
    notices: true,
    events: true,
    complaints: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    notificationService
      .getPreferences()
      .then((p) => setPrefs(p))
      .catch(() => {});
  }, []);

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    try {
      const updated = await notificationService.updatePreferences(prefs);
      setPrefs(updated);
      toast.success('Notification preferences saved');
    } catch (err) {
      toast.error('Failed to save preferences', extractApiErrorMessage(err));
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.updateMe({ name, ...(phone ? { phone } : {}) });
      await refreshSession();
      toast.success('Profile updated');
    } catch (err) {
      toast.error('Update failed', extractApiErrorMessage(err));
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.changePassword({ currentPassword, newPassword });
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error('Password change failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell title="My Profile" subtitle="Account details & password security">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <UserIcon className="h-4 w-4 text-cyan-300" />
              Account Information
            </h2>
            <StatusBadge status={user?.role || 'student'} />
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <InputField label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
            <InputField label="Email" value={user?.email || ''} disabled />
            {user?.role !== 'admin' && (
              <InputField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            )}
            <button type="submit" className="btn-cyber-primary w-full">
              <Save className="h-4 w-4" />
              Save Profile
            </button>
          </form>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-white">
            <Lock className="h-4 w-4 text-violet-300" />
            Change Password
          </h2>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <InputField
              label="Current Password"
              isPassword
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <InputField
              label="New Password"
              isPassword
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <button type="submit" className="btn-cyber-secondary w-full">
              Update Password
            </button>
          </form>
        </div>

        <div className="glass-panel rounded-2xl p-6 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                <Bell className="h-4 w-4 text-cyan-300" />
                Notification Preferences
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Customize optional campus notification categories. Essential payment receipts and
                security confirmations remain enabled.
              </p>
            </div>
            <button
              type="button"
              disabled={savingPrefs}
              onClick={handleSavePrefs}
              className="btn-cyber-primary px-4 py-2 text-xs"
            >
              <Save className="h-4 w-4" />
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PREF_LABELS.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-800 bg-navy-950/65 p-3.5 transition hover:border-cyan-400/35"
              >
                <div>
                  <p className="font-display text-xs font-semibold text-white">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-cyan-400"
                />
              </label>
            ))}
          </div>
        </div>

        <PushAndInstallSection />
      </div>
    </AppShell>
  );
}
