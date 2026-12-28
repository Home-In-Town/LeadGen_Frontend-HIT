import { useRef, useState } from 'react';
import { createPaymentOrder, verifyPayment } from '../../api';
import { APP_NAME } from '../../config/phase';
import { loadRazorpay } from '../../utils/razorpayLoader';
import { formatInr } from './costFormat';
import { gstBreakdown, toPaise } from './gst';
import SupportLine from './SupportLine';

const rupees = (paise) => formatInr(paise / 100);
const chip = 'rounded-lg border px-3 py-1.5 text-sm font-bold disabled:opacity-50';
const TONES = {
  success: 'text-emerald-800 dark:text-emerald-300',
  pending: 'text-amber-800 dark:text-amber-300',
  error: 'text-red-700 dark:text-red-300',
};

// Online top-up through Razorpay Checkout. `onPaid` is called whenever money may have moved, so the page can refresh.
export default function AddMoneyCard({ config, onPaid }) {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const lock = useRef(false); // set synchronously, so a double click cannot create two orders

  const { minInr, maxInr, gstPercent, quickAmountsInr = [] } = config;
  const paise = toPaise(amount);
  let problem = '';
  if (amount.trim() !== '') {
    if (paise === null) problem = 'Enter an amount in rupees with at most 2 decimals.';
    else if (paise < minInr * 100) problem = `The minimum is ${formatInr(minInr)}.`;
    else if (paise > maxInr * 100) problem = `The maximum is ${formatInr(maxInr)}.`;
  }
  const valid = paise !== null && !problem;
  const split = valid ? gstBreakdown(paise, gstPercent) : null;

  const release = () => { lock.current = false; setBusy(false); };

  const confirm = async (response) => {
    setMessage({ tone: 'pending', text: 'Confirming your payment. Please do not pay again.' });
    try {
      const res = await verifyPayment({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      });
      if (res.status === 200 && res.data?.status === 'credited') {
        setAmount('');
        setMessage({ tone: 'success', text: `Payment successful. ${formatInr(res.data.creditInr)} added to your wallet. New balance: ${formatInr(res.data.balanceInr)}.` });
      } else {
        setMessage({ tone: 'pending', text: 'Payment received, wallet will update shortly. Please do not pay again.' });
      }
    } catch (e) {
      setMessage({
        tone: 'error',
        support: true,
        text: `${e?.response?.data?.error || 'We could not confirm your payment.'} If money was deducted, do not pay again. Payment id: ${response.razorpay_payment_id}.`,
      });
    } finally {
      release();
      onPaid?.();
    }
  };

  const pay = async () => {
    if (lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const Razorpay = await loadRazorpay(); // before the order, so a blocked script leaves no unpaid order behind
      const { data: order } = await createPaymentOrder(paise / 100);
      let paid = false;
      const checkout = new Razorpay({
        key: order.keyId || config.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: APP_NAME,
        description: 'Wallet top-up',
        handler: (response) => { paid = true; return confirm(response); },
        modal: { ondismiss: () => { if (!paid) release(); } },
      });
      // Checkout stays open after a failed attempt, so the button stays locked until it is closed.
      checkout.on('payment.failed', (res) => {
        setMessage({ tone: 'error', text: `Payment failed. ${res?.error?.description || ''} If money was deducted, do not pay again until you have checked with support.`, support: true });
      });
      checkout.open();
    } catch (e) {
      setMessage({ tone: 'error', text: e?.response?.data?.error || e?.message || 'Could not start the payment. Please try again.' });
      release();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3" data-testid="add-money">
      <h3 className="text-sm font-black text-slate-900 dark:text-white">Add money</h3>
      <div className="flex flex-wrap gap-2">
        {quickAmountsInr.map((q) => (
          <button
            key={q} type="button" disabled={busy} aria-pressed={paise === q * 100}
            className={`${chip} ${paise === q * 100 ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' : 'border-slate-300 dark:border-white/20 text-slate-800 dark:text-slate-200'}`}
            onClick={() => { setAmount(String(q)); setMessage(null); }}
          >
            {formatInr(q).replace(/\.00$/, '')}
          </button>
        ))}
      </div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
        Amount (INR)
        <input
          aria-label="Top-up amount" inputMode="decimal" value={amount} disabled={busy}
          placeholder={`${minInr} to ${maxInr}`}
          onChange={(e) => { setAmount(e.target.value); setMessage(null); }}
          className="mt-1 block w-full max-w-xs rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
        />
      </label>
      {problem && <p role="alert" className={`text-xs font-semibold ${TONES.error}`}>{problem}</p>}
      {split && (
        <p className="text-sm text-slate-800 dark:text-slate-200" data-testid="gst-breakdown">
          Wallet credit {rupees(split.creditPaise)} + GST {gstPercent}% {rupees(split.gstPaise)} = You pay <span className="font-black">{rupees(split.payPaise)}</span>
        </p>
      )}
      <button type="button" onClick={pay} disabled={busy || !valid} className="rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-sm font-black text-white dark:text-slate-900 disabled:opacity-50">
        {busy ? 'Please wait...' : 'Pay with Razorpay'}
      </button>
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} data-testid="payment-message" className={`text-sm font-semibold ${TONES[message.tone]}`}>
          {message.text}{message.support && <> <SupportLine />.</>}
        </p>
      )}
    </div>
  );
}
