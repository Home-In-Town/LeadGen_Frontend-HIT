import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import {
  getProfile, updateProfile, changePin,
  getHomeinTownStatus, createHomeinTownAccount, unlinkHomeintown,
  getUsageStats, syncIntegrationStatus,
} from '../api';


const cardClass = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm';
const inputClass = 'w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-800/60 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all';
const inputError = 'w-full rounded-xl border-2 border-red-400 bg-white dark:bg-slate-800/60 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-300 transition-all';
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-emerald-600 px-5 py-2.5 text-[11px] font-black uppercase tracking-[0.15em] text-white shadow-lg shadow-primary/25 hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed';
const btnOutline = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-[11px] font-black uppercase tracking-[0.15em] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all disabled:opacity-50';
const labelClass = 'block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mb-1.5';

const SETUP_STEPS = [
  { id: 'profile',    label: 'Company Details',  icon: 'business',         desc: 'Set your company name and mobile number', path: null },
  { id: 'facebook',   label: 'Connect Facebook', icon: 'data_exploration', desc: 'Link Facebook Lead Ads to capture leads automatically', path: '/integrations/facebook' },
  { id: 'whatsapp',   label: 'Connect WhatsApp', icon: 'chat',             desc: 'Connect WhatsApp Business to send templates and auto-replies', path: '/whatsapp-setup' },
  { id: 'email',      label: 'Connect Email',    icon: 'mail',             desc: 'Link Gmail/Outlook for automated email follow-ups', path: '/integrations' },
  { id: 'project',    label: 'Add a Project',    icon: 'apartment',        desc: 'Add your real estate project and configure AI automation', path: '/projects/new' },
  { id: 'homeintown', label: 'Projects Synced',  icon: 'link',             desc: 'HomeInTown account connected — projects sync automatically' },
];

