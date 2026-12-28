import { useCallback, useEffect, useState } from 'react';
import { getCostWallet, getCostWalletLedger, getPaymentConfig } from '../../api';
import { resetCreditGate } from '../../hooks/useCreditGate';
import AddMoneyCard from './AddMoneyCard';
import PaymentsList from './PaymentsList';
import { formatDayLabel, formatInr, microToInr } from './costFormat';
import { describeLedgerItem, walletStatus } from './walletStatus';
import SupportLine from './SupportLine';
import PricesCard from './PricesCard';

const cardClass = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm';
const subCard = 'rounded-xl border border-slate-200 dark:border-white/10 p-4';
const label = 'text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300';
const big = 'text-2xl font-black text-slate-900 dark:text-white';
const note = 'text-xs text-slate-700 dark:text-slate-300';

const money = (micro) => formatInr(microToInr(micro));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const resetText = (iso) => {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `resets ${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : '';
};

const STATUS_VIEW = {
  ok: { text: 'OK', cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200' },
  low: { text: 'Low', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200' },
  empty: { text: 'Empty', cls: 'bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200' },
};

// Available (paid) balance, free demo credit that resets monthly, and the status from the backend's own signal.
export function BalanceCard({ wallet }) {
  const status = walletStatus(wallet);
  const view = STATUS_VIEW[status];
  return (
    <div className="space-y-3" data-testid="balance-card">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={subCard}>
          <p className={label}>Available balance</p>
          <p className={big} data-testid="wallet-balance">{money(wallet.balanceMicro)}</p>
          {wallet.owesMicro > 0 && <p className="text-xs font-semibold text-red-700 dark:text-red-300">Includes {money(wallet.owesMicro)} owed, taken from your next top-up.</p>}
        </div>
        <div className={subCard}>
          <p className={label}>Free demo credit left</p>
          <p className={big} data-testid="wallet-demo">{money(wallet.demoLeftMicro)}</p>
          <p className={note}>of {money(wallet.demoCapMicro)} each month, {resetText(wallet.demoResetsOn)}</p>
        </div>
        <div className={subCard}>
          <p className={label}>Status</p>
          <p className="mt-1"><span data-testid="wallet-status" className={`inline-block rounded-full px-3 py-1 text-sm font-black ${view.cls}`}>{view.text}</span></p>
          {wallet.mode === 'off' && <p className={`${note} mt-1`}>Billing is not switched on for your account. Nothing is being charged.</p>}
        </div>
      </div>
    </div>
  );
}

export function HowToAdd() {
  return (
    <div className={subCard} data-testid="how-to-add">
      <h3 className="text-sm font-black text-slate-900 dark:text-white">How to add money</h3>
      <p className={`${note} mt-1`}>Online payment is not available yet. <SupportLine /> and ask for funds to be added to your wallet. They show up here as "Funds added".</p>
    </div>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// This month's charges by service. The backend sends five services: calls (minutes), whatsapp (templates[]), ai (count),
// number (rent) and other.
export function UsageSection({ wallet }) {
  const services = wallet.services || [];
  const by = (k) => services.find((s) => s.key === k);
  const calls = by('calls'), wa = by('whatsapp'), ai = by('ai'), number = by('number'), other = by('other');
  const waCount = wa ? (wa.templates || []).filter((t) => t.category !== 'service').reduce((n, t) => n + (t.count || 0), 0) : 0;
  const rows = [
    calls && { key: 'calls', name: 'AI calls', used: `${calls.minutes || 0} min`, micro: calls.chargedMicro },
    wa && { key: 'whatsapp', name: 'WhatsApp templates', used: plural(waCount, 'message', 'messages'), micro: wa.chargedMicro },
    ai && { key: 'ai', name: 'WhatsApp AI auto-replies', used: plural(ai.count || 0, 'reply', 'replies'), micro: ai.chargedMicro },
    number && { key: 'number', name: 'AI calling number', used: number.period ? `per ${number.period}` : '', micro: number.chargedMicro },
    other && (other.chargedMicro || 0) !== 0 && { key: 'other', name: 'Other', used: '', micro: other.chargedMicro },
  ].filter(Boolean);
  return (
    <div data-testid="usage-section">
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <h3 className="text-sm font-black text-slate-900 dark:text-white">This month's usage</h3>
        <p className="text-sm text-slate-800 dark:text-slate-200">Total charged <span className="font-black" data-testid="usage-total">{money(wallet.usedThisMonthMicro)}</span></p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-slate-800 dark:text-slate-200">
          <thead><tr className={label}><th className="py-1 pr-3">Service</th><th className="pr-3">Used</th><th className="text-right">Charged</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-slate-100 dark:border-white/10" data-testid={`usage-${r.key}`}>
                <td className="py-1.5 pr-3 font-semibold">{r.name}</td><td className="pr-3">{r.used}</td><td className="text-right font-semibold">{money(r.micro)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`${note} mt-2`}>Email, OTP and normal WhatsApp replies are free.</p>
    </div>
  );
}

const PAGE = 15;

// Transaction history, newest first, loaded one page at a time.
export function History({ refreshKey }) {
  const [state, setState] = useState({ items: [], cursor: null, loading: true, error: false });
  const load = useCallback(async (cursor) => {
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const { data } = await getCostWalletLedger(cursor ? { cursor, limit: PAGE } : { limit: PAGE });
      setState((s) => ({ items: cursor ? [...s.items, ...(data.items || [])] : (data.items || []), cursor: data.nextCursor || null, loading: false, error: false }));
    } catch {
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, []);
  useEffect(() => { load(null); }, [load, refreshKey]);
  return (
    <div data-testid="wallet-history">
      <h3 className="text-sm font-black text-slate-900 dark:text-white mb-1">Transaction history</h3>
      {state.error && <p className="text-sm text-red-700 dark:text-red-300">Could not load history. <button type="button" className="font-bold underline" onClick={() => load(null)}>Retry</button></p>}
      {!state.loading && !state.error && state.items.length === 0 && <p className={note}>No top-ups or usage yet.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-white/10 text-sm text-slate-800 dark:text-slate-200">
        {state.items.map((it, i) => {
          const d = describeLedgerItem(it);
          return (
            <li key={`${it.kind}-${it.day}-${it.label}-${i}`} className="flex items-start justify-between gap-3 py-2" data-testid="ledger-row">
              <span>
                <span className="font-semibold">{d.label}</span>
                <span className="ml-2 text-xs text-slate-700 dark:text-slate-300">{formatDayLabel(it.day)}</span>
                {it.customerNote && <span className="block text-xs text-slate-700 dark:text-slate-300">{it.customerNote}</span>}
              </span>
              <span className={`whitespace-nowrap font-bold ${d.sign === '+' ? 'text-emerald-800 dark:text-emerald-300' : ''}`}>{d.sign}{money(d.micro)}</span>
            </li>
          );
        })}
      </ul>
      {state.loading && <p className={note}>Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className="mt-2 text-sm font-bold underline text-slate-900 dark:text-white" onClick={() => load(state.cursor)}>Load more</button>}
    </div>
  );
}

// The wallet body for the Wallet page: balance and status, adding money, this month's usage, payments, history.
export default function CreditsCard() {
  const [wallet, setWallet] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    getCostWallet().then((r) => setWallet(r.data)).catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  // undefined while loading; null when it cannot be read, which shows the "contact support" text.
  const [payConfig, setPayConfig] = useState(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => getPaymentConfig())()
      .then((r) => { if (alive) setPayConfig(r.data); })
      .catch(() => { if (alive) setPayConfig(null); });
    return () => { alive = false; };
  }, []);
  // Refresh in place: a failed re-read keeps the old figures and the payment message on screen.
  const onPaid = useCallback(() => {
    resetCreditGate();
    setRefreshKey((k) => k + 1);
    getCostWallet().then((r) => setWallet(r.data)).catch(() => {});
  }, []);
  if (failed) {
    return <p role="alert" className={`${cardClass} p-5 text-sm text-red-700 dark:text-red-300`}>Could not load your wallet. <button type="button" className="font-bold underline" onClick={load}>Retry</button></p>;
  }
  if (!wallet) return <p className={`${cardClass} p-5 ${note}`}>Loading your wallet...</p>;
  return (
    <section className={`${cardClass} p-5 space-y-5`} aria-label="Wallet" data-testid="credits-card">
      <BalanceCard wallet={wallet} />
      {payConfig !== undefined && (payConfig?.allowed ? <AddMoneyCard config={payConfig} onPaid={onPaid} /> : <HowToAdd />)}
      <PricesCard />
      <UsageSection wallet={wallet} />
      <PaymentsList allowed={!!payConfig?.allowed} refreshKey={refreshKey} />
      <History refreshKey={refreshKey} />
    </section>
  );
}
