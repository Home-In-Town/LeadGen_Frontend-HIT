const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const input = 'p-1.5 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-lg text-xs text-slate-900 dark:text-white';

// Doctor's weekly timings: per day, one or more sessions (start-end, in-clinic or video).
export default function WeeklyScheduleEditor({ weekly, onChange }) {
  const byDay = new Map((weekly || []).map((w) => [w.day, w.sessions || []]));
  const emit = (map) => onChange([...map.entries()].filter(([, s]) => s.length).map(([day, sessions]) => ({ day, sessions })));
  const setDay = (day, sessions) => { const m = new Map(byDay); m.set(day, sessions); emit(m); };
  const copyMonToWeekdays = () => { const m = new Map(byDay); const mon = byDay.get(1) || []; [2, 3, 4, 5, 6].forEach((d) => m.set(d, mon.map((s) => ({ ...s })))); emit(m); };

  return (
    <div className="space-y-2">
      {DAYS.map((name, day) => {
        const sessions = byDay.get(day) || [];
        return (
          <div key={day} className="flex flex-wrap items-center gap-2" data-testid={`day-${day}`}>
            <span className="w-10 text-xs font-bold text-slate-600 dark:text-slate-300">{name}</span>
            {sessions.length === 0 && <span className="text-xs text-slate-400">Off</span>}
            {sessions.map((s, i) => (
              <span key={i} className="flex items-center gap-1">
                <input aria-label={`${name} session ${i + 1} start`} type="time" className={input} value={s.start} onChange={(e) => setDay(day, sessions.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span className="text-xs">-</span>
                <input aria-label={`${name} session ${i + 1} end`} type="time" className={input} value={s.end} onChange={(e) => setDay(day, sessions.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <select aria-label={`${name} session ${i + 1} mode`} className={input} value={s.mode || 'in_clinic'} onChange={(e) => setDay(day, sessions.map((x, j) => (j === i ? { ...x, mode: e.target.value } : x)))}>
                  <option value="in_clinic">Clinic</option><option value="video">Video</option>
                </select>
                <button type="button" className="text-xs text-red-600 px-1" aria-label={`Remove ${name} session ${i + 1}`} onClick={() => setDay(day, sessions.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
            <button type="button" className="text-xs font-bold text-primary" onClick={() => setDay(day, [...sessions, { start: '10:00', end: '13:00', mode: 'in_clinic' }])}>+ session</button>
          </div>
        );
      })}
      <button type="button" className="text-xs font-bold text-slate-500 underline" onClick={copyMonToWeekdays}>Copy Monday to Tue-Sat</button>
    </div>
  );
}
