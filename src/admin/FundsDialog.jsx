import { useRef, useState } from 'react';
import { postFunds } from './adminApi';
import { afterBalance, btnGhost, btnPrimary, errorMessage, fieldErrors, formatMicro, inputClass, newRequestId, rupeesToMicro } from './format';
// Add or reduce funds for one customer. Steps: form -> confirm (balance now / after) -> for a reduce that
// would leave the balance below zero, a second explicit confirmation -> done (server's before/after).
// Also used for the agency wallet: pass submit (body -> axios promise) and elowZeroText to override the customer defaults.
export default function FundsDialog({ ownerId, customerName, balanceMicro, direction, onClose, onDone, submit, belowZeroText }) {
  const add = direction === 'add';
  const [requestId] = useState(newRequestId);
  const sending = useRef(false);
  const [step, setStep] = useState('form');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const amountMicro = rupeesToMicro(amount);
  const afterMicro = amountMicro == null ? null : afterBalance(balanceMicro, direction, amountMicro);
  const belowZero = !add && afterMicro != null && afterMicro < 0;
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);
  const toConfirm = (e) => {
    e.preventDefault();
    const errs = {};
    if (amountMicro == null) errs.amount = 'Enter an amount in rupees, up to 2 decimals';
    else if (amountMicro <= 0) errs.amount = 'Amount must be more than 0';
    const n = note.trim();
    if (n.length < 3 || n.length > 200) errs.note = 'Note must be 3 to 200 characters';
    if (customerNote.trim().length > 200) errs.customerNote = 'Message must be at most 200 characters';
    setErrors(errs);
    if (Object.keys(errs).length === 0) setStep('confirm');
  };
  const send = async (force) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFormError('');
    try {
      const body = {
        direction, amount: String(amount).trim(), note: note.trim(), requestId,
        ...(customerNote.trim() ? { customerNote: customerNote.trim() } : {}),
        ...(force ? { force: true } : {}),
      };
      const { data } = await (submit ? submit(body) : postFunds(ownerId, body));
      setResult(data);
      setStep('done');
      if (onDone) onDone(data);
    } catch (e) {
      if (e?.response?.status === 409 && e.response.data?.code === 'WOULD_GO_BELOW_ZERO') {
        // Someone else changed the balance since this page loaded. Ask again with the up-to-date reason.
        setStep('below');
      } else {
        setErrors(fieldErrors(e));
        setFormError(errorMessage(e));
        setStep('form');
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const afterConfirm = () => (belowZero ? setStep('below') : send(false));
  const title = add ? 'Add funds' : 'Reduce funds';
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black">{title}</h2>
          <button type="button" onClick={onClose} className="text-xs font-bold text-slate-500">Close</button>
        </div>
        <p className="text-slate-600">{customerName}. Balance now <b>{formatMicro(balanceMicro)}</b></p>
        {step === 'form' && (
          <form onSubmit={toConfirm} noValidate className="space-y-3">
            <label className="block">Amount (Rs)
              <input aria-label="Amount" className={`${inputClass} block mt-1 w-full text-lg`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus />{err('amount')}
            </label>
            <label className="block">Note (for our records, the customer does not see it)
              <input aria-label="Note" className={`${inputClass} block mt-1 w-full`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />{err('note')}
            </label>
            <label className="block">Message to the customer (optional)
              <input aria-label="Message to customer" className={`${inputClass} block mt-1 w-full`} value={customerNote} onChange={(e) => setCustomerNote(e.target.value)} maxLength={200} />{err('customerNote')}
            </label>
            {formError && <p role="alert" className="text-red-600">{formError}</p>}
            <button type="submit" className={`${btnPrimary} w-full py-2`}>Continue</button>
          </form>
        )}
        {step === 'confirm' && (
          <div className="space-y-3" data-testid="funds-confirm">
            <p className="rounded-lg bg-slate-50 p-3">
              {add ? 'Add' : 'Reduce'} <b>{formMoney(amountMicro)}</b><br />
              Balance now <b>{formatMicro(balanceMicro)}</b>, after <b>{formatMicro(afterMicro)}</b>
            </p>
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={() => setStep('form')} disabled={busy}>Back</button>
              <button type="button" className={`${btnPrimary} grow`} onClick={afterConfirm} disabled={busy}>{busy ? 'Saving...' : `Confirm ${add ? 'add' : 'reduce'}`}</button>
            </div>
          </div>
        )}
        {step === 'below' && (
          <div className="space-y-3" data-testid="funds-below-zero">
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">
              {belowZeroText ? belowZeroText(Math.abs(afterMicro ?? 0)) : <>This takes the balance below zero. The customer will owe <b>{formatMicro(Math.abs(afterMicro ?? 0))}</b>, repaid from their next top-up, and cannot use paid services until then.</>}
            </p>
            {formError && <p role="alert" className="text-red-600">{formError}</p>}
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={() => setStep('form')} disabled={busy}>Back</button>
              <button type="button" className="grow rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50" onClick={() => send(true)} disabled={busy}>{busy ? 'Saving...' : 'Yes, take it below zero'}</button>
            </div>
          </div>
        )}
        {step === 'done' && result && (
          <div className="space-y-3" data-testid="funds-done">
            <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              {result.duplicate ? 'This was already saved. ' : 'Saved. '}
              Balance was <b>{formatMicro(result.balanceBeforeInr * 1e6)}</b>, now <b>{formatMicro(result.balanceAfterInr * 1e6)}</b>.
            </p>
            <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>Done</button>
          </div>
        )}
      </div>
    </div>
  );
}
const formMoney = (micro) => formatMicro(micro == null ? 0 : micro);
