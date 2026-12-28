import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPaymentConfig } from '../../api';
import useCreditGate from '../../hooks/useCreditGate';
import { formatInr, microToInr } from './costFormat';
import { walletStatus } from './walletStatus';
import SupportLine from './SupportLine';

// Dashboard warning when the wallet is Low (amber) or Empty (red). Hidden when OK, while loading, and when the wallet
// cannot be read (useCreditGate gives null on any error), so a failing API never shows a false alarm.
export default function LowBalanceBanner() {
  const { wallet } = useCreditGate();
  const status = walletStatus(wallet);
  const show = !!wallet && status !== 'ok';
  const [canPay, setCanPay] = useState(false);
  useEffect(() => {
    if (!show) return undefined;
    let alive = true;
    (async () => getPaymentConfig())().then((r) => { if (alive) setCanPay(!!r.data?.allowed); }).catch(() => {});
    return () => { alive = false; };
  }, [show]);
  if (!show) return null;
  const empty = status === 'empty';
  const left = formatInr(microToInr(wallet.spendableMicro));
  const tone = empty
    ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
    : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200';
  return (
    <div role={empty ? 'alert' : 'status'} data-testid={empty ? 'low-balance-empty' : 'low-balance-low'} className={`mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border p-4 text-sm ${tone}`}>
      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{empty ? 'error' : 'warning'}</span>
      <p className="flex-1 min-w-[220px] font-semibold">
        {empty ? `Your balance is empty: ${left} left.` : `Your balance is low: ${left} left.`} Calls and WhatsApp messages may stop when it runs out.{!canPay && <> <SupportLine />.</>}
      </p>
      <Link to="/wallet" className="font-black underline whitespace-nowrap">{canPay ? 'Add money' : 'View wallet'}</Link>
    </div>
  );
}
