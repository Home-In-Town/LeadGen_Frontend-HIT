import { useCallback, useEffect, useState } from 'react';
import { getPricing } from './adminApi';
import RuleForm from './RuleForm';
import { ProfitUnit } from './ProfitText';
import { RuleHistory, BaseRows } from './RuleHistory';
import { cardClass, describeRule, errorMessage, formatDateTime, btnGhost } from './format';

export default function PricingPage() {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await getPricing();
      setState({ loading: false, data, error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load pricing') }));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const { data } = state;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Pricing</h1>
      <p className="text-sm text-slate-600">Base rate is what we pay. The sell rule is what customers are charged. Profit per unit is sell minus base.</p>
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {data && (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500">
              <th className="py-1 pr-3">Component</th><th className="pr-3">Base rate (source)</th><th className="pr-3">Current sell rule</th><th className="pr-3">Effective</th><th className="pr-3">Profit per unit</th><th />
            </tr></thead>
            <tbody>
              {data.components.map((c) => {
                const key = `${c.component}:${c.subKey}`;
                const rows = c.baseRows || [];
                return (
                  <tr key={key} className="border-t border-slate-100 align-top" data-testid={`row-${key}`}>
                    <td className="py-2 pr-3"><b>{c.label}</b><span className="block text-xs text-slate-500">{c.unit}</span></td>
                    <td className="pr-3"><BaseRows rows={rows} /></td>
                    <td className="pr-3">
                      {describeRule(c.current)}
                      {(c.upcoming || []).map((u) => (
                        <span key={u.ruleId} className="block text-xs text-slate-500">Upcoming: {describeRule(u)} from {formatDateTime(u.effectiveFrom)}</span>
                      ))}
                      {c.component === 'infra' && c.infraAppliesFrom && <span className="block text-xs text-slate-500">Applies from {formatDateTime(c.infraAppliesFrom)}</span>}
                    </td>
                    <td className="pr-3 text-xs">{c.current ? formatDateTime(c.current.effectiveFrom) : ''}</td>
                    <td className="pr-3">{rows.length ? rows.map((b, i) => <div key={i}><ProfitUnit value={b.profitUnitInr} /></div>) : <span className="text-slate-400">n/a</span>}</td>
                    <td><button type="button" className={btnGhost} onClick={() => setEditing(c)}>Edit</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <RuleForm
          key={`${editing.component}:${editing.subKey}`}
          scope="global" row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => load()}
        />
      )}
      {data && (
        <div className={cardClass}>
          <h2 className="font-bold text-sm mb-2">Rule history (latest 50)</h2>
          <RuleHistory rows={data.history} />
        </div>
      )}
    </div>
  );
}
