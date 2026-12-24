import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AgencyForm from './AgencyForm';
import OwnerPicker from './OwnerPicker';
import AgencyAdminsCard from './AgencyAdminsCard';
import AgencyPrices from './AgencyPrices';
import TransferDialog from './TransferDialog';
import { TransfersTable, WalletCard, WalletHistory } from './AgencyWallet';
import {
  assignAgencyClient, getAgency, getAgencyUsage, listAgencyClients, removeAgencyClient, updateAgency,
} from './adminApi';
import { btnGhost, btnPrimary, cardClass, errorMessage, formatDateTime, formatMicro, inputClass, monthOptions } from './format';

const COMPONENT_LABELS = { telephony: 'Calls (telephony)', tts: 'Voice (TTS)', stt: 'Speech-to-text', llm: 'AI (LLM)', whatsapp: 'WhatsApp', email: 'Email', otp: 'OTP' };

function Stat({ label, value, testId, tone = '' }) {
  return (
    <div className={cardClass}>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-lg font-black ${tone}`} data-testid={testId}>{value}</p>
    </div>
  );
}

const lossTone = (m) => (m < 0 ? 'text-red-600' : '');
function SplitHeads() {
  return (<><th className="pr-3">Our cost</th><th className="pr-3">Charged to agency</th><th className="pr-3">Charged to clients</th><th className="pr-3">OneEmployee profit</th><th>Agency profit</th></>);
}
function SplitCells({ c }) {
  return (
    <>
      <td className="pr-3">{formatMicro(c.costMicro)}</td>
      <td className="pr-3">{formatMicro(c.agencyChargedMicro)}</td>
      <td className="pr-3">{formatMicro(c.clientChargedMicro)}</td>
      <td className={`pr-3 ${lossTone(c.oneEmployeeProfitMicro)}`}>{formatMicro(c.oneEmployeeProfitMicro)}</td>
      <td className={lossTone(c.agencyProfitMicro)}>{formatMicro(c.agencyProfitMicro)}</td>
    </>
  );
}
function Usage({ agencyId }) {
  const months = monthOptions(13);
  const [month, setMonth] = useState(months[0]);
  // `key` says which month the stored result is for; loading is derived, so the effect never sets state synchronously.
  const [state, setState] = useState({ key: null, data: null, error: '' });
  const key = `${agencyId}|${month}`;
  useEffect(() => {
    let alive = true;
    getAgencyUsage(agencyId, { month })
      .then(({ data }) => { if (alive) setState({ key, data, error: '' }); })
      .catch((e) => { if (alive) setState({ key, data: null, error: errorMessage(e, 'Could not load usage') }); });
    return () => { alive = false; };
  }, [agencyId, month, key]);
  const loading = state.key !== key;
  const d = loading ? null : state.data;
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="font-black">Usage and costing</h2>
        <select aria-label="Month" className={inputClass} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      {!loading && state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Stat label="Our cost" value={formatMicro(d.totals.costMicro)} testId="usage-cost" />
            <Stat label="Charged to agency" value={formatMicro(d.totals.agencyChargedMicro)} testId="usage-agency-charge" />
            <Stat label="Charged to clients" value={formatMicro(d.totals.clientChargedMicro)} testId="usage-client-charge" />
            <Stat label="OneEmployee profit" value={formatMicro(d.totals.oneEmployeeProfitMicro)} testId="usage-oe-profit" tone={d.totals.oneEmployeeProfitMicro < 0 ? 'text-red-600' : ''} />
            <Stat label="Agency profit" value={formatMicro(d.totals.agencyProfitMicro)} testId="usage-agency-profit" tone={d.totals.agencyProfitMicro < 0 ? 'text-red-600' : ''} />
            <Stat label="Leads created" value={d.totals.leads} testId="usage-leads" />
          </div>
          <div className="grid gap-3">
            <div className={`${cardClass} overflow-x-auto`}>
              <p className="mb-2 text-sm font-semibold">By service</p>
              <table className="w-full text-sm text-left">
                <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Service</th><SplitHeads /></tr></thead>
                <tbody>
                  {d.byComponent.map((c) => (
                    <tr key={c.component} className="border-t border-slate-100">
                      <td className="py-1.5 pr-3">{COMPONENT_LABELS[c.component] || c.component}</td>
                      <SplitCells c={c} />
                    </tr>
                  ))}
                  {!d.byComponent.length && <tr><td colSpan={6} className="py-3 text-center text-slate-500">No usage this month.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className={`${cardClass} overflow-x-auto`}>
              <p className="mb-2 text-sm font-semibold">By client</p>
              <table className="w-full text-sm text-left">
                <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Client</th><th className="pr-3">Leads</th><SplitHeads /></tr></thead>
                <tbody>
                  {d.byClient.map((c) => (
                    <tr key={c.ownerId} className="border-t border-slate-100">
                      <td className="py-1.5 pr-3"><Link className="underline" to={`/admin/customers/${encodeURIComponent(c.ownerId)}`}>{c.name || c.ownerId}</Link></td>
                      <td className="pr-3">{c.leads}</td><SplitCells c={c} />
                    </tr>
                  ))}
                  {!d.byClient.length && <tr><td colSpan={7} className="py-3 text-center text-slate-500">No client activity this month.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-slate-500">Charged to agency is what OneEmployee bills the agency. Charged to clients is what the agency's clients paid. Agency profit is the difference.</p>
        </>
      )}
      {loading && <p className="text-sm text-slate-500">Loading...</p>}
    </section>
  );
}

function Clients({ agency, state, onReload, onTransferDone }) {
  const [picked, setPicked] = useState(null);
  const [msg, setMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [transferring, setTransferring] = useState(null);
  const reload = onReload;

  async function add() {
    if (!picked) return;
    setMsg('');
    try { await assignAgencyClient(agency.id, picked.id); setPicked(null); reload(); }
    catch (e) { setMsg(errorMessage(e, 'Could not add the client')); }
  }
  async function remove(c) {
    if (!window.confirm(`Move ${c.name || 'this client'} back to OneEmployee? They will then log in on oneemployee.in, not on ${agency.branding?.appName || agency.name}. Any paid balance they have returns to the agency wallet.`)) return;
    setMsg('');
    setNotice('');
    try {
      const { data } = await removeAgencyClient(agency.id, c.ownerId);
      if (data?.returnedMicro > 0) setNotice(`${formatMicro(data.returnedMicro)} returned to the agency wallet`);
      reload();
    }
    catch (e) { setMsg(errorMessage(e, 'Could not remove the client')); }
  }

  return (
    <section className={`${cardClass} space-y-3`}>
      <h2 className="font-black">Clients ({state.rows.length})</h2>
      <p className="text-xs text-slate-500">Clients who sign up on the agency app are added here automatically. You can also move an existing OneEmployee customer into this agency.</p>
      <div className="flex flex-wrap items-start gap-2">
        <OwnerPicker label="Find a customer to add" onPick={setPicked} />
        {picked && <span className="self-center text-sm" data-testid="picked-owner">{picked.name || 'Customer'} ••{picked.phoneLast4}</span>}
        <button type="button" className={btnPrimary} disabled={!picked} onClick={add}>Add to agency</button>
      </div>
      {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Name</th><th className="pr-3">Email</th><th className="pr-3">Phone</th><th className="pr-3">Joined</th><th className="pr-3">Last login</th><th /></tr></thead>
          <tbody>
            {state.rows.map((c) => (
              <tr key={c.ownerId} className="border-t border-slate-100" data-testid={`client-${c.ownerId}`}>
                <td className="py-1.5 pr-3"><Link className="font-semibold underline" to={`/admin/customers/${encodeURIComponent(c.ownerId)}`}>{c.name || '(no name)'}</Link>{c.companyName && <span className="block text-xs text-slate-500">{c.companyName}</span>}</td>
                <td className="pr-3">{c.email}</td><td className="pr-3">{c.phone}</td>
                <td className="pr-3">{c.createdAt ? formatDateTime(c.createdAt) : ''}</td>
                <td className="pr-3">{c.lastLoginAt ? formatDateTime(c.lastLoginAt) : ''}</td>
                <td className="whitespace-nowrap">
                  <button type="button" className="mr-3 text-xs font-semibold underline" onClick={() => setTransferring(c)}>Transfer</button>
                  <button type="button" className="text-xs font-semibold text-red-600 underline" onClick={() => remove(c)}>Remove</button>
                </td>
              </tr>
            ))}
            {!state.loading && !state.rows.length && <tr><td colSpan={6} className="py-4 text-center text-slate-500">No clients yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {transferring && (
        <TransferDialog agencyId={agency.id} agencyName={agency.name} client={transferring} onClose={() => setTransferring(null)} onDone={onTransferDone} />
      )}
    </section>
  );
}

export default function AgencyDetailPage() {
  const { agencyId } = useParams();
  const [state, setState] = useState({ loading: true, agency: null, error: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clients, setClients] = useState({ loading: true, rows: [], error: '' });
  const [clientsKey, setClientsKey] = useState(0);
  const [walletKey, setWalletKey] = useState(0);
  const load = useCallback(async () => {
    try {
      const { data } = await getAgency(agencyId);
      setState({ loading: false, agency: data.agency, error: '' });
    } catch (e) {
      setState({ loading: false, agency: null, error: errorMessage(e, 'Could not load the agency') });
    }
  }, [agencyId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let alive = true;
    listAgencyClients(agencyId)
      .then(({ data }) => { if (alive) setClients({ loading: false, rows: data.clients || [], error: '' }); })
      .catch((e) => { if (alive) setClients({ loading: false, rows: [], error: errorMessage(e, 'Could not load clients') }); });
    return () => { alive = false; };
  }, [agencyId, clientsKey]);
  const refreshWallet = () => { setWalletKey((k) => k + 1); load(); };
  const reloadClients = () => { setClientsKey((k) => k + 1); refreshWallet(); };

  const a = state.agency;
  if (state.loading) return <p className="text-sm text-slate-500">Loading...</p>;
  if (!a) return <div className="space-y-2"><p role="alert" className="text-sm text-red-600">{state.error}</p><Link className="underline text-sm" to="/admin/agencies">Back to agencies</Link></div>;

  async function save(body) {
    const { data } = await updateAgency(a.id, body);
    setState((s) => ({ ...s, agency: data.agency }));
    setEditing(false);
  }
  async function toggleStatus() {
    const next = a.status === 'active' ? 'suspended' : 'active';
    if (next === 'suspended' && !window.confirm(`Suspend ${a.name}? All ${a.clientCount} clients will be logged out and cannot log in until you activate it again.`)) return;
    setBusy(true);
    try { const { data } = await updateAgency(a.id, { status: next }); setState((s) => ({ ...s, agency: data.agency })); }
    catch (e) { window.alert(errorMessage(e, 'Could not change the status')); }
    finally { setBusy(false); }
  }

  const b = a.branding || {};
  return (
    <div className="space-y-5">
      <Link className="text-sm underline" to="/admin/agencies">All agencies</Link>
      <div className="flex flex-wrap items-center gap-3">
        {b.logoUrl && /^https?:/.test(b.logoUrl) && <img src={b.logoUrl} alt="" className="h-10 w-10 rounded-lg object-contain border border-slate-200 bg-white" />}
        <div>
          <h1 className="text-xl font-black">{a.name}</h1>
          <p className="text-sm text-slate-500">{b.appName}{b.tagline ? ` · ${b.tagline}` : ''}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`} data-testid="agency-status">{a.status === 'active' ? 'Active' : 'Suspended'}</span>
        <div className="ml-auto flex gap-2">
          {!editing && <button type="button" className={btnGhost} onClick={() => setEditing(true)}>Edit</button>}
          <button type="button" className={btnGhost} disabled={busy} onClick={toggleStatus}>{a.status === 'active' ? 'Suspend' : 'Activate'}</button>
        </div>
      </div>

      {editing ? (
        <AgencyForm initial={a} onSubmit={save} onCancel={() => setEditing(false)} />
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <div className={`${cardClass} text-sm space-y-1`}>
            <p className="font-semibold">Setup</p>
            <p>Agency key: <code className="font-mono">{a.slug}</code></p>
            <p>App URL: {a.appUrl ? <a className="underline" href={a.appUrl} target="_blank" rel="noreferrer">{a.appUrl}</a> : 'not set'}</p>
            <p>Allowed domains: {(a.domains || []).join(', ') || 'none'}</p>
          </div>
          <div className={`${cardClass} text-sm space-y-1`}>
            <p className="font-semibold">Branding</p>
            <p className="flex items-center gap-2">Colours:
              <span className="inline-block h-4 w-4 rounded border" style={{ background: b.primaryColor || '#fff' }} title={b.primaryColor} />
              <span className="inline-block h-4 w-4 rounded border" style={{ background: b.accentColor || '#fff' }} title={b.accentColor} />
            </p>
            <p>Support: {[b.supportEmail, b.supportPhone].filter(Boolean).join(' · ') || 'not set'}</p>
            <p>Powered by OneEmployee: {b.showPoweredBy ? 'shown' : 'hidden'}</p>
          </div>
          <div className={`${cardClass} text-sm space-y-1`}>
            <p className="font-semibold">Contact and limits</p>
            <p>{[a.contact?.name, a.contact?.email, a.contact?.phone].filter(Boolean).join(' · ') || 'No contact'}</p>
            <p>Clients: {a.clientCount}{a.limits?.maxClients ? ` of ${a.limits.maxClients}` : ' (no limit)'}</p>
            <p>Sign-up on agency app: {a.features?.allowSignup ? 'open' : 'closed'}</p>
          </div>
        </div>
      )}

      <AgencyPrices agency={a} />
      <Usage agencyId={a.id} />
      <WalletCard agency={a} reloadKey={walletKey} onChanged={refreshWallet} />
      <Clients agency={a} state={clients} onReload={reloadClients} onTransferDone={refreshWallet} />
      <WalletHistory agencyId={a.id} clients={clients.rows} reloadKey={walletKey} />
      <TransfersTable agencyId={a.id} clients={clients.rows} reloadKey={walletKey} />
      <AgencyAdminsCard agency={a} />
    </div>
  );
}
