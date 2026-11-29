import { useCallback, useEffect, useRef, useState } from 'react';
import { getDashboard } from './adminApi';
import OwnerPicker from './OwnerPicker';
import { ProfitText } from './ProfitText';
import {
  MAX_RANGE_DAYS, addDays, btnGhost, cardClass, daySpan, errorMessage, formatInr, inputClass, istToday, monthOptions,
} from './format';

const SERIES = [
  { key: 'baseInr', label: 'Base cost', color: '#64748b' },
  { key: 'customerInr', label: 'Customer price', color: '#2563eb' },
  { key: 'profitInr', label: 'Profit', color: '#16a34a' },
];

// Lines share one axis that includes zero, so a negative profit day plots below the axis and its
// segment turns red. Previously a 0-based chart would clip losses.
function Trend({ days }) {
  if (!days?.length) return <p className="text-sm text-slate-500">No daily data for this range.</p>;
  const W = 600;
  const H = 160;
  const pad = 8;
  const vals = days.flatMap((d) => SERIES.map((s) => d[s.key] || 0));
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals, 0);
  const span = max - min || 1;
  const x = (i) => (days.length === 1 ? W / 2 : pad + (i * (W - 2 * pad)) / (days.length - 1));
  const y = (v) => pad + ((max - v) * (H - 2 * pad)) / span;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" role="img" aria-label="Daily trend" data-testid="trend">
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#cbd5e1" strokeDasharray="3 3" />
        {SERIES.map((s) => (
          <polyline key={s.key} fill="none" stroke={s.color} strokeWidth="2" points={days.map((d, i) => `${x(i)},${y(d[s.key] || 0)}`).join(' ')} />
        ))}
        {days.map((d, i) => (d.profitInr < 0 ? <circle key={d.day} cx={x(i)} cy={y(d.profitInr)} r="3" fill="#dc2626" data-testid="neg-point"><title>{`${d.day}: profit ${formatInr(d.profitInr)}`}</title></circle> : null))}
      </svg>
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        {SERIES.map((s) => <span key={s.key}><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: s.color }} />{s.label}</span>)}
        <span>{days[0].day} to {days[days.length - 1].day}</span>
      </div>
    </div>
  );
}

function Stat({ label, children, testId }) {
  return (
    <div className={cardClass}>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-lg font-black" data-testid={testId}>{children}</p>
    </div>
  );
}

