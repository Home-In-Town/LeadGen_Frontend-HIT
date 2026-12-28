import { useCallback, useEffect, useState } from 'react';
import { getCostPrices } from '../../api';
import { formatInr } from './costFormat';

// Your prices: GET /api/costing/prices returns the six price-list services in order, each with
// { component, subKey, label, unit, rateInr, period? }. rateInr is rupees per unit, or null when the rate is a percentage
// that cannot be shown as a fixed amount. The AI calling number row carries period 'month' | 'year' (unit "per month").
export default function PricesCard() {
  const [state, setState] = useState({ loading: true, rates: [], error: false });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: false }));
    getCostPrices()
      .then((r) => setState({ loading: false, rates: r.data?.rates || [], error: false }))
      .catch(() => setState({ loading: false, rates: [], error: true }));
  }, []);
  useEffect(() => { load(); }, [load]);
  const rate = (r) => (r.rateInr == null ? 'Custom rate' : r.rateInr === 0 ? 'Free' : formatInr(r.rateInr));
  return (
    <div data-testid="prices-card">
      <h3 className="text-sm font-black text-slate-900 dark:text-white mb-1">Prices</h3>
      {state.loading && <p className="text-xs text-slate-700 dark:text-slate-300">Loading prices...</p>}
      {state.error && <p className="text-sm text-red-700 dark:text-red-300">Could not load prices. <button type="button" className="font-bold underline" onClick={load}>Retry</button></p>}
      {!state.loading && !state.error && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-slate-800 dark:text-slate-200">
            <thead><tr className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300"><th className="py-1 pr-3">Service</th><th className="pr-3">Unit</th><th className="text-right">Price</th></tr></thead>
            <tbody>
              {state.rates.map((r) => (
                <tr key={`${r.component}-${r.subKey || ''}`} className="border-t border-slate-100 dark:border-white/10" data-testid="price-row">
                  <td className="py-1.5 pr-3 font-semibold">{r.label}</td>
                  <td className="pr-3">{r.unit}</td>
                  <td className="text-right font-semibold">{rate(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-700 dark:text-slate-300 mt-2">Prices exclude GST. Email, OTP and normal WhatsApp replies are free.</p>
    </div>
  );
}
