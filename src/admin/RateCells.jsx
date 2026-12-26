import { formatRate, profitNegative, rateText } from './format';
// Cells shared by the price tables (global, per customer, per agency). Rupees up to 4 decimals.
// A rate is a plain number, or null when no fixed price can be stated (a percent rule has none).
export function RateCell({ value, ruleMode }) {
  if (value == null) return <span className="text-slate-500">{ruleMode === 'percent' ? 'Percent over our cost' : '—'}</span>;
  return <span>{rateText(value)}</span>;
}
// Our cost: a number, or a dash with the reason in small print.
export function CostCell({ value, note }) {
  if (value == null) return <span className="text-slate-500">—{note && <span className="block text-xs text-slate-400">{note}</span>}</span>;
  return <span>{formatRate(value)}</span>;
}
// Profit per unit. A negative value (price below our cost) reads as a loss: red with a minus sign.
// Without both our cost and the price there is nothing to subtract, so show a dash.
export function ProfitCell({ baseRate, profit }) {
  if (baseRate == null || profit == null) return <span className="text-slate-500">—</span>;
  const neg = profitNegative(profit);
  return <span data-negative={neg ? 'true' : 'false'} className={neg ? 'text-red-600 font-semibold' : ''}>{formatRate(profit)}</span>;
}
