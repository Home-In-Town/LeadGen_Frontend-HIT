import { useEffect, useState } from 'react';
import { createDoctor, updateDoctor, deleteDoctor, getSpecialties } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import WeeklyScheduleEditor from './WeeklyScheduleEditor';

const input = 'w-full p-2 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-lg text-sm text-slate-900 dark:text-white';
const BLANK = { name: '', specialties: [], qualification: '', experienceYears: '', languages: [], consultation: { inClinicFee: '', videoEnabled: false, videoFee: '', followUpValidDays: 7 }, slotMinutesOverride: '', maxPerSlot: 1, prepNotes: '', schedule: { weekly: [] } };
const csv = (a) => (a || []).join(', ');
const fromCsv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

function DoctorForm({ initial, specialties, onSave, onCancel, saving }) {
  const [d, setD] = useState({ ...BLANK, ...initial, consultation: { ...BLANK.consultation, ...(initial?.consultation || {}) } });
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const setFee = (k, v) => setD((x) => ({ ...x, consultation: { ...x.consultation, [k]: v } }));
  return (
    <div className="rounded-xl border border-primary/30 p-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <input aria-label="Doctor name" className={input} placeholder="Doctor name *" value={d.name} onChange={(e) => set('name', e.target.value)} />
        <input aria-label="Qualification" className={input} placeholder="Qualification, e.g. MBBS, MD" value={d.qualification} onChange={(e) => set('qualification', e.target.value)} />
        <div>
          <input aria-label="Specialties" list="specialty-list" className={input} placeholder="Speciality (comma for more)" value={csv(d.specialties)} onChange={(e) => set('specialties', fromCsv(e.target.value))} />
          <datalist id="specialty-list">{specialties.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <input aria-label="Experience years" type="number" min="0" className={input} placeholder="Experience (years)" value={d.experienceYears ?? ''} onChange={(e) => set('experienceYears', e.target.value === '' ? '' : Number(e.target.value))} />
        <input aria-label="Consultation fee" type="number" min="0" className={input} placeholder="Clinic fee ₹" value={d.consultation.inClinicFee ?? ''} onChange={(e) => setFee('inClinicFee', e.target.value === '' ? '' : Number(e.target.value))} />
        <input aria-label="Languages" className={input} placeholder="Languages: Hindi, Marathi, English" value={csv(d.languages)} onChange={(e) => set('languages', fromCsv(e.target.value))} />
        <select aria-label="Slot length" className={input} value={d.slotMinutesOverride ?? ''} onChange={(e) => set('slotMinutesOverride', e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Slot: hospital default</option>
          {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min slots</option>)}
        </select>
        <input aria-label="Patients per slot" type="number" min="1" max="10" className={input} value={d.maxPerSlot} onChange={(e) => set('maxPerSlot', Math.max(1, Number(e.target.value) || 1))} />
      </div>
      <input aria-label="Preparation notes" className={input} placeholder="Prep note for reminders, e.g. come fasting" value={d.prepNotes} onChange={(e) => set('prepNotes', e.target.value)} />
      <div>
        <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Weekly timings</p>
        <WeeklyScheduleEditor weekly={d.schedule?.weekly || []} onChange={(w) => set('schedule', { weekly: w })} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 dark:border-white/10" onClick={onCancel}>Cancel</button>
        <button type="button" disabled={saving} className="px-3 py-1.5 rounded-lg text-xs font-black bg-primary text-white disabled:opacity-50" onClick={() => onSave(d)}>{saving ? 'Saving...' : 'Save doctor'}</button>
      </div>
    </div>
  );
}

const clean = (d) => ({
  ...d,
  experienceYears: d.experienceYears === '' ? undefined : d.experienceYears,
  slotMinutesOverride: d.slotMinutesOverride === '' ? null : d.slotMinutesOverride,
  consultation: Object.fromEntries(Object.entries(d.consultation || {}).filter(([, v]) => v !== '')),
});

// Doctors of one hospital: list, add, edit (fee, speciality, weekly timings), remove.
export default function DoctorsPanel({ hospitalId, doctors, onChanged }) {
  const { addToast } = useNotifications();
  const [specialties, setSpecialties] = useState([]);
  const [editing, setEditing] = useState(null);   // 'new' | doctorId | null
  const [saving, setSaving] = useState(false);
  useEffect(() => { getSpecialties().then((r) => setSpecialties(r.data?.data || [])).catch(() => {}); }, []);

  const save = async (d) => {
    if (!d.name.trim() || !(d.specialties || []).length) { addToast('Doctor name and speciality are required', 'error'); return; }
    setSaving(true);
    try {
      if (editing === 'new') await createDoctor(hospitalId, clean(d)); else await updateDoctor(editing, clean(d));
      setEditing(null); addToast('Doctor saved', 'success'); onChanged();
    } catch (e) { addToast(e.response?.data?.error || 'Could not save doctor', 'error'); }
    finally { setSaving(false); }
  };
  const remove = async (doc) => {
    if (!window.confirm(`Remove Dr. ${doc.name}?`)) return;
    try { await deleteDoctor(doc._id); onChanged(); } catch (e) { addToast(e.response?.data?.error || 'Could not remove', 'error'); }
  };

  const active = (doctors || []).filter((d) => d.isActive !== false);
  return (
    <div className="space-y-3">
      {active.map((doc) => (editing === doc._id
        ? <DoctorForm key={doc._id} initial={doc} specialties={specialties} saving={saving} onSave={save} onCancel={() => setEditing(null)} />
        : (
          <div key={doc._id} className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3">
            <span className="material-symbols-outlined text-primary">stethoscope</span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm text-slate-900 dark:text-white">Dr. {doc.name}</b>
              <span className="text-xs text-slate-500">{(doc.specialties || []).join(', ')}{doc.consultation?.inClinicFee ? ` · ₹${doc.consultation.inClinicFee}` : ''} · {(doc.schedule?.weekly || []).length} day(s)/week</span>
            </span>
            <button type="button" className="text-xs font-bold text-primary" onClick={() => setEditing(doc._id)}>Edit</button>
            <button type="button" className="text-xs font-bold text-red-600" onClick={() => remove(doc)}>Remove</button>
          </div>
        )))}
      {editing === 'new'
        ? <DoctorForm initial={BLANK} specialties={specialties} saving={saving} onSave={save} onCancel={() => setEditing(null)} />
        : <button type="button" className="inline-flex items-center gap-1 text-xs font-bold text-primary" onClick={() => setEditing('new')}><span className="material-symbols-outlined text-base">add</span>Add doctor</button>}
    </div>
  );
}
