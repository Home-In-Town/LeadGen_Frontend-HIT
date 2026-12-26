// Pure builder and validator for POST /pricing/rules. Mirrors the backend contract so the form can block
// bad input before a round trip; the server stays the authority.
// Services with no provider cost to mark up: the API takes only a fixed price (or a reset) for these.
export const NO_PERCENT = ['call', 'wa_auto_reply', 'number_rent'];
export const PERIODS = ['month', 'year'];
const decimalsOk = (s, max) => new RegExp(`^\\d+(\\.\\d{1,${max}})?$`).test(s);
// The datetime-local value has no zone. The admin works in IST and the backend buckets by IST,
// so read it as IST instead of the browser zone.
export function localIstToIso(local) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local || '')) return null;
  const t = Date.parse(`${local}:00+05:30`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
// min attribute for the picker: now in IST, to the minute, rounded up so it is never in the past.
export function minLocalIst(nowMs = Date.now()) {
  const up = Math.ceil(nowMs / 60000) * 60000;
  return new Date(up + 5.5 * 3600 * 1000).toISOString().slice(0, 16);
}
// scope 'agency' needs no id in the body (the agency is in the URL).
// input: {scope, ownerId, component, subKey, mode:'fixed'|'percent', value, period:'month'|'year' (number_rent only), when:'now'|'later', local, note}
// returns {body, errors}. `body` is null when there are errors.
export function buildRuleBody(input, nowMs = Date.now()) {
  const errors = {};
  const { scope, ownerId, component, subKey = '', mode, value, period, when, local } = input;
  const note = (input.note || '').trim();
  const body = { scope, component, subKey, mode };
  if (scope === 'owner') {
    if (!ownerId) errors.ownerId = 'Pick an owner';
    body.ownerId = ownerId;
  }
  if (mode === 'percent') {
    if (NO_PERCENT.includes(component)) errors.mode = 'This service has no cost to mark up: use a fixed price';
    const s = String(value ?? '').trim();
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) errors.value = 'Enter a percent with up to 2 decimals';
    else {
      const bp = Math.round(parseFloat(s) * 100);
      if (bp < -10000 || bp > 100000) errors.value = 'Percent must be between -100 and 1000';
      else body.percentBp = bp;
    }
  } else if (mode === 'fixed') {
    const s = String(value ?? '').trim();
    if (!decimalsOk(s, 4)) errors.value = 'Enter an INR price with up to 4 decimals';
    else body.fixed = { perUnitInr: parseFloat(s) };
    // The AI calling number is quoted per month or per year, chosen per rule. No other service has a period.
    if (component === 'number_rent') {
      if (!PERIODS.includes(period)) errors.period = 'Pick month or year';
      else if (body.fixed) body.fixed.period = period;
    }
  } else {
    errors.mode = 'Pick fixed or percent';
  }
  if (when === 'later') {
    const iso = localIstToIso(local);
    if (!iso) errors.effectiveFrom = 'Pick a date and time';
    else if (Date.parse(iso) < nowMs) errors.effectiveFrom = 'Effective time cannot be in the past';
    else body.effectiveFrom = iso;
  }
  // 'now' sends no effectiveFrom: the server uses now + 30 s.
  if (note.length < 3 || note.length > 500) errors.note = 'Note must be 3 to 500 characters';
  body.note = note;
  return Object.keys(errors).length ? { body: null, errors } : { body, errors };
}
// "Reset to default" for one customer and one service (decision O7): an `inherit` rule carries no rate.
// It ends the custom price from now on; usage already recorded keeps the price it was charged at.
export function buildResetBody({ scope = 'owner', ownerId, component, subKey = '', note }) {
  const text = (note || '').trim();
  const errors = {};
  if (scope === 'owner' && !ownerId) errors.ownerId = 'Pick a customer';
  if (text.length < 3 || text.length > 500) errors.note = 'Note must be 3 to 500 characters';
  if (Object.keys(errors).length) return { body: null, errors };
  // For scope 'agency' the server takes the agency from the URL and ignores scope/ownerId in the body.
  const body = scope === 'owner' ? { scope, ownerId, component, subKey, mode: 'inherit', note: text } : { scope, component, subKey, mode: 'inherit', note: text };
  return { body, errors };
}
