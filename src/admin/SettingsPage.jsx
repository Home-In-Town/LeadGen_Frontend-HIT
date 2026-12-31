import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBillingConfig, getBillingPreflight, patchBillingConfig, resumeBilling } from './adminApi';
import { btnGhost, btnPrimary, cardClass, errorMessage } from './format';
const MODES = [
  { id: 'off', title: 'Off', text: 'Nobody is limited and customers see nothing about credits.' },
  { id: 'warn', title: 'Warn only', text: 'Customers see low-balance warnings. Nothing is blocked. We record who would have been blocked.' },
  { id: 'on', title: 'On', text: 'Customers with no funds and no signup credit left cannot start paid actions (calls, templates, campaigns).' },
];
const modeTitle = (id) => MODES.find((m) => m.id === id)?.title || id;
function Checks({ checks }) {
  return (
    <ul className="space-y-1 text-sm" data-testid="preflight-checks">
      {(checks || []).map((c) => (
        <li key={c.name} className={c.ok ? 'text-slate-700' : 'text-red-700 font-semibold'}>
          <span aria-hidden="true">{c.ok ? 'OK' : 'Not ready'}</span>{' '}{c.detail}
        </li>
      ))}
    </ul>
  );
}
// Enforcement switch. Changing the mode always asks first; "On" lists the checks and is disabled
// until they pass (voice calls need a fixed price and the maximum call length must be confirmed).
export default function SettingsPage() {
  const [cfg, setCfg] = useState(null);
  const [pre, setPre] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [dialogError, setDialogError] = useState('');
  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([getBillingConfig(), getBillingPreflight()]);
      setCfg(c.data);
      setPre(p.data);
      setError('');
    } catch (e) {
      setError(errorMessage(e, 'Could not load settings'));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const choose = (id) => {
    if (!cfg || id === cfg.mode) return;
    setMessage('');
    setDialogError('');
    setPending(id);
  };
  const confirm = async () => {
    setBusy(true);
    setDialogError('');
    try {
      const { data } = await patchBillingConfig({ mode: pending });
      setCfg(data);
      setMessage(`Enforcement is now ${modeTitle(data.mode)}. It reaches every server within ${data.propagationSeconds || 15} seconds.`);
      setPending(null);
      load();
    } catch (e) {
      if (e?.response?.data?.checks) setPre((p) => ({ ...(p || {}), checks: e.response.data.checks, canEnableOn: false }));
      setDialogError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const confirmDuration = async () => {
    setBusy(true);
    try {
      const { data } = await patchBillingConfig({ voiceMaxDurationConfirmed: true });
      setCfg(data);
      load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const resume = async () => {
    setBusy(true);
    setMessage('');
    try {
      await resumeBilling();
      setMessage('Paused work was put back in the queue.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const onBlocked = pending === 'on' && pre && !pre.canEnableOn;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Settings</h1>
      {error && <p role="alert" className="text-sm text-red-600">{error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
      {cfg && (
        <section className={cardClass} aria-label="Enforcement">
          <h2 className="font-bold">Credit limit enforcement</h2>
          <p className="text-sm text-slate-600 mb-3">Controls what happens when a customer has no funds left. Changes take effect within {cfg.propagationSeconds || 15} seconds.</p>
          <div role="radiogroup" aria-label="Enforcement mode" className="grid gap-3 md:grid-cols-3">
            {MODES.map((m) => (
              <label key={m.id} className={`cursor-pointer rounded-xl border-2 p-3 text-sm ${cfg.mode === m.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200'}`}>
                <input type="radio" name="mode" className="mr-2" checked={cfg.mode === m.id} onChange={() => choose(m.id)} aria-label={m.title} />
                <b>{m.title}</b>{cfg.mode === m.id && <span className="ml-2 text-xs font-bold text-emerald-700">Current</span>}
                <span className="mt-1 block text-slate-600">{m.text}</span>
              </label>
            ))}
          </div>
          {pre && <p className="mt-3 text-sm" data-testid="would-block">Customers who would be blocked right now: <b>{pre.wouldBlockCount}</b></p>}
        </section>
      )}
      {cfg && pre && !cfg.voiceMaxDurationConfirmed && (
        <section className={cardClass} aria-label="Voice call length">
          <h2 className="font-bold">Maximum voice call length</h2>
          <p className="text-sm text-slate-600">Enforcement can only be turned On after you confirm how long a single AI call can run ({cfg.voiceHoldMinutes} minutes is assumed for the funds held while a call is live). Check it with the calling team first.</p>
          <button type="button" className={`${btnGhost} mt-2`} disabled={busy} onClick={confirmDuration}>I confirm the call length</button>
        </section>
      )}
      {cfg && (
        <section className={cardClass} aria-label="Paused work">
          <h2 className="font-bold">Paused work</h2>
          <p className="text-sm text-slate-600">After going back to Off or Warn only, press this to put every call, message and campaign that was paused for credit limit back in the queue.</p>
          <button type="button" className={`${btnGhost} mt-2`} disabled={busy} onClick={resume}>Resume paused work</button>
        </section>
      )}
      <p className="text-sm"><Link className="underline" to="/admin/change-pin">Change PIN</Link></p>
      {pending && (
        <div role="dialog" aria-modal="true" aria-label={`Switch to ${modeTitle(pending)}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg space-y-3 rounded-xl bg-white p-5 text-sm shadow-xl">
            <h2 className="text-lg font-black">Switch to {modeTitle(pending)}?</h2>
            <p className="text-slate-600">{MODES.find((m) => m.id === pending).text}</p>
            {pending === 'on' && pre && (
              <>
                <Checks checks={pre.checks} />
                <p>Customers who would be blocked right now: <b>{pre.wouldBlockCount}</b></p>
                {onBlocked && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">On is not available yet. Fix the items marked Not ready first.</p>}
              </>
            )}
            {dialogError && <p role="alert" className="text-red-600">{dialogError}</p>}
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={() => setPending(null)} disabled={busy}>Cancel</button>
              <button type="button" className={`${btnPrimary} grow`} disabled={busy || onBlocked} onClick={confirm}>{busy ? 'Saving...' : `Switch to ${modeTitle(pending)}`}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
