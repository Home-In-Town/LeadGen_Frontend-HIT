// Wallet status shown to the customer: 'ok' | 'low' | 'empty'.
//
// Rule: use the backend's own signal, GET /api/costing/wallet -> `state`
//   state 'limit_reached'            -> empty (mode on and nothing left to spend)
//   state 'low'                      -> low, or empty when spendableMicro <= 0 (mode warn: not blocked, but nothing left)
//   state 'ok'                       -> ok (also what the backend sends when billing mode is off, or in warn mode for an
//                                       owner who was never funded, so those owners never see a scary banner)
// The backend's own "low" is: spendable (paid + signup credit) is Rs 100 or less (Rs 10 if never topped up), or under 20% of this month's allowance.
// Fallback only when the response has no `state` (older backend): empty at <= 0, low below Rs 100.
export const LOW_FALLBACK_MICRO = 100 * 1000000;

export function walletStatus(wallet) {
  if (!wallet || wallet.mode === 'off') return 'ok';
  const spendable = Number(wallet.spendableMicro);
  if (wallet.state === 'limit_reached') return 'empty';
  if (wallet.state === 'low') return Number.isFinite(spendable) && spendable <= 0 ? 'empty' : 'low';
  if (wallet.state === 'ok') return 'ok';
  if (!Number.isFinite(spendable)) return 'ok';
  if (spendable <= 0) return 'empty';
  return spendable < LOW_FALLBACK_MICRO ? 'low' : 'ok';
}

// One line per ledger item, in plain words. The backend sends `kind` (topup, reduction, demo_grant, usage) and for usage
// a per-day service total labelled AI calling / WhatsApp / AI replies / AI calling number / Other. A usage total below zero
// means refunds outweighed charges that day.
const USAGE_LABELS = {
  'AI calling': 'Call charge',
  'WhatsApp': 'WhatsApp template',
  'AI replies': 'Auto-reply',
  'AI calling number': 'Calling number rent',
  'Other': 'Other usage',
};

export function describeLedgerItem(it) {
  const micro = Number(it.amountMicro) || 0;
  if (it.kind === 'topup') return { label: 'Funds added', sign: '+', micro: Math.abs(micro) };
  if (it.kind === 'reduction') return { label: 'Funds adjusted', sign: '-', micro: Math.abs(micro) };
  if (it.kind === 'demo_grant') return { label: 'Free signup credit', sign: '+', micro: Math.abs(micro) };
  if (it.kind === 'usage' || it.kind === 'usage_reversal') {
    const base = USAGE_LABELS[it.label] || it.label || 'Usage';
    if (micro < 0 || it.kind === 'usage_reversal') return { label: `Refund / reversal: ${base}`, sign: '+', micro: Math.abs(micro) };
    return { label: base, sign: '-', micro };
  }
  return { label: it.label || 'Transaction', sign: it.direction === 'credit' ? '+' : '-', micro: Math.abs(micro) };
}
