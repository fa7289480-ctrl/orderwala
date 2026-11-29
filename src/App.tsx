import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ConfigErrorScreen } from './components/shared/ConfigErrorScreen';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { PageSkeleton } from './components/shared/PageSkeleton';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { UnsavedChangesProvider } from './context/UnsavedChangesContext';
import { isFirebaseConfigured } from './lib/firebase';
import { PUBLIC_ROUTES, roleHomePath } from './lib/routes';
import { LoginPage } from './pages/LoginPage';
import type { UserRole } from './types/models';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const SuperAdminPage = lazy(() =>
  import('./pages/SuperAdminPage').then((m) => ({ default: m.SuperAdminPage }))
);
const KitchenPage = lazy(() =>
  import('./pages/KitchenPage').then((m) => ({ default: m.KitchenPage }))
);
const WaiterPage = lazy(() =>
  import('./pages/WaiterPage').then((m) => ({ default: m.WaiterPage }))
);
const CustomerMenuPage = lazy(() =>
  import('./pages/CustomerMenuPage').then((m) => ({ default: m.CustomerMenuPage }))
);
const CustomerOrderStatusPage = lazy(() =>
  import('./pages/CustomerOrderStatusPage').then((m) => ({ default: m.CustomerOrderStatusPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const RoleGuard: React.FC<{ roles: UserRole[]; children: React.ReactNode }> = ({
  roles,
  children,
}) => {
  const { profile, loading } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const lastDeniedRef = useRef<string | null>(null);

  const isAuthenticated = Boolean(profile && profile.active);
  const isAllowed = Boolean(profile && profile.active && roles.includes(profile.role));

  useEffect(() => {
    if (!loading && isAuthenticated && !isAllowed) {
      const key = `${location.pathname}:${profile?.role}`;
      if (lastDeniedRef.current !== key) {
        lastDeniedRef.current = key;
        showToast('You do not have access to that page.', 'error');
      }
    }
  }, [loading, isAuthenticated, isAllowed, location.pathname, profile?.role, showToast]);

  if (loading) {
    return <PageSkeleton />;
  }

  if (!profile || !profile.active) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!roles.includes(profile.role)) {
    return <Navigate to={roleHomePath(profile.role)} replace />;
  }

  return <>{children}</>;
};

export default function App() {
  if (!isFirebaseConfigured) {
    return <ConfigErrorScreen />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <UnsavedChangesProvider>
                <Suspense fallback={<PageSkeleton />}>
                  <Routes>
                    <Route path={PUBLIC_ROUTES.home} element={<LandingPage />} />
                    <Route path={PUBLIC_ROUTES.privacy} element={<PrivacyPage />} />
                    <Route path={PUBLIC_ROUTES.terms} element={<TermsPage />} />
                    <Route path={PUBLIC_ROUTES.contact} element={<ContactPage />} />
                    <Route path={PUBLIC_ROUTES.login} element={<LoginPage />} />
                    <Route path="/m/:restaurantSlug" element={<CustomerMenuPage />} />
                    <Route path="/m/:restaurantSlug/:tableLabel" element={<CustomerMenuPage />} />
                    <Route
                      path="/m/:restaurantSlug/:tableLabel/order/:orderId"
                      element={<CustomerOrderStatusPage />}
                    />

                    {/* Kitchen Role */}
                    <Route
                      path="/kitchen"
                      element={
                        <RoleGuard roles={['kitchen']}>
                          <KitchenPage />
                        </RoleGuard>
                      }
                    />

                    {/* Waiter Role */}
                    <Route
                      path="/waiter"
                      element={
                        <RoleGuard roles={['waiter']}>
                          <Navigate to="/waiter/tables" replace />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/waiter/tables"
                      element={
                        <RoleGuard roles={['waiter']}>
                          <WaiterPage mode="waiter" />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/waiter/tables/:tableId"
                      element={
                        <RoleGuard roles={['waiter']}>
                          <WaiterPage mode="waiter" />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/waiter/orders"
                      element={
                        <RoleGuard roles={['waiter']}>
                          <WaiterPage mode="waiter" />
                        </RoleGuard>
                      }
                    />

                    {/* Cashier Role (POS) */}
                    <Route
                      path="/pos"
                      element={
                        <RoleGuard roles={['cashier']}>
                          <WaiterPage mode="pos" />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/pos/tables/:tableId"
                      element={
                        <RoleGuard roles={['cashier']}>
                          <WaiterPage mode="pos" />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/pos/orders"
                      element={
                        <RoleGuard roles={['cashier']}>
                          <WaiterPage mode="pos" />
                        </RoleGuard>
                      }
                    />

                    {/* Owner Role (Admin) */}
                    <Route
                      path="/admin"
                      element={
                        <RoleGuard roles={['owner']}>
                          <Navigate to="/admin/dashboard" replace />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/dashboard"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/orders"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/menu"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/menu/new"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/menu/:itemId"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/tables"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/tables/pdf"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/tables/:tableId"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/staff"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/inventory"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/delivery"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/reservations"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/expenses"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/shifts"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/loyalty"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/reports"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/admin/settings"
                      element={
                        <RoleGuard roles={['owner']}>
                          <AdminPage />
                        </RoleGuard>
                      }
                    />

                    {/* Super Admin Role */}
                    <Route
                      path="/super-admin"
                      element={
                        <RoleGuard roles={['super_admin']}>
                          <Navigate to="/super-admin/restaurants" replace />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/super-admin/restaurants"
                      element={
                        <RoleGuard roles={['super_admin']}>
                          <SuperAdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/super-admin/restaurants/:restaurantId"
                      element={
                        <RoleGuard roles={['super_admin']}>
                          <SuperAdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/super-admin/plans"
                      element={
                        <RoleGuard roles={['super_admin']}>
                          <SuperAdminPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/super-admin/payments"
                      element={
                        <RoleGuard roles={['super_admin']}>
                          <SuperAdminPage />
                        </RoleGuard>
                      }
                    />

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </UnsavedChangesProvider>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
