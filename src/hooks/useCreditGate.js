import { useCallback, useEffect, useState } from 'react';
import { getCostWallet } from '../api';
import { CREDIT_LIMIT_MESSAGE } from '../utils/creditMessage';
// Shared across every screen that has a paid button, so a page with five of them asks the server once.
const TTL_MS = 30000;
let cache = { at: 0, promise: null };
export const resetCreditGate = () => { cache = { at: 0, promise: null }; };
function fetchWallet(force) {
  if (!force && cache.promise && Date.now() - cache.at < TTL_MS) return cache.promise;
  let promise;
  try {
    promise = getCostWallet().then((r) => r.data).catch(() => null);
  } catch {
    promise = Promise.resolve(null);
  }
  cache = { at: Date.now(), promise };
  return promise;
}
// blocked is true only when the server says the limit is reached AND is enforcing it (state limit_reached
// is only sent in mode on). Any failure to read the wallet leaves the buttons enabled: the server still
// refuses with a 402, so the worst case is a message after the click, never a wrongly dead button.
export default function useCreditGate() {
  const [wallet, setWallet] = useState(null);
  const refresh = useCallback(async (force = true) => {
    const w = await fetchWallet(force);
    setWallet(w);
    return w;
  }, []);
  useEffect(() => {
    let alive = true;
    fetchWallet(false).then((w) => { if (alive) setWallet(w); });
    return () => { alive = false; };
  }, []);
  const blocked = wallet?.state === 'limit_reached';
  return { blocked, message: blocked ? CREDIT_LIMIT_MESSAGE : '', wallet, refresh };
}