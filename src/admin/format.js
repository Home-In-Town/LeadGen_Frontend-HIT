import { formatInr } from '../components/costing/costFormat';

export { formatInr };

// The backend buckets by IST day.
export const istToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Inclusive day count between two YYYY-MM-DD strings.
export const daySpan = (from, to) => Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000) + 1;

export const MAX_RANGE_DAYS = 366;

export function monthOptions(count = 13) {
  const [y, m] = istToday().slice(0, 7).split('-').map(Number);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST';
}

// A per-unit amount is a number, or {in, out} for LLM tokens (per 1M tokens).
export function unitText(v) {
  if (v == null) return 'n/a';
  if (typeof v === 'object') return `in ${v.in == null ? 'n/a' : formatInr(v.in)} / out ${v.out == null ? 'n/a' : formatInr(v.out)}`;
  return formatInr(v);
}

// Profit per unit can be {in, out}; negative if either side is negative.
export function profitUnitNegative(v) {
  if (v == null) return false;
  if (typeof v === 'object') return (v.in ?? 0) < 0 || (v.out ?? 0) < 0;
  return v < 0;
}

export function describeRule(r) {
  if (!r) return 'No rule (customer pays base)';
  if (r.mode === 'percent') return `${(r.percentBp / 100).toFixed(2)}% on base`;
  const f = r.fixed || {};
  if (f.perMTokInInr !== undefined) return `in ${formatInr(f.perMTokInInr)} / out ${formatInr(f.perMTokOutInr)} per 1M tokens`;
  return `${formatInr(f.perUnitInr)} per unit`;
}

export const KIND_LABELS = {
  cost: 'Cost',
  revenue: 'Revenue',
  discount: 'Discount',
  credit: 'Credit',
  extra_charge: 'Extra charge',
  one_off_cost: 'One-off cost',
  profit_adjustment: 'Profit adjustment',
};

// Kinds with a revenue effect, the only ones the backend lets an owner see.
export const REVENUE_KINDS = ['revenue', 'discount', 'credit', 'extra_charge', 'profit_adjustment'];

export const errorMessage = (e, fallback = 'Something went wrong') => e?.response?.data?.error || e?.message || fallback;
export const fieldErrors = (e) => e?.response?.data?.fields || {};

export const inputClass = 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900';
export const btnPrimary = 'rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50';
export const btnGhost = 'rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-50';
export const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

export const lockMessage = (retryAfterSec) => {
  const mins = Math.max(1, Math.ceil((Number(retryAfterSec) || 0) / 60));
  return `Account locked. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`;
};
