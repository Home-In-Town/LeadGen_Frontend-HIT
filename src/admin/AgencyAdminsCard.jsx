import { useCallback, useEffect, useState } from 'react';
import { createAgencyAdmin, listAgencyAdmins, resetAgencyAdminPin, setAgencyAdminActive } from './adminApi';
import { btnPrimary, cardClass, errorMessage, fieldErrors, formatDateTime, inputClass } from './format';
import { validateTempPin } from './pinRules';

export default function AgencyAdminsCard({ agency }) {
  const [state, setState] = useState({ loading: true, admins: [], error: '' });
  const [form, setForm] = useState({ name: '', phone: '', pin: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({ text: '', error: false });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await listAgencyAdmins(agency.id);
      setState({ loading: false, admins: data.admins || [], error: '' });
    } catch (e) {
      setState({ loading: false, admins: [], error: errorMessage(e, 'Could not load agency admins') });
    }
  }, [agency.id]);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const err = (k) => (errors[k] ? <span role="alert" className="block text-xs text-red-600">{errors[k]}</span> : null);

  async function add(e) {
    e.preventDefault();
    const errs = {};
    if (!/^\d{10}$/.test(form.phone.trim())) errs.phone = 'Phone must be 10 digits';
    const pinErr = validateTempPin(form.pin);
    if (pinErr) errs.pin = pinErr;
    setErrors(errs);
    setMsg({ text: '', error: false });
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await createAgencyAdmin(agency.id, { ...(form.name.trim() ? { name: form.name.trim() } : {}), phone: form.phone.trim(), pin: form.pin });
      setForm({ name: '', phone: '', pin: '' });
      setMsg({ text: 'Admin added. They must change the temporary PIN at first login.', error: false });
      await load();
    } catch (e2) {
      setErrors(fieldErrors(e2));
      setMsg({ text: e2?.response?.status === 409 ? (errorMessage(e2, 'This phone number is already used')) : errorMessage(e2, 'Could not add the admin'), error: true });
    } finally { setBusy(false); }
  }

  async function reset(a) {
    const pin = window.prompt(`New temporary PIN for ${a.name || a.phone} (6 digits). They must change it at next login.`);
    if (pin == null) return;
    const bad = validateTempPin(pin.trim());
    if (bad) { setMsg({ text: bad, error: true }); return; }
    setMsg({ text: '', error: false });
    try {
      await resetAgencyAdminPin(agency.id, a.id, pin.trim());
      setMsg({ text: `PIN reset for ${a.name || a.phone}. They must change it at next login.`, error: false });
      await load();
    } catch (e) { setMsg({ text: errorMessage(e, 'Could not reset the PIN'), error: true }); }
  }

  async function toggle(a) {
    setMsg({ text: '', error: false });
    try { await setAgencyAdminActive(agency.id, a.id, !a.isActive); await load(); }
    catch (e) { setMsg({ text: errorMessage(e, 'Could not change the status'), error: true }); }
  }

  return (
    <section className={`${cardClass} space-y-3`}>
      <h2 className="font-black">Agency admins</h2>
      <p className="text-xs text-slate-500">
        Agency admins log in with phone and PIN at {agency.appUrl ? <code className="font-mono">{`${agency.appUrl.replace(/\/+$/, '')}/admin`}</code> : 'the agency app URL followed by /admin (set the App URL first)'}.
      </p>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {msg.text && <p role={msg.error ? 'alert' : 'status'} className={`text-sm ${msg.error ? 'text-red-600' : 'text-emerald-700'}`}>{msg.text}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Name</th><th className="pr-3">Phone</th><th className="pr-3">Status</th><th className="pr-3">Last login</th><th /></tr></thead>
          <tbody>
            {state.admins.map((a) => (
              <tr key={a.id} className="border-t border-slate-100" data-testid={`admin-${a.id}`}>
                <td className="py-1.5 pr-3">{a.name || '(no name)'}</td>
                <td className="pr-3">{a.phone}</td>
                <td className="pr-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{a.isActive ? 'Active' : 'Disabled'}</span>
                  {a.mustChangePin && <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Must change PIN</span>}
                </td>
                <td className="pr-3">{a.lastLoginAt ? formatDateTime(a.lastLoginAt) : 'Never'}</td>
                <td className="whitespace-nowrap">
                  <button type="button" className="mr-3 text-xs font-semibold underline" onClick={() => reset(a)}>Reset PIN</button>
                  <button type="button" className="text-xs font-semibold underline" onClick={() => toggle(a)}>{a.isActive ? 'Disable' : 'Enable'}</button>
                </td>
              </tr>
            ))}
            {!state.loading && !state.admins.length && !state.error && <tr><td colSpan={5} className="py-3 text-center text-slate-500">No agency admins yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <form onSubmit={add} noValidate className="flex flex-wrap items-start gap-2">
        <label className="text-sm">Name (optional)
          <input aria-label="Admin name" className={`${inputClass} block mt-1`} value={form.name} onChange={set('name')} maxLength={80} />{err('name')}
        </label>
        <label className="text-sm">Phone
          <input aria-label="Admin phone" className={`${inputClass} block mt-1`} value={form.phone} onChange={set('phone')} inputMode="numeric" maxLength={10} />{err('phone')}
        </label>
        <label className="text-sm">Temporary PIN
          <input aria-label="Temporary PIN" className={`${inputClass} block mt-1`} value={form.pin} onChange={set('pin')} inputMode="numeric" maxLength={6} autoComplete="off" />{err('pin')}
        </label>
        <button type="submit" className={`${btnPrimary} self-end`} disabled={busy}>Add admin</button>
      </form>
      <p className="text-xs text-slate-500">The admin must change this temporary PIN the first time they log in. Use 6 digits, not all the same and not a sequence.</p>
    </section>
  );
}
