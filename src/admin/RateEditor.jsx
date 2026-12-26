import { useState } from 'react';
import { saveRule } from './adminApi';
import { buildResetBody, buildRuleBody, PERIODS } from './ruleBody';
import RuleForm from './RuleForm';
import { btnGhost, btnPrimary, errorMessage, fieldErrors, formatRate, inputClass } from './format';
const asText = (v) => (v == null ? '' : String(v));
// One-price editor for one service. scope 'global' edits the default price, scope 'owner' sets a price for one
// customer, scope 'agency' sets what OneEmployee charges one agency (the caller passes submit, bound to that agency).
// Always applies from now; "Advanced" opens the full rule form (a later start time, percent where allowed).
// The AI calling number also has a Month / Year choice: the price is "per month" or "per year".
export default function RateEditor({ scope, ownerId, row, onClose, onSaved, submit: submitFn }) {
  const isRent = row.component === 'number_rent';
  const start = scope === 'owner' ? row.customerRate : scope === 'agency' ? row.agencyRate : row.defaultRate;
  const [value, setValue] = useState(asText(start));
  const [period, setPeriod] = useState(PERIODS.includes(row.period) ? row.period : 'month');
  const [note, setNote] = useState(scope === 'owner' ? 'Custom price for this customer' : scope === 'agency' ? 'Custom price for this agency' : 'Default price change');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [done, setDone] = useState(null);
  const unit = isRent ? `per ${period}` : (row.unit || 'per unit');
  const send = async (body) => {
    setBusy(true);
    setFormError('');
    try {
      const { data } = await (submitFn || saveRule)(body);
      setDone(data);
      if (onSaved) onSaved(data);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    const { body, errors: errs } = buildRuleBody({ scope, ownerId, component: row.component, subKey: row.subKey, mode: 'fixed', value, period, when: 'now', note });
    setErrors(errs);
    if (body) send(body);
  };
  const reset = () => {
    const { body, errors: errs } = buildResetBody({ scope: scope === 'agency' ? 'agency' : 'owner', ownerId, component: row.component, subKey: row.subKey, note: 'Reset to default price' });
    setErrors(errs);
    if (body) send(body);
  };
  if (advanced) {
    return <RuleForm scope={scope} ownerId={ownerId} row={row} onClose={onClose} onSaved={onSaved} submit={submitFn} />;
  }
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);
  if (done) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm" data-testid="rate-saved">
        <p className="font-semibold text-emerald-800">Saved. The new price applies from now (live within about 30 seconds).</p>
        <button type="button" className={`${btnGhost} mt-2`} onClick={onClose}>Done</button>
      </div>
    );
  }
  const shown = /^\d+(\.\d{1,4})?$/.test(value.trim()) ? parseFloat(value) : null;
  const who = scope === 'owner' ? 'Price for this customer' : scope === 'agency' ? 'Price for this agency' : 'Default price';
  return (
    <form onSubmit={submit} noValidate className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm space-y-2" aria-label={`Edit rate for ${row.label}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label>{who} (Rs {unit})
          <input aria-label="Rate" className={`${inputClass} block mt-1 w-36`} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />{err('value')}
        </label>
        {isRent && (
          <label>Charged per
            <select aria-label="Period" className={`${inputClass} block mt-1`} value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>{err('period')}
          </label>
        )}
        <label className="grow">Why (kept in the history)
          <input aria-label="Reason" className={`${inputClass} block mt-1 w-full`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />{err('note')}
        </label>
      </div>
      {shown != null && <p className="text-sm font-semibold" data-testid="price-preview">{formatRate(shown)} {unit}</p>}
      {errors.fixed && <span role="alert" className="block text-xs text-red-600">{errors.fixed}</span>}
      {errors.mode && <span role="alert" className="block text-xs text-red-600">{errors.mode}</span>}
      <p className="text-xs text-slate-600">Applies from now. Earlier usage keeps its old price.</p>
      {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving...' : 'Save rate'}</button>
        <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
        {((scope === 'owner' && row.source === 'custom') || (scope === 'agency' && row.source === 'agency')) && (
          <button type="button" disabled={busy} className={btnGhost} onClick={reset}>Reset to default</button>
        )}
        <button type="button" className="ml-auto text-xs font-semibold text-slate-500 underline" onClick={() => setAdvanced(true)}>Advanced</button>
      </div>
    </form>
  );
}
