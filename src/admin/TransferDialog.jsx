import { useRef, useState } from 'react';
import { transferAgencyFunds } from './adminApi';
import { btnGhost, btnPrimary, errorMessage, fieldErrors, formatRupees, inputClass, newRequestId, rupeesToMicro } from './format';

// Move money between the agency wallet and one client's wallet. One requestId per open; it is replaced only
// when the user changes what is being sent, so a double click or a retry after a network error cannot move the money twice.
function transferErrorText(e) {
  const d = e?.response?.data || {};
  if (e?.response?.status === 409) {
    if (d.code === 'INSUFFICIENT_FUNDS') return `Not enough funds. Available ${formatRupees(d.availableInr)}, requested ${formatRupees(d.requestedInr)}.`;
    if (d.code === 'REQUEST_ID_REUSED') return 'This request id was already used for a different transfer. Close this window and start again.';
    if (d.code === 'AGENCY_SUSPENDED') return 'This agency is suspended. Activate it before moving funds.';
  }
  return errorMessage(e);
}

export default function TransferDialog({ agencyId, agencyName, client, onClose, onDone }) {
  const [direction, setDirection] = useState('to_client');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const sending = useRef(false);
  const idRef = useRef({ id: newRequestId(), sig: null });
  const toClient = direction === 'to_client';
  const clientName = client.name || 'this client';

  const submit = async (e) => {
    e.preventDefault();
    if (sending.current) return;
    const errs = {};
    const micro = rupeesToMicro(amount);
    if (micro == null) errs.amount = 'Enter an amount in rupees, up to 2 decimals';
    else if (micro <= 0) errs.amount = 'Amount must be more than 0';
    const n = note.trim();
    if (n.length < 3 || n.length > 200) errs.note = 'Note must be 3 to 200 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const sig = `${direction}|${String(amount).trim()}|${n}`;
    if (idRef.current.sig && idRef.current.sig !== sig) idRef.current = { id: newRequestId(), sig };
    else idRef.current.sig = sig;
    sending.current = true;
    setBusy(true);
    setFormError('');
    try {
      const res = await transferAgencyFunds(agencyId, client.ownerId, { direction, amount: String(amount).trim(), note: n, requestId: idRef.current.id });
      setResult({ ...res.data, pending: res.status === 202 || res.data?.pending === true });
      if (onDone) onDone(res.data);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(transferErrorText(err));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);
  const tab = (value, label) => (
    <button type="button" aria-pressed={direction === value} className={`${btnGhost} ${direction === value ? '!bg-slate-900 !text-white' : ''}`} onClick={() => setDirection(value)} disabled={busy}>{label}</button>
  );
  return (
    <div role="dialog" aria-modal="true" aria-label="Transfer funds" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black">Transfer funds</h2>
          <button type="button" onClick={onClose} className="text-xs font-bold text-slate-500">Close</button>
        </div>
        <p className="text-slate-600">{agencyName} and {clientName}</p>
        {!result && (
          <form onSubmit={submit} noValidate className="space-y-3">
            <div className="flex gap-2">{tab('to_client', 'Send to client')}{tab('to_agency', 'Return to agency')}</div>
            <p className="text-xs text-slate-500">{toClient ? `Moves money from the agency wallet to ${clientName}.` : `Moves money from ${clientName} back to the agency wallet.`}</p>
            <label className="block">Amount (Rs)
              <input aria-label="Amount" className={`${inputClass} block mt-1 w-full text-lg`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus />{err('amount')}
            </label>
            <label className="block">Note
              <input aria-label="Note" className={`${inputClass} block mt-1 w-full`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />{err('note')}
            </label>
            {formError && <p role="alert" className="text-red-600">{formError}</p>}
            <button type="submit" className={`${btnPrimary} w-full py-2`} disabled={busy}>{busy ? 'Saving...' : toClient ? 'Send to client' : 'Return to agency'}</button>
          </form>
        )}
        {result && result.pending && (
          <div className="space-y-3" data-testid="transfer-pending">
            <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Processing. The money has left the source wallet and will arrive shortly. Check the Transfers table for the final state.</p>
            <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>Done</button>
          </div>
        )}
        {result && !result.pending && (
          <div className="space-y-3" data-testid="transfer-done">
            <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              {result.duplicate ? 'This was already done. ' : 'Done. '}
              Agency wallet now <b>{formatRupees(result.agencyBalanceAfterInr)}</b>, {clientName} now <b>{formatRupees(result.clientBalanceAfterInr)}</b>.
            </p>
            <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>Done</button>
          </div>
        )}
      </div>
    </div>
  );
}
