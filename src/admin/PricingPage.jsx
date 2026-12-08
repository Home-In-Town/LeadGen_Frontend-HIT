import { useCallback, useEffect, useState } from 'react';
import { getPricing } from './adminApi';
import RateEditor from './RateEditor';
import RuleForm from './RuleForm';
import { ProfitCell, RateCell } from './RateCells';
import { RuleHistory } from './RuleHistory';
import { btnGhost, cardClass, describeRule, errorMessage, formatDateTime } from './format';
// Default prices: what every customer pays unless they have their own price. One simple table, same columns
// as the per-customer table. Our cost and profit are admin only (this page is under /admin).
export default function PricingPage() {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [editing, setEditing] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [infraEdit, setInfraEdit] = useState(false);
  const [warning, setWarning] = useState(null);
  const load = useCallback(async () => {
    try {
      const { data } = await getPricing();
      setState({ loading: false, data, error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load pricing') }));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const { data } = state;
  const rows = data?.rows || [];
  const infra = (data?.components || []).find((c) => c.component === 'infra');
  const history = (data?.history || []).filter((h) => !historyFor || (h.component === historyFor.component && (h.subKey || '') === (historyFor.subKey || '')));
  const saved = (res) => { setWarning(res?.warning || null); load(); };
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Pricing</h1>
      <p className="text-sm text-slate-600">
        The default rate is what every customer pays. Profit per unit is the default rate minus our cost. Give one customer a different price from their own page under Customers.
      </p>
      {warning && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800" data-testid="rule-warning">{warning.message}</p>}
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {data && (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Service</th><th className="pr-3">Our cost</th><th className="pr-3">Default rate (what customers pay)</th><th className="pr-3">Profit per unit</th><th />
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const unpriced = r.defaultRate == null;
                const needsFixed = r.component === 'telephony' && r.ruleMode !== 'fixed';
                return (
                  <tr key={r.service} className={`border-t border-slate-100 align-top ${unpriced ? 'bg-red-50' : ''}`} data-testid={`row-${r.service}`}>
                    <td className="py-2 pr-3"><b>{r.label}</b><span className="block text-xs text-slate-500">{r.unit}</span></td>
                    <td className="pr-3">{r.baseRate == null ? <span className="text-amber-700">Our cost is not set</span> : <RateCell value={r.baseRate} />}</td>
                    <td className="pr-3">
                      {unpriced ? <span className="font-semibold text-red-700">No rate: not being charged</span> : <RateCell value={r.defaultRate} />}
                      {needsFixed && <span className="block text-xs text-amber-700">Set a fixed rate before turning enforcement On.</span>}
                      {r.effectiveFrom && <span className="block text-xs text-slate-400">Since {formatDateTime(r.effectiveFrom)}</span>}
                    </td>
                    <td className="pr-3"><ProfitCell baseRate={r.baseRate} profit={r.profitPerUnit} /></td>
                    <td className="whitespace-nowrap">
                      <button type="button" className={btnGhost} onClick={() => setEditing(editing?.service === r.service ? null : r)}>Edit</button>{' '}
                      <button type="button" className="text-xs font-semibold text-slate-500 underline" onClick={() => setHistoryFor(historyFor?.service === r.service ? null : r)}>History</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <RateEditor key={editing.service} scope="global" row={editing} onClose={() => setEditing(null)} onSaved={saved} />
      )}
      {infra && (
        <div className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Platform usage (shared servers)</h2>
              <p className="text-xs text-slate-500">Rule now: {describeRule(infra.current)}. Applies from the next IST midnight.</p>
            </div>
            <button type="button" className={btnGhost} onClick={() => setInfraEdit((v) => !v)}>Edit</button>
          </div>
          {infraEdit && <RuleForm key="infra" scope="global" row={infra} onClose={() => setInfraEdit(false)} onSaved={saved} />}
        </div>
      )}
      {data && (
        <div className={cardClass}>
          <h2 className="font-bold text-sm mb-2">
            Rate history{historyFor ? `: ${historyFor.label}` : ' (latest 50)'}
            {historyFor && <button type="button" className="ml-2 text-xs underline" onClick={() => setHistoryFor(null)}>Show all</button>}
          </h2>
          <RuleHistory rows={history} />
        </div>
      )}
    </div>
  );
}
