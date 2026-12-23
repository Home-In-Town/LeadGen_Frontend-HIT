import { useCallback, useEffect, useState } from 'react';
import { getEntitySequence, saveEntitySequence, startEntitySequence, pauseEntitySequence } from '../../api';
import { useNotifications } from '../../context/NotificationContext';

const input = 'w-full p-2 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-lg text-sm text-slate-900 dark:text-white';
const META = { approved: 'text-emerald-600', pending: 'text-amber-600', rejected: 'text-red-600', not_found: 'text-red-600' };

/**
 * Owner-built WhatsApp sequence for one business (5-15 of the owner's own Meta-approved templates).
 * New leads of this business get step 1 on its day, then the next steps on their days.
 * Start only works when every step's template is approved.
 */
export default function SequencePanel({ entityKey }) {
  const { addToast } = useNotifications();
  const [data, setData] = useState(null);
  const [steps, setSteps] = useState([]);
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await getEntitySequence(entityKey);
      setData(r.data);
      setSteps((r.data?.sequence?.steps || []).map((s) => ({ templateName: s.templateName, language: s.language, dayOffset: s.dayOffset, metaStatus: s.metaStatus })));
      setDirty(false);
    } catch { setData({ error: true }); }
  }, [entityKey]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <p className="text-sm text-slate-500">Loading…</p>;
  if (data.error) return <p className="text-sm text-red-600">Could not load the sequence.</p>;
  const { min = 5, max = 15 } = data.limits || {};
  const approved = data.approvedTemplates || [];
  const status = data.sequence?.status || 'draft';

  const update = (i, patch) => { setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x))); setDirty(true); };
  const add = () => {
    const last = steps[steps.length - 1];
    setSteps((s) => [...s, { templateName: '', language: 'en', dayOffset: last ? Number(last.dayOffset) + 2 : 1 }]);
    setDirty(true);
  };
  const remove = (i) => { setSteps((s) => s.filter((_, j) => j !== i)); setDirty(true); };
  const pick = (i, value) => {
    const [name, language] = value.split('|');
    update(i, { templateName: name, language: language || 'en', metaStatus: 'approved' });
  };

  const save = async () => {
    setBusy('save');
    try {
      const r = await saveEntitySequence(entityKey, steps.map(({ templateName, language, dayOffset }) => ({ templateName, language, dayOffset: Number(dayOffset) })));
      addToast(r.data?.note || 'Sequence saved', r.data?.note ? 'info' : 'success');
      await load();
    } catch (e) { addToast(e.response?.data?.error || 'Save failed', 'error'); }
    finally { setBusy(''); }
  };
  const start = async () => {
    setBusy('start');
    try { await startEntitySequence(entityKey); addToast('Sequence started for new leads', 'success'); await load(); }
    catch (e) { addToast(e.response?.data?.error || 'Could not start', 'error'); }
    finally { setBusy(''); }
  };
  const pause = async () => {
    setBusy('pause');
    try { await pauseEntitySequence(entityKey); addToast('Sequence paused', 'success'); await load(); }
    catch (e) { addToast(e.response?.data?.error || 'Could not pause', 'error'); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 max-w-xl">
          {min} se {max} WhatsApp templates chuniye (sab Meta se approved). Naye lead ko step 1 uske din par, phir baaki steps apne din par jaayenge.
        </p>
        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{status}</span>
      </div>
      {approved.length === 0 && (
        <p className="text-xs text-amber-600">No approved WhatsApp templates found. Create them under WhatsApp Templates and wait for Meta approval.</p>
      )}
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-xs font-bold text-slate-500">Step {i + 1}</span>
            <select aria-label={`Step ${i + 1} template`} className={`${input} flex-1 min-w-[12rem]`} value={s.templateName ? `${s.templateName}|${s.language}` : ''} onChange={(e) => pick(i, e.target.value)}>
              <option value="">Choose template…</option>
              {s.templateName && !approved.some((t) => t.name === s.templateName && t.language === s.language) && (
                <option value={`${s.templateName}|${s.language}`}>{s.templateName} ({s.language})</option>
              )}
              {approved.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.language})</option>)}
            </select>
            <label className="flex items-center gap-1 text-xs text-slate-500">
              Day
              <input aria-label={`Step ${i + 1} day`} type="number" min="0" max="90" className={`${input} w-16`} value={s.dayOffset} onChange={(e) => update(i, { dayOffset: e.target.value })} />
            </label>
            {s.metaStatus && <span className={`text-[10px] font-bold uppercase ${META[s.metaStatus] || 'text-slate-400'}`}>{s.metaStatus.replace('_', ' ')}</span>}
            <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => remove(i)} className="text-slate-400 hover:text-red-600">
              <span className="material-symbols-outlined text-base">delete</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={steps.length >= max} onClick={add} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 dark:border-white/10 disabled:opacity-50">+ Add step</button>
        <button type="button" disabled={!dirty || !!busy} onClick={save} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white dark:bg-white dark:text-slate-900 disabled:opacity-50">{busy === 'save' ? 'Saving…' : 'Save'}</button>
        {status !== 'active' ? (
          <button type="button" disabled={dirty || !!busy || steps.length < min} onClick={start} className="px-3 py-1.5 rounded-lg text-xs font-black bg-primary text-white disabled:opacity-50"
            title={steps.length < min ? `Add at least ${min} steps` : dirty ? 'Save first' : ''}>
            {busy === 'start' ? 'Starting…' : 'Start sequence'}
          </button>
        ) : (
          <button type="button" disabled={!!busy} onClick={pause} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 dark:border-white/10 disabled:opacity-50">{busy === 'pause' ? 'Pausing…' : 'Pause'}</button>
        )}
      </div>
    </div>
  );
}
