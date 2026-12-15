import { useState } from 'react';
import { btnGhost, btnPrimary, cardClass, errorMessage, fieldErrors, inputClass } from './format';

// Create / edit form for a white-label agency. `initial` is the API shape from /api/admin/agencies.
const EMPTY = {
  name: '', legalName: '', slug: '', status: 'active', appUrl: '', domainsText: '', notes: '',
  contact: { name: '', email: '', phone: '' },
  branding: { appName: '', tagline: '', logoUrl: '', iconUrl: '', faviconUrl: '', primaryColor: '', accentColor: '', supportEmail: '', supportPhone: '', websiteUrl: '', privacyUrl: '', termsUrl: '', showPoweredBy: false },
  features: { allowSignup: true, projects: false },
  maxClients: 0,
};

function fromAgency(a) {
  if (!a) return EMPTY;
  return {
    ...EMPTY,
    name: a.name || '', legalName: a.legalName || '', slug: a.slug || '', status: a.status || 'active', appUrl: a.appUrl || '',
    domainsText: (a.domains || []).join('\n'), notes: a.notes || '',
    contact: { ...EMPTY.contact, ...(a.contact || {}) },
    branding: { ...EMPTY.branding, ...(a.branding || {}) },
    features: { ...EMPTY.features, ...(a.features || {}) },
    maxClients: a.limits?.maxClients || 0,
  };
}

function Field({ label, error, children, hint }) {
  return (
    <label className="block text-sm">
      <span className="font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500 mt-0.5">{hint}</span>}
      {error && <span className="block text-xs text-red-600 mt-0.5" role="alert">{error}</span>}
    </label>
  );
}

