import React, { lazy, Suspense } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from '@/components/routing/RouteGuards';
import { RouteErrorBoundary } from '@/components/routing/RouteErrorBoundary';
import { PwaStatusBar } from '@/components/pwa/PwaStatusBar';
import { LoadingScreen } from '@/components/ui/BrandMark';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/types/auth';

const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const DashboardRouter = lazy(() =>
  import('@/pages/dashboard/DashboardRouter').then((m) => ({ default: m.DashboardRouter }))
);
const StudentsPage = lazy(() =>
  import('@/pages/modules/StudentsPage').then((m) => ({ default: m.StudentsPage }))
);
const AcademicsPage = lazy(() =>
  import('@/pages/modules/AcademicsPage').then((m) => ({ default: m.AcademicsPage }))
);
const AttendancePage = lazy(() =>
  import('@/pages/modules/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const TimetablePage = lazy(() =>
  import('@/pages/modules/TimetablePage').then((m) => ({ default: m.TimetablePage }))
);
const ExamsPage = lazy(() =>
  import('@/pages/modules/ExamsPage').then((m) => ({ default: m.ExamsPage }))
);
const FeesPage = lazy(() =>
  import('@/pages/modules/FeesPage').then((m) => ({ default: m.FeesPage }))
);
const NoticesPage = lazy(() =>
  import('@/pages/modules/NoticesPage').then((m) => ({ default: m.NoticesPage }))
);
const EventsPage = lazy(() =>
  import('@/pages/modules/EventsPage').then((m) => ({ default: m.EventsPage }))
);
const ComplaintsPage = lazy(() =>
  import('@/pages/modules/ComplaintsPage').then((m) => ({ default: m.ComplaintsPage }))
);
const UsersRolesPage = lazy(() =>
  import('@/pages/modules/UsersRolesPage').then((m) => ({ default: m.UsersRolesPage }))
);
const ProfilePage = lazy(() =>
  import('@/pages/modules/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const IntelligencePage = lazy(() =>
  import('@/pages/intelligence/IntelligencePage').then((m) => ({ default: m.IntelligencePage }))
);
const NotificationsPage = lazy(() =>
  import('@/pages/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const CredentialsPage = lazy(() =>
  import('@/pages/credentials/CredentialsPage').then((m) => ({ default: m.CredentialsPage }))
);
const PublicVerifyPage = lazy(() =>
  import('@/pages/public/PublicVerifyPage').then((m) => ({ default: m.PublicVerifyPage }))
);
const ReportsPage = lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);

function RoleGate({ roles, children }: { roles: UserRole[]; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/portal" replace />;
  }
  return <>{children}</>;
}

export function App() {
  const location = useLocation();

  return (
    <>
      <Suspense fallback={<LoadingScreen label="Loading Smart Campus" />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/verify/student-id/:verificationId"
            element={<PublicVerifyPage type="student-id" />}
          />
          <Route
            path="/verify/certificate/:verificationId"
            element={<PublicVerifyPage type="certificate" />}
          />
          <Route
            path="/login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestRoute>
                <RegisterPage />
              </GuestRoute>
            }
          />

          {/* Role-Based Portal & All Functional Modules */}
          <Route
            path="/portal"
            element={
              <ProtectedRoute>
                <DashboardRouter />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/students"
            element={
              <ProtectedRoute>
                <RoleGate roles={['admin', 'faculty']}>
                  <StudentsPage />
                </RoleGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/academics"
            element={
              <ProtectedRoute>
                <AcademicsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/attendance"
            element={
              <ProtectedRoute>
                <AttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/intelligence"
            element={
              <ProtectedRoute>
                <IntelligencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/credentials"
            element={
              <ProtectedRoute>
                <CredentialsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/reports"
            element={
              <ProtectedRoute>
                <RouteErrorBoundary routeName="Reports & Analytics">
                  <ReportsPage />
                </RouteErrorBoundary>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/timetable"
            element={
              <ProtectedRoute>
                <TimetablePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/exams"
            element={
              <ProtectedRoute>
                <ExamsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/fees"
            element={
              <ProtectedRoute>
                <RoleGate roles={['admin', 'student']}>
                  <FeesPage />
                </RoleGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/notices"
            element={
              <ProtectedRoute>
                <NoticesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/events"
            element={
              <ProtectedRoute>
                <EventsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/complaints"
            element={
              <ProtectedRoute>
                <ComplaintsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/users"
            element={
              <ProtectedRoute>
                <RoleGate roles={['admin']}>
                  <UsersRolesPage />
                </RoleGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portal/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
    <PwaStatusBar />
    </>
  );
}
