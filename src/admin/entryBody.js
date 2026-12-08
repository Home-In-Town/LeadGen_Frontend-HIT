import { REVENUE_KINDS } from './format';

// Pure: builds the POST body. The client sends the kind and a positive amount only; the backend derives the
// signed cost/revenue deltas, so no delta is ever computed here.
export function buildEntryBody(f) {
  const errors = {};
  const amount = String(f.amount || '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) errors.amountInr = 'Amount must be above 0 with at most 2 decimals';
  else if (Number(amount) > 1e7) errors.amountInr = 'Amount is too large';
  const note = (f.note || '').trim();
  if (note.length < 3 || note.length > 500) errors.note = 'Note must be 3 to 500 characters';
  if (!f.entryDay) errors.entryDay = 'Pick a date';
  const visible = !!f.customerVisible && REVENUE_KINDS.includes(f.kind);
  const label = (f.customerLabel || '').trim();
  if (visible) {
    if (!label || label.length > 80) errors.customerLabel = 'Customer label is required (up to 80 characters)';
    if (!f.owner) errors.ownerId = 'A customer-visible entry needs an owner';
  }
  if (Object.keys(errors).length) return { body: null, errors };
  const body = { kind: f.kind, entryDay: f.entryDay, amountInr: Number(amount), note };
  if (f.owner) body.ownerId = f.owner.id;
  if (f.component) body.component = f.component;
  if (visible) { body.customerVisible = true; body.customerLabel = label; }
  return { body, errors };
}
