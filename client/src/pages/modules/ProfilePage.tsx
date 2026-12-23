import React, { useState } from 'react';
import { Lock, Save, User as UserIcon } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { campusService } from '@/services/campusService';
import { extractApiErrorMessage } from '@/utils/validation';

export function ProfilePage() {
  const { user, profile, refreshSession } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState((profile as { phone?: string } | null)?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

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
      </div>
    </AppShell>
  );
}