export default function AdminDashboardPage() {
  const months = monthOptions();
  const [mode, setMode] = useState('month');
  const [month, setMonth] = useState(months[0]);
  const [custom, setCustom] = useState({ from: addDays(istToday(), -29), to: istToday() });
  const [owner, setOwner] = useState(null);
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const reqId = useRef(0);

  const rangeError = mode === 'range'
    ? (!custom.from || !custom.to || custom.from > custom.to ? 'Pick a valid range'
      : daySpan(custom.from, custom.to) > MAX_RANGE_DAYS ? `Range can be at most ${MAX_RANGE_DAYS} days` : '')
    : '';

  const load = useCallback(async () => {
    if (rangeError) return;
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    const params = mode === 'month' ? { month } : { from: custom.from, to: custom.to };
    if (owner) params.ownerId = owner.id;
    try {
      const { data } = await getDashboard(params);
      if (id === reqId.current) setState({ loading: false, data, error: '' });
    } catch (e) {
      if (id === reqId.current) setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load dashboard') }));
    }
  }, [mode, month, custom, owner, rangeError]);
  useEffect(() => { load(); }, [load]);

  const { data } = state;
  const t = data?.totals;
  const p = data?.projection;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-black">Dashboard</h1>
      <div className={`${cardClass} flex flex-wrap items-end gap-4 text-sm`}>
        <label>Month
          <select aria-label="Month" className={`${inputClass} block mt-1`} value={mode === 'month' ? month : ''} onChange={(e) => { if (e.target.value) { setMonth(e.target.value); setMode('month'); } }}>
            <option value="">Custom range</option>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label>From
          <input aria-label="From date" type="date" className={`${inputClass} block mt-1`} value={custom.from} onChange={(e) => { setCustom((c) => ({ ...c, from: e.target.value })); setMode('range'); }} />
        </label>
        <label>To
          <input aria-label="To date" type="date" className={`${inputClass} block mt-1`} value={custom.to} onChange={(e) => { setCustom((c) => ({ ...c, to: e.target.value })); setMode('range'); }} />
        </label>
        <div>
          <span className="block">Owner filter</span>
          {owner ? (
            <span className="inline-flex items-center gap-2 mt-1">{owner.name || 'Owner'} ••{owner.phoneLast4}
              <button type="button" className={btnGhost} onClick={() => setOwner(null)}>All owners</button></span>
          ) : <OwnerPicker onPick={setOwner} label="Filter by owner" />}
        </div>
      </div>
      {rangeError && <p role="alert" className="text-sm text-red-600">{rangeError}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={load}>Retry</button></p>}
      {state.loading && !data && <p className="text-sm text-slate-500">Loading...</p>}

      {data && (
        <>
          {data.baseMissingEvents > 0 && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {data.baseMissingEvents} events have no base cost; profit on these is overstated.
            </p>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Stat label="Base cost" testId="t-base">{formatInr(t.baseInr)}</Stat>
            <Stat label="Customer price" testId="t-customer">{formatInr(t.customerInr)}</Stat>
            <Stat label="Profit" testId="t-profit"><ProfitText value={t.profitInr} /></Stat>
            <Stat label="Manual cost" testId="t-mcost">{formatInr(t.manualCostInr)}</Stat>
            <Stat label="Manual revenue" testId="t-mrev">{formatInr(t.manualRevenueInr)}</Stat>
            <Stat label="Net profit" testId="t-net"><ProfitText value={t.netProfitInr} /></Stat>
          </div>

          {p && (
            <div className={cardClass} data-testid="projection">
              <h2 className="font-bold text-sm">Month-end projection <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">Estimate</span></h2>
              <p className="text-sm mt-1">
                Base {formatInr(p.baseInr)} · Price {formatInr(p.customerInr)} · Profit <ProfitText value={p.profitInr} />
                {p.confidence ? <span className="text-slate-500"> · {p.confidence} confidence</span> : null}
              </p>
            </div>
          )}

          <div className={cardClass}><h2 className="font-bold text-sm mb-2">Daily trend</h2><Trend days={data.byDay} /></div>

          <div className={`${cardClass} overflow-x-auto`}>
            <h2 className="font-bold text-sm mb-2">By component</h2>
            <table className="w-full text-sm text-left">
              <thead><tr className="text-xs text-slate-500"><th className="py-1">Component</th><th className="text-right">Base</th><th className="text-right">Customer price</th><th className="text-right">Profit</th></tr></thead>
              <tbody>
                {(data.byComponent || []).map((c) => (
                  <tr key={c.component} className="border-t border-slate-100">
                    <td className="py-1">{c.label || c.component}</td><td className="text-right">{formatInr(c.baseInr)}</td><td className="text-right">{formatInr(c.customerInr)}</td><td className="text-right"><ProfitText value={c.profitInr} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {[['Top owners by revenue', data.topOwners?.byRevenue], ['Top owners by profit', data.topOwners?.byProfit]].map(([title, rows]) => (
              <div key={title} className={cardClass}>
                <h2 className="font-bold text-sm mb-2">{title}</h2>
                {(rows || []).length === 0 ? <p className="text-sm text-slate-500">None</p> : (
                  <table className="w-full text-sm text-left">
                    <thead><tr className="text-xs text-slate-500"><th>Owner</th><th className="text-right">Price</th><th className="text-right">Profit</th></tr></thead>
                    <tbody>
                      {rows.map((o) => (
                        <tr key={o.ownerId} className="border-t border-slate-100"><td className="py-1">{o.name}</td><td className="text-right">{formatInr(o.customerInr)}</td><td className="text-right"><ProfitText value={o.profitInr} /></td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
