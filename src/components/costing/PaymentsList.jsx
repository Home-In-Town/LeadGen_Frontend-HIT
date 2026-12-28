import { useCallback, useEffect, useRef, useState } from 'react';
import { getPayments } from '../../api';
import { formatInr } from './costFormat';

const PAGE = 10;
const STATUS = { created: 'Not completed', paid: 'Processing', credited: 'Credited', failed: 'Failed', refunded: 'Refunded' };
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '');

// The customer's online payments, newest first. Hidden while empty when online payment is not offered to them.
export default function PaymentsList({ allowed, refreshKey }) {
  const [state, setState] = useState({ items: [], cursor: null, loading: true, error: false });
  const seq = useRef(0); // a slow older request must not overwrite a newer one

  const load = useCallback(async (cursor) => {
    const mine = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const { data } = await getPayments(cursor ? { cursor, limit: PAGE } : { limit: PAGE });
      if (mine !== seq.current) return;
      setState((s) => ({ items: cursor ? [...s.items, ...(data.items || [])] : (data.items || []), cursor: data.nextCursor || null, loading: false, error: false }));
    } catch {
      if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, []);
  useEffect(() => { load(null); }, [load, refreshKey]);

  if (!allowed && state.items.length === 0) return null;
  return (
    <div data-testid="payments-list">
      <h3 className="text-sm font-black text-slate-900 dark:text-white mb-1">Payments</h3>
      {state.error && <p className="text-sm text-red-700 dark:text-red-300">Could not load payments. <button type="button" className="font-bold underline" onClick={() => load(null)}>Retry</button></p>}
      {!state.loading && !state.error && state.items.length === 0 && <p className="text-xs text-slate-700 dark:text-slate-300">No payments yet.</p>}
      {state.items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-slate-800 dark:text-slate-200">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <th className="py-1 pr-3">Date</th><th className="pr-3 text-right">Credit</th><th className="pr-3 text-right">GST</th><th className="pr-3 text-right">Total paid</th><th className="pr-3">Status</th><th>Payment id</th>
              </tr>
            </thead>
            <tbody>
              {state.items.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 dark:border-white/10" data-testid="payment-row">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{day(p.createdAt)}</td>
                  <td className="pr-3 text-right">{formatInr(p.creditInr)}</td>
                  <td className="pr-3 text-right">{formatInr(p.gstInr)}</td>
                  {/* An unfinished or failed attempt was not paid. */}
                  <td className="pr-3 text-right font-semibold">{p.status === 'created' || p.status === 'failed' ? '-' : formatInr(p.totalInr)}</td>
                  <td className="pr-3">{STATUS[p.status] || p.status}</td>
                  <td className="text-xs break-all">{p.razorpayPaymentId || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {state.loading && <p className="text-xs text-slate-700 dark:text-slate-300">Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className="mt-2 text-sm font-bold underline text-slate-900 dark:text-white" onClick={() => load(state.cursor)}>Load more payments</button>}
    </div>
  );
}
