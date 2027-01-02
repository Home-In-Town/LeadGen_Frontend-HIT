import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getProduct, createProduct, updateProduct, uploadProductMedia,
  generateProductTemplates, listProductTemplates, syncProductTemplates, retryProductTemplate, editProductTemplate,
} from '../api';
import { useNotifications } from '../context/NotificationContext';
import BusinessTabs from '../components/BusinessTabs';
import ServiceItemsEditor from '../components/business/ServiceItemsEditor';
import EntityTemplatesPanel from '../components/business/EntityTemplatesPanel';
import ImagePicker from '../components/business/ImagePicker';
import LinkedAdCampaigns from '../components/business/LinkedAdCampaigns';
import { AGENCY_CATEGORIES, PRODUCT_CATEGORIES } from '../config/businessCategories';

const card = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5 space-y-4';
const label = 'block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1';
const input = 'w-full p-2.5 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20';

export { AGENCY_CATEGORIES, PRODUCT_CATEGORIES };

const EMPTY = {
  name: '', agencyName: '', category: '', description: '', location: '', website: '', phone: '', workingHours: '',
  targetAudience: '', usp: '', previousResults: '', clientsServed: '', certifications: '', pricing: '',
  serviceItems: [], aiPrompt: '', aiEnabled: true, autoCallEnabled: true, autoWaEnabled: true,
};

function Field({ name, title, form, set, textarea, placeholder, max }) {
  const Tag = textarea ? 'textarea' : 'input';
  return (
    <div>
      <label className={label} htmlFor={`f-${name}`}>{title}</label>
      <Tag id={`f-${name}`} className={input} rows={textarea ? 3 : undefined} value={form[name] ?? ''} maxLength={max}
        placeholder={placeholder} onChange={(e) => set(name, e.target.value)} />
    </div>
  );
}

