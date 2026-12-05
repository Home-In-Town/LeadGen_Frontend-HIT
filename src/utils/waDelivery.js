/**
 * waDelivery.js: texts and decisions for WhatsApp delivery limits. Pure helpers (no React).
 *
 *  - Meta's per-user marketing cap (error 131049): "Meta ne is user ke liye marketing messages limit kiye,
 *    X baad dobara try hoga". Meta enforces the cap, we only say when the next attempt is possible
 *    (the backend sends nextAllowedAt / the automation row's scheduledAt).
 *  - The 24 h service window: free text only while the lead wrote within the last 24 h, otherwise only
 *    approved templates can be sent.
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const SERVICE_WINDOW_MS = DAY;

/** "30 minute", "5 ghante", "2 din 4 ghante" (Hinglish). Never "0". */
export function formatWaitHinglish(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return 'kuch der';
  if (n < HOUR) return `${Math.max(1, Math.round(n / MIN))} minute`;
  if (n < DAY) return `${Math.round(n / HOUR)} ghante`;
  // Round to whole hours first, then split: 71.99 h reads "3 din", not "2 din 24 ghante".
  const totalHours = Math.round(n / HOUR);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days} din ${hours} ghante` : `${days} din`;
}

/**
 * The message shown for a 131049 refusal. nextAt = when the next attempt is allowed
 * (ISO string or Date); without a usable future time it says the user can try again now.
 */
export function metaLimitText(nextAt, now = new Date()) {
  const nowMs = new Date(now).getTime();
  // A usable future time = when Meta may let this lead's marketing through. No time known: the default
  // backoff (24 h, same as the backend's first step) is the safest thing we can promise.
  const t = nextAt ? new Date(nextAt).getTime() : NaN;
  const base = 'Meta ne is user ke liye marketing messages limit kiye';
  const left = Number.isFinite(t) && t > nowMs ? t - nowMs : 24 * 60 * 60 * 1000;
  return `${base}, ${formatWaitHinglish(left)} baad dobara try hoga`;
}

/** True for the failed-send / failed-delivery codes that mean Meta's marketing cap. */
export const isMetaLimitCode = (code) => ['131049', '130472'].includes(String(code));

/**
 * The 24 h service window of the open chat.
 * The newest inbound message in the loaded list is the freshest truth (a reply arrives over the socket);
 * otherwise the window the server computed. A lead who never wrote has a CLOSED window, only a template can
 * open the conversation (the old check treated "no message from the lead" as open, so free text was offered
 * and WhatsApp refused it with 131047).
 *
 * @returns {{ open: boolean, closesAt: Date|null, known: boolean }}
 *   known=false while nothing is loaded yet (no banner flicker)
 */
export function computeServiceWindow({ serverWindow = null, messages = [], now = new Date() } = {}) {
  const nowMs = new Date(now).getTime();
  let lastInbound = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.sender === 'lead' && messages[i]?.createdAt) { lastInbound = new Date(messages[i].createdAt).getTime(); break; }
  }
  if (Number.isFinite(lastInbound)) {
    const closesAt = new Date(lastInbound + SERVICE_WINDOW_MS);
    return { open: closesAt.getTime() > nowMs, closesAt, known: true };
  }
  if (serverWindow) {
    const closesAt = serverWindow.closesAt ? new Date(serverWindow.closesAt) : null;
    const open = !!serverWindow.open && (!closesAt || closesAt.getTime() > nowMs);
    return { open, closesAt: open ? closesAt : null, known: true };
  }
  if (!messages.length) return { open: true, closesAt: null, known: false };
  return { open: false, closesAt: null, known: true };
}

export default { SERVICE_WINDOW_MS, formatWaitHinglish, metaLimitText, isMetaLimitCode, computeServiceWindow };