const ProfilePage = () => {
  const { user, checkAuth } = useAuth();
  const { addToast } = useNotifications();
  const navigate = useNavigate();
  const autoConnectTriedRef = useRef(false);

  const [profile, setProfile] = useState({ name: '', email: '', mobile: '', companyName: '', autoTemplateSubmit: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [mobileError, setMobileError] = useState('');

  // PIN
  const [showPin, setShowPin] = useState(false);
  const [pinForm, setPinForm] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [pinSaving, setPinSaving] = useState(false);

  // HIT
  const [hitStatus, setHitStatus] = useState({ linked: false, hitUser: null, loading: true });
  const [hitConnecting, setHitConnecting] = useState(false);

  // Stats + integrations
  const [stats, setStats] = useState(null);
  const [integrations, setIntegrations] = useState(null);

  // ── Load all data ──────────────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const [profRes, hitRes, statsRes, intRes] = await Promise.allSettled([
        getProfile(),
        getHomeinTownStatus(),
        getUsageStats(),
        syncIntegrationStatus(),
      ]);

      let loadedProfile = null;
      if (profRes.status === 'fulfilled') {
        const d = profRes.value.data;
        loadedProfile = { name: d.name || '', email: d.email || '', mobile: d.mobile || '', companyName: d.companyName || '', autoTemplateSubmit: d.autoTemplateSubmit === true };
        setProfile(loadedProfile);
      }
      if (hitRes.status === 'fulfilled') {
        const h = hitRes.value.data;
        setHitStatus({ linked: !!h.linked, hitUser: h.hitUser || null, loading: false });
        // ── Auto-connect: if not linked and has mobile, try once silently ──
        if (!h.linked && !autoConnectTriedRef.current && loadedProfile?.mobile?.length === 10) {
          autoConnectTriedRef.current = true;
          handleAutoConnect(loadedProfile.mobile);
        }
      } else {
        setHitStatus(s => ({ ...s, loading: false }));
      }
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data.stats);
      if (intRes.status === 'fulfilled') setIntegrations(intRes.value.data.integrations);
    } catch { /* handled per-call */ } finally { setLoading(false); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── Auto-connect to HIT (silent, using profile phone) ─────────────────────
  const handleAutoConnect = async (mobileOverride) => {
    const mobile = mobileOverride || profile.mobile;
    if (!mobile || mobile.length !== 10) return;
    try {
      setHitStatus(s => ({ ...s, loading: true }));
      const res = await createHomeinTownAccount();
      if (res.data.success) {
        setHitStatus({ linked: true, hitUser: res.data.hitUser || null, loading: false });
        checkAuth();
        addToast(res.data.message || 'Projects connected!', 'success');
      } else {
        setHitStatus(s => ({ ...s, loading: false }));
      }
    } catch (err) {
      setHitStatus(s => ({ ...s, loading: false }));
      // showManualConnect = need phone/MPIN mismatch — show gentle toast, don't block
      const msg = err.response?.data?.error;
      if (msg && !err.response?.data?.showManualConnect) {
        addToast(msg, 'info');
      }
    }
  };

  // ── Compute step done ──────────────────────────────────────────────────────
  const stepDone = {
    profile: !!(profile.companyName && profile.name && profile.mobile?.length === 10),
    facebook: !!(integrations?.facebook?.connected),
    whatsapp: !!(integrations?.whatsapp?.connected),
    email: !!(integrations?.email?.connected),
    project: !!(user?.hitLinked || hitStatus.linked),
    homeintown: hitStatus.linked,
  };
  const completedCount = Object.values(stepDone).filter(Boolean).length;
  const progressPct = Math.round((completedCount / SETUP_STEPS.length) * 100);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleProfileChange = (f, v) => {
    setProfile(p => ({ ...p, [f]: v }));
    setDirty(true);
    if (f === 'mobile') {
      if (v && !/^\d{0,10}$/.test(v)) return; // only digits, max 10
      setMobileError(v && v.length > 0 && v.length !== 10 ? '10-digit number required' : '');
    }
  };

  const handleSave = async () => {
    if (profile.mobile && profile.mobile.length !== 10) {
      setMobileError('Enter a valid 10-digit mobile number');
      addToast('Enter a valid 10-digit mobile number', 'error');
      return;
    }
    try {
      setSaving(true);
      await updateProfile({ name: profile.name, companyName: profile.companyName, mobile: profile.mobile, autoTemplateSubmit: profile.autoTemplateSubmit });
      addToast('Profile saved', 'success');
      setDirty(false);
      checkAuth();
      // If we now have a mobile and HIT isn't connected, try auto-connect
      if (profile.mobile?.length === 10 && !hitStatus.linked) {
        autoConnectTriedRef.current = false; // allow retry after save
        handleAutoConnect(profile.mobile);
      }
    } catch (err) { addToast(err.response?.data?.error || 'Save failed', 'error'); }
    finally { setSaving(false); }
  };

  const handlePinChange = async () => {
    const { currentPin, newPin, confirmPin } = pinForm;
    if (!currentPin || !newPin || !confirmPin) { addToast('All fields required', 'error'); return; }
    if (!/^\d{6}$/.test(newPin)) { addToast('PIN must be 6 digits', 'error'); return; }
    if (newPin !== confirmPin) { addToast('PINs do not match', 'error'); return; }
    try {
      setPinSaving(true);
      await changePin({ currentPin, newPin });
      addToast('PIN changed', 'success');
      setPinForm({ currentPin: '', newPin: '', confirmPin: '' });
      setShowPin(false);
    } catch (err) { addToast(err.response?.data?.error || 'Failed', 'error'); }
    finally { setPinSaving(false); }
  };

  const handleManualConnect = async () => {
    if (!profile.mobile || profile.mobile.length !== 10) {
      setMobileError('Add your 10-digit mobile number first, then save');
      addToast('Add your mobile number in Company Details and save first', 'error');
      return;
    }
    setHitConnecting(true);
    autoConnectTriedRef.current = false;
    await handleAutoConnect();
    setHitConnecting(false);
  };

  const handleHitUnlink = async () => {
    if (!window.confirm('Disconnect HomeInTown? Project sync will stop.')) return;
    try {
      await unlinkHomeintown();
      addToast('Disconnected', 'success');
      setHitStatus({ linked: false, hitUser: null, loading: false });
      checkAuth();
    } catch (err) { addToast(err.response?.data?.error || 'Failed', 'error'); }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">

      {/* ═══════ Header + Avatar ═══════ */}
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-emerald-600 text-white text-2xl font-black shadow-xl shadow-primary/25">
          {(profile.name || 'U').charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white truncate">{profile.name || 'Your Profile'}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{profile.email}</p>
        </div>
      </div>

      {/* ═══════ Setup Progress ═══════ */}
      <div className={`${cardClass} p-5`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Setup Progress</h3>
          <span className="text-xs font-black text-primary">{completedCount}/{SETUP_STEPS.length} complete</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-4">
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-700" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="grid gap-2">
          {SETUP_STEPS.map(step => {
            const done = stepDone[step.id];
            return (
              <div
                key={step.id}
                onClick={() => step.path && navigate(step.path)}
                className={`flex items-center gap-3 px-3 py-3 rounded-xl border transition-all ${
                  done
                    ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5'
                    : 'border-slate-200/70 dark:border-white/10 hover:border-primary/30 hover:bg-primary/5'
                } ${step.path ? 'cursor-pointer' : ''}`}
              >
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all ${done ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                  <span className="material-symbols-outlined text-base">{done ? 'check' : step.icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-bold truncate ${done ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>{step.label}</p>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">{step.desc}</p>
                </div>
                {done && <span className="material-symbols-outlined text-emerald-500 text-lg shrink-0">verified</span>}
                {!done && step.path && <span className="material-symbols-outlined text-slate-400 text-base shrink-0">chevron_right</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* ═══════ Usage Overview ═══════ */}
      {stats && (
        <div className={`${cardClass} p-5`}>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Usage Overview</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Leads',       value: stats.leads.total,            icon: 'people',    color: 'text-primary' },
              { label: 'Voice Minutes',     value: stats.voice.totalMinutes,     icon: 'call',      color: 'text-blue-500' },
              { label: 'WA Templates Sent', value: stats.whatsapp.templatesSent, icon: 'chat',      color: 'text-green-500' },
              { label: 'WA AI Replies',     value: stats.whatsapp.aiReplies,     icon: 'smart_toy', color: 'text-purple-500' },
            ].map(s => (
              <div key={s.label} className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 text-center">
                <span className={`material-symbols-outlined text-lg ${s.color} mb-1 block`}>{s.icon}</span>
                <p className="text-lg font-black text-slate-900 dark:text-white">{(s.value || 0).toLocaleString('en-IN')}</p>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 mt-3">
            {[
              { label: 'HOT',  value: stats.leads.hot,  color: 'bg-red-50 dark:bg-red-500/5',    text: 'text-red-600',   sub: 'text-red-500' },
              { label: 'WARM', value: stats.leads.warm, color: 'bg-amber-50 dark:bg-amber-500/5', text: 'text-amber-600', sub: 'text-amber-500' },
              { label: 'COLD', value: stats.leads.cold, color: 'bg-blue-50 dark:bg-blue-500/5',  text: 'text-blue-600',  sub: 'text-blue-500' },
            ].map(s => (
              <div key={s.label} className={`rounded-xl ${s.color} p-2 text-center`}>
                <p className={`text-sm font-black ${s.text}`}>{s.value}</p>
                <p className={`text-[9px] font-bold ${s.sub}`}>{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════ Company Details ═══════ */}
      <div className={`${cardClass} p-5`}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Company Details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Full Name</label>
            <input type="text" value={profile.name} onChange={e => handleProfileChange('name', e.target.value)} className={inputClass} placeholder="Your name" />
          </div>
          <div>
            <label className={labelClass}>Email (Login ID)</label>
            <input type="email" value={profile.email} disabled className={`${inputClass} opacity-60 cursor-not-allowed`} />
          </div>
          <div>
            <label className={labelClass}>Company Name</label>
            <input type="text" value={profile.companyName} onChange={e => handleProfileChange('companyName', e.target.value)} className={inputClass} placeholder="Used in AI voice calls" />
          </div>
          <div>
            <label className={labelClass}>
              Mobile Number
              <span className="ml-1 text-red-500">*</span>
              <span className="ml-1 text-[9px] font-normal text-slate-400 normal-case tracking-normal">(required for projects &amp; AI calls)</span>
            </label>
            <input
              type="tel"
              value={profile.mobile}
              onChange={e => handleProfileChange('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
              className={mobileError ? inputError : inputClass}
              placeholder="10-digit mobile number"
              maxLength={10}
              inputMode="numeric"
            />
            {mobileError && <p className="text-xs text-red-500 mt-1">{mobileError}</p>}
          </div>
        </div>

        {/* Auto WhatsApp Templates toggle */}
        <div className="mt-4 flex items-start justify-between gap-4 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-primary">auto_awesome</span>
              Auto WhatsApp Templates
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Automatically generate &amp; submit need-based WhatsApp templates to Meta for every project.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!!profile.autoTemplateSubmit}
            onClick={() => handleProfileChange('autoTemplateSubmit', !profile.autoTemplateSubmit)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${profile.autoTemplateSubmit ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
          >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${profile.autoTemplateSubmit ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <button onClick={() => setShowPin(!showPin)} className={btnOutline}>
            <span className="material-symbols-outlined text-sm">lock</span>
            {showPin ? 'Cancel' : 'Change PIN'}
          </button>
          <button onClick={handleSave} disabled={!dirty || saving || !!mobileError} className={btnPrimary}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

        {showPin && (
          <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-white/10 grid gap-3 sm:grid-cols-3">
            <div><label className={labelClass}>Current PIN</label><input type="password" value={pinForm.currentPin} onChange={e => setPinForm(p => ({...p, currentPin: e.target.value}))} className={inputClass} maxLength={6} inputMode="numeric" /></div>
            <div><label className={labelClass}>New PIN</label><input type="password" value={pinForm.newPin} onChange={e => setPinForm(p => ({...p, newPin: e.target.value}))} className={inputClass} maxLength={6} inputMode="numeric" /></div>
            <div><label className={labelClass}>Confirm PIN</label><input type="password" value={pinForm.confirmPin} onChange={e => setPinForm(p => ({...p, confirmPin: e.target.value}))} className={inputClass} maxLength={6} inputMode="numeric" /></div>
            <div className="sm:col-span-3 flex justify-end">
              <button onClick={handlePinChange} disabled={pinSaving} className={btnPrimary}>{pinSaving ? 'Changing...' : 'Update PIN'}</button>
            </div>
          </div>
        )}
      </div>

      {/* ═══════ HomeInTown / Projects Connection ═══════ */}
      <div className={`${cardClass} p-5`}>
        <div className="flex items-center gap-2 mb-3">
          <span className="material-symbols-outlined text-lg text-primary">apartment</span>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Projects &amp; HomeInTown</h3>
        </div>

        {hitStatus.loading ? (
          <div className="flex items-center gap-2 py-3">
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary/30 border-t-primary" />
            <span className="text-xs text-slate-500">Connecting to HomeInTown...</span>
          </div>
        ) : hitStatus.linked ? (
          /* ── Connected ── */
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-emerald-600 text-xl">check_circle</span>
              <div>
                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Projects Synced</p>
                {hitStatus.hitUser && <p className="text-xs text-emerald-600">{hitStatus.hitUser.name} · {hitStatus.hitUser.role}</p>}
                <p className="text-[10px] text-emerald-500 mt-0.5">Your projects are visible in the Projects section</p>
              </div>
            </div>
            <button onClick={handleHitUnlink} className="text-[10px] font-bold text-red-500 hover:text-red-700 uppercase tracking-wider ml-4">
              Disconnect
            </button>
          </div>
        ) : (
          /* ── Not connected ── */
          <div className="space-y-3">
            {/* Phone missing warning */}
            {(!profile.mobile || profile.mobile.length !== 10) ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/25 p-4 flex items-start gap-3">
                <span className="material-symbols-outlined text-amber-500 text-xl mt-0.5">warning</span>
                <div>
                  <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Mobile number required</p>
                  <p className="text-xs text-amber-600 mt-1">
                    Add your 10-digit mobile number in Company Details above and save — projects will auto-connect.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/10 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Auto-connect projects</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    We'll find your HomeInTown account ({profile.mobile}) and sync your projects automatically.
                  </p>
                </div>
                <button onClick={handleManualConnect} disabled={hitConnecting} className={btnPrimary}>
                  {hitConnecting
                    ? <><div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" /> Connecting...</>
                    : <><span className="material-symbols-outlined text-sm">link</span> Connect</>
                  }
                </button>
              </div>
            )}
            <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
              A HomeInTown agent account will be created automatically if one doesn't exist yet.
            </p>
          </div>
        )}
      </div>

      {/* ═══════ Costing ═══════ */}
      <div className="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5 mb-6 flex items-center justify-between gap-3" data-testid="wallet-link-card">
        <p className="text-sm text-slate-700 dark:text-slate-300">Balance, prices, usage and transaction history.</p>
        <Link to="/wallet" className="inline-flex items-center gap-1 text-sm font-black text-primary underline whitespace-nowrap">
          <span className="material-symbols-outlined text-base" aria-hidden="true">account_balance_wallet</span> See Wallet
        </Link>
      </div>

      <div className="text-center pb-4">
        <p className="text-[10px] text-slate-400 dark:text-slate-500">Account ID: {user?.id} · Role: {user?.role}</p>
      </div>
    </div>
  );
};

export default ProfilePage;
