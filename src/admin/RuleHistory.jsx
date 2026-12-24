import { describeRule, formatDateTime, unitText } from './format';

export function RuleHistory({ rows }) {
  if (!rows?.length) return <p className="text-sm text-slate-500">No rules yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead><tr className="text-slate-500"><th className="py-1 pr-2">Component</th><th className="pr-2">Scope</th><th className="pr-2">Rule</th><th className="pr-2">Effective</th><th className="pr-2">Set by</th><th>Note</th></tr></thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.ruleId} className="border-t border-slate-100 align-top">
              <td className="py-1 pr-2">{h.component}{h.subKey ? ` / ${h.subKey}` : ''}</td>
              <td className="pr-2">{h.scope === 'owner' ? (h.ownerLabel || 'owner') : h.scope === 'agency' ? 'agency' : 'global'}</td>
              <td className="pr-2">{describeRule(h)}</td>
              <td className="pr-2">{formatDateTime(h.effectiveFrom)}</td>
              <td className="pr-2">{h.createdBy}<span className="block text-slate-400">{formatDateTime(h.createdAt)}</span></td>
              <td>{h.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BaseRows({ rows }) {
  if (!rows?.length) return <span className="text-slate-400">no base price</span>;
  return rows.map((b, i) => (
    <div key={i} className="text-xs">
      <span className="text-slate-500">{b.provider}{b.variant ? ` ${b.variant}` : ''}</span>{' '}
      {b.baseUnitInr == null ? <span className="text-amber-700">base missing</span> : <b>{unitText(b.baseUnitInr)}</b>}
      {b.source ? <span className="text-slate-400"> · {b.source}</span> : null}
    </div>
  ));
}

