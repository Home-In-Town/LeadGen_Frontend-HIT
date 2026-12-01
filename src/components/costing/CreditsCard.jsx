import { useEffect, useState } from 'react';
import { getCostWallet, getCostWalletLedger } from '../../api';
import { CREDIT_LIMIT_MESSAGE } from '../../utils/creditMessage';
import { formatDayLabel, formatInr, microToInr } from './costFormat';
const cardClass = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm';
const subCard = 'rounded-xl border border-slate-200 dark:border-white/10 p-4';
const WA_LABELS = {
  marketing: 'Marketing template',
  utility: 'Utility template',
  authentication: 'Authentication template',
  authentication_intl: 'Authentication template (international)',
  service: 'Service message',
};
const money = (micro) => formatInr(microToInr(micro));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const resetText = (iso) => {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `resets ${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : '';
};
// What the owner may see when the wallet says "low": one banner, wording depends on whether limits are enforced.
function Banner({ wallet }) {
  if (wallet.state === 'limit_reached') {
    return <p role="alert" data-testid="banner-limit" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800 dark:bg-red-500/10 dark:text-red-300">{CREDIT_LIMIT_MESSAGE}</p>;
  }
  if (wallet.state === 'low') {
    const text = wallet.mode === 'on'
      ? `Running low: ${money(wallet.spendableMicro)} left. Contact admin to add funds before it runs out.`
      : 'You are close to your limit. Funds will be required soon.';
    return <p role="status" data-testid="banner-low" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{text}</p>;
  }
  return null;
}
function ServicesTable({ services }) {
  const calls = services.find((s) => s.key === 'calls');
  const wa = services.find((s) => s.key === 'whatsapp');
  const ai = services.find((s) => s.key === 'ai');
  const other = services.find((s) => s.key === 'other');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left" data-testid="services-table">
        <thead><tr className="text-[11px] uppercase tracking-wider text-slate-400"><th className="py-1 pr-3">Service</th><th className="pr-3">Your rate</th><th className="pr-3">Used</th><th className="text-right">Cost</th></tr></thead>
        <tbody>
          {calls && (
            <tr className="border-t border-slate-100 dark:border-white/5" data-testid="svc-calls">
              <td className="py-1.5 pr-3 font-semibold">{calls.label}</td><td className="pr-3">{calls.rateLabel}</td><td className="pr-3">{calls.minutes} min</td><td className="text-right">{money(calls.chargedMicro)}</td>
            </tr>
          )}
          {wa && (wa.templates || []).map((t) => (
            <tr key={t.category} className="border-t border-slate-100 dark:border-white/5" data-testid={`svc-wa-${t.category}`}>
              <td className="py-1.5 pr-3">WhatsApp: {WA_LABELS[t.category] || t.category}</td><td className="pr-3">{t.rateLabel}</td><td className="pr-3">{t.count} sent</td><td className="text-right">{money(t.chargedMicro)}</td>
            </tr>
          ))}
          {ai && <tr className="border-t border-slate-100 dark:border-white/5" data-testid="svc-ai"><td className="py-1.5 pr-3 font-semibold">{ai.label}</td><td className="pr-3">Included in usage</td><td className="pr-3" /><td className="text-right">{money(ai.chargedMicro)}</td></tr>}
          {other && <tr className="border-t border-slate-100 dark:border-white/5" data-testid="svc-other"><td className="py-1.5 pr-3 font-semibold">{other.label}</td><td className="pr-3">Email and SMS</td><td className="pr-3" /><td className="text-right">{money(other.chargedMicro)}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
function History() {
  const [state, setState] = useState({ items: [], cursor: null, loading: true, error: false });
  const apply = (data, append) => setState((s) => ({ items: append ? [...s.items, ...(data.items || [])] : (data.items || []), cursor: data.nextCursor || null, loading: false, error: false }));
  useEffect(() => {
    let alive = true;
    getCostWalletLedger({ limit: 15 })
      .then(({ data }) => { if (alive) apply(data, false); })
      .catch(() => { if (alive) setState((s) => ({ ...s, loading: false, error: true })); });
    return () => { alive = false; };
  }, []);
  const load = async (cursor) => {
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const { data } = await getCostWalletLedger(cursor ? { cursor, limit: 15 } : { limit: 15 });
      apply(data, !!cursor);
    } catch {
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  };  return (
    <div data-testid="credit-history">
      <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">History</p>
      {state.error && <p className="text-xs text-red-600">Could not load history. <button type="button" className="underline" onClick={() => load(null)}>Retry</button></p>}
      {!state.loading && !state.error && state.items.length === 0 && <p className="text-xs text-slate-500">No top-ups or usage yet.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-white/5 text-sm">
        {state.items.map((it, i) => (
          <li key={`${it.kind}-${it.day}-${it.label}-${i}`} className="flex items-start justify-between gap-3 py-1.5">
            <span>
              <span className="font-semibold">{it.label}</span>
              <span className="ml-2 text-xs text-slate-400">{formatDayLabel(it.day)}</span>
              {it.customerNote && <span className="block text-xs text-slate-500">{it.customerNote}</span>}
            </span>
            <span className={`whitespace-nowrap font-semibold ${it.direction === 'credit' ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>{it.direction === 'credit' ? '+' : '-'}{money(it.amountMicro)}</span>
          </li>
        ))}
      </ul>
      {state.loading && <p className="text-xs text-slate-500">Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className="mt-2 text-xs font-bold underline" onClick={() => load(state.cursor)}>Show older</button>}
    </div>
  );
}
// Credits panel on the profile page: balance, free demo credit, what was used and at which rate, and history.
// Shows only what the customer pays. It renders nothing when credits are switched off or cannot be loaded.
export default function CreditsCard() {
  const [wallet, setWallet] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    getCostWallet().then((r) => { if (alive) setWallet(r.data); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (failed || !wallet || wallet.mode === 'off') return null;
  const w = wallet;
  return (
    <section className={`${cardClass} p-5 mb-6 space-y-4`} aria-label="Credits" data-testid="credits-card">
      <div>
        <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">Credits</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Your balance, your free demo credit and what you have used this month.</p>
      </div>
      <Banner wallet={w} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={subCard}>
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Balance</p>
          <p className="text-xl font-black text-slate-900 dark:text-white" data-testid="credit-balance">{money(w.balanceMicro)}</p>
          {w.owesMicro > 0 && <p className="text-[11px] text-red-600">Includes {money(w.owesMicro)} owed, taken from your next top-up.</p>}
        </div>
        <div className={subCard}>
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Free demo credit left</p>
          <p className="text-xl font-black text-slate-900 dark:text-white" data-testid="credit-demo">{money(w.demoLeftMicro)}</p>
          <p className="text-[11px] text-slate-500">of {money(w.demoCapMicro)}, {resetText(w.demoResetsOn)}</p>
        </div>
        <div className={subCard}>
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Used this month</p>
          <p className="text-xl font-black text-slate-900 dark:text-white" data-testid="credit-used">{money(w.usedThisMonthMicro)}</p>
        </div>
      </div>
      <ServicesTable services={w.services || []} />
      <History />
    </section>
  );
}
