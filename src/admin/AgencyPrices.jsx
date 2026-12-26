import { useCallback, useEffect, useState } from 'react';
import { getAgencyPricing, saveAgencyRule } from './adminApi';
import PriceTable from './PriceTable';
import RateEditor from './RateEditor';
import { RuleHistory } from './RuleHistory';
import { cardClass, errorMessage, warningText, rowKey } from './format';
// What OneEmployee charges one agency for each service. Admin only: it shows our cost and profit.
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
        <PriceTable
          rows={rows} testIdPrefix="agency-price-" defaultHeader="Default price (what direct customers pay)"
          ownRate="agencyRate" ownHeader="This agency's price" ownSource="agency" profitHeader="OneEmployee profit per unit"
          editingKey={editing}
          onEdit={(r) => setEditing(editing === rowKey(r) ? null : rowKey(r))}
          onHistory={(r) => setHistoryFor(historyFor === rowKey(r) ? null : rowKey(r))}
        />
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
