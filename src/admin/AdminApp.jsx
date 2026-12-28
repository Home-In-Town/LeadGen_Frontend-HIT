import { Routes, Route, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './AdminAuthContext';
import AdminLayout from './AdminLayout';
import AdminRoute from './AdminRoute';
import AdminLoginPage from './AdminLoginPage';
import AdminDashboardPage from './AdminDashboardPage';
import CustomersPage from './CustomersPage';
import CustomerDetailPage from './CustomerDetailPage';
import SettingsPage from './SettingsPage';
import PricingPage from './PricingPage';
import EntriesPage from './EntriesPage';
import ChangePinPage from './ChangePinPage';
import PaymentsPage from './PaymentsPage';
import AgenciesPage from './AgenciesPage';
import AgencyDetailPage from './AgencyDetailPage';
// Mounted at /admin/* by App.jsx, outside the owner providers.
// Customers is the landing page. The old per-owner overrides page is gone: a customer's prices live on
// their own page, so /admin/owners redirects to the list.
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route element={<AdminRoute><AdminLayout /></AdminRoute>}>
          <Route index element={<CustomersPage />} />
          <Route path="customers/:ownerId" element={<CustomerDetailPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="entries" element={<EntriesPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="agencies" element={<AgenciesPage />} />
          <Route path="agencies/:agencyId" element={<AgencyDetailPage />} />
          <Route path="owners" element={<Navigate to="/admin" replace />} />
          <Route path="change-pin" element={<ChangePinPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminAuthProvider>
  );
}