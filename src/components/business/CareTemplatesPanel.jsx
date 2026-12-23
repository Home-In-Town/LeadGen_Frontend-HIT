import { useCallback, useEffect, useState } from 'react';
import { listCareTemplates, submitCareTemplates, listCareReminders } from '../../api';
import { useNotifications } from '../../context/NotificationContext';

const STATUS = {
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  not_submitted: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
};
const SENT = { sent: 'text-emerald-600', pending: 'text-slate-500', processing: 'text-slate-500', skipped: 'text-amber-600', failed: 'text-red-600', cancelled: 'text-slate-400' };
const fmt = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Hospital care journey: the 7 appointment WhatsApp messages (confirm, reminders, no-show,
 * feedback, check-in, follow-up). Submit once to Meta; until a message is approved it goes out as
 * plain text only when the patient chatted in the last 24 hours.
 */
export default function CareTemplatesPanel({ hospitalId }) {
  const { addToast } = useNotifications();
  const [rows, setRows] = useState(null);
  const [recent, setRecent] = useState([]);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [t, r] = await Promise.all([listCareTemplates(hospitalId), listCareReminders(hospitalId)]);
      setRows(t.data?.data || []);
      setRecent((r.data?.data || []).slice(0, 15));
    } catch { setRows([]); }
  }, [hospitalId]);
  useEffect(() => { load(); }, [load]);

  const submit = async (onlyKinds, force = false) => {
    setBusy(onlyKinds ? onlyKinds[0] : 'all');
    try {
      const r = await submitCareTemplates(hospitalId, { ...(onlyKinds ? { onlyKinds } : {}), force });
      const errs = (r.data?.results || []).filter((x) => x.status === 'error');
      if (errs.length) addToast(`${errs.length} message(s) not submitted: ${errs[0].error}`, 'warning');
      else addToast('Submitted to Meta. Approval usually takes a few minutes.', 'success');
      await load();
    } catch (e) {
      addToast(e.response?.data?.error || 'Submit failed', 'error');
    } finally { setBusy(''); }
  };

  if (rows === null) return <p className="text-sm text-slate-500">Loading…</p>;
  const notSubmitted = rows.filter((r) => r.status === 'not_submitted').length;
  const label = Object.fromEntries(rows.map((r) => [r.kind, r.label]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 max-w-xl">
          Har appointment par patient ko apne aap WhatsApp jaata hai: confirmation, ek din pehle aur visit se pehle reminder,
          miss hone par rebook, visit ke baad feedback aur health check-in.
        </p>
        <button type="button" disabled={!!busy} onClick={() => submit(null)}
          className="px-4 py-2 rounded-xl text-xs font-black bg-primary text-white disabled:opacity-50">
          {busy === 'all' ? 'Submitting…' : notSubmitted ? `Submit ${notSubmitted} to Meta` : 'Check / resubmit all'}
        </button>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-white/5">
        {rows.map((r) => (
          <li key={r.kind} className="py-3 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">{r.label}</span>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${STATUS[r.status] || STATUS.not_submitted}`}>{r.status.replace('_', ' ')}</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">{r.body.replace(/\{\{\d\}\}/g, '…')}</p>
              {r.rejectedReason && <p className="text-xs text-red-600 mt-1">Meta: {r.rejectedReason}</p>}
            </div>
            {['rejected', 'not_submitted'].includes(r.status) && (
              <button type="button" disabled={!!busy} onClick={() => submit([r.kind], r.status === 'rejected')}
                className="shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-white/10 disabled:opacity-50">
                {busy === r.kind ? '…' : r.status === 'rejected' ? 'Resubmit' : 'Submit'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {recent.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Recent care messages</h3>
          <ul className="space-y-1">
            {recent.map((m) => (
              <li key={m._id} className="text-xs flex flex-wrap gap-x-3">
                <span className="text-slate-500 w-28">{fmt(m.sendAt)}</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{label[m.kind] || m.kind}</span>
                <span className="text-slate-500">{m.phone}</span>
                <span className={`font-bold ${SENT[m.status] || ''}`}>{m.status}{m.via ? ` (${m.via})` : ''}</span>
                {m.lastError && m.status !== 'sent' && <span className="text-slate-400">{m.lastError}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
