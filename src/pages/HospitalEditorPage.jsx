import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getHospital, createHospital, updateHospital, uploadHospitalMedia } from '../api';
import { useNotifications } from '../context/NotificationContext';
import BusinessTabs from '../components/BusinessTabs';
import DoctorsPanel from '../components/business/DoctorsPanel';
import AppointmentsPanel from '../components/business/AppointmentsPanel';
import ImagePicker from '../components/business/ImagePicker';
import CareTemplatesPanel from '../components/business/CareTemplatesPanel';
import SequencePanel from '../components/business/SequencePanel';

const card = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5 space-y-4';
const label = 'block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1';
const input = 'w-full p-2.5 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white';
const EMPTY = {
  name: '', type: 'hospital', about: '', address: { line: '', city: '', state: '', pincode: '', mapUrl: '' }, phones: [], emergencyNumber: '',
  email: '', website: '', opdHours: '', facilities: [], insurancePanels: [], coverImage: '', gallery: [],
  aiPrompt: '', aiEnabled: true, autoCallEnabled: true, autoWaEnabled: true,
  slotConfig: { defaultSlotMinutes: 15, bookingWindowDays: 14, minLeadMinutes: 30, reminderBeforeMinutes: 30, requireStaffConfirm: false },
};
const csv = (a) => (a || []).join(', ');
const fromCsv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

