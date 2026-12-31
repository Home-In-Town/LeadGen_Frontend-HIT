import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDashboard, getOwnerOverrides, getWalletCustomer, getWalletLedger, recheckWallet } from './adminApi';
import CustomerPrices from './CustomerPrices';
import CustomerFbCampaigns from './CustomerFbCampaigns';
import FundsDialog from './FundsDialog';
import StatusPill from './StatusPill';
import {
  LEDGER_LABELS, btnGhost, cardClass, errorMessage, formatDateTime, formatInr, formatMicro, inputClass, ledgerChangeMicro, monthOptions,
} from './format';
const MODE_NOTE = {
  off: 'Enforcement is Off, so this customer is never limited.',
  warn: 'Enforcement is Warn only: this customer is not blocked yet.',
};
function Big({ label, children, testId, sub }) {
  return (
    <div className={cardClass}>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-2xl font-black" data-testid={testId}>{children}</p>
      {sub}
    </div>
  );
}
const signed = (micro) => `${micro > 0 ? '+' : ''}${formatMicro(micro)}`;
function Ledger({ ownerId, reloadKey }) {
  const [type, setType] = useState('');
  const [state, setState] = useState({ items: [], cursor: null, loading: true, error: '' });
  // First page: fetched in the effect (refetched on a type change or after funds change). Load more appends.
  useEffect(() => {
    let alive = true;
    getWalletLedger(ownerId, { type: type || undefined, limit: 25 })
      .then(({ data }) => { if (alive) setState({ items: data.items, cursor: data.nextCursor || null, loading: false, error: '' }); })
      .catch((e) => { if (alive) setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load the ledger') })); });
    return () => { alive = false; };
  }, [ownerId, type, reloadKey]);
  const loadMore = async (cursor) => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { data } = await getWalletLedger(ownerId, { type: type || undefined, cursor, limit: 25 });
      setState((s) => ({ items: [...s.items, ...data.items], cursor: data.nextCursor || null, loading: false, error: '' }));
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load the ledger') }));
    }
  };
  const pickType = (v) => { setType(v); setState({ items: [], cursor: null, loading: true, error: '' }); };  return (
    <div>
      <label className="text-sm">Show
        <select aria-label="Ledger type" className={`${inputClass} ml-2`} value={type} onChange={(e) => pickType(e.target.value)}>
          <option value="">Everything</option>
          <option value="topup">Funds added</option>
          <option value="reduction">Funds reduced</option>
          <option value="usage">Usage</option>
          <option value="demo_grant">Free signup credit</option>
        </select>
      </label>
      {state.error && <p role="alert" className="mt-2 text-sm text-red-600">{state.error}</p>}
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-xs text-left">
          <thead><tr className="text-slate-500"><th className="py-1 pr-2">When</th><th className="pr-2">What</th><th className="pr-2">Amount</th><th className="pr-2">Balance after</th><th className="pr-2">Note</th><th>By</th></tr></thead>
          <tbody>
            {state.items.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top" data-testid="ledger-row">
                <td className="py-1 pr-2 whitespace-nowrap">{formatDateTime(r.ts)}</td>
                <td className="pr-2">{LEDGER_LABELS[r.type] || r.type}{r.ref?.component ? <span className="block text-slate-400">{r.ref.component}</span> : null}</td>
                <td className="pr-2 whitespace-nowrap">{signed(ledgerChangeMicro(r))}</td>
                <td className="pr-2 whitespace-nowrap">{r.balanceAfter && typeof r.balanceAfter === 'object' ? formatMicro(r.balanceAfter.paid) : ''}</td>
                <td className="pr-2">{r.note}{r.customerNote ? <span className="block text-slate-400">Customer sees: {r.customerNote}</span> : null}</td>
                <td>{r.actor?.phone ? `Admin ..${String(r.actor.phone).slice(-4)}` : (r.actor?.kind || 'System')}</td>
              </tr>
            ))}
            {!state.items.length && !state.loading && <tr><td colSpan={6} className="py-4 text-center text-slate-500">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {state.loading && <p className="text-sm text-slate-500 mt-2">Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className={`${btnGhost} mt-2`} onClick={() => loadMore(state.cursor)}>Load more</button>}
    </div>
  );
}
function AuditList({ rows }) {
  if (!rows?.length) return <p className="text-sm text-slate-500">No admin actions yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead><tr className="text-slate-500"><th className="py-1 pr-2">When</th><th className="pr-2">Action</th><th className="pr-2">Amount</th><th className="pr-2">Balance</th><th className="pr-2">Note</th><th>Admin</th></tr></thead>
        <tbody>
          {rows.map((a, i) => (
            <tr key={`${a.at}-${i}`} className="border-t border-slate-100 align-top">
              <td className="py-1 pr-2 whitespace-nowrap">{formatDateTime(a.at)}</td>
              <td className="pr-2">{a.action === 'fund_add' ? 'Added funds' : a.action === 'fund_reduce' ? 'Reduced funds' : a.action}{a.forced ? ' (below zero)' : ''}{a.result && a.result !== 'ok' ? ` (${a.result})` : ''}</td>
              <td className="pr-2">{a.amountMicro != null ? formatMicro(a.amountMicro) : ''}</td>
              <td className="pr-2 whitespace-nowrap">{a.balanceBefore?.paid != null ? `${formatMicro(a.balanceBefore.paid)} to ${formatMicro(a.balanceAfter?.paid)}` : ''}</td>
              <td className="pr-2">{a.note}</td>
              <td>{a.adminPhone ? `..${String(a.adminPhone).slice(-4)}` : a.adminId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export default function CustomerDetailPage() {
  const { ownerId } = useParams();
  const months = monthOptions();
  const [month, setMonth] = useState(months[0]);
  const [customer, setCustomer] = useState(null);
  const [error, setError] = useState('');
  const [prices, setPrices] = useState({ rows: null, error: '' });
  const [usage, setUsage] = useState({ data: null, error: '' });
  const [dialog, setDialog] = useState(null);
  const [tab, setTab] = useState('ledger');
  const [reloadKey, setReloadKey] = useState(0);
  const [recheck, setRecheck] = useState({ busy: false, msg: '' });
  // One counter reloads the customer and the price table (after funds change, a price save, or Retry).
  const [tick, setTick] = useState(0);
  const reload = () => setTick((n) => n + 1);
  useEffect(() => {
    let alive = true;
    getWalletCustomer(ownerId)
      .then(({ data }) => { if (alive) { setCustomer(data); setError(''); } })
      .catch((e) => { if (alive) setError(errorMessage(e, 'Could not load this customer')); });
    getOwnerOverrides(ownerId)
      .then(({ data }) => { if (alive) setPrices({ rows: data.rows || [], history: data.history || [], error: '' }); })
      .catch((e) => { if (alive) setPrices({ rows: null, error: errorMessage(e, 'Could not load prices') }); });
    return () => { alive = false; };
  }, [ownerId, tick]);  useEffect(() => {
    let alive = true;
    getDashboard({ ownerId, month })
      .then((r) => { if (alive) setUsage({ data: r.data, error: '' }); })
      .catch((e) => { if (alive) setUsage({ data: null, error: errorMessage(e, 'Could not load usage') }); });
    return () => { alive = false; };
  }, [ownerId, month]);
  const afterFunds = () => { reload(); setReloadKey((k) => k + 1); };
  const doRecheck = async () => {
    setRecheck({ busy: true, msg: '' });
    try {
      const { data } = await recheckWallet(ownerId);
      setRecheck({ busy: false, msg: data.busy ? 'Busy right now, try again in a moment.' : data.converged ? 'Balance checked. Everything adds up.' : 'Balance was corrected.' });
      afterFunds();
    } catch (e) {
      setRecheck({ busy: false, msg: errorMessage(e, 'Could not recheck') });
    }
  };
  if (error && !customer) {
    return <div className="space-y-3"><Link to="/admin" className="text-sm underline">Back to customers</Link><p role="alert" className="text-sm text-red-600">{error} <button type="button" className="underline" onClick={reload}>Retry</button></p></div>;
  }
  if (!customer) return <p className="text-sm text-slate-500">Loading...</p>;
  const c = customer;
  const t = usage.data?.totals;
  return (
    <div className="space-y-5">
      <Link to="/admin" className="text-sm underline">Back to customers</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-black" data-testid="customer-name">{c.name}</h1>
        <span className="text-slate-600">{c.phone}</span>
        <StatusPill status={c.status} />
      </div>
      {MODE_NOTE[c.mode] && <p className="text-sm text-slate-600">{MODE_NOTE[c.mode]}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        <Big label="Balance" testId="balance" sub={c.owesMicro > 0 ? <span className="text-xs text-red-600">{formatMicro(c.owesMicro)} owed, repaid from the next top-up</span> : null}>{formatMicro(c.balanceMicro)}</Big>
        <Big label="Signup credit left" testId="demo-left" sub={<span className="text-xs text-slate-500">{c.demoCapMicro > 0 ? `of ${formatMicro(c.demoCapMicro)}, one-time signup credit` : 'one-time signup credit'}</span>}>{formatMicro(c.demoLeftMicro)}</Big>
        <Big label="Used this month" testId="used">{formatMicro(c.usedThisMonthMicro)}</Big>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rounded-xl bg-emerald-600 px-6 py-3 text-base font-black text-white" onClick={() => setDialog('add')}>Add funds</button>
        <button type="button" className="rounded-xl border-2 border-slate-800 px-6 py-3 text-base font-black text-slate-800" onClick={() => setDialog('reduce')}>Reduce funds</button>
        <button type="button" className={`${btnGhost} ml-auto self-center`} disabled={recheck.busy} onClick={doRecheck}>{recheck.busy ? 'Checking...' : 'Recheck balance'}</button>
      </div>
      {recheck.msg && <p role="status" className="text-sm text-slate-600">{recheck.msg}</p>}
      {c.unbilledCount > 0 && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{c.unbilledCount} usage events this month have no price yet and were not charged. Set the rate below to price them later.</p>}
      {prices.error && <p role="alert" className="text-sm text-red-600">{prices.error} <button type="button" className="underline" onClick={reload}>Retry</button></p>}
      {prices.rows && <CustomerPrices ownerId={c.ownerId} rows={prices.rows} history={prices.history} onChanged={reload} />}
      <CustomerFbCampaigns ownerId={c.ownerId} />
      <section className={cardClass} aria-label="Usage and profit">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Usage and profit</h2>
          <select aria-label="Usage month" className={inputClass} value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{m}</option>)}</select>
        </div>
        {usage.error && <p role="alert" className="text-sm text-red-600 mt-2">{usage.error}</p>}
        {t && (
          <>
            <p className="text-sm mt-2" data-testid="usage-totals">Charged <b>{formatInr(t.customerInr)}</b>, our cost <b>{formatInr(t.baseInr)}</b>, profit <b className={t.profitInr < 0 ? 'text-red-600' : ''}>{formatInr(t.profitInr)}</b></p>
            <table className="w-full text-sm text-left mt-2">
              <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Service</th><th className="pr-3">Charged</th><th className="pr-3">Our cost</th><th>Profit</th></tr></thead>
              <tbody>
                {(usage.data.byComponent || []).map((r) => (
                  <tr key={r.component} className="border-t border-slate-100">
                    <td className="py-1 pr-3">{r.label}</td><td className="pr-3">{formatInr(r.customerInr)}</td><td className="pr-3">{formatInr(r.baseInr)}</td>
                    <td className={r.profitInr < 0 ? 'text-red-600 font-semibold' : ''}>{formatInr(r.profitInr)}</td>
                  </tr>
                ))}
                {!(usage.data.byComponent || []).length && <tr><td colSpan={4} className="py-3 text-center text-slate-500">No usage this month.</td></tr>}
              </tbody>
            </table>
          </>
        )}
      </section>
      <section className={cardClass}>
        <div className="flex gap-2 mb-3">
          <button type="button" className={`${btnGhost} ${tab === 'ledger' ? '!bg-slate-900 !text-white' : ''}`} onClick={() => setTab('ledger')}>Ledger</button>
          <button type="button" className={`${btnGhost} ${tab === 'audit' ? '!bg-slate-900 !text-white' : ''}`} onClick={() => setTab('audit')}>Admin actions</button>
        </div>
        {tab === 'ledger' ? <Ledger ownerId={c.ownerId} reloadKey={reloadKey} /> : <AuditList rows={c.audit} />}
      </section>
      {dialog && (
        <FundsDialog
          key={dialog} ownerId={c.ownerId} customerName={c.name} balanceMicro={c.balanceMicro} direction={dialog}
          onClose={() => setDialog(null)} onDone={afterFunds}
        />
      )}
    </div>
  );
}
