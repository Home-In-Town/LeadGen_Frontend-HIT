import { useCallback, useEffect, useState } from 'react';
import { getPricing } from './adminApi';
import PriceTable from './PriceTable';
import RateEditor from './RateEditor';
import { RuleHistory } from './RuleHistory';
import { cardClass, errorMessage, rowKey } from './format';
// Default prices: what every customer pays unless they have their own price. Six services, one table, same
// columns as the per-customer and per-agency tables. Our cost and profit are admin only (this page is under /admin).
export default function PricingPage() {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [editing, setEditing] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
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
  const editRow = rows.find((r) => rowKey(r) === editing);
  const histRow = rows.find((r) => rowKey(r) === historyFor);
  const history = (data?.history || []).filter((h) => !histRow || (h.component === histRow.component && (h.subKey || '') === (histRow.subKey || '')));
  const saved = (res) => { setWarning(res?.warning || null); load(); };
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Pricing</h1>
      <p className="text-sm text-slate-600">
        These are the prices customers pay. An AI call is charged per minute and includes the phone line, speech-to-text, AI and the voice. Email, OTP and normal WhatsApp replies are free.
      </p>
      {warning && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800" data-testid="rule-warning">{warning.message}</p>}
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {data && (
        <div className={cardClass}>
          <PriceTable
            rows={rows} testIdPrefix="row-" defaultHeader="Default price (what customers pay)" editingKey={editing}
            onEdit={(r) => setEditing(editing === rowKey(r) ? null : rowKey(r))}
            onHistory={(r) => setHistoryFor(historyFor === rowKey(r) ? null : rowKey(r))}
          />
          <p className="mt-2 text-xs text-slate-500">Give one customer a different price from their own page under Customers.</p>
        </div>
      )}
      {editRow && (
        <RateEditor key={rowKey(editRow)} scope="global" row={editRow} onClose={() => setEditing(null)} onSaved={saved} />
      )}
      {data && (
        <div className={cardClass}>
          <h2 className="font-bold text-sm mb-2">
            Price history{histRow ? `: ${histRow.label}` : ' (latest 50)'}
            {histRow && <button type="button" className="ml-2 text-xs underline" onClick={() => setHistoryFor(null)}>Show all</button>}
          </h2>
          <RuleHistory rows={history} />
        </div>
      )}
    </div>
  );
}
