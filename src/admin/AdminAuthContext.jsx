import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminAuthCtx as Ctx } from './adminAuthCore';
import { adminLogin, adminMe, adminLogout, setUnauthorizedHandler } from './adminApi';

// Independent of the owner AuthContext: its own session check (/api/admin/auth/me) and its own cookie.
export function AdminAuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', mustChangePin: false, phoneLast4: '' });

  const refresh = useCallback(async () => {
    try {
      const { data } = await adminMe();
      setState({ status: 'authed', mustChangePin: !!data.mustChangePin, phoneLast4: data.admin?.phoneLast4 || '' });
    } catch {
      setState({ status: 'anon', mustChangePin: false, phoneLast4: '' });
    }
  }, []);

  // Initial session check. Written inline (not via refresh) so state is only set after the request settles.
  useEffect(() => {
    let alive = true;
    adminMe()
      .then(({ data }) => alive && setState({ status: 'authed', mustChangePin: !!data.mustChangePin, phoneLast4: data.admin?.phoneLast4 || '' }))
      .catch(() => alive && setState({ status: 'anon', mustChangePin: false, phoneLast4: '' }));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setState({ status: 'anon', mustChangePin: false, phoneLast4: '' }));
    return () => setUnauthorizedHandler(null);
  }, []);

  // Throws the axios error so the login page can map 401 / 423 / 400 to messages.
  const login = useCallback(async (phone, pin) => {
    await adminLogin(phone, pin);
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try { await adminLogout(); } catch { /* the cookie may already be gone; either way we are signed out locally */ }
    setState({ status: 'anon', mustChangePin: false, phoneLast4: '' });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout, refresh }), [state, login, logout, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