export default function ProductEditorPage() {
  const { type = 'agency', id } = useParams();
  const isNew = !id || id === 'new';
  const isAgency = type === 'agency';
  const navigate = useNavigate();
  const { addToast } = useNotifications();
  const [form, setForm] = useState({ ...EMPTY, category: isAgency ? 'digital_marketing' : 'ecommerce' });
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [tplBusy, setTplBusy] = useState('');
  const [pendingCover, setPendingCover] = useState(null);     // picked before first save
  const [pendingGallery, setPendingGallery] = useState([]);
  const [uploading, setUploading] = useState('');   // 'cover' | 'gallery'
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const loadTemplates = useCallback(async () => {
    if (isNew) return;
    try { const r = await listProductTemplates(id); setTemplates(r.data?.templates || []); } catch { /* panel shows empty */ }
  }, [id, isNew]);

  useEffect(() => {
    if (isNew) return;
    let alive = true;
    getProduct(id).then((r) => { if (alive) setForm({ ...EMPTY, ...(r.data?.product || {}) }); })
      .catch(() => addToast('Could not load', 'error'))
      .finally(() => alive && setLoading(false));
    loadTemplates();
    return () => { alive = false; };
  }, [id, isNew, addToast, loadTemplates]);

  const save = async () => {
    if (!form.name.trim()) { addToast('Name is required', 'error'); return; }
    if (form.website && !/^https?:\/\//i.test(form.website)) { addToast('Website must start with https://', 'error'); return; }
    setSaving(true);
    const body = { ...form, serviceItems: (form.serviceItems || []).filter((s) => s.name?.trim()) };
    try {
      if (isNew) {
        const r = await createProduct(body);
        const newId = r.data?.product?._id;
        // Images chosen before the first save are uploaded now.
        let failed = 0;
        if (pendingCover) await uploadProductMedia(newId, pendingCover, 'cover').catch(() => { failed++; });
        for (const f of pendingGallery) await uploadProductMedia(newId, f, 'gallery').catch(() => { failed++; });
        addToast(failed ? `Saved, but ${failed} image(s) failed. Add them again from this page.` : 'Saved. Next: generate WhatsApp templates.', failed ? 'error' : 'success');
        navigate(`/businesses/${type}/${newId}`, { replace: true });
      } else {
        const r = await updateProduct(id, body);
        setForm({ ...EMPTY, ...(r.data?.product || {}) });
        addToast('Saved', 'success');
      }
    } catch (e) {
      addToast(e.response?.data?.error || 'Save failed', 'error');
    } finally { setSaving(false); }
  };

  const runTpl = async (what, fn) => {
    setTplBusy(what);
    try { const r = await fn(); if (r?.data?.error) addToast(r.data.error, 'error'); await loadTemplates(); }
    catch (e) { addToast(e.response?.data?.error || e.response?.data?.message || 'Template action failed', 'error'); }
    finally { setTplBusy(''); }
  };

  const editTpl = async (kind, body) => {
    setTplBusy(`edit:${kind}`);
    try {
      await editProductTemplate(id, kind, body);
      addToast('Submitted to Meta for approval', 'success');
      await loadTemplates();
      return true;
    } catch (e) {
      addToast(e.response?.data?.error || 'Resubmit failed', 'error');
      return false;
    } finally { setTplBusy(''); }
  };

  const onCover = async (file) => {
    if (!file) return;
    setUploading('cover');
    try { const r = await uploadProductMedia(id, file, 'cover'); set('coverImage', r.data?.url || ''); addToast('Image uploaded', 'success'); }
    catch (e) { addToast(e.response?.data?.error || 'Upload failed', 'error'); }
    finally { setUploading(''); }
  };
  const onGallery = async (file) => {
    if (!file) return;
    setUploading('gallery');
    try { const r = await uploadProductMedia(id, file, 'gallery'); set('galleryImages', [...(form.galleryImages || []), r.data?.url].filter(Boolean).slice(-5)); addToast('Image added', 'success'); }
    catch (e) { addToast(e.response?.data?.error || 'Upload failed', 'error'); }
    finally { setUploading(''); }
  };

  if (loading) return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;

  const baseCats = isAgency ? AGENCY_CATEGORIES : PRODUCT_CATEGORIES;
  // A business opened from the other tab still shows its own category.
  const cats = !form.category || baseCats.some(([v]) => v === form.category)
    ? baseCats : [...baseCats, ...[...AGENCY_CATEGORIES, ...PRODUCT_CATEGORIES].filter(([v]) => v === form.category)];
  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 pb-28">
      <BusinessTabs active={type} />
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{isNew ? (isAgency ? 'Add agency' : 'Add product') : (form.agencyName || form.name)}</h1>

      <section className={card} aria-label="Details">
        <h2 className="font-bold text-slate-900 dark:text-white">Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="name" title={isAgency ? 'Agency name *' : 'Product name *'} form={form} set={set} max={100} />
          {isAgency && <Field name="agencyName" title="Brand / legal name" form={form} set={set} max={120} placeholder="e.g. dConsumerI MediaTech Pvt. Ltd." />}
          <div>
            <label className={label} htmlFor="f-category">Category</label>
            <select id="f-category" className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
              {cats.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <Field name="location" title="City / area" form={form} set={set} max={200} />
          <Field name="website" title="Website (template buttons open this)" form={form} set={set} max={300} placeholder="https://" />
          <Field name="phone" title="Phone" form={form} set={set} max={20} />
          <Field name="workingHours" title="Working hours" form={form} set={set} max={100} />
        </div>
        <Field name="description" title="About (what you do)" form={form} set={set} textarea max={500} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="targetAudience" title="Who it is for" form={form} set={set} textarea max={300} />
          <Field name="usp" title="Why choose us" form={form} set={set} textarea max={500} />
          <Field name="previousResults" title="Results so far" form={form} set={set} textarea max={500} />
          <Field name="clientsServed" title="Clients (names)" form={form} set={set} textarea max={200} />
        </div>
      </section>

      <section className={card} aria-label="Images">
        <h2 className="font-bold text-slate-900 dark:text-white">Images (WhatsApp template headers)</h2>
        <p className="text-xs text-slate-500">JPG or PNG, up to 5 MB. Click the box or drop an image on it. The cover heads the first template; gallery photos rotate across the other templates. Add or remove images any time.</p>
        <div>
          <p className={label}>Cover image</p>
          <div className="flex flex-wrap items-center gap-3">
            {(form.coverImage || pendingCover) && <img src={pendingCover ? URL.createObjectURL(pendingCover) : form.coverImage} alt="Cover" className="h-16 w-28 rounded-lg object-cover" />}
            <ImagePicker label={form.coverImage || pendingCover ? 'Change cover' : 'Upload cover'} busy={uploading === 'cover'} onError={(m) => addToast(m, 'error')}
              onPick={(f) => (isNew ? setPendingCover(f) : onCover(f))} />
          </div>
        </div>
        <div>
          <p className={label}>Gallery ({(form.galleryImages || []).length + pendingGallery.length}/5)</p>
          <div className="flex flex-wrap items-center gap-3">
            {(form.galleryImages || []).map((url) => (
              <span key={url} className="relative">
                <img src={url} alt="" className="h-16 w-24 rounded-lg object-cover" />
                <button type="button" aria-label="Remove image" onClick={() => set('galleryImages', (form.galleryImages || []).filter((u) => u !== url))}
                  className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-red-600 text-white text-xs leading-5">×</button>
              </span>
            ))}
            {pendingGallery.map((f, i) => <img key={i} src={URL.createObjectURL(f)} alt="" className="h-16 w-24 rounded-lg object-cover opacity-70" />)}
            {((form.galleryImages || []).length + pendingGallery.length) < 5 && (
              <ImagePicker label="Add photo" busy={uploading === 'gallery'} onError={(m) => addToast(m, 'error')}
                onPick={(f) => (isNew ? setPendingGallery((g) => [...g, f].slice(0, 5)) : onGallery(f))} />
            )}
          </div>
          {!isNew && <p className="text-[11px] text-slate-400 mt-1">Removing an image takes effect on Save. New images are saved at once.</p>}
        </div>
      </section>

      <section className={card} aria-label="Services">
        <h2 className="font-bold text-slate-900 dark:text-white">{isAgency ? 'Services' : 'Plans / variants'}</h2>
        <p className="text-xs text-slate-500">AI calls, WhatsApp replies and templates pitch only what is listed here.</p>
        <ServiceItemsEditor items={form.serviceItems || []} onChange={(v) => set('serviceItems', v)} />
      </section>

      <section className={card} aria-label="AI and automation">
        <h2 className="font-bold text-slate-900 dark:text-white">AI calling + WhatsApp</h2>
        <Field name="aiPrompt" title="Business prompt for this business's leads (adds to your main AI Voice prompt; leave empty for the default)" form={form} set={set} textarea max={5000} />
        <div className="flex flex-wrap gap-5 text-sm">
          {[['aiEnabled', 'AI on'], ['autoCallEnabled', 'AI call new leads'], ['autoWaEnabled', 'WhatsApp templates']].map(([k, l]) => (
            <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={form[k] !== false} onChange={(e) => set(k, e.target.checked)} />{l}</label>
          ))}
        </div>
      </section>

      {!isNew && <LinkedAdCampaigns key={id} entityKey={`sp_${id}`} noun={isAgency ? 'agency' : 'product'} />}
      {!isNew && (
        <EntityTemplatesPanel
          templates={templates}
          busy={tplBusy}
          onGenerate={() => runTpl('generate', () => generateProductTemplates(id, {}))}
          onRegenerate={() => runTpl('generate', () => generateProductTemplates(id, { force: true }))}
          onSync={() => runTpl('sync', () => syncProductTemplates(id))}
          onRetry={(kind) => runTpl(`retry:${kind}`, () => retryProductTemplate(id, kind))}
          onEdit={editTpl}
        />
      )}

      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-t border-slate-200 dark:border-white/10 p-3 flex justify-end gap-2">
        <button type="button" onClick={() => navigate(`/businesses/${type}`)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10">Back</button>
        <button type="button" disabled={saving} onClick={save} className="px-5 py-2 rounded-xl text-xs font-black bg-primary text-white disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
      </div>
    </div>
  );
}
