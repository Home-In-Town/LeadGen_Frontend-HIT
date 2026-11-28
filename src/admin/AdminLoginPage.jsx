import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAdminAuth } from './adminAuthCore';
import { btnPrimary, inputClass, lockMessage } from './format';

export default function AdminLoginPage() {
  const { status, login } = useAdminAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'authed') return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4,6}$/.test(pin)) { setError('PIN must be 4 to 6 digits'); return; }
    setBusy(true);
    try {
      await login(phone.trim(), pin);
      navigate('/admin', { replace: true });
    } catch (err) {
      const r = err?.response;
      if (r?.status === 423) setError(lockMessage(r.data?.retryAfterSec));
      else if (r?.status === 401) setError('Invalid phone or PIN');
      else if (r?.status === 400) setError(r.data?.error || 'Check the phone and PIN format');
      else if (r?.status === 429) setError('Too many attempts. Wait a moment and try again.');
      else setError('Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h1 className="text-lg font-black text-slate-900">Admin sign in</h1>
        <label className="block text-sm text-slate-700">Phone
          <input aria-label="Phone" type="tel" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-slate-700">PIN
          <input aria-label="PIN" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className={`${inputClass} mt-1 w-full`} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || !phone || !pin} className={`${btnPrimary} w-full`}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </div>
  );
}