export default function HospitalEditorPage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { addToast } = useNotifications();
  const [h, setH] = useState(EMPTY);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const set = (k, v) => setH((x) => ({ ...x, [k]: v }));
  const setAddr = (k, v) => setH((x) => ({ ...x, address: { ...x.address, [k]: v } }));
  const setSlot = (k, v) => setH((x) => ({ ...x, slotConfig: { ...x.slotConfig, [k]: v } }));

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      const r = await getHospital(id);
      const d = r.data?.data || {};
      setH({ ...EMPTY, ...d, address: { ...EMPTY.address, ...(d.address || {}) }, slotConfig: { ...EMPTY.slotConfig, ...(d.slotConfig || {}) } });
      setDoctors(d.doctors || []);
    } catch { addToast('Could not load hospital', 'error'); }
    finally { setLoading(false); }
  }, [id, isNew, addToast]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!h.name.trim()) { addToast('Hospital name is required', 'error'); return; }
    setSaving(true);
    const { doctors: _d, entityKey: _k, _id, ownerId: _o, slug: _s, createdAt: _c, updatedAt: _u, __v, ...body } = h;
    try {
      if (isNew) {
        const r = await createHospital(body);
        addToast('Hospital saved. Now add doctors and their timings.', 'success');
        navigate(`/businesses/hospital/${r.data?.data?._id}`, { replace: true });
      } else {
        const r = await updateHospital(id, body);
        if (r.data?.notice) addToast(r.data.notice, 'info'); else addToast('Saved', 'success');
      }
    } catch (e) { addToast(e.response?.data?.error || 'Save failed', 'error'); }
    finally { setSaving(false); }
  };

  const upload = async (file, type) => {
    setUploading(type);
    try {
      const r = await uploadHospitalMedia(id, file, type);
      const url = r.data?.url;
      if (type === 'cover') set('coverImage', url);
      else if (type === 'gallery') setH((x) => ({ ...x, gallery: [...(x.gallery || []), url].slice(-10) }));
      addToast('Image uploaded', 'success');
    } catch (e) { addToast(e.response?.data?.error || 'Upload failed', 'error'); }
    finally { setUploading(''); }
  };
  const removeGallery = (url) => setH((x) => ({ ...x, gallery: (x.gallery || []).filter((g) => g !== url) }));

  if (loading) return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;

  const f = (k, title, opts = {}) => (
    <div>
      <label className={label} htmlFor={`h-${k}`}>{title}</label>
      <input id={`h-${k}`} className={input} value={opts.value ?? h[k] ?? ''} placeholder={opts.placeholder} onChange={(e) => (opts.onChange || ((v) => set(k, v)))(e.target.value)} />
    </div>
  );
  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 pb-28">
      <BusinessTabs active="hospital" />
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{isNew ? 'Add hospital' : h.name}</h1>

      <section className={card} aria-label="Hospital details">
        <h2 className="font-bold text-slate-900 dark:text-white">Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {f('name', 'Hospital / clinic name *')}
          <div>
            <label className={label} htmlFor="h-type">Type</label>
            <select id="h-type" className={input} value={h.type} onChange={(e) => set('type', e.target.value)}>
              <option value="hospital">Hospital</option><option value="multispecialty">Multi-speciality hospital</option><option value="clinic">Clinic</option><option value="diagnostic">Diagnostic centre</option>
            </select>
          </div>
          {f('line', 'Address', { value: h.address.line, onChange: (v) => setAddr('line', v) })}
          {f('city', 'City', { value: h.address.city, onChange: (v) => setAddr('city', v) })}
          {f('mapUrl', 'Google Maps link', { value: h.address.mapUrl, onChange: (v) => setAddr('mapUrl', v) })}
          {f('phones', 'Reception phone(s)', { value: csv(h.phones), onChange: (v) => set('phones', fromCsv(v)) })}
          {f('emergencyNumber', 'Emergency number')}
          {f('opdHours', 'OPD hours (shown)', { placeholder: 'Mon-Sat 9am-8pm' })}
          {f('facilities', 'Facilities', { value: csv(h.facilities), onChange: (v) => set('facilities', fromCsv(v)), placeholder: 'ICU, Lab, Pharmacy' })}
          {f('insurancePanels', 'Insurance / cashless', { value: csv(h.insurancePanels), onChange: (v) => set('insurancePanels', fromCsv(v)) })}
        </div>
        <div>
          <label className={label} htmlFor="h-about">About</label>
          <textarea id="h-about" rows={3} className={input} value={h.about} onChange={(e) => set('about', e.target.value)} />
        </div>
      </section>

      <section className={card} aria-label="Images">
        <h2 className="font-bold text-slate-900 dark:text-white">Images</h2>
        {isNew ? <p className="text-xs text-slate-500">Save the hospital first, then add a cover photo and gallery.</p> : (
          <div className="flex flex-wrap items-start gap-3">
            <div className="space-y-1">
              {h.coverImage && <img src={h.coverImage} alt="Cover" className="h-16 w-28 rounded-lg object-cover bg-slate-100" />}
              <ImagePicker label={h.coverImage ? 'Change cover' : 'Upload cover'} busy={uploading === 'cover'} onError={(m) => addToast(m, 'error')} onPick={(file) => upload(file, 'cover')} />
            </div>
            {(h.gallery || []).map((g) => (
              <div key={g} className="relative">
                <img src={g} alt="" className="h-16 w-16 rounded-lg object-cover bg-slate-100" />
                <button type="button" aria-label="Remove photo" onClick={() => removeGallery(g)} className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-white shadow text-slate-500 text-xs">×</button>
              </div>
            ))}
            {(h.gallery || []).length < 10 && <ImagePicker label="Add photo" busy={uploading === 'gallery'} onError={(m) => addToast(m, 'error')} onPick={(file) => upload(file, 'gallery')} />}
          </div>
        )}
        <p className="text-xs text-slate-500">The cover photo is used as the header image of WhatsApp messages. Press Save after removing a photo.</p>
      </section>

      <section className={card} aria-label="AI settings">
        <h2 className="font-bold text-slate-900 dark:text-white">AI calls and WhatsApp</h2>
        <div>
          <label className={label} htmlFor="h-prompt">Business prompt for this hospital's patients (adds to your main AI Voice prompt for healthcare)</label>
          <textarea id="h-prompt" rows={4} className={input} value={h.aiPrompt || ''} placeholder="e.g. Be gentle and brief. Mention free parking and cashless insurance. Push morning OPD slots."
            onChange={(e) => set('aiPrompt', e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-4">
          {[['aiEnabled', 'AI on'], ['autoCallEnabled', 'AI call new leads'], ['autoWaEnabled', 'WhatsApp messages']].map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={h[k] !== false} onChange={(e) => set(k, e.target.checked)} />{l}</label>
          ))}
        </div>
        <p className="text-xs text-slate-500">The AI books appointments only in free slots of your doctors, then the patient gets a WhatsApp confirmation.</p>
      </section>

      <section className={card} aria-label="Slot settings">
        <h2 className="font-bold text-slate-900 dark:text-white">Appointment slots</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="h-slot">Slot length</label>
            <select id="h-slot" className={input} value={h.slotConfig.defaultSlotMinutes} onChange={(e) => setSlot('defaultSlotMinutes', Number(e.target.value))}>
              {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="h-window">Book up to (days ahead)</label>
            <input id="h-window" type="number" min="1" max="90" className={input} value={h.slotConfig.bookingWindowDays} onChange={(e) => setSlot('bookingWindowDays', Number(e.target.value) || 14)} />
          </div>
          <div>
            <label className={label} htmlFor="h-remind">Reminder before visit</label>
            <select id="h-remind" className={input} value={h.slotConfig.reminderBeforeMinutes} onChange={(e) => setSlot('reminderBeforeMinutes', Number(e.target.value))}>
              {[30, 60, 120].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!h.slotConfig.requireStaffConfirm} onChange={(e) => setSlot('requireStaffConfirm', e.target.checked)} />Staff confirms AI bookings (else AI bookings are confirmed at once)</label>
        <p className="text-xs text-slate-500">Changing the slot length changes only future free slots. Booked appointments keep their time.</p>
      </section>

      {!isNew && (
        <>
          <section className={card} aria-label="Doctors">
            <h2 className="font-bold text-slate-900 dark:text-white">Doctors</h2>
            <DoctorsPanel hospitalId={id} doctors={doctors} onChanged={load} />
          </section>
          <section className={card} aria-label="Appointments">
            <h2 className="font-bold text-slate-900 dark:text-white">Appointments</h2>
            <AppointmentsPanel hospitalId={id} doctors={doctors} />
          </section>
          <section className={card} aria-label="Care messages">
            <h2 className="font-bold text-slate-900 dark:text-white">Patient care messages (WhatsApp)</h2>
            <CareTemplatesPanel hospitalId={id} />
          </section>
          {h.entityKey && (
            <section className={card} aria-label="Marketing sequence">
              <h2 className="font-bold text-slate-900 dark:text-white">Marketing sequence for new leads</h2>
              <SequencePanel entityKey={h.entityKey} />
            </section>
          )}
        </>
      )}

      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-t border-slate-200 dark:border-white/10 p-3 flex justify-end gap-2">
        <button type="button" onClick={() => navigate('/businesses/hospital')} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10">Back</button>
        <button type="button" disabled={saving} onClick={save} className="px-5 py-2 rounded-xl text-xs font-black bg-primary text-white disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
      </div>
    </div>
  );
}
