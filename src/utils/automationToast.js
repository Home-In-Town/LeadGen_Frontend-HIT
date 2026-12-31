// Toast text for "Create + automate" on the Users page.
// Was: a second upload call whose failure always showed "Leads created (N) but
// automation failed." even though the backend had already started the call,
// template and ladder. The backend now returns `automationSkip` per lead, so a
// legitimate skip is named instead of being reported as a failure.
const SKIP_TEXT = {
  NO_PROJECT: 'project select karein',
  PROJECT_INACTIVE: 'project inactive hai, active karein',
  NO_APPROVED_TEMPLATE: 'templates approved nahi',
  OPTED_OUT: 'customer ne opt-out kiya hai',
  ENGAGED: 'customer pehle se reply kar chuka hai',
  WA_DISABLED: 'project me WhatsApp automation band hai',
  NO_WHATSAPP: 'WhatsApp connect nahi hai',
  UNDELIVERABLE: 'number WhatsApp par deliver nahi ho sakta',
};

export function skipReasonText(code) {
  if (!code) return '';
  if (SKIP_TEXT[code]) return SKIP_TEXT[code];
  if (String(code).startsWith('META_ERROR')) return `WhatsApp (Meta) error: ${code}`;
  return 'WhatsApp send fail hua';
}

/** True when the server paused this lead's call or WhatsApp because the wallet is empty. */
export function isCreditBlocked(data) {
  return [data?.voiceCallData?.pauseReason, data?.whatsappData?.lastError, data?.automationSkip?.code].includes('CREDIT_LIMIT');
}

export const hasCreditBlock = (results) => results.some(r => r.status === 'fulfilled' && isCreditBlocked(r.value?.data));

/** @param results Promise.allSettled results of createLeadFromUser (axios responses) */
export function buildAutomationToast(results) {
  const ok = results.filter(r => r.status === 'fulfilled');
  const failCount = results.length - ok.length;
  const skipCodes = [...new Set(ok.map(r => r.value?.data?.automationSkip?.code).filter(Boolean))];
  const created = ok.length;
  const failTail = failCount > 0 ? ` · ${failCount} failed` : '';
  if (created === 0) return { message: `Leads create nahi hue${failTail}`, type: 'error' };
  const blocked = ok.filter(r => isCreditBlocked(r.value?.data)).length;
  if (blocked > 0) {
    const saved = created === 1 ? 'The lead was saved' : `${created} leads were saved`;
    const which = blocked === created ? '' : ` for ${blocked} of them`;
    return { message: `Your credit is finished. ${saved}, but calls or messages were not sent${which}. Add funds to your wallet.${failTail}`, type: 'error' };
  }
  if (skipCodes.length === 0) {
    return { message: `Automation started! ${created} leads will receive calls shortly.${failTail}`, type: 'success' };
  }
  const reasons = skipCodes.map(skipReasonText).join(' / ');
  const label = created === 1 ? 'Lead created' : `${created} leads created`;
  return { message: `${label}. Automation not started: ${reasons}${failTail}`, type: 'warning' };
}
