/**
 * CampaignPickerModal.jsx
 *
 * Lets the owner choose which Facebook ad campaigns show in OneEmployee.
 * Meta only grants access per ad account, so an account with 100+ campaigns
 * brings all of them; this shortlist hides the rest. Saving with nothing
 * ticked (or "Show all") clears the shortlist.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { getFBCampaigns, setFBCampaignVisibility } from '../api';

export default function CampaignPickerModal({ onClose, onSaved }) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [all, setAll] = useState([]);
    const [selected, setSelected] = useState(() => new Set());
    const [search, setSearch] = useState('');

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const res = await getFBCampaigns({ limit: 500, includeHidden: '1' });
                if (!alive) return;
                setAll((res.data?.data || []).filter(c => !c.isDefault));
                setSelected(new Set(res.data?.visibleCampaignIds || []));
            } catch {
                if (alive) setError('Campaigns load nahi hue. Dobara try karein.');
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; };
    }, []);

    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = q ? all.filter(c => (c.campaignName || '').toLowerCase().includes(q) || c.campaignId.includes(q)) : all;
        return [...list].sort((a, b) => (a.status === 'ACTIVE' ? 0 : 1) - (b.status === 'ACTIVE' ? 0 : 1));
    }, [all, search]);

    const toggle = (id) => setSelected(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const save = async (ids) => {
        setSaving(true); setError('');
        try {
            const res = await setFBCampaignVisibility([...ids]);
            onSaved?.(res.data);
            onClose();
        } catch (e) {
            setError(e.response?.data?.error || 'Save nahi hua. Dobara try karein.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Choose campaigns">
            <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl">
                <div className="p-5 border-b border-slate-200 dark:border-white/10">
                    <h3 className="text-base font-black text-slate-900 dark:text-white">Choose campaigns to show</h3>
                    <p className="text-xs text-slate-500 mt-1">Sirf tick kiye hue campaigns OneEmployee se connected rahenge: wahi dikhenge aur sirf unki leads aayengi. Baaki campaigns ki leads ignore hongi. Default campaigns hamesha dikhte hain.</p>
                    <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search campaign name or ID"
                        className="mt-3 w-full p-2.5 text-sm rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                    {loading && <p className="text-sm text-slate-500 p-3">Loading…</p>}
                    {!loading && shown.length === 0 && <p className="text-sm text-slate-500 p-3">Koi campaign nahi mila.</p>}
                    {!loading && shown.map(c => (
                        <label key={c.campaignId} className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer">
                            <input type="checkbox" className="mt-1" checked={selected.has(c.campaignId)} onChange={() => toggle(c.campaignId)} />
                            <span className="min-w-0">
                                <span className="block text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{c.campaignName || c.campaignId}</span>
                                <span className="block text-[11px] text-slate-500">{c.status || '—'} · {c.objective || '—'} · {c.campaignId}</span>
                            </span>
                        </label>
                    ))}
                </div>
                {error && <p className="px-5 pb-2 text-xs font-bold text-red-600">{error}</p>}
                <div className="p-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                    <div className="flex gap-3">
                        <button type="button" disabled={saving || loading} onClick={() => setSelected(prev => new Set([...prev, ...shown.map(c => c.campaignId)]))} className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-50">Select shown</button>
                        <button type="button" disabled={saving || loading} onClick={() => setSelected(new Set())} className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-50">Clear</button>
                    </div>
                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200">Cancel</button>
                        <button type="button" disabled={saving || loading} onClick={() => save(selected)} className="px-4 py-2 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">
                            {saving ? 'Saving…' : `Save (${selected.size})`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
