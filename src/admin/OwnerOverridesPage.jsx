import { useCallback, useEffect, useState } from 'react';
import { getOwnerOverrides, getPricing } from './adminApi';
import OwnerPicker from './OwnerPicker';
import RuleForm from './RuleForm';
import { RuleHistory } from './RuleHistory';
import { btnGhost, cardClass, describeRule, errorMessage, formatDateTime } from './format';

export default function OwnerOverridesPage() {
  const [owner, setOwner] = useState(null);
  const [detail, setDetail] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  // The component list comes from the global pricing response so there is one source of labels and units.
  useEffect(() => {
    let alive = true;
    getPricing().then((r) => alive && setCatalog(r.data.components || [])).catch((e) => alive && setError(errorMessage(e)));
    return () => { alive = false; };
  }, []);

  const load = useCallback(async (id) => {
    try {
      const { data } = await getOwnerOverrides(id);
      setDetail(data);
      setError('');
    } catch (e) {
      setError(errorMessage(e, 'Could not load overrides'));
    }
  }, []);

  const pick = (o) => { setOwner(o); setDetail(null); setEditing(null); load(o.id); };
  const currentFor = (c) => (detail?.overrides || []).find((r) => r.component === c.component && (r.subKey || '') === c.subKey);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Per-owner overrides</h1>
      <OwnerPicker onPick={pick} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {owner && (
        <div className={cardClass}>
          <h2 className="font-bold">{owner.name || 'Owner'} ••{owner.phoneLast4}</h2>
          <p className="text-xs text-slate-500 mb-2">Overrides the global rule for this owner only</p>
          <table className="w-full text-sm text-left">
            <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Component</th><th className="pr-3">Owner rule</th><th className="pr-3">Effective</th><th /></tr></thead>
            <tbody>
              {catalog.map((c) => {
                const r = currentFor(c);
                return (
                  <tr key={`${c.component}:${c.subKey}`} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3">{c.label}</td>
                    <td className="pr-3">{r ? describeRule(r) : <span className="text-slate-400">uses global rule</span>}</td>
                    <td className="pr-3 text-xs">{r ? formatDateTime(r.effectiveFrom) : ''}</td>
                    <td><button type="button" className={btnGhost} onClick={() => setEditing(c)}>Set rule</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {editing && (
            <RuleForm
              key={`${owner.id}:${editing.component}:${editing.subKey}`}
              scope="owner" ownerId={owner.id} row={editing}
              onClose={() => setEditing(null)} onSaved={() => load(owner.id)}
            />
          )}
          <h3 className="font-bold text-sm mt-4 mb-2">History for this owner</h3>
          <RuleHistory rows={detail?.history} />
        </div>
      )}
    </div>
  );
}
