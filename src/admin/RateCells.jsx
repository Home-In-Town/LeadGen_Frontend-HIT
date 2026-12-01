import { formatRate, profitNegative, rateText } from './format';
// Rate columns shared by the Pricing page and the per-customer price table. Rupees up to 4 decimals.
export function RateCell({ value }) {
  return <span>{rateText(value)}</span>;
}
// Profit per unit. A negative value (rate below our cost) reads as a loss: red with a minus sign.
// With no cost on file there is nothing to subtract, so say so instead of showing "n/a".
export function ProfitCell({ baseRate, profit }) {
  if (baseRate == null || profit == null) {
    return <span className="text-slate-500">- <span className="block text-xs text-amber-700">Our cost is not set</span></span>;
  }
  const neg = profitNegative(profit);
  const text = typeof profit === 'object' ? rateText(profit) : formatRate(profit);
  return <span data-negative={neg ? 'true' : 'false'} className={neg ? 'text-red-600 font-semibold' : ''}>{text}</span>;
}
