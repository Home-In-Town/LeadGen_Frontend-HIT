import { useState } from 'react';
import PriceTable from './PriceTable';
import RateEditor from './RateEditor';
import { RuleHistory } from './RuleHistory';
import { cardClass, rowKey } from './format';
// Per-customer price table: our default price, what this customer pays, and our profit on each unit.
// `rows` and `history` come from GET /pricing/owners/:id (admin only, it carries our cost).
export default function CustomerPrices({ ownerId, rows, history, onChanged }) {
  const [editing, setEditing] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const list = rows || [];
  const editRow = list.find((r) => rowKey(r) === editing);
  const histRow = list.find((r) => rowKey(r) === historyFor);
  const shown = (history || []).filter((h) => !histRow || (h.component === histRow.component && (h.subKey || '') === (histRow.subKey || '')));
  return (
    <section className={cardClass} aria-label="Custom prices for this customer">
      <h2 className="font-bold">Prices for this customer</h2>
      <p className="text-xs text-slate-500 mb-2">Change a price to give this customer their own. Everything else follows our default price.</p>
      <PriceTable
        rows={list} testIdPrefix="price-" defaultHeader="Default price" ownRate="customerRate" ownHeader="This customer's price" ownSource="custom"
        editingKey={editing}
        onEdit={(r) => setEditing(editing === rowKey(r) ? null : rowKey(r))}
        onHistory={(r) => setHistoryFor(historyFor === rowKey(r) ? null : rowKey(r))}
      />
      {editRow && (
        <div className="mt-3">
          <RateEditor
            key={rowKey(editRow)} scope="owner" ownerId={ownerId} row={editRow}
            onClose={() => setEditing(null)} onSaved={() => onChanged && onChanged()}
          />
        </div>
      )}
      {history && (
        <div className="mt-3">
          <h3 className="mb-1 text-sm font-bold">
            Price history{histRow ? `: ${histRow.label}` : ''}
            {histRow && <button type="button" className="ml-2 text-xs underline" onClick={() => setHistoryFor(null)}>Show all</button>}
          </h3>
          <RuleHistory rows={shown} />
        </div>
      )}
    </section>
  );
}
