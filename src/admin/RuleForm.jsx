import { useState } from 'react';
import { saveRule } from './adminApi';
import { buildRuleBody, minLocalIst, NO_PERCENT, PERIODS } from './ruleBody';
import { btnGhost, btnPrimary, errorMessage, fieldErrors, formatDateTime, inputClass } from './format';
// Advanced edit drawer (schedule for later, note, percent where allowed) shared by the global, customer and agency screens.
// submit replaces the default global/owner save (the agency page passes one bound to its agency endpoint).
export default function RuleForm({ scope, ownerId, row, onClose, onSaved, submit: submitFn }) {
  // AI calls, auto-replies and the calling number have no provider cost to mark up: fixed price only.
  const canPercent = !NO_PERCENT.includes(row.component);
  const isRent = row.component === 'number_rent';
  const [mode, setMode] = useState('fixed');
  const [value, setValue] = useState('');
  const [period, setPeriod] = useState(PERIODS.includes(row.period) ? row.period : 'month');
  const [when, setWhen] = useState('now');
  const [local, setLocal] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const { body, errors: errs } = buildRuleBody({ scope, ownerId, component: row.component, subKey: row.subKey, mode, value, period, when, local, note });
    setErrors(errs);
    if (!body) return;
    setBusy(true);
    try {
      const { data } = await (submitFn || saveRule)(body);
      setResult(data);
      onSaved && onSaved(data);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);
  return (
    <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 mt-3" role="dialog" aria-label={`Edit rule for ${row.label}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold text-sm">Set price: {row.label}{scope === 'owner' ? ' (this customer only)' : scope === 'agency' ? ' (this agency only)' : ''}</h3>
        <button type="button" onClick={onClose} className="text-xs font-bold text-slate-500">Close</button>
      </div>
      {scope === 'owner' && <p className="text-xs text-slate-500 mb-2">Overrides the default price for this customer only.</p>}
      {scope === 'agency' && <p className="text-xs text-slate-500 mb-2">Sets what OneEmployee charges this agency.</p>}
      {result ? (
        <div className="text-sm space-y-1" data-testid="rule-saved">
          <p className="font-semibold text-emerald-700">Price saved.</p>
          <p>Effective from {formatDateTime(result.effectiveFrom)}</p>
          {result.adjusted && <p className="text-amber-700">Moved to {formatDateTime(result.effectiveFrom)} so every server sees it.</p>}
          <button type="button" onClick={onClose} className={btnGhost}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-3 text-sm">
          {canPercent ? (
            <div className="flex gap-4">
              <label><input type="radio" name="mode" checked={mode === 'fixed'} onChange={() => setMode('fixed')} /> Fixed price (INR {row.unit})</label>
              <label><input type="radio" name="mode" checked={mode === 'percent'} onChange={() => setMode('percent')} /> % over our cost</label>
            </div>
          ) : (
            <p className="text-xs text-slate-500">This service has a fixed price only (no percent over cost).</p>
          )}
          <label className="block">{mode === 'percent' ? 'Percent over our cost (can be negative)' : `Price (INR${isRent ? ` per ${period}` : ''})`}
            <input aria-label="Value" className={`${inputClass} block mt-1`} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />{err('value')}
          </label>
          {isRent && mode === 'fixed' && (
            <label className="block">Charged per
              <select aria-label="Period" className={`${inputClass} block mt-1`} value={period} onChange={(e) => setPeriod(e.target.value)}>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>{err('period')}
            </label>
          )}
          {errors.fixed && <span role="alert" className="block text-xs text-red-600">{errors.fixed}</span>}
          {errors.percentBp && <span role="alert" className="block text-xs text-red-600">{errors.percentBp}</span>}
          {errors.mode && <span role="alert" className="block text-xs text-red-600">{errors.mode}</span>}
          <div>
            <label className="block"><input type="radio" name="when" checked={when === 'now'} onChange={() => setWhen('now')} /> Now (takes effect in about 30 seconds)</label>
            <label className="block"><input type="radio" name="when" checked={when === 'later'} onChange={() => setWhen('later')} /> Later (IST)</label>
            {when === 'later' && (
              <input aria-label="Effective time" type="datetime-local" min={minLocalIst()} value={local} onChange={(e) => setLocal(e.target.value)} className={`${inputClass} mt-1`} />
            )}
            {err('effectiveFrom')}
          </div>
          <label className="block">Note (why)
            <textarea aria-label="Note" className={`${inputClass} block mt-1 w-full`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />{err('note')}
          </label>
          {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving...' : 'Save rule'}</button>
        </form>
      )}
    </div>
  );
}
