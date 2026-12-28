import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAdminAuth } from './adminAuthCore';
import PinBanner from './PinBanner';

const NAV = [
  { to: '/admin', label: 'Customers', end: true },
  { to: '/admin/pricing', label: 'Pricing' },
  { to: '/admin/dashboard', label: 'Dashboard' },
  { to: '/admin/entries', label: 'Entries' },
  { to: '/admin/payments', label: 'Payments' },
  { to: '/admin/agencies', label: 'Agencies' },
  { to: '/admin/settings', label: 'Settings' },
];

// Plain header and content. Deliberately not DashboardLayout: no owner sidebar, chat or notifications.
export default function AdminLayout() {
  const { logout, phoneLast4 } = useAdminAuth();

  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex';
    document.head.appendChild(m);
    return () => { if (m.parentNode) m.parentNode.removeChild(m); };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-4">
          <span className="font-black">OneEmployee Admin</span>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((n) => (
              <NavLink
                key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `px-3 py-1.5 rounded-lg font-semibold ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {phoneLast4 && <span className="text-slate-500">••{phoneLast4}</span>}
            <button type="button" onClick={logout} className="font-semibold text-slate-700 underline">Logout</button>
          </div>
        </div>
      </header>
      <PinBanner />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
