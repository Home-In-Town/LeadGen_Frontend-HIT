import { formatInr } from '../components/costing/costFormat';

export { formatInr };

// The backend buckets by IST day.
export { istToday } from '../utils/ist';
import { istToday } from '../utils/ist';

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

// Plain names for the six price-list services, for places that only know component and subKey (rule history).
export const SERVICE_LABELS = {
  'call:google': 'AI call - Google voice',
  'call:sarvam': 'AI call - Sarvam voice',
  'call:elevenlabs': 'AI call - ElevenLabs voice',
  'wa_template:': 'WhatsApp template message',
  'wa_auto_reply:': 'WhatsApp AI auto-reply',
  'number_rent:': 'AI calling number',
};
// One price-list row: component + subKey (the same key the backend uses).
export const rowKey = (r) => `${r.component}:${r.subKey || ''}`;
export const serviceLabel = (component, subKey = '') => SERVICE_LABELS[`${component}:${subKey || ''}`] || `${component}${subKey ? ` / ${subKey}` : ''}`;
export function describeRule(r) {
  if (!r) return 'No rule (customer pays the default)';
  if (r.mode === 'inherit') return 'Back to the default price';
  if (r.mode === 'percent') return `${(r.percentBp / 100).toFixed(2)}% over our cost`;
  const f = r.fixed || {};
  return f.period ? `${formatInr(f.perUnitInr)} per ${f.period}` : `${formatInr(f.perUnitInr)} per unit`;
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
// ---- Wallet money helpers (the backend sends micro-INR integers; 1 rupee = 1,000,000 micro) ----
export const MICRO = 1000000;
// Low = spendable <= Rs100 (Rs10 if never topped up) or under 20% of the month's allowance. The backend decides the status;
// these only feed the help text.
export const LOW_BALANCE_RUPEES = 100;
export const LOW_BALANCE_PERCENT = 20;
export const LOW_BALANCE_UNFUNDED_RUPEES = 10;
const numOr0 = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
export const microToRupees = (m) => Math.round(numOr0(m) / 10000) / 100;
// "12.34" or 12.34 -> micro. null for anything that is not a plain amount with at most 2 decimals (same rule as the server).
export function rupeesToMicro(v) {
  const s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(s.trim())) return null;
  const [whole, frac = ''] = s.trim().split('.');
  return Number(whole) * MICRO + Number(frac.padEnd(2, '0')) * 10000;
}
const groupInr = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Money amounts: always 2 decimals.
export const formatRupees = (rupees) => {
  const v = numOr0(rupees);
  return `${v < 0 ? '-' : ''}Rs ${groupInr(Math.abs(v))}`;
};
export const formatMicro = (micro) => formatRupees(microToRupees(micro));
// Rates: 2 decimals, up to 4 when the rate needs them (Rs 0.0035 must not show as Rs 0.00).
export function formatRate(rupees) {
  if (rupees == null || typeof rupees !== 'number' || !Number.isFinite(rupees)) return '-';
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';
  const trimmed = abs.toFixed(4).replace(/(\.\d\d)00$/, '$1').replace(/(\.\d{3})0$/, '$1');
  const [whole, frac] = trimmed.split('.');
  return `${sign}Rs ${Number(whole).toLocaleString('en-IN')}.${frac}`;
}
// A rate row value is a number, or {in, out} for AI tokens (per 1M tokens).
export function rateText(v) {
  if (v == null) return '-';
  if (typeof v === 'object') return `in ${formatRate(v.in)} / out ${formatRate(v.out)}`;
  return formatRate(v);
}
export function profitNegative(v) {
  if (v == null) return false;
  if (typeof v === 'object') return (v.in ?? 0) < 0 || (v.out ?? 0) < 0;
  return v < 0;
}
export const STATUS_LABELS = { active: 'Active', low: 'Low', blocked: 'Blocked' };
export const STATUS_CLASSES = {
  active: 'bg-green-100 text-green-800',
  low: 'bg-amber-100 text-amber-800',
  blocked: 'bg-red-100 text-red-800',
};
export const LEDGER_LABELS = {
  topup: 'Funds added',
  reduction: 'Funds reduced',
  demo_grant: 'Free signup credit',
  usage: 'Usage',
  usage_reversal: 'Usage refunded',
};

// A UUID the server accepts (version 1-8, variant 8-b). Generated once per dialog so a double click or a retry
// after a network error is the same request and cannot add the money twice.
export function newRequestId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
export const afterBalance = (balanceMicro, direction, amountMicro) => balanceMicro + (direction === 'add' ? amountMicro : -amountMicro);


// Signed change in rupees for one ledger row: funds in are +, funds out and usage are -.
export function ledgerChangeMicro(r) {
  const delta = (r.paidDelta || 0) + (r.demoDelta || 0);
  if (delta !== 0) return delta;
  if (r.type === 'usage') return -(r.amountMicro || 0);
  if (r.type === 'usage_reversal') return r.amountMicro || 0;
  return 0;
}
// A pricing save can come back with a warning: an object { code, message } or just a code string.
const WARNING_TEXT = { TELEPHONY_UNPRICED: 'Calls have no fixed price for this agency or by default, so calls are not being charged. Set a fixed call price.' };
export function warningText(w) {
  if (!w) return '';
  if (typeof w === 'string') return WARNING_TEXT[w] || w;
  return w.message || WARNING_TEXT[w.code] || w.code || '';
}
