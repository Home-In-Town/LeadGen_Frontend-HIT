import { useState } from 'react';
import { adminChangePin } from './adminApi';
import { useAdminAuth } from './adminAuthCore';
import { validateNewPin } from './pinRules';
import { btnPrimary, cardClass, errorMessage, fieldErrors, inputClass } from './format';

export default function ChangePinPage() {
  const { refresh } = useAdminAuth();
  const [f, setF] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value.replace(/\D/g, '').slice(0, 6) }));
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const errs = validateNewPin(f);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await adminChangePin(f.currentPin, f.newPin);
      setDone(true);
      setF({ currentPin: '', newPin: '', confirmPin: '' });
      await refresh(); // clears the "change your PIN" banner
    } catch (ex) {
      setErrors(fieldErrors(ex));
      setFormError(ex?.response?.status === 401 ? 'Current PIN is incorrect' : errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">Change PIN</h1>
      <form onSubmit={submit} className={`${cardClass} max-w-sm space-y-3 text-sm`}>
        <label className="block">Current PIN
          <input aria-label="Current PIN" type="password" inputMode="numeric" autoComplete="current-password" value={f.currentPin} onChange={set('currentPin')} className={`${inputClass} block mt-1 w-full`} />{err('currentPin')}
        </label>
        <label className="block">New PIN (6 digits)
          <input aria-label="New PIN" type="password" inputMode="numeric" autoComplete="new-password" value={f.newPin} onChange={set('newPin')} className={`${inputClass} block mt-1 w-full`} />{err('newPin')}
        </label>
        <label className="block">Confirm new PIN
          <input aria-label="Confirm new PIN" type="password" inputMode="numeric" autoComplete="new-password" value={f.confirmPin} onChange={set('confirmPin')} className={`${inputClass} block mt-1 w-full`} />{err('confirmPin')}
        </label>
        {formError && <p role="alert" className="text-red-600">{formError}</p>}
        {done && <p className="text-emerald-700 font-semibold">PIN changed.</p>}
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving...' : 'Change PIN'}</button>
      </form>
    </div>
  );
}
