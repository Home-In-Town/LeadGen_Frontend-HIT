const input = 'w-full p-2 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/20';
const BLANK = { name: '', category: '', description: '', pricing: { model: '', from: '', to: '' }, turnaround: '' };

// Editable list of services: name, category, short description, price model + range, delivery time.
export default function ServiceItemsEditor({ items, onChange }) {
  const list = Array.isArray(items) ? items : [];
  const update = (i, patch) => onChange(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const updatePrice = (i, patch) => update(i, { pricing: { ...(list[i].pricing || {}), ...patch } });
  const remove = (i) => onChange(list.filter((_, j) => j !== i));
  const add = () => onChange([...list, { ...BLANK, pricing: { ...BLANK.pricing } }]);

  return (
    <div className="space-y-3">
      {list.map((s, i) => (
        <div key={i} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2" data-testid={`service-${i}`}>
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
            <input aria-label="Service name" className={input} placeholder="Service name, e.g. Performance Marketing" value={s.name || ''} maxLength={80} onChange={(e) => update(i, { name: e.target.value })} />
            <input aria-label="Service category" className={input} placeholder="Type, e.g. PPC" value={s.category || ''} maxLength={40} onChange={(e) => update(i, { category: e.target.value })} />
            <button type="button" onClick={() => remove(i)} className="text-xs font-bold text-red-600 px-2" aria-label={`Remove ${s.name || 'service'}`}>Remove</button>
          </div>
          <textarea aria-label="Service description" className={input} rows={2} maxLength={500} placeholder="What the client gets" value={s.description || ''} onChange={(e) => update(i, { description: e.target.value })} />
          <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
            <select aria-label="Price model" className={input} value={s.pricing?.model || ''} onChange={(e) => updatePrice(i, { model: e.target.value })}>
              <option value="">Price: ask</option>
              <option value="monthly">Per month</option>
              <option value="one_time">One time</option>
              <option value="custom">Custom quote</option>
            </select>
            <input aria-label="Price from" type="number" min="0" className={input} placeholder="From ₹" value={s.pricing?.from ?? ''} onChange={(e) => updatePrice(i, { from: e.target.value === '' ? '' : Number(e.target.value) })} />
            <input aria-label="Price to" type="number" min="0" className={input} placeholder="To ₹" value={s.pricing?.to ?? ''} onChange={(e) => updatePrice(i, { to: e.target.value === '' ? '' : Number(e.target.value) })} />
            <input aria-label="Delivery time" className={input} placeholder="Delivery, e.g. 2 weeks" value={s.turnaround || ''} maxLength={60} onChange={(e) => update(i, { turnaround: e.target.value })} />
          </div>
        </div>
      ))}
      <button type="button" onClick={add} className="inline-flex items-center gap-1 text-xs font-bold text-primary">
        <span className="material-symbols-outlined text-base">add</span>Add service
      </button>
    </div>
  );
}
