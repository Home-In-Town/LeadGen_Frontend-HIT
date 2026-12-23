/**
 * Public white-label connect pages on oneemployee.in.
 *
 * Meta only allows the OneEmployee domain for Facebook Login and WhatsApp Embedded Signup, so a
 * white-label app (e.g. dConsumeri) sends its user here with a signed one-time token:
 *   /connect/facebook?h=…  -> straight to Facebook OAuth (backend finishes on /connect/done)
 *   /connect/whatsapp?h=…  -> WhatsApp Embedded Signup popup, code sent with the token
 *   /connect/done?h=…      -> "Successfully connected" + button back to the white-label app
 * No OneEmployee login is needed or used on these pages.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getOAuthHandoffInfo, connectMetaOAuthHandoff, fbHandoffConnectUrl } from '../api';
import { META_APP_ID, SIGNUP_CONFIG_ID, SIGNUP_CONFIGURED, loadFacebookSdk } from '../utils/metaSdk';

const LABEL = { facebook: 'Facebook Lead Ads', whatsapp: 'WhatsApp Business' };

const ERRORS = {
    expired: 'This link has expired. Please start again from your app.',
    used: 'This link was already used. Please start again from your app.',
    invalid: 'This link is not valid. Please start again from your app.',
    wrong_provider: 'This link is not valid. Please start again from your app.',
    access_denied: 'Permission was not given on Facebook.',
    code_missing: 'Facebook did not return a code. Please try again.',
    server_config_missing: 'Connection is not configured on the server. Please contact support.',
    failed: 'The connection failed. Please try again.',
};

function Shell({ children }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b1120] px-4">
            <div className="w-full max-w-md bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-3xl shadow-sm p-8 text-center">
                {children}
            </div>
        </div>
    );
}

function Icon({ name, tone }) {
    const tones = {
        ok: 'bg-emerald-100 text-emerald-600',
        err: 'bg-rose-100 text-rose-600',
        info: 'bg-blue-100 text-blue-600',
    };
    return (
        <div className={`mx-auto mb-5 w-16 h-16 rounded-full flex items-center justify-center ${tones[tone]}`}>
            <span className="material-symbols-outlined text-4xl">{name}</span>
        </div>
    );
}

function useHandoffInfo(h) {
    const [state, setState] = useState({ loading: true, info: null, error: null });
    useEffect(() => {
        if (!h) { setState({ loading: false, info: null, error: 'invalid' }); return; }
        let cancelled = false;
        getOAuthHandoffInfo(h)
            .then((res) => { if (!cancelled) setState({ loading: false, info: res.data, error: null }); })
            .catch((err) => { if (!cancelled) setState({ loading: false, info: null, error: err.response?.data?.code || 'invalid' }); });
        return () => { cancelled = true; };
    }, [h]);
    return state;
}

function ConnectStart({ provider }) {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const h = params.get('h') || '';
    const { loading, info, error } = useHandoffInfo(h);
    const [busy, setBusy] = useState(false);
    const [waError, setWaError] = useState('');
    const settledRef = useRef(true);

    const unusable = error || (info && (info.used || info.expired || info.provider !== provider));
    const reason = error || (info?.used ? 'used' : info?.expired ? 'expired' : 'wrong_provider');
    const appName = info?.appName || 'your app';

    // Facebook: go straight to the OAuth dialog.
    useEffect(() => {
        if (provider !== 'facebook' || loading || unusable) return;
        window.location.assign(fbHandoffConnectUrl(h));
    }, [provider, loading, unusable, h]);

    // WhatsApp: preload the SDK so the popup opens on the first click.
    useEffect(() => {
        if (provider === 'whatsapp' && SIGNUP_CONFIGURED) loadFacebookSdk(META_APP_ID).catch(() => {});
    }, [provider]);

    // Meta posts CANCEL/ERROR to the opener; release the button with Meta's message.
    useEffect(() => {
        if (provider !== 'whatsapp') return undefined;
        const onMessage = (event) => {
            let host = '';
            try { host = new URL(event.origin).hostname; } catch { return; }
            if (!/facebook\.com$/.test(host)) return;
            let data = event.data;
            if (typeof data === 'string') { try { data = JSON.parse(data); } catch { return; } }
            if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;
            if ((data.event === 'CANCEL' || data.event === 'ERROR') && !settledRef.current) {
                settledRef.current = true;
                setBusy(false);
                setWaError(data.data?.error_message ? `Meta stopped the signup: ${data.data.error_message}` : 'Signup was cancelled before finishing.');
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [provider]);

    const startWhatsApp = async () => {
        if (!settledRef.current) return;
        setWaError('');
        if (!SIGNUP_CONFIGURED) { setWaError('WhatsApp signup is not configured on this build. Please contact support.'); return; }
        setBusy(true);
        settledRef.current = false;
        let FB;
        try { FB = await loadFacebookSdk(META_APP_ID); } catch (e) { settledRef.current = true; setBusy(false); setWaError(e.message); return; }
        try {
            FB.login((response) => {
                settledRef.current = true;
                const code = response?.authResponse?.code;
                if (!code) { setBusy(false); setWaError('Signup was cancelled.'); return; }
                connectMetaOAuthHandoff(code, h)
                    .then((res) => {
                        const n = res.data?.data?.addedPhoneNumbers?.length || 0;
                        navigate(`/connect/done?${new URLSearchParams({ provider: 'whatsapp', status: 'success', numbers: String(n), h })}`, { replace: true });
                    })
                    .catch((err) => {
                        setBusy(false);
                        setWaError(err.response?.data?.error || 'Connection failed. Please try again.');
                    });
            }, {
                config_id: SIGNUP_CONFIG_ID,
                response_type: 'code',
                override_default_response_type: true,
                extras: { setup: {}, featureType: '', sessionInfoVersion: '4' },
            });
        } catch (e) {
            settledRef.current = true;
            setBusy(false);
            setWaError(e?.message || 'Could not open the Meta window. Please retry.');
        }
    };

    if (loading) {
        return <Shell><Icon name="hourglass_top" tone="info" /><p className="text-sm text-slate-500">Preparing secure connection…</p></Shell>;
    }
    if (unusable) {
        return (
            <Shell>
                <Icon name="link_off" tone="err" />
                <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Link not usable</h1>
                <p className="text-sm text-slate-500 mb-6">{ERRORS[reason] || ERRORS.invalid}</p>
                {info?.returnUrl && (
                    <a href={info.returnUrl} className="inline-block px-6 py-3 rounded-2xl bg-slate-900 text-white text-sm font-bold">Back to {appName}</a>
                )}
            </Shell>
        );
    }
    if (provider === 'facebook') {
        return (
            <Shell>
                <Icon name="sync" tone="info" />
                <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Connecting {LABEL.facebook}</h1>
                <p className="text-sm text-slate-500 mb-6">Taking you to Facebook to connect your pages and campaigns for {appName}.</p>
                <a href={fbHandoffConnectUrl(h)} className="inline-block px-6 py-3 rounded-2xl bg-[#1877F2] text-white text-sm font-bold">Continue with Facebook</a>
            </Shell>
        );
    }
    return (
        <Shell>
            <Icon name="chat" tone="info" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Connect {LABEL.whatsapp}</h1>
            <p className="text-sm text-slate-500 mb-6">Connect your WhatsApp Business number to {appName}. A Meta window will open.</p>
            {waError && <p className="text-sm text-rose-600 mb-4">{waError}</p>}
            <button type="button" onClick={startWhatsApp} disabled={busy}
                className="px-6 py-3 rounded-2xl bg-[#25D366] text-white text-sm font-bold disabled:opacity-60">
                {busy ? 'Connecting…' : 'Continue with WhatsApp'}
            </button>
        </Shell>
    );
}

function ConnectDone() {
    const [params] = useSearchParams();
    const h = params.get('h') || '';
    const provider = params.get('provider') === 'whatsapp' ? 'whatsapp' : 'facebook';
    const ok = params.get('status') === 'success';
    const errCode = params.get('error') || '';
    const warning = params.get('warning') || '';
    const { loading, info } = useHandoffInfo(h);
    const appName = info?.appName || 'your app';

    const backUrl = (() => {
        if (!info?.returnUrl) return null;
        if (!ok) return info.returnUrl;
        const q = provider === 'facebook'
            ? new URLSearchParams({ connected: 'true', pages: params.get('pages') || '0', ...(warning ? { warning } : {}) })
            : new URLSearchParams({ connected: 'true' });
        return `${info.returnUrl}?${q}`;
    })();
    const canRetry = !ok && info && !info.used && !info.expired;

    return (
        <Shell>
            <Icon name={ok ? 'check_circle' : 'error'} tone={ok ? 'ok' : 'err'} />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                {ok ? 'Successfully connected' : 'Connection not completed'}
            </h1>
            <p className="text-sm text-slate-500 mb-2">
                {ok
                    ? `${LABEL[provider]} is now connected to ${appName}.`
                    : (ERRORS[errCode] || params.get('msg') || ERRORS.failed)}
            </p>
            {ok && provider === 'facebook' && params.get('pages') && (
                <p className="text-xs text-slate-400 mb-2">{params.get('pages')} page(s) found.</p>
            )}
            {ok && provider === 'whatsapp' && params.get('numbers') && (
                <p className="text-xs text-slate-400 mb-2">{params.get('numbers')} number(s) connected.</p>
            )}
            {warning === 'no_pages' && <p className="text-xs text-amber-600 mb-2">No Facebook pages were shared. You can reconnect and select your pages.</p>}
            <div className="mt-6 flex flex-col gap-3">
                {loading && <p className="text-xs text-slate-400">Loading…</p>}
                {backUrl && (
                    <a href={backUrl} className="inline-block px-6 py-3 rounded-2xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-sm font-bold">
                        Go back to {appName}
                    </a>
                )}
                {canRetry && (
                    <a href={`/connect/${provider}?h=${encodeURIComponent(h)}`} className="text-sm font-semibold text-blue-600">Try again</a>
                )}
                {!loading && !backUrl && (
                    <p className="text-xs text-slate-400">You can close this tab and return to your app.</p>
                )}
            </div>
        </Shell>
    );
}

export default function ConnectHandoffPage({ mode }) {
    if (mode === 'done') return <ConnectDone />;
    return <ConnectStart provider={mode === 'whatsapp' ? 'whatsapp' : 'facebook'} />;
}
