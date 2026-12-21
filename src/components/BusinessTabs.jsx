import { NavLink } from 'react-router-dom';

// One switcher for every business type. Real Estate keeps the existing /projects page.
export const BUSINESS_TABS = [
  { key: 'real_estate', label: 'Real Estate', icon: 'apartment', to: '/projects' },
  { key: 'agency', label: 'Agency / Services', icon: 'campaign', to: '/businesses/agency' },
  { key: 'product', label: 'Products', icon: 'inventory_2', to: '/businesses/product' },
  { key: 'hospital', label: 'Hospitals', icon: 'local_hospital', to: '/businesses/hospital' },
];

export default function BusinessTabs({ active }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Business type">
      {BUSINESS_TABS.map((t) => (
        <NavLink
          key={t.key}
          to={t.to}
          role="tab"
          aria-selected={active === t.key}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition-all ${
            active === t.key
              ? 'bg-primary text-white border-primary shadow-sm'
              : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.08]'
          }`}
        >
          <span className="material-symbols-outlined text-base">{t.icon}</span>
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}
