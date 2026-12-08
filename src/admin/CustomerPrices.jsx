import { useState } from 'react';
import RateEditor from './RateEditor';
import { ProfitCell, RateCell } from './RateCells';
import { btnGhost, cardClass } from './format';
// Per-customer price table: what we charge by default, what this customer pays, and our profit on each unit.
// `rows` is the `rows` array of GET /pricing/owners/:id (admin only, it carries our cost).
export default function CustomerPrices({ ownerId, rows, onChanged }) {
  const [editing, setEditing] = useState(null);
  const list = rows || [];
  return (
    <section className={cardClass} aria-label="Custom prices for this customer">
      <h2 className="font-bold">Prices for this customer</h2>
      <p className="text-xs text-slate-500 mb-2">Change a rate to give this customer their own price. Everything else follows our default rate.</p>
      {!list.length ? <p className="text-sm text-slate-500">No prices to show.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Service</th><th className="pr-3">Our default rate</th><th className="pr-3">Their rate</th><th className="pr-3">Profit per unit</th><th />
            </tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.service} className="border-t border-slate-100 align-top" data-testid={`price-${r.service}`}>
                  <td className="py-2 pr-3"><b>{r.label}</b><span className="block text-xs text-slate-500">{r.unit}</span></td>
                  <td className="pr-3"><RateCell value={r.defaultRate} /></td>
                  <td className="pr-3">
                    <RateCell value={r.customerRate} />
                    {r.source === 'custom' && <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">Custom</span>}
                  </td>
                  <td className="pr-3"><ProfitCell baseRate={r.baseRate} profit={r.profitPerUnit} /></td>
                  <td><button type="button" className={btnGhost} onClick={() => setEditing(editing === r.service ? null : r.service)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <div className="mt-3">
          {list.filter((r) => r.service === editing).map((r) => (
            <RateEditor
              key={r.service} scope="owner" ownerId={ownerId} row={r}
              onClose={() => setEditing(null)} onSaved={() => onChanged && onChanged()}
            />
          ))}
        </div>
      )}
    </section>
  );
}
