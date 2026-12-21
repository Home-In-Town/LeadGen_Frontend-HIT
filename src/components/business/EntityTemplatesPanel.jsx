const STATUS = {
  approved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  rejected: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
};
const bodyOf = (t) => (t.components || []).find((c) => c.type === 'BODY')?.text || '';

// WhatsApp templates of one agency / product: generate (AI copy -> Meta), status, retry.
// The automation sequence starts once ALL of them are approved.
export default function EntityTemplatesPanel({ templates, busy, onGenerate, onRegenerate, onSync, onRetry }) {
  const list = templates || [];
  const approved = list.filter((t) => t.status === 'approved' || t.liveTemplateName).length;
  const btn = 'px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 disabled:opacity-50';
  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5 space-y-4" aria-label="WhatsApp templates">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">WhatsApp templates</h2>
          <p className="text-xs text-slate-500">
            {list.length
              ? `${approved}/${list.length} approved by Meta. The alternate-day sequence (day 1, 3, 5 ...) starts for new leads when all are approved.`
              : 'AI writes 8 templates from the details above and submits them to Meta for approval (usually minutes to a few hours).'}
          </p>
        </div>
        <div className="flex gap-2">
          {!list.length && <button type="button" className={`${btn} bg-primary text-white border-primary`} disabled={!!busy} onClick={onGenerate}>{busy === 'generate' ? 'Generating... (1-2 min)' : 'Generate & submit'}</button>}
          {list.length > 0 && <button type="button" className={btn} disabled={!!busy} onClick={onSync}>{busy === 'sync' ? 'Checking...' : 'Check status'}</button>}
          {list.length > 0 && <button type="button" className={btn} disabled={!!busy} onClick={onRegenerate}>{busy === 'generate' ? 'Working...' : 'Rewrite all'}</button>}
        </div>
      </div>
      {list.map((t) => (
        <div key={t.kind} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500">{t.kind.replace(/_/g, ' ')}</span>
            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${STATUS[t.status] || 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'}`}>{t.status}</span>
            <span className="text-[11px] text-slate-400 truncate">{t.templateName}</span>
            {['rejected', 'missing', 'draft'].includes(t.status) && (
              <button type="button" className="ml-auto text-xs font-bold text-primary disabled:opacity-50" disabled={!!busy} onClick={() => onRetry(t.kind)}>
                {busy === `retry:${t.kind}` ? 'Retrying...' : 'Retry'}
              </button>
            )}
          </div>
          {t.rejectedReason && <p className="text-xs text-red-600">Meta: {t.rejectedReason}</p>}
          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line line-clamp-4">{bodyOf(t)}</p>
        </div>
      ))}
    </section>
  );
}
