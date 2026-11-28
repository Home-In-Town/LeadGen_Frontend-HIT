import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './AdminAuthContext';
import AdminLayout from './AdminLayout';
import AdminRoute from './AdminRoute';
import AdminLoginPage from './AdminLoginPage';
import AdminDashboardPage from './AdminDashboardPage';
import PricingPage from './PricingPage';
import OwnerOverridesPage from './OwnerOverridesPage';
import EntriesPage from './EntriesPage';
import ChangePinPage from './ChangePinPage';

// Mounted at /admin/* by App.jsx, outside the owner providers.
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route element={<AdminRoute><AdminLayout /></AdminRoute>}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="owners" element={<OwnerOverridesPage />} />
          <Route path="entries" element={<EntriesPage />} />
          <Route path="change-pin" element={<ChangePinPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminAuthProvider>
  );
}
