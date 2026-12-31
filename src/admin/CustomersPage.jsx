import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusPill from './StatusPill';
import { getBillingSummary, getWalletCustomers } from './adminApi';
import {
  LOW_BALANCE_PERCENT, LOW_BALANCE_RUPEES, LOW_BALANCE_UNFUNDED_RUPEES,
  cardClass, errorMessage, formatMicro, inputClass, btnGhost,
} from './format';
const PAGE_SIZE = 25;
const MODE_TEXT = {
  off: 'Enforcement is Off: nobody is limited.',
  warn: 'Enforcement is Warn only: nobody is blocked yet, we only record who would be.',
  on: 'Enforcement is On: customers with no funds cannot start paid actions.',
};
function Card({ label, value, testId, tone = '' }) {
  return (
    <div className={cardClass}>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-lg font-black ${tone}`} data-testid={testId}>{value}</p>
    </div>
  );
}
export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const reqId = useRef(0);
  // Typing waits a moment before it hits the API.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { data } = await getWalletCustomers({ search: query || undefined, status: status || undefined, sort, page, limit: PAGE_SIZE });
      if (id === reqId.current) setState({ loading: false, data, error: '' });
    } catch (e) {
      if (id === reqId.current) setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load customers') }));
    }
  }, [query, status, sort, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let alive = true;
    getBillingSummary().then((r) => { if (alive) setSummary(r.data); }).catch(() => { /* the cards are a convenience; the list still works */ });
    return () => { alive = false; };
  }, []);
  const { data } = state;
  const rows = data?.customers || [];
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.limit || PAGE_SIZE))) : 1;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Customers</h1>
      {summary && <p className="text-sm text-slate-600" data-testid="mode-text">{MODE_TEXT[summary.mode]} <Link className="underline" to="/admin/settings">Change</Link></p>}
      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="summary-cards">
          <Card label="Blocked" value={summary.blocked} testId="sum-blocked" tone={summary.blocked > 0 ? 'text-red-600' : ''} />
          <Card label="Low balance" value={summary.low} testId="sum-low" tone={summary.low > 0 ? 'text-amber-600' : ''} />
          <Card label="Funds held" value={formatMicro(summary.fundsHeldMicro)} testId="sum-held" />
          <Card label="Charged this month" value={formatMicro(summary.chargedThisMonthMicro)} testId="sum-charged" />
          <Card label="Profit this month" value={formatMicro(summary.profitThisMonthMicro)} testId="sum-profit" tone={summary.profitThisMonthMicro < 0 ? 'text-red-600' : ''} />
        </div>
      )}
      <div className={`${cardClass} flex flex-wrap items-end gap-3 text-sm`}>
        <label className="grow">Search
          <input aria-label="Search customers" className={`${inputClass} block mt-1 w-full`} placeholder="Name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>Status
          <select aria-label="Status" className={`${inputClass} block mt-1`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="low">Low</option>
            <option value="blocked">Blocked</option>
          </select>
        </label>
        <label>Sort by
          <select aria-label="Sort by" className={`${inputClass} block mt-1`} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
            <option value="name">Name</option>
            <option value="balance">Balance (lowest first)</option>
            <option value="used">Used this month</option>
            <option value="profit">Profit</option>
          </select>
        </label>
      </div>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {state.loading && !data && <p className="text-sm text-slate-500">Loading...</p>}
      {data && (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Name</th><th className="pr-3">Phone</th><th className="pr-3">Balance</th><th className="pr-3">Signup credit left</th><th className="pr-3">Used this month</th><th className="pr-3">Profit</th><th>Status</th>
            </tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.ownerId} className="border-t border-slate-100" data-testid={`customer-${c.ownerId}`}>
                  <td className="py-2 pr-3"><Link className="font-semibold underline" to={`/admin/customers/${encodeURIComponent(c.ownerId)}`}>{c.name}</Link></td>
                  <td className="pr-3">{c.phone}</td>
                  <td className="pr-3">{formatMicro(c.balanceMicro)}{c.owesMicro > 0 && <span className="block text-xs text-red-600">{formatMicro(c.owesMicro)} owed</span>}</td>
                  <td className="pr-3">{formatMicro(c.demoLeftMicro)}</td>
                  <td className="pr-3">{formatMicro(c.usedThisMonthMicro)}</td>
                  <td className={`pr-3 ${c.profitMicro < 0 ? 'text-red-600 font-semibold' : ''}`}>{formatMicro(c.profitMicro)}</td>
                  <td><StatusPill status={c.status} /></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="py-6 text-center text-slate-500">No customers match.</td></tr>}
            </tbody>
          </table>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Low means Rs{LOW_BALANCE_RUPEES} or less left (Rs{LOW_BALANCE_UNFUNDED_RUPEES} or less if never topped up), or under {LOW_BALANCE_PERCENT}% of this month's allowance left. Blocked means nothing is left to spend.</span>
            <span className="flex items-center gap-2">
              <button type="button" className={btnGhost} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              Page {page} of {pages}
              <button type="button" className={btnGhost} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
