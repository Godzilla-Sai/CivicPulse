import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { UserRole } from '@civicpulse/shared';
import { useAuth, defaultRouteForRole } from '../hooks/useAuth';
import { LandingPage } from '../pages/LandingPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from '../pages/AuthPages';
import { CitizenDashboard } from '../pages/CitizenDashboard';
import { ReportIssuePage } from '../pages/ReportIssuePage';
import { ComplaintsListPage } from '../pages/ComplaintsListPage';
import { ComplaintDetailPage } from '../pages/ComplaintDetailPage';
import { AuthorityDashboard } from '../pages/AuthorityDashboard';
import { AdminDashboard } from '../pages/AdminDashboard';
import {
  AdminAiMonitorPage,
  AdminAuditLogsPage,
  AdminDepartmentsPage,
  AdminDuplicatesPage,
  AdminSettingsPage,
  AdminUsersPage,
} from '../pages/AdminPages';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { MapDashboardPage } from '../pages/MapDashboardPage';
import { NotificationsPage, ProfilePage } from '../pages/UtilityPages';

function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC] text-sm text-[#64748B]">
        Loading CivicPulse AI...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={defaultRouteForRole(user.role)} replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/map" element={<MapDashboardPage />} />

        {/* Citizen */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute roles={['CITIZEN', 'ADMIN']}>
              <CitizenDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/report"
          element={
            <ProtectedRoute roles={['CITIZEN', 'ADMIN']}>
              <ReportIssuePage />
            </ProtectedRoute>
          }
        />

        {/* Shared Authenticated */}
        <Route
          path="/complaints"
          element={
            <ProtectedRoute>
              <ComplaintsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/complaints/:id"
          element={
            <ProtectedRoute>
              <ComplaintDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Authority & Admin */}
        <Route
          path="/authority"
          element={
            <ProtectedRoute roles={['AUTHORITY', 'ADMIN']}>
              <AuthorityDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedRoute roles={['AUTHORITY', 'ADMIN']}>
              <AnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/duplicates"
          element={
            <ProtectedRoute roles={['AUTHORITY', 'ADMIN']}>
              <AdminDuplicatesPage />
            </ProtectedRoute>
          }
        />

        {/* Admin Only */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminDepartmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ai-monitor"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminAiMonitorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminAuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminSettingsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
