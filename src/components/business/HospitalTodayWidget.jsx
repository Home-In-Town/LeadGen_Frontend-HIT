import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getHospitalDashboard } from '../../api';

const time = (d) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d));

// Dashboard card: today's appointments + free slots per doctor. Renders nothing for owners without hospitals.
export default function HospitalTodayWidget() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    try {
      Promise.resolve(getHospitalDashboard()).then((r) => { if (alive) setData(r?.data?.data || null); }).catch(() => {});
    } catch { /* optional widget: never break the dashboard */ }
    return () => { alive = false; };
  }, []);
  if (!data || !(data.hospitals || []).length) return null;
  const t = data.totals || {};
  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5 space-y-3" aria-label="Today's appointments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900 dark:text-white">Today&apos;s appointments</h2>
        <span className="text-xs text-slate-500">{t.booked || 0} booked · {t.completed || 0} done · {t.noShow || 0} no-show · {t.freeSlots || 0} free slots</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {(data.doctors || []).map((d) => (
          <div key={d.doctorId} className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <b className="text-sm text-slate-900 dark:text-white truncate">Dr. {d.name}</b>
              <span className="text-[11px] text-slate-500">{d.booked} booked · {d.freeSlots.length} free</span>
            </div>
            <div className="mt-2 space-y-1">
              {d.appointments.slice(0, 4).map((a) => (
                <div key={a._id} className="flex items-center gap-2 text-xs">
                  <span className="w-16 font-bold">{time(a.startAt)}</span>
                  <span className="flex-1 truncate">{a.token ? `#${a.token} ` : ''}{a.patient?.name}</span>
                  <span className="uppercase text-[10px] text-slate-500">{a.status}</span>
                </div>
              ))}
              {!d.appointments.length && <p className="text-xs text-slate-400">No bookings yet.</p>}
              {d.freeSlots.length > 0 && <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Next free: {d.freeSlots.slice(0, 3).map(time).join(', ')}</p>}
            </div>
          </div>
        ))}
      </div>
      <Link to="/businesses/hospital" className="text-xs font-bold text-primary">Manage hospitals</Link>
    </section>
  );
}
