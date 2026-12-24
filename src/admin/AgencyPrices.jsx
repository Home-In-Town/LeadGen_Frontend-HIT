import { useCallback, useEffect, useState } from 'react';
import { getAgencyPricing, saveAgencyRule } from './adminApi';
import RateEditor from './RateEditor';
import { ProfitCell, RateCell } from './RateCells';
import { RuleHistory } from './RuleHistory';
import { btnGhost, cardClass, errorMessage, warningText } from './format';

const rowKey = (r) => `${r.component}:${r.subKey || ''}`;

// What OneEmployee charges one agency for each use. Admin only: it shows our cost and profit.
export default function AgencyPrices({ agency }) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [editing, setEditing] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [warning, setWarning] = useState(null);
  const agencyId = agency.id;

  const load = useCallback(async () => {
    try {
      const { data } = await getAgencyPricing(agencyId);
      setState({ loading: false, data, error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load the agency prices') }));
    }
  }, [agencyId]);
  useEffect(() => { load(); }, [load]);

  const submit = useCallback((body) => saveAgencyRule(agencyId, body), [agencyId]);
  const saved = (res) => { setWarning(res?.warning || null); load(); };
  const rows = state.data?.rows || [];
  const editRow = rows.find((r) => rowKey(r) === editing);
  const histRow = rows.find((r) => rowKey(r) === historyFor);
  const history = histRow ? (histRow.history || []) : (state.data?.history || []);

  return (
    <section className={`${cardClass} space-y-3`} aria-label="Agency prices">
      <h2 className="font-black">Agency prices</h2>
      <p className="text-xs text-slate-500">This is what OneEmployee charges {agency.name} for each use. The agency adds its own margin for its clients.</p>
      {warning && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800" data-testid="rule-warning">{warningText(warning)}</p>}
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {state.data && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Service</th><th className="pr-3">Unit</th><th className="pr-3">Our cost</th>
              <th className="pr-3">Default price (what direct customers pay)</th><th className="pr-3">This agency&apos;s price</th>
              <th className="pr-3">OneEmployee profit per unit</th><th />
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={rowKey(r)} className="border-t border-slate-100 align-top" data-testid={`agency-price-${rowKey(r)}`}>
                  <td className="py-2 pr-3"><b>{r.label}</b></td>
                  <td className="pr-3 text-xs text-slate-500">{r.unit}</td>
                  <td className="pr-3">{r.baseRate == null ? <span className="text-amber-700">Our cost is not set</span> : <RateCell value={r.baseRate} />}</td>
                  <td className="pr-3"><RateCell value={r.defaultRate} /></td>
                  <td className="pr-3">
                    <RateCell value={r.agencyRate} />
                    {r.source === 'agency' && <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">Custom</span>}
                  </td>
                  <td className="pr-3"><ProfitCell baseRate={r.baseRate} profit={r.profitPerUnit} /></td>
                  <td className="whitespace-nowrap">
                    <button type="button" className={btnGhost} aria-label={`Edit ${r.label}`} onClick={() => setEditing(editing === rowKey(r) ? null : rowKey(r))}>Edit</button>{' '}
                    <button type="button" className="text-xs font-semibold text-slate-500 underline" aria-label={`History ${r.label}`} onClick={() => setHistoryFor(historyFor === rowKey(r) ? null : rowKey(r))}>History</button>
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="py-3 text-center text-slate-500">No prices to show.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {editRow && (
        <RateEditor key={rowKey(editRow)} scope="agency" row={editRow} submit={submit} onClose={() => setEditing(null)} onSaved={saved} />
      )}
      {state.data && (
        <div>
          <h3 className="mb-1 text-sm font-bold">
            Price history{histRow ? `: ${histRow.label}` : ' (recent)'}
            {histRow && <button type="button" className="ml-2 text-xs underline" onClick={() => setHistoryFor(null)}>Show all</button>}
          </h3>
          <RuleHistory rows={history} />
        </div>
      )}
    </section>
  );
}
