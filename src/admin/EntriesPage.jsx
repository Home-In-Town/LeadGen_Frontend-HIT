import { useCallback, useEffect, useState } from 'react';
import { createEntry, listEntries, reverseEntry } from './adminApi';
import OwnerPicker from './OwnerPicker';
import { buildEntryBody } from './entryBody';
import {
  KIND_LABELS, REVENUE_KINDS, btnGhost, btnPrimary, cardClass, errorMessage, fieldErrors, formatInr, inputClass, istToday, monthOptions,
} from './format';

const COMPONENTS = ['', 'tts', 'stt', 'llm', 'telephony', 'whatsapp', 'email', 'otp', 'infra'];

const blank = () => ({ kind: 'cost', amount: '', entryDay: istToday(), owner: null, component: '', note: '', customerVisible: false, customerLabel: '' });

export default function EntriesPage() {
  const months = monthOptions();
  const [month, setMonth] = useState(months[0]);
  const [state, setState] = useState({ loading: true, entries: [], error: '' });
  const [f, setF] = useState(blank());
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reversing, setReversing] = useState(null);
  const [revNote, setRevNote] = useState('');
  const [revError, setRevError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await listEntries({ month });
      setState({ loading: false, entries: data.entries || [], error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load entries') }));
    }
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const canShow = REVENUE_KINDS.includes(f.kind);
  const set = (k) => (e) => setF((s) => {
    const next = { ...s, [k]: e.target.value };
    // A kind with no revenue effect cannot be shown to the customer; clear the flag instead of letting the server reject it.
    if (k === 'kind' && !REVENUE_KINDS.includes(e.target.value)) { next.customerVisible = false; next.customerLabel = ''; }
    return next;
  });
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const { body, errors: errs } = buildEntryBody(f);
    setErrors(errs);
    if (!body) return;
    setBusy(true);
    try {
      await createEntry(body);
      setF(blank());
      await load();
    } catch (ex) {
      setErrors(fieldErrors(ex));
      setFormError(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  const doReverse = async () => {
    setRevError('');
    if (revNote.trim().length < 3) { setRevError('Note must be 3 to 500 characters'); return; }
    try {
      await reverseEntry(reversing.id, revNote.trim());
      setReversing(null);
      setRevNote('');
      await load();
    } catch (ex) {
      setRevError(ex?.response?.status === 409 ? 'Already reversed' : errorMessage(ex));
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Manual entries</h1>
      <p className="text-sm text-slate-600">Entries are append-only. To fix a mistake, reverse the entry; a reversing row is added and nothing is deleted.</p>

      <form onSubmit={submit} className={`${cardClass} grid md:grid-cols-3 gap-3 text-sm`}>
        <label>Kind
          <select aria-label="Kind" className={`${inputClass} block mt-1 w-full`} value={f.kind} onChange={set('kind')}>
            {Object.entries(KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>Amount (INR)
          <input aria-label="Amount" inputMode="decimal" className={`${inputClass} block mt-1 w-full`} value={f.amount} onChange={set('amount')} />{err('amountInr')}
        </label>
        <label>Date (IST)
          <input aria-label="Entry date" type="date" className={`${inputClass} block mt-1 w-full`} value={f.entryDay} onChange={set('entryDay')} />{err('entryDay')}
        </label>
        <label>Component / category (optional)
          <select aria-label="Component" className={`${inputClass} block mt-1 w-full`} value={f.component} onChange={set('component')}>
            {COMPONENTS.map((c) => <option key={c} value={c}>{c || 'None'}</option>)}
          </select>
        </label>
        <div>
          <span className="block">Owner (optional)</span>
          {f.owner ? (
            <span className="inline-flex items-center gap-2 mt-1">{f.owner.name || 'Owner'} ••{f.owner.phoneLast4}
              <button type="button" className={btnGhost} onClick={() => setF((s) => ({ ...s, owner: null }))}>Remove</button></span>
          ) : <OwnerPicker onPick={(o) => setF((s) => ({ ...s, owner: o }))} label="Entry owner" />}
          {err('ownerId')}
        </div>
        <div>
          <label className="block"><input type="checkbox" aria-label="Customer visible" disabled={!canShow} checked={f.customerVisible} onChange={(e) => setF((s) => ({ ...s, customerVisible: e.target.checked }))} /> Show to customer</label>
          {f.customerVisible && (
            <label className="block mt-1">Customer label
              <input aria-label="Customer label" maxLength={80} className={`${inputClass} block mt-1 w-full`} value={f.customerLabel} onChange={set('customerLabel')} />{err('customerLabel')}
            </label>
          )}
          {!canShow && <span className="block text-xs text-slate-500">Cost-only kinds are never shown to customers.</span>}
        </div>
        <label className="md:col-span-3">Note
          <textarea aria-label="Note" rows={2} maxLength={500} className={`${inputClass} block mt-1 w-full`} value={f.note} onChange={set('note')} />{err('note')}
        </label>
        {formError && <p role="alert" className="md:col-span-3 text-red-600">{formError}</p>}
        <div className="md:col-span-3"><button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving...' : 'Add entry'}</button></div>
      </form>

      <div className={`${cardClass} overflow-x-auto`}>
        <div className="flex items-center gap-3 mb-2">
          <h2 className="font-bold text-sm">Entries</h2>
          <select aria-label="Entries month" className={inputClass} value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        {!state.loading && state.entries.length === 0 && <p className="text-sm text-slate-500">No entries this month.</p>}
        {state.entries.length > 0 && (
          <table className="w-full text-xs text-left">
            <thead><tr className="text-slate-500"><th className="py-1 pr-2">Day</th><th className="pr-2">Owner</th><th className="pr-2">Kind</th><th className="pr-2 text-right">Cost</th><th className="pr-2 text-right">Revenue</th><th className="pr-2">Visible</th><th className="pr-2">Note</th><th /></tr></thead>
            <tbody>
              {state.entries.map((en) => (
                <tr key={en.id} className="border-t border-slate-100 align-top">
                  <td className="py-1 pr-2">{en.entryDay}</td>
                  <td className="pr-2">{en.ownerLabel || 'All'}</td>
                  <td className="pr-2">{KIND_LABELS[en.kind] || en.kind}{en.component ? ` · ${en.component}` : ''}{en.isReversal ? ' (reversal)' : ''}</td>
                  <td className="pr-2 text-right">{formatInr(en.costDeltaInr)}</td>
                  <td className="pr-2 text-right">{formatInr(en.revenueDeltaInr)}</td>
                  <td className="pr-2">{en.customerVisible ? (en.customerLabel || 'yes') : 'no'}</td>
                  <td className="pr-2">{en.note}</td>
                  <td>
                    {en.reversed ? <span className="text-slate-400">Reversed</span>
                      : en.isReversal ? null
                        : <button type="button" className={btnGhost} onClick={() => { setReversing(en); setRevNote(''); setRevError(''); }}>Reverse</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {reversing && (
        <div role="dialog" aria-label="Reverse entry" className={`${cardClass} max-w-md`}>
          <p className="text-sm mb-2">Reverse the {KIND_LABELS[reversing.kind] || reversing.kind} entry of {reversing.entryDay}? A reversing row is added; the original stays.</p>
          <textarea aria-label="Reversal note" rows={2} maxLength={500} className={`${inputClass} w-full`} value={revNote} onChange={(e) => setRevNote(e.target.value)} />
          {revError && <p role="alert" className="text-sm text-red-600">{revError}</p>}
          <div className="flex gap-2 mt-2">
            <button type="button" className={btnPrimary} onClick={doReverse}>Confirm reverse</button>
            <button type="button" className={btnGhost} onClick={() => setReversing(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
