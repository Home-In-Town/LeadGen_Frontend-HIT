import { STATUS_CLASSES, STATUS_LABELS } from './format';
export default function StatusPill({ status }) {
  return <span data-testid="status-pill" className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLASSES[status] || 'bg-slate-100 text-slate-700'}`}>{STATUS_LABELS[status] || status}</span>;
}