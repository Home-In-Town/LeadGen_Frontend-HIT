import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getWAConnectionHealth } from '../api';
import { useNotifications } from '../context/NotificationContext';

const POLL_MS = 5 * 60 * 1000;

/**
 * One red banner when a WhatsApp number's token has expired (Meta 190 etc.).
 * Read from GET /api/whatsapp/connection-health (stored flag, no Meta call) on load,
 * every 5 minutes, and immediately on the `wa_connection` socket event.
 */
export default function WAConnectionBanner() {
  const [health, setHealth] = useState(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { socket } = useNotifications();

  // Best-effort: no WhatsApp connected or a network error → no banner.
  const load = useCallback(() => getWAConnectionHealth()
    .then(({ data }) => setHealth(data))
    .catch(() => {}), []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    // Background tabs do not poll; the wa_connection socket event covers live changes.
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, POLL_MS);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    const onChange = () => load();
    socket.on('wa_connection', onChange);
    return () => { socket.off('wa_connection', onChange); };
  }, [socket, load]);

  const expired = health?.expired || [];
  if (!expired.length) return null;

  const numbers = expired.map((e) => e.displayPhoneNumber).join(', ');
  const sending = expired.some((e) => e.isSending);
  const paused = (health.paused?.automations || 0) + (health.paused?.jobs || 0);

  return (
    <div
      role="alert"
      data-testid="wa-connection-banner"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800 sm:flex-row sm:items-center dark:border-red-900/40 dark:bg-red-900/10 dark:text-red-300"
    >
      <span className="material-symbols-outlined text-2xl">link_off</span>
      <div className="flex-1 min-w-0 text-sm">
        <p className="font-bold">WhatsApp connection expired ({numbers})</p>
        <p className="mt-0.5 text-xs">
          {sending
            ? `Templates, AI replies and campaigns are paused${paused ? ` (${paused} waiting)` : ''}. Reconnect to resume them.`
            : 'Reconnect this number to use it again.'}
        </p>
      </div>
      {pathname !== '/whatsapp-setup' && (
        <button
          type="button"
          onClick={() => navigate('/whatsapp-setup')}
          className="rounded-xl bg-red-600 px-4 py-2 text-xs font-black uppercase tracking-wider text-white hover:bg-red-700"
        >
          Reconnect
        </button>
      )}
    </div>
  );
}