export default function AgencyForm({ initial, onSubmit, onCancel, submitLabel = 'Save' }) {
  const editing = !!initial;
  const [v, setV] = useState(() => fromAgency(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});

  const set = (k, val) => setV((s) => ({ ...s, [k]: val }));
  const setIn = (group, k, val) => setV((s) => ({ ...s, [group]: { ...s[group], [k]: val } }));
  const input = (group, k, props = {}) => (
    <input
      className={`${inputClass} block mt-1 w-full`}
      value={group ? v[group][k] : v[k]}
      onChange={(e) => (group ? setIn(group, k, e.target.value) : set(k, e.target.value))}
      {...props}
    />
  );

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    const body = {
      name: v.name, legalName: v.legalName, status: v.status, appUrl: v.appUrl, notes: v.notes,
      domains: v.domainsText.split(/[\s,]+/).map((d) => d.trim()).filter(Boolean),
      contact: v.contact, branding: v.branding, features: v.features,
      limits: { maxClients: Number(v.maxClients) || 0 },
      ...(editing ? {} : { slug: v.slug.trim().toLowerCase() }),
    };
    try {
      await onSubmit(body);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the agency'));
      setFields(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  const color = (k, label) => (
    <Field label={label} error={fields[`branding.${k}`]}>
      <span className="mt-1 flex items-center gap-2">
        <input aria-label={`${label} picker`} type="color" value={/^#[0-9a-fA-F]{6}$/.test(v.branding[k]) ? v.branding[k] : '#000000'} onChange={(e) => setIn('branding', k, e.target.value.toUpperCase())} className="h-8 w-10 rounded border border-slate-300" />
        <input aria-label={`${label} hex`} className={`${inputClass} w-32`} placeholder="#1E4FD8" value={v.branding[k]} onChange={(e) => setIn('branding', k, e.target.value)} />
      </span>
    </Field>
  );

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <section className={`${cardClass} grid gap-3 md:grid-cols-2`}>
        <h2 className="md:col-span-2 font-black">Agency</h2>
        <Field label="Name" error={fields.name}>{input(null, 'name', { 'aria-label': 'Name', required: true })}</Field>
        <Field label="Legal name" error={fields.legalName}>{input(null, 'legalName', { 'aria-label': 'Legal name' })}</Field>
        <Field label="Slug (agency key)" error={fields.slug} hint={editing ? 'Fixed: the agency app sends it on every request.' : 'Lowercase letters, digits and dashes. Set the same value as VITE_AGENCY_KEY in the agency frontend.'}>
          {input(null, 'slug', { 'aria-label': 'Slug', disabled: editing, placeholder: 'dconsumeri' })}
        </Field>
        <Field label="Status" error={fields.status}>
          <select aria-label="Status" className={`${inputClass} block mt-1`} value={v.status} onChange={(e) => set('status', e.target.value)}>
            <option value="active">Active</option>
            <option value="suspended">Suspended (clients cannot log in)</option>
          </select>
        </Field>
        <Field label="App URL" error={fields.appUrl} hint="Where the agency frontend runs. OAuth connects return here.">{input(null, 'appUrl', { 'aria-label': 'App URL', placeholder: 'https://app.dconsumeri.com' })}</Field>
        <Field label="Other allowed domains" error={fields.domains} hint="One per line, e.g. a Vercel preview URL. The App URL is always allowed.">
          <textarea aria-label="Other allowed domains" rows={2} className={`${inputClass} block mt-1 w-full`} value={v.domainsText} onChange={(e) => set('domainsText', e.target.value)} />
        </Field>
        <Field label="Contact name" error={fields['contact.name']}>{input('contact', 'name', { 'aria-label': 'Contact name' })}</Field>
        <Field label="Contact email" error={fields['contact.email']}>{input('contact', 'email', { 'aria-label': 'Contact email' })}</Field>
        <Field label="Contact phone" error={fields['contact.phone']}>{input('contact', 'phone', { 'aria-label': 'Contact phone' })}</Field>
        <Field label="Client limit" error={fields['limits.maxClients']} hint="0 = no limit">
          <input aria-label="Client limit" type="number" min="0" className={`${inputClass} block mt-1 w-32`} value={v.maxClients} onChange={(e) => set('maxClients', e.target.value)} />
        </Field>
      </section>

      <section className={`${cardClass} grid gap-3 md:grid-cols-2`}>
        <h2 className="md:col-span-2 font-black">Branding (shown in the agency app)</h2>
        <Field label="App name" error={fields['branding.appName']}>{input('branding', 'appName', { 'aria-label': 'App name', placeholder: v.name })}</Field>
        <Field label="Tagline" error={fields['branding.tagline']}>{input('branding', 'tagline', { 'aria-label': 'Tagline' })}</Field>
        <Field label="Logo URL" error={fields['branding.logoUrl']} hint="https URL, or a path in the agency frontend like /brand/logo.png">{input('branding', 'logoUrl', { 'aria-label': 'Logo URL' })}</Field>
        <Field label="Icon URL" error={fields['branding.iconUrl']}>{input('branding', 'iconUrl', { 'aria-label': 'Icon URL' })}</Field>
        <Field label="Favicon URL" error={fields['branding.faviconUrl']}>{input('branding', 'faviconUrl', { 'aria-label': 'Favicon URL' })}</Field>
        <div className="flex gap-6">{color('primaryColor', 'Primary colour')}{color('accentColor', 'Accent colour')}</div>
        <Field label="Support email" error={fields['branding.supportEmail']}>{input('branding', 'supportEmail', { 'aria-label': 'Support email' })}</Field>
        <Field label="Support phone" error={fields['branding.supportPhone']}>{input('branding', 'supportPhone', { 'aria-label': 'Support phone' })}</Field>
        <Field label="Website" error={fields['branding.websiteUrl']}>{input('branding', 'websiteUrl', { 'aria-label': 'Website' })}</Field>
        <Field label="Privacy policy URL" error={fields['branding.privacyUrl']}>{input('branding', 'privacyUrl', { 'aria-label': 'Privacy policy URL' })}</Field>
        <Field label="Terms URL" error={fields['branding.termsUrl']}>{input('branding', 'termsUrl', { 'aria-label': 'Terms URL' })}</Field>
        <label className="flex items-center gap-2 text-sm self-end">
          <input type="checkbox" checked={v.branding.showPoweredBy} onChange={(e) => setIn('branding', 'showPoweredBy', e.target.checked)} />
          Show "Powered by OneEmployee"
        </label>
      </section>

      <section className={`${cardClass} space-y-2 text-sm`}>
        <h2 className="font-black">Features</h2>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.features.allowSignup} onChange={(e) => setIn('features', 'allowSignup', e.target.checked)} /> New clients can sign up on the agency app</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.features.projects} onChange={(e) => setIn('features', 'projects', e.target.checked)} /> HomeInTown projects (Phase 2) for this agency's clients</label>
        <Field label="Internal notes" error={fields.notes}>
          <textarea aria-label="Internal notes" rows={3} className={`${inputClass} block mt-1 w-full`} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
      </section>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Saving...' : submitLabel}</button>
        {onCancel && <button type="button" className={btnGhost} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
