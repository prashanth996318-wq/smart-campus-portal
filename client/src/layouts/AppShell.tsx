import React, { lazy, Suspense, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BadgeCheck,
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Shield,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BrandMark } from '@/components/ui/BrandMark';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import type { UserRole } from '@/types/auth';

const CampusOrb = lazy(() =>
  import('@/components/3d/CampusOrb').then((m) => ({ default: m.CampusOrb }))
);
const CampusAIAssistant = lazy(() =>
  import('@/components/ai/CampusAIAssistant').then((m) => ({ default: m.CampusAIAssistant }))
);

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/portal', icon: LayoutDashboard, roles: ['admin', 'faculty', 'student'] },
  { label: 'Students', to: '/portal/students', icon: GraduationCap, roles: ['admin', 'faculty'] },
  { label: 'Faculty & Depts', to: '/portal/academics', icon: Building2, roles: ['admin', 'faculty', 'student'] },
  { label: 'Attendance', to: '/portal/attendance', icon: CheckSquare, roles: ['admin', 'faculty', 'student'] },
  { label: 'Intelligence', to: '/portal/intelligence', icon: Brain, roles: ['admin', 'faculty', 'student'] },
  { label: 'Timetable', to: '/portal/timetable', icon: CalendarDays, roles: ['admin', 'faculty', 'student'] },
  { label: 'Exams & Results', to: '/portal/exams', icon: Award, roles: ['admin', 'faculty', 'student'] },
  { label: 'ID & Certificates', to: '/portal/credentials', icon: BadgeCheck, roles: ['admin', 'faculty', 'student'] },
  { label: 'Reports & Analytics', to: '/portal/reports', icon: BarChart3, roles: ['admin', 'faculty', 'student'] },
  { label: 'Fees', to: '/portal/fees', icon: CreditCard, roles: ['admin', 'student'] },
  { label: 'Notices', to: '/portal/notices', icon: Bell, roles: ['admin', 'faculty', 'student'] },
  { label: 'Notification Centre', to: '/portal/notifications', icon: Bell, roles: ['admin', 'faculty', 'student'] },
  { label: 'Events', to: '/portal/events', icon: Sparkles, roles: ['admin', 'faculty', 'student'] },
  { label: 'Complaints', to: '/portal/complaints', icon: MessageSquareWarning, roles: ['admin', 'faculty', 'student'] },
  { label: 'Users & Roles', to: '/portal/users', icon: Shield, roles: ['admin'] },
  { label: 'My Profile', to: '/portal/profile', icon: UserIcon, roles: ['admin', 'faculty', 'student'] },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/portal'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'border border-cyan-400/40 bg-cyan-400/15 text-cyan-200 shadow-glow'
                  : 'border border-transparent text-slate-400 hover:bg-navy-800/60 hover:text-slate-100'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="bg-cosmic-radial flex min-h-screen text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden flex-col border-r border-slate-800/80 bg-obsidian/85 backdrop-blur-xl transition-all duration-300 lg:flex ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
          <Link to="/portal">
            <BrandMark compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:text-cyan-300"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavLinks(collapsed)}

        <div className="border-t border-slate-800/80 p-3 space-y-2">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs text-slate-400 hover:bg-navy-800/60 hover:text-cyan-200"
          >
            <Globe className="h-4 w-4 shrink-0" />
            {!collapsed && <span>3D Campus View</span>}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-obsidian/80 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="relative z-10 flex w-72 flex-col border-r border-slate-800 bg-obsidian"
            >
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
                <BrandMark />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderNavLinks(false)}
              <div className="border-t border-slate-800 p-3 space-y-2">
                <Link
                  to="/"
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs text-slate-300"
                >
                  <Globe className="h-4 w-4" />
                  3D Campus View
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-obsidian/80 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-slate-800 bg-navy-900/70 p-2 text-slate-300 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Suspense fallback={<div className="h-[38px] w-[38px] rounded-full border border-cyan-400/30 bg-cyan-400/10" />}>
                <CampusOrb size={38} />
              </Suspense>
              <div>
                <h1 className="font-display text-lg font-bold text-white sm:text-xl">{title}</h1>
                {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <NotificationBell />
              <div className="hidden text-right sm:block">
                <p className="font-display text-sm font-semibold text-white">{user?.name}</p>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                  {user?.role} Portal
                </p>
              </div>
              <Link
                to="/portal/profile"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-400/15 font-display text-sm font-bold text-cyan-200"
                title="My Profile"
              >
                {user?.name?.charAt(0).toUpperCase() || <Users className="h-4 w-4" />}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <Suspense fallback={null}>
        <CampusAIAssistant />
      </Suspense>
    </div>
  );
}

export { BookOpen };
