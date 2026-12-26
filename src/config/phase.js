/**
 * phase.js
 *
 * Central phase configuration.
 * VITE_PHASE=1 → Phase 1 (webmagnetmedia.com) — no HIT/Projects
 * VITE_PHASE=2 → Phase 2 (oneemployee.in) — full features with HIT integration
 *
 * Default: Phase 2 (backward compatible)
 */

// parseInt tolerates a trailing newline/space a hosting env may add ("1\r\n").
const PHASE = parseInt(String(import.meta.env.VITE_PHASE ?? '').trim(), 10) || 2;

export const IS_PHASE_1 = PHASE === 1;
export const IS_PHASE_2 = PHASE === 2;

// App branding
export const APP_NAME   = IS_PHASE_1 ? 'Web Magnet Media' : 'OneEmployee';
export const APP_DOMAIN = IS_PHASE_1 ? 'webmagnetmedia.com' : 'oneemployee.in';
export const APP_TAGLINE = IS_PHASE_1
    ? 'AI-Powered Lead Automation'
    : 'CRM Workspace';

// Sub-branding for Phase 1 (shows "Powered by OneEmployee")
export const SHOW_POWERED_BY = IS_PHASE_1;
export const POWERED_BY_TEXT = 'Powered by OneEmployee';

// Where a customer asks for money to be added to the wallet (no payment gateway yet).
// Set VITE_SUPPORT_EMAIL / VITE_SUPPORT_PHONE; when both are empty the UI shows a generic line.
export const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL ?? '').trim();
export const SUPPORT_PHONE = String(import.meta.env.VITE_SUPPORT_PHONE ?? '').trim();

// Logo paths
export const LOGO_PATH = IS_PHASE_1 ? '/webmagnetmedia-logo.png' : '/One Employee.svg';

// Brand colors
export const BRAND_COLOR = IS_PHASE_1 ? '#F47B20' : '#0866FF'; // Orange for WMM, Meta Blue for OE
export const BRAND_GRADIENT = IS_PHASE_1
    ? 'linear-gradient(135deg, #F47B20, #FF9A44)'
    : 'linear-gradient(135deg, #0866FF, #58A6FF)';

// Feature flags — all features enabled in both phases
export const FEATURES = {
    crm:           true,
    leads:         true,
    campaigns:     true,
    whatsapp:      true,
    email:         true,
    voiceCalls:    true,
    fbLeadAds:     true,
    googleAds:     true,
    metaSocial:    true,
    leadAutomation: true,

    // Projects + HIT always enabled — no Phase 1/2 split.
    // If the owner has a HIT account the Projects page shows their data.
    // If not, the page guides them to auto-connect.
    projects:      true,
    hitIntegration: true,
    hitLinking:    true,
    addProject:    true,
};
