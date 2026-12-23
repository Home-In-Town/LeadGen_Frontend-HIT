// Facebook JS SDK loader shared by WhatsApp Embedded Signup pages (one singleton per tab).
/**
 * Sanitise an id coming from an env var.
 *
 * Vite inlines these at build time, so whatever is stored in the hosting provider
 * is baked verbatim into the bundle. VITE_META_APP_ID was stored as
 * `1425989586052018\r\n` — with a LITERAL backslash-r-backslash-n on the end — and
 * that single invisible artefact broke Embedded Signup completely:
 *
 *   FB.init() validates the app id against /^[0-9]{1,21}$/ and, when it fails,
 *   logs "Invalid App Id" and returns WITHOUT calling setClientID and WITHOUT
 *   throwing. So init appears to succeed, and every later FB.login() bails out
 *   with "FB.login() called before FB.init()" — an error that points at the
 *   wrong thing entirely.
 *
 * Stripping quotes and escape artefacts keeps a paste mistake from taking the
 * feature down, and the warning makes the bad value visible so it gets fixed at
 * the source rather than silently tolerated.
 */
const cleanEnvId = (raw, name) => {
    const original = String(raw ?? '');
    const cleaned = original
        .trim()
        .replace(/^["']|["']$/g, '')   // stray quotes from a copy/paste
        .replace(/\\[rnt]/g, '')       // literal \r \n \t written as text
        .trim();
    if (cleaned !== original && original !== '') {
        console.warn(`[metaSdk] ${name} contained unexpected characters and was cleaned. Fix the value in the hosting env — got ${JSON.stringify(original)}, using ${JSON.stringify(cleaned)}.`);
    }
    return cleaned;
};

export const META_APP_ID      = cleanEnvId(import.meta.env.VITE_META_APP_ID, 'VITE_META_APP_ID');
export const SIGNUP_CONFIG_ID = cleanEnvId(import.meta.env.VITE_META_SIGNUP_CONFIG_ID, 'VITE_META_SIGNUP_CONFIG_ID');
// Match the SDK's own rule, so a malformed id is caught here with a clear message
// instead of disappearing inside FB.init().
export const NUMERIC_ID_RE = /^\d{1,21}$/;
export const SIGNUP_CONFIGURED = NUMERIC_ID_RE.test(META_APP_ID) && NUMERIC_ID_RE.test(SIGNUP_CONFIG_ID);

const FB_SDK_URL = 'https://connect.facebook.net/en_US/sdk.js';
const FB_SDK_TIMEOUT_MS = 15000;
// Generous on purpose: the user fills in business details inside Meta's popup, which
// legitimately takes minutes. This only exists so the button cannot stay stuck if no
// signal ever comes back.
export const SIGNUP_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Module-level singleton for loading + initialising the Facebook JS SDK.
 *
 * Presence of window.FB must NOT be treated as readiness. The URL above is a
 * LOADER: it defines window.FB and then fetches the real implementation from
 * connect.facebook.net/en_US/bundle/sdk.js/sdk.js. Calling FB.init() during that
 * gap neither throws nor sticks, so anything that polls for window.FB and then
 * calls init() will believe it succeeded while the SDK still considers itself
 * uninitialised — which surfaces later as "FB.login() called before FB.init()".
 *
 * fbAsyncInit is the only hook the SDK guarantees to invoke AFTER the real
 * implementation is in place, so init() happens there and nowhere else.
 *
 * Being module-level (not per-mount) also removes the remount race: the second
 * mount reuses the same promise instead of racing a half-loaded script tag.
 *
 * @returns {Promise<object>} resolves with the initialised window.FB
 */
let fbSdkPromise = null;

export function loadFacebookSdk(appId) {
    if (fbSdkPromise) return fbSdkPromise;

    fbSdkPromise = new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            // Let a later attempt retry rather than caching the failure forever.
            fbSdkPromise = null;
            reject(new Error('Meta SDK did not finish loading. An ad blocker or network policy may be blocking connect.facebook.net.'));
        }, FB_SDK_TIMEOUT_MS);

        window.fbAsyncInit = () => {
            if (settled) return;
            try {
                window.FB.init({
                    appId,
                    version: 'v21.0',
                    xfbml: false,
                    cookie: false,
                    // Force the popup flow. Left on, the SDK tries FedCM
                    // (navigator.credentials.get) first, and when that fails it
                    // logs "Error retrieving a token." and falls back to the
                    // legacy /dialog/oauth?client_id=... dialog instead of the
                    // versioned /vXX/dialog/oauth?app_id=...&config_id=...
                    // Embedded Signup dialog. The legacy dialog is not the flow
                    // config_id belongs to and it fails with "Can't load URL",
                    // which reads as an App Domains problem even when the domains
                    // are correct.
                    fedCM: false,
                });
                settled = true;
                clearTimeout(timer);
                resolve(window.FB);
            } catch (err) {
                settled = true;
                clearTimeout(timer);
                fbSdkPromise = null;
                reject(err);
            }
        };

        if (!document.getElementById('fb-sdk')) {
            const script = document.createElement('script');
            script.id = 'fb-sdk';
            script.src = FB_SDK_URL;
            script.async = true;
            script.defer = true;
            script.crossOrigin = 'anonymous';
            script.onerror = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                fbSdkPromise = null;
                reject(new Error('Could not load the Meta SDK. Check your connection or any ad blocker.'));
            };
            document.body.appendChild(script);
        }
        // If the tag is already there, fbAsyncInit above is now registered and the
        // SDK will call it when it finishes. The timeout covers the one case this
        // cannot recover from: the tag exists and fbAsyncInit already fired before
        // this module was evaluated.
    });

    return fbSdkPromise;
}
