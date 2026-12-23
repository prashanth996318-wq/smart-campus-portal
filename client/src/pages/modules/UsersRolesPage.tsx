import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, Modal, PaginationBar, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { User, UserRole } from '@/types/auth';
import type { PaginationMeta } from '@/types/campus';

export function UsersRolesPage() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'faculty' as UserRole,
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await campusService.listUsers({
        page,
        limit: 12,
        search: search || undefined,
      });
      setUsers(res.data);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load users.'));
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createUser(form);
      toast.success('User created');
      setModalOpen(false);
      setForm({ name: '', email: '', password: '', role: 'faculty' });
      load();
    } catch (err) {
      toast.error('Create failed', extractApiErrorMessage(err));
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      await campusService.updateUser(u._id, { isActive: !u.isActive });
      toast.success(`Account ${!u.isActive ? 'activated' : 'suspended'}`);
      load();
    } catch (err) {
      toast.error('Update blocked', extractApiErrorMessage(err));
    }
  };

  const handleRoleChange = async (u: User, role: UserRole) => {
    try {
      await campusService.updateUser(u._id, { role });
      toast.success(`Role updated to ${role}`);
      load();
    } catch (err) {
      toast.error('Role update blocked', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteUser(id);
      toast.success('User deleted');
      load();
    } catch (err) {
      toast.error('Delete blocked', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Users & Role Access"
      subtitle="Manage Admin, Faculty & Student accounts (last-admin protected)"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="cyber-input pl-10"
          />
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="btn-cyber-primary px-4 py-2.5 text-xs"
        >
          <Plus className="h-4 w-4" />
          Provision User
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 bg-navy-950/70 font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-navy-900/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-white">{u.name}</p>
                    <p className="text-xs text-slate-400">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                      className="rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1 text-xs text-slate-100"
                    >
                      <option value="admin">admin</option>
                      <option value="faculty">faculty</option>
                      <option value="student">student</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button type="button" onClick={() => handleToggleActive(u)}>
                      <StatusBadge status={u.isActive ? 'active' : 'inactive'} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(u._id)}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-4">
          <PaginationBar pagination={pagination} onPageChange={setPage} />
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision New User">
        <form onSubmit={handleCreate} className="space-y-3">
          <InputField
            label="Full Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <InputField
            label="Email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <InputField
            label="Password"
            isPassword
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="cyber-input"
            >
              <option value="admin">Admin</option>
              <option value="faculty">Faculty</option>
              <option value="student">Student</option>
            </select>
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Account
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
