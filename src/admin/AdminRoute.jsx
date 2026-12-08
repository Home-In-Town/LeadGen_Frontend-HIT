import { Navigate } from 'react-router-dom';
import { useAdminAuth } from './adminAuthCore';

// Guard: anonymous visitors go to the admin login, never to the owner login.
export default function AdminRoute({ children }) {
  const { status } = useAdminAuth();
  if (status === 'loading') return <div className="p-8 text-sm text-slate-500">Loading...</div>;
  if (status === 'anon') return <Navigate to="/admin/login" replace />;
  return children;
}

