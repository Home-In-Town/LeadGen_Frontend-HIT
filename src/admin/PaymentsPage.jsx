import { useCallback, useEffect, useRef, useState } from 'react';
import { listPayments } from './adminApi';
import { btnGhost, cardClass, errorMessage, formatDateTime, formatRupees, inputClass } from './format';

const PAGE = 25;
const STATUSES = { created: 'Created', paid: 'Paid, not credited', credited: 'Credited', failed: 'Failed', refunded: 'Refunded' };
const KINDS = { owner: 'Customer', agency: 'Agency' };

function Warnings({ p }) {
  const extra = p.extraPaymentIds || [];
  return (
    <>
      {p.refundedInr > 0 && <span className="block text-red-700 font-semibold">Refunded {formatRupees(p.refundedInr)}. Adjust the wallet manually.</span>}
      {extra.length > 0 && <span className="block text-red-700 font-semibold">Duplicate payment, refund manually: {extra.join(', ')}</span>}
      {!(p.refundedInr > 0) && p.error?.message && <span className="block text-amber-700">{p.error.message}</span>}
    </>
  );
}

export default function PaymentsPage() {
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [state, setState] = useState({ items: [], cursor: null, totals: null, loading: true, error: '' });
  const seq = useRef(0); // drop responses for a filter the admin has already changed

  const load = useCallback(async (cursor) => {
    const mine = ++seq.current;
    setState((s) => ({ ...s, ...(cursor ? {} : { items: [], cursor: null }), loading: true, error: '' }));
    try {
      const { data } = await listPayments({ limit: PAGE, ...(status && { status }), ...(kind && { kind }), ...(cursor && { cursor }) });
      if (mine !== seq.current) return;
      setState((s) => ({ items: cursor ? [...s.items, ...(data.items || [])] : (data.items || []), cursor: data.nextCursor || null, totals: data.totals || s.totals, loading: false, error: '' }));
    } catch (e) {
      if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load payments') }));
    }
  }, [status, kind]);
  useEffect(() => { load(null); }, [load]);

  const t = state.totals;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Payments</h1>
      {t && (
        <div>
          <p className="text-sm text-slate-600 mb-2">{t.month}: {t.count} credited payment{t.count === 1 ? '' : 's'} (all wallets, not affected by the filters)</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[['Credited', t.creditInr, 'credit'], ['GST', t.gstInr, 'gst'], ['Collected', t.totalInr, 'total']].map(([label, value, key]) => (
              <div key={key} className={cardClass}>
                <p className="text-xs font-bold text-slate-500">{label}</p>
                <p className="text-xl font-black" data-testid={`month-${key}`}>{formatRupees(value)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className={`${cardClass} overflow-x-auto`}>
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <select aria-label="Status" className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select aria-label="Kind" className={inputClass} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Customers and agencies</option>
            {Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className={btnGhost} onClick={() => load(null)}>Retry</button></p>}
        {!state.loading && !state.error && state.items.length === 0 && <p className="text-sm text-slate-500">No payments.</p>}
        {state.items.length > 0 && (
          <table className="w-full text-xs text-left">
            <thead><tr className="text-slate-500"><th className="py-1 pr-2">Date</th><th className="pr-2">Payer</th><th className="pr-2">Type</th><th className="pr-2 text-right">Credit</th><th className="pr-2 text-right">GST</th><th className="pr-2 text-right">Total</th><th className="pr-2">Status</th><th>Payment id</th></tr></thead>
            <tbody>
              {state.items.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 align-top" data-testid="payment-row">
                  <td className="py-1 pr-2">{formatDateTime(p.createdAt)}</td>
                  <td className="pr-2">{p.payerName || p.ownerId || p.agencyId || '-'}</td>
                  <td className="pr-2">{KINDS[p.kind] || p.kind}</td>
                  <td className="pr-2 text-right">{formatRupees(p.creditInr)}</td>
                  <td className="pr-2 text-right">{formatRupees(p.gstInr)}</td>
                  <td className="pr-2 text-right">{formatRupees(p.totalInr)}</td>
                  <td className="pr-2">{STATUSES[p.status] || p.status}</td>
                  <td className="break-all">{p.razorpayPaymentId || '-'}<Warnings p={p} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
        {state.cursor && !state.loading && <button type="button" className={`${btnGhost} mt-2`} onClick={() => load(state.cursor)}>Load more</button>}
      </div>
    </div>
  );
}
