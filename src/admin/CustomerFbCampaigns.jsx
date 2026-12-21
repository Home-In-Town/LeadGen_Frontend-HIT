import { useEffect, useMemo, useState } from 'react';
import { getCustomerFbCampaigns, saveCustomerFbCampaigns } from './adminApi';
import { btnGhost, cardClass, inputClass } from './format';

// Superadmin: which Facebook campaigns are connected for this customer (only these show and
// send leads), and whether the customer may change it from the app ("Choose Campaigns").
export default function CustomerFbCampaigns({ ownerId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    getCustomerFbCampaigns(ownerId)
      .then(({ data: d }) => { if (alive) { setData(d); setSelected(new Set(d.visibleCampaignIds || [])); setError(''); } })
      .catch((e) => { if (alive) setError(e.response?.data?.error || 'Could not load Facebook campaigns'); });
    return () => { alive = false; };
  }, [ownerId, tick]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.campaigns || [];
    const f = q ? list.filter((c) => (c.campaignName || '').toLowerCase().includes(q) || c.campaignId.includes(q)) : list;
    return [...f].sort((a, b) => Number(selected.has(b.campaignId)) - Number(selected.has(a.campaignId)));
  }, [data, search, selected]);

  const save = async (body, okMsg) => {
    setBusy(true); setMsg(''); setError('');
    try {
      await saveCustomerFbCampaigns(ownerId, body);
      setMsg(okMsg);
      setTick((n) => n + 1);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (error && !data) return <section className={cardClass} aria-label="Facebook campaigns"><h2 className="font-bold">Facebook campaigns</h2><p role="alert" className="text-sm text-red-600">{error}</p></section>;
  if (!data) return <section className={cardClass} aria-label="Facebook campaigns"><h2 className="font-bold">Facebook campaigns</h2><p className="text-sm text-slate-500">Loading...</p></section>;

  return (
    <section className={cardClass} aria-label="Facebook campaigns">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Facebook campaigns</h2>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" data-testid="fb-lock" checked={data.locked} disabled={busy}
            onChange={(e) => save({ locked: e.target.checked }, e.target.checked ? 'Locked. Customer cannot change campaigns.' : 'Unlocked. Customer can choose campaigns.')} />
          Lock customer's "Choose Campaigns"
        </label>
      </div>
      <p className="text-xs text-slate-500 mb-2">
        {!data.fbConnected ? 'Facebook not connected. ' : `Page: ${data.pageName || '-'}. `}
        {data.restricted ? `${(data.visibleCampaignIds || []).length} campaign(s) connected. Leads from other campaigns are ignored.` : 'Old setup: all campaigns send leads until a selection is saved.'}
      </p>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaign name or ID" className={`${inputClass} w-full mb-2`} />
      <div className="max-h-72 overflow-y-auto border border-slate-100 rounded-lg">
        {!shown.length && <p className="text-sm text-slate-500 p-3">No campaigns synced yet.</p>}
        {shown.map((c) => (
          <label key={c.campaignId} className="flex items-start gap-2 p-2 border-b border-slate-50 text-sm cursor-pointer">
            <input type="checkbox" className="mt-1" checked={selected.has(c.campaignId)} onChange={() => toggle(c.campaignId)} />
            <span className="min-w-0"><b className="block truncate">{c.campaignName || c.campaignId}</b>
              <span className="text-xs text-slate-500">{c.status || '-'} · {c.objective || '-'} · {c.campaignId}</span></span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3 mt-3">
        <button type="button" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-black text-white disabled:opacity-50" disabled={busy}
          onClick={() => save({ campaignIds: [...selected] }, `Saved. ${selected.size} campaign(s) connected.`)}>
          {busy ? 'Saving...' : `Save connected campaigns (${selected.size})`}
        </button>
        <button type="button" className={btnGhost} disabled={busy} onClick={() => setSelected(new Set())}>Clear</button>
      </div>
      {msg && <p role="status" className="text-sm text-emerald-700 mt-2">{msg}</p>}
      {error && <p role="alert" className="text-sm text-red-600 mt-2">{error}</p>}
    </section>
  );
}
