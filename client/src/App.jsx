import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { USER_ROLES } from './constants/index.js';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AdminOperationsPage } from './pages/AdminOperationsPage.jsx';
import { AllocationsPage } from './pages/AllocationsPage.jsx';
import { AuditLogsPage } from './pages/AuditLogsPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { DeliveriesPage } from './pages/DeliveriesPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { RequirementsPage } from './pages/RequirementsPage.jsx';

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnly>
                <LoginPage />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <RegisterPage />
              </PublicOnly>
            }
          />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />

            <Route
              path="inventory"
              element={
                <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN, USER_ROLES.COORDINATOR]}>
                  <InventoryPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="requirements"
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER]}
                >
                  <RequirementsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="allocations"
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER]}
                >
                  <AllocationsPage />
                </ProtectedRoute>
              }
            />

            <Route path="deliveries" element={<DeliveriesPage />} />

            <Route
              path="admin/operations"
              element={
                <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN]}>
                  <AdminOperationsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="audit"
              element={
                <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN, USER_ROLES.COORDINATOR]}>
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
