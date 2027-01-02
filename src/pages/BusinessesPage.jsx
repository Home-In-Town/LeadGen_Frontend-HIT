import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { listProducts, listHospitals } from '../api';
import BusinessTabs from '../components/BusinessTabs';
import { SERVICE_CATEGORY_SET as AGENCY } from '../config/businessCategories';

const cardClass = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm';

const COPY = {
  agency: { title: 'Agency / Services', sub: 'Your agency, its services and pricing. AI calls, WhatsApp replies and templates pitch these services.', add: 'Add agency', empty: 'No agency yet. Add your agency to start AI calls and WhatsApp automation for its leads.' },
  product: { title: 'Products', sub: 'Products or services you sell. Each gets its own AI pitch, templates and automation.', add: 'Add product', empty: 'No products yet.' },
  hospital: { title: 'Hospitals', sub: 'Hospitals / clinics with doctors, timings and appointment slots.', add: 'Add hospital', empty: 'No hospital yet. Add a hospital, then its doctors and their timings.' },
};

export default function BusinessesPage() {
  // /businesses/hospital is its own static route (so the hospital editor can sit at
  // /businesses/hospital/:id), which means there is no `:type` param there. It used to fall
  // back to 'agency', so the Hospitals tab opened the Agency list and "Add hospital" led to
  // the agency form. The path says which list this is.
  const { type: typeParam } = useParams();
  const { pathname } = useLocation();
  const type = typeParam || (/^\/businesses\/hospital(\/|$)/.test(pathname) ? 'hospital' : 'agency');
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const copy = COPY[type] || COPY.agency;

  useEffect(() => {
    let alive = true;
    setRows(null); setError('');
    const load = type === 'hospital'
      ? listHospitals().then((r) => (r.data?.data || []).map((h) => ({ id: h._id, name: h.name, sub: [h.address?.city, `${h.doctorCount || 0} doctor(s)`].filter(Boolean).join(' · '), image: h.coverImage, active: h.isActive !== false })))
      : listProducts().then((r) => (r.data?.products || [])
        .filter((p) => (type === 'agency' ? AGENCY.has(p.category) : !AGENCY.has(p.category)))
        .map((p) => ({ id: p._id, name: p.agencyName || p.name, sub: [p.location, (p.serviceItems || []).length ? `${p.serviceItems.length} service(s)` : p.category].filter(Boolean).join(' · '), image: p.coverImage || p.logoUrl, active: p.isActive !== false })));
    load.then((r) => { if (alive) setRows(r); }).catch(() => { if (alive) { setRows([]); setError('Could not load. Please retry.'); } });
    return () => { alive = false; };
  }, [type]);

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <BusinessTabs active={type} />
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{copy.title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{copy.sub}</p>
        </div>
        <button type="button" onClick={() => navigate(`/businesses/${type}/new`)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-90">
          <span className="material-symbols-outlined text-base">add</span>{copy.add}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {rows === null && <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>}
      {rows && rows.length === 0 && !error && <div className={`${cardClass} p-8 text-center text-sm text-slate-500`}>{copy.empty}</div>}
      {rows && rows.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {rows.map((r) => (
            <button key={r.id} type="button" onClick={() => navigate(`/businesses/${type}/${r.id}`)}
              className={`${cardClass} p-4 flex items-center gap-4 text-left hover:border-primary/40 transition-all`}>
              {r.image
                ? <img src={r.image} alt="" className="h-14 w-14 rounded-xl object-cover bg-slate-100" />
                : <span className="h-14 w-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center material-symbols-outlined">{type === 'hospital' ? 'local_hospital' : type === 'agency' ? 'campaign' : 'inventory_2'}</span>}
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900 dark:text-white truncate">{r.name}</span>
                <span className="block text-xs text-slate-500 truncate">{r.sub}</span>
              </span>
              {!r.active && <span className="text-[10px] font-bold uppercase text-slate-400">Inactive</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
