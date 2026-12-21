import { useCallback, useEffect, useState } from 'react';
import { listAppointments, getDoctorSlots, bookAppointment, setAppointmentStatus } from '../../api';
import { useNotifications } from '../../context/NotificationContext';

const input = 'p-2 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-lg text-sm text-slate-900 dark:text-white';
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const time = (d) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d));
const NEXT = { booked: ['confirmed', 'checked_in', 'cancelled'], confirmed: ['checked_in', 'no_show', 'cancelled'], checked_in: ['completed', 'no_show'] };

// Day view: pick doctor + date, see free slots (system computed) and bookings; book / check-in / complete.
export default function AppointmentsPanel({ hospitalId, doctors }) {
  const { addToast } = useNotifications();
  const active = (doctors || []).filter((d) => d.isActive !== false);
  const [doctorId, setDoctorId] = useState(active[0]?._id || '');
  const [date, setDate] = useState(todayIST());
  const [slots, setSlots] = useState([]);
  const [appts, setAppts] = useState([]);
  const [pick, setPick] = useState(null);
  const [patient, setPatient] = useState({ name: '', phone: '', reason: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!doctorId) return;
    const [s, a] = await Promise.allSettled([
      getDoctorSlots(doctorId, { date, days: 1 }),
      listAppointments({ hospitalId, doctorId, from: date, to: date }),
    ]);
    setSlots(s.status === 'fulfilled' ? (s.value.data?.data?.[0]?.slots || []) : []);
    setAppts(a.status === 'fulfilled' ? (a.value.data?.data || []) : []);
  }, [doctorId, date, hospitalId]);
  useEffect(() => { load(); }, [load]);

  const book = async () => {
    if (!patient.name.trim() || patient.phone.replace(/\D/g, '').length < 10) { addToast('Patient name and 10-digit phone required', 'error'); return; }
    setBusy(true);
    try {
      await bookAppointment({ doctorId, startAt: pick, patient, source: 'manual', idempotencyKey: `ui:${doctorId}:${pick}:${patient.phone}` });
      addToast('Appointment booked', 'success'); setPick(null); setPatient({ name: '', phone: '', reason: '' }); load();
    } catch (e) {
      addToast(e.response?.data?.message || e.response?.data?.error || 'Slot not available', 'error'); load();
    } finally { setBusy(false); }
  };
  const move = async (a, status) => {
    try { await setAppointmentStatus(a._id, status); load(); } catch (e) { addToast(e.response?.data?.message || 'Could not update', 'error'); }
  };

  if (!active.length) return <p className="text-sm text-slate-500">Add a doctor with weekly timings to see slots.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Doctor" className={input} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
          {active.map((d) => <option key={d._id} value={d._id}>Dr. {d.name}</option>)}
        </select>
        <input aria-label="Date" type="date" className={input} value={date} min={todayIST()} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div>
        <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Free slots ({slots.length})</p>
        <div className="flex flex-wrap gap-1.5">
          {slots.length === 0 && <span className="text-xs text-slate-400">No free slot on this day.</span>}
          {slots.map((s) => (
            <button key={s.startAt} type="button" onClick={() => setPick(s.startAt)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${pick === s.startAt ? 'bg-primary text-white border-primary' : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'}`}>{time(s.startAt)}</button>
          ))}
        </div>
      </div>
      {pick && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-primary/30 p-3">
          <span className="text-xs font-bold">Book {time(pick)}:</span>
          <input aria-label="Patient name" className={input} placeholder="Patient name" value={patient.name} onChange={(e) => setPatient({ ...patient, name: e.target.value })} />
          <input aria-label="Patient phone" className={input} placeholder="Phone" value={patient.phone} onChange={(e) => setPatient({ ...patient, phone: e.target.value })} />
          <input aria-label="Reason for visit" className={input} placeholder="Reason (optional)" value={patient.reason} onChange={(e) => setPatient({ ...patient, reason: e.target.value })} />
          <button type="button" disabled={busy} onClick={book} className="px-3 py-2 rounded-lg text-xs font-black bg-primary text-white disabled:opacity-50">{busy ? 'Booking...' : 'Book'}</button>
        </div>
      )}
      <div>
        <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Appointments ({appts.length})</p>
        {appts.map((a) => (
          <div key={a._id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-white/5 py-2 text-sm">
            <b className="w-20">{time(a.startAt)}</b>
            <span className="flex-1 min-w-0 truncate">{a.token ? `#${a.token} ` : ''}{a.patient?.name} <span className="text-xs text-slate-400">{a.patient?.phone} · {a.source}</span></span>
            <span className="text-[10px] font-bold uppercase text-slate-500">{a.status}</span>
            {(NEXT[a.status] || []).map((s) => <button key={s} type="button" className="text-xs font-bold text-primary" onClick={() => move(a, s)}>{s.replace('_', ' ')}</button>)}
          </div>
        ))}
      </div>
    </div>
  );
}
