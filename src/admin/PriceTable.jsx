import { CostCell, ProfitCell, RateCell } from './RateCells';
import { btnGhost, formatDateTime, rowKey } from './format';
// Shown under "—" when the API sent no reason of its own.
const COST_NOT_SET = 'Our cost is not set';
// The one price table used by the global, customer and agency screens. Every row (the six services the API
// returns) has Edit and History. Columns: Service, Unit, Our cost, Default price, [own price], Profit per unit.
//   ownRate / ownHeader / ownSource: the extra "this customer's / agency's price" column (omit on the global page).
export default function PriceTable({ rows, testIdPrefix, defaultHeader = 'Default price', ownRate, ownHeader, ownSource, profitHeader = 'Profit per unit', onEdit, onHistory, editingKey }) {
  const own = !!ownRate;
  const cols = own ? 7 : 6;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead><tr className="text-xs text-slate-500">
          <th className="py-1 pr-3">Service</th><th className="pr-3">Unit</th><th className="pr-3">Our cost</th>
          <th className="pr-3">{defaultHeader}</th>
          {own && <th className="pr-3">{ownHeader}</th>}
          <th className="pr-3">{profitHeader}</th><th />
        </tr></thead>
        <tbody>
          {rows.map((r) => {
            const k = rowKey(r);
            return (
              <tr key={k} className="border-t border-slate-100 align-top" data-testid={`${testIdPrefix}${k}`}>
                <td className="py-2 pr-3"><b>{r.label}</b></td>
                <td className="pr-3 text-xs text-slate-600">{r.unit}</td>
                <td className="pr-3"><CostCell value={r.baseRate} note={r.baseNote || COST_NOT_SET} /></td>
                <td className="pr-3">
                  <RateCell value={r.defaultRate} ruleMode={own ? undefined : r.ruleMode} />
                  {!own && r.effectiveFrom && !r.builtInDefault && <span className="block text-xs text-slate-400">Since {formatDateTime(r.effectiveFrom)}</span>}
                </td>
                {own && (
                  <td className="pr-3">
                    <RateCell value={r[ownRate]} ruleMode={r.ruleMode} />
                    {r.source === ownSource && <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">Custom</span>}
                  </td>
                )}
                <td className="pr-3"><ProfitCell baseRate={r.baseRate} profit={r.profitPerUnit} /></td>
                <td className="whitespace-nowrap">
                  <button type="button" className={btnGhost} aria-label={`Edit ${r.label}`} aria-pressed={editingKey === k} onClick={() => onEdit(r)}>Edit</button>{' '}
                  <button type="button" className="text-xs font-semibold text-slate-500 underline" aria-label={`History ${r.label}`} onClick={() => onHistory(r)}>History</button>
                </td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={cols + 1} className="py-3 text-center text-slate-500">No prices to show.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
