// India time (IST, Asia/Kolkata) for the whole frontend: one place, same output on every
// device whatever its own timezone. IST has no DST, so the fixed +05:30 offset is exact.
const TZ = 'Asia/Kolkata';
const OFFSET_MS = 5.5 * 3600 * 1000;

/** 'YYYY-MM-DD' of today (or a date) in IST. */
export const istToday = (now = Date.now()) => new Date(Number(now) + OFFSET_MS).toISOString().slice(0, 10);

/** 'YYYY-MM-DD' + n days (calendar math on a date string). */
export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const STYLES = {
  time: { hour: 'numeric', minute: '2-digit', hour12: true },                                      // 11:30 am
  short: { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },                     // 24 Dec, 11:30 am
  full: { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },     // 24 Dec 2026, 11:30 am
};

/** Human IST text: 'time' | 'short' | 'full'. '' for empty input. */
export function formatIst(value, style = 'short') {
  if (value === null || value === undefined || value === '') return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...(STYLES[style] || STYLES.short) }).format(d);
}
