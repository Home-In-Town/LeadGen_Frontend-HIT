import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AgencyForm from './AgencyForm';
import { createAgency, listAgencies } from './adminApi';
import { btnPrimary, cardClass, errorMessage, formatMicro, inputClass } from './format';

// White-label agencies: list + create. Each agency runs the white-label frontend with its own branding;
// its clients are normal customers (wallet, pricing, costing) tagged with the agency.
export default function AgenciesPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [state, setState] = useState({ loading: true, rows: [], error: '' });

  const load = useCallback(async (q) => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { data } = await listAgencies({ search: q || undefined });
      setState({ loading: false, rows: data.agencies || [], error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load agencies') }));
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search, load]);

  async function onCreate(body) {
    const { data } = await createAgency(body);
    navigate(`/admin/agencies/${encodeURIComponent(data.agency.id)}`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-black">Agencies</h1>
        <span className="text-sm text-slate-500">White-label partners using OneEmployee under their own brand</span>
        {!creating && <button type="button" className={`${btnPrimary} ml-auto`} onClick={() => setCreating(true)}>New agency</button>}
      </div>

      {creating && <AgencyForm onSubmit={onCreate} onCancel={() => setCreating(false)} submitLabel="Create agency" />}

      <div className={cardClass}>
        <input aria-label="Search agencies" className={`${inputClass} w-full`} placeholder="Name or slug" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.loading && !state.rows.length && <p className="text-sm text-slate-500">Loading...</p>}
      {!state.loading && !state.rows.length && !state.error && <p className="text-sm text-slate-500">No agencies yet.</p>}

      {!!state.rows.length && (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Agency</th><th className="pr-3">Key</th><th className="pr-3">App URL</th><th className="pr-3">Clients</th><th className="pr-3">Wallet balance</th><th>Status</th>
            </tr></thead>
            <tbody>
              {state.rows.map((a) => (
                <tr key={a.id} className="border-t border-slate-100" data-testid={`agency-${a.slug}`}>
                  <td className="py-2 pr-3">
                    <Link className="flex items-center gap-2 font-semibold underline" to={`/admin/agencies/${encodeURIComponent(a.id)}`}>
                      <span className="inline-block h-3 w-3 rounded-full border border-slate-300" style={{ background: a.branding?.primaryColor || '#cbd5e1' }} />
                      {a.name}
                    </Link>
                  </td>
                  <td className="pr-3 font-mono text-xs">{a.slug}</td>
                  <td className="pr-3">{a.appUrl ? <a className="underline" href={a.appUrl} target="_blank" rel="noreferrer">{a.appUrl}</a> : <span className="text-slate-400">not set</span>}</td>
                  <td className="pr-3">{a.clientCount}{a.limits?.maxClients ? ` / ${a.limits.maxClients}` : ''}</td>
                  <td className="pr-3" data-testid="agency-balance">{a.balanceMicro == null ? <span className="text-slate-400">n/a</span> : formatMicro(a.balanceMicro)}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{a.status === 'active' ? 'Active' : 'Suspended'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
