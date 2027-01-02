import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFBCampaigns } from '../../api';

const card = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5';

/**
 * Facebook Ad Campaigns assigned to one business (agency / product / hospital).
 * Same list the Real Estate project page shows under "Linked Sources": a campaign is
 * linked when its `linkedHitProjectId` equals the business key (sp_<id>, hosp_<id>).
 * Before this, only the project page read that link, so campaigns assigned to an
 * agency on the Facebook Ads page were invisible from the agency itself.
 */
export default function LinkedAdCampaigns({ entityKey, noun = 'business' }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);   // null = loading
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!entityKey) return undefined;
    let alive = true;
    // No reset here: the parent keys this component by entityKey, so a new business mounts fresh.
    Promise.resolve(getFBCampaigns({ limit: 200 }))
      .then((r) => {
        if (!alive) return;
        const all = r?.data?.data || r?.data?.campaigns || [];
        setRows(all.filter((c) => c.linkedHitProjectId === entityKey));
      })
      .catch(() => { if (alive) { setRows([]); setFailed(true); } });
    return () => { alive = false; };
  }, [entityKey]);

  return (
    <section className={card} aria-label="Facebook Ad Campaigns">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span className="material-symbols-outlined text-blue-500 text-base">data_exploration</span>
          Facebook Ad Campaigns
        </h2>
        {rows && (
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-full">
            {rows.length} assigned
          </span>
        )}
      </div>
      {rows === null && (
        <div className="flex justify-center py-6"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>
      )}
      {failed && <p role="alert" className="text-xs text-red-600">Could not load campaigns. Please retry.</p>}
      {rows && rows.length === 0 && !failed && (
        <div className="text-center py-6 text-slate-400">
          <span className="material-symbols-outlined text-2xl mb-1 block">link_off</span>
          <p className="text-xs">No Facebook campaigns assigned to this {noun}.</p>
          <p className="text-[10px] text-slate-400 mt-1">
            Go to <a href="/integrations/facebook" className="text-primary underline">Facebook Ads</a> → expand a campaign → "Assign to Project"
          </p>
        </div>
      )}
      {rows && rows.length > 0 && (
        <div className="space-y-2">
          {rows.map((c) => (
            <div key={c.campaignId} role="button" tabIndex={0} title="Open this campaign in Facebook Ads"
              onClick={() => navigate(`/integrations/facebook?campaign=${encodeURIComponent(c.campaignId)}`)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/integrations/facebook?campaign=${encodeURIComponent(c.campaignId)}`); } }}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] cursor-pointer hover:border-primary/40 hover:bg-slate-100/70 dark:hover:bg-white/[0.05] transition-all">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white text-[10px] font-bold flex-shrink-0">f</div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.campaignName}</p>
                  <p className="text-[10px] text-slate-500">{c.leadsCount || 0} leads &middot; {c.status}</p>
                </div>
              </div>
              <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                c.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-slate-100 text-slate-500'
              }`}>{c.status}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
