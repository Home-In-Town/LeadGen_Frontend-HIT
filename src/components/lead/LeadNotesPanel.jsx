import { useCallback, useEffect, useState } from 'react';
import { listLeadNotes, addLeadNote, deleteLeadNote } from '../../api';
import { useNotifications } from '../../context/NotificationContext';

export const OUTCOMES = [
  ['', 'Select call result'],
  ['interested', 'Interested'],
  ['callback', 'Call back later'],
  ['site_visit', 'Site visit / meeting fixed'],
  ['no_answer', 'Did not pick up'],
  ['busy', 'Busy'],
  ['not_interested', 'Not interested'],
  ['wrong_number', 'Wrong number'],
  ['converted', 'Converted / deal done'],
  ['other', 'Other'],
];
const LABEL = Object.fromEntries(OUTCOMES);
// Suggested status per result (owner can change it before saving).
const STATUS_FOR = { interested: 'HOT', site_visit: 'HOT', converted: 'HOT', callback: 'WARM', not_interested: 'COLD', wrong_number: 'COLD' };
const STOP_FOR = new Set(['not_interested', 'wrong_number', 'converted']);
const STATUS_TONE = { HOT: 'bg-red-100 text-red-700', WARM: 'bg-amber-100 text-amber-700', COLD: 'bg-blue-100 text-blue-700' };
const input = 'w-full p-2.5 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white';
const fmt = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Team notes on a lead: log a manual call / visit (what was discussed, result, status,
 * follow-up). The latest notes are given to the WhatsApp AI and AI calls as context.
 */
export default function LeadNotesPanel({ leadId, onSaved, compact = false }) {
  const { addToast } = useNotifications();
  const [notes, setNotes] = useState(null);
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState('');
  const [status, setStatus] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [stop, setStop] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { const r = await listLeadNotes(leadId); setNotes(r.data?.data || []); }
    catch { setNotes([]); }
  }, [leadId]);
  useEffect(() => { load(); }, [load]);

  const pickOutcome = (v) => {
    setOutcome(v);
    setStatus(STATUS_FOR[v] || '');
    setStop(STOP_FOR.has(v));
  };

  const save = async () => {
    if (!text.trim()) { addToast('Likhiye kya baat hui', 'error'); return; }
    setSaving(true);
    try {
      const r = await addLeadNote(leadId, {
        text: text.trim(), outcome, status, stopAutomation: stop, source: 'manual_call',
        ...(followUpAt ? { followUpAt: new Date(followUpAt).toISOString() } : {}),
      });
      const e = r.data?.effects || {};
      const extra = [e.statusUpdated && `status ${status}`, e.automationStopped && 'automation stopped', e.followUpScheduled && 'follow-up added to dashboard'].filter(Boolean);
      addToast(`Note saved${extra.length ? ` (${extra.join(', ')})` : ''}`, 'success');
      setText(''); setOutcome(''); setStatus(''); setFollowUpAt(''); setStop(false);
      await load();
      onSaved?.(r.data);
    } catch (err) {
      addToast(err.response?.data?.error || 'Could not save note', 'error');
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this note?')) return;
    try { await deleteLeadNote(leadId, id); await load(); }
    catch (err) { addToast(err.response?.data?.error || 'Could not delete', 'error'); }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <label className="block text-xs font-bold text-slate-600 dark:text-slate-400" htmlFor={`note-${leadId}`}>Kya baat hui? (manual call / visit)</label>
        <textarea id={`note-${leadId}`} rows={compact ? 3 : 4} className={input} value={text} maxLength={2000}
          placeholder="e.g. Customer ko 2BHK chahiye, budget 40L, Sunday site visit ke liye bola"
          onChange={(e) => setText(e.target.value)} />
        <div className="grid gap-3 sm:grid-cols-3">
          <select aria-label="Call result" className={input} value={outcome} onChange={(e) => pickOutcome(e.target.value)}>
            {OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select aria-label="Lead status" className={input} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Status same rakho</option>
            <option value="HOT">HOT</option>
            <option value="WARM">WARM</option>
            <option value="COLD">COLD</option>
          </select>
          <input aria-label="Follow-up time" type="datetime-local" className={input} value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={stop} onChange={(e) => setStop(e.target.checked)} />
            Is lead ke automatic WhatsApp messages band karo
          </label>
          <button type="button" disabled={saving} onClick={save} className="px-5 py-2 rounded-xl text-xs font-black bg-primary text-white disabled:opacity-50">
            {saving ? 'Saving…' : 'Save note'}
          </button>
        </div>
        <p className="text-[11px] text-slate-400">Yeh notes AI WhatsApp reply aur AI call ko bhi milte hain, taaki AI wahi se baat aage badhaye.</p>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Notes {notes?.length ? `(${notes.length})` : ''}</h3>
        {notes === null && <p className="text-sm text-slate-500">Loading…</p>}
        {notes && notes.length === 0 && <p className="text-sm text-slate-400">Abhi koi note nahi.</p>}
        <ul className="space-y-2">
          {(notes || []).map((n) => (
            <li key={n._id} className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="font-bold text-slate-700 dark:text-slate-200">{n.author?.name || 'Team'}</span>
                <span>{fmt(n.createdAt)}</span>
                {n.outcome && <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 font-bold">{LABEL[n.outcome] || n.outcome}</span>}
                {n.statusSet && <span className={`px-2 py-0.5 rounded-full font-bold ${STATUS_TONE[n.statusSet] || ''}`}>{n.statusSet}</span>}
                {n.followUpAt && <span>Follow-up: {fmt(n.followUpAt)}</span>}
                {n.stoppedAutomation && <span className="text-red-600">Automation stopped</span>}
                <button type="button" aria-label="Delete note" onClick={() => remove(n._id)} className="ml-auto text-slate-400 hover:text-red-600">
                  <span className="material-symbols-outlined text-base">delete</span>
                </button>
              </div>
              <p className="mt-1 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{n.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
