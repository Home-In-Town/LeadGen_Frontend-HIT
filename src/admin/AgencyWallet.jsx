import { useCallback, useEffect, useState } from 'react';
import FundsDialog from './FundsDialog';
import { getAgencyLedger, getAgencyWallet, listAgencyTransfers, postAgencyFunds } from './adminApi';
import { btnGhost, btnPrimary, cardClass, errorMessage, formatDateTime, formatMicro, ledgerChangeMicro } from './format';

const clientName = (clients, ownerId) => (clients || []).find((c) => c.ownerId === ownerId)?.name || '';

function ledgerLabel(r, clients) {
  const owner = r.ref?.ownerId || r.ownerId;
  switch (r.type) {
    case 'topup': return 'Funds added';
    case 'reduction': return 'Funds reduced';
    case 'transfer_out': return `Sent to client${clientName(clients, owner) ? ` ${clientName(clients, owner)}` : ''}`;
    case 'transfer_return_in': return `Returned from client${clientName(clients, owner) ? ` ${clientName(clients, owner)}` : ''}`;
    case 'agency_margin': return 'Margin earned';
    case 'agency_margin_reversal': return 'Margin reversed';
    default: return r.type;
  }
}

function Stat({ label, value, testId }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-base font-black" data-testid={testId}>{value}</p>
    </div>
  );
}

// Cursor-paginated table. `fetchPage(cursor)` resolves to { items, nextCursor }; `reloadKey` refetches page one.
function usePaged(fetchPage, reloadKey, fallback) {
  const [state, setState] = useState({ loading: true, items: [], cursor: null, error: '' });
  useEffect(() => {
    let alive = true;
    fetchPage(undefined)
      .then(({ data }) => { if (alive) setState({ loading: false, items: data.items || [], cursor: data.nextCursor || null, error: '' }); })
      .catch((e) => { if (alive) setState({ loading: false, items: [], cursor: null, error: errorMessage(e, fallback) }); });
    return () => { alive = false; };
  }, [fetchPage, reloadKey, fallback]);
  const more = async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { data } = await fetchPage(state.cursor);
      setState((s) => ({ loading: false, items: [...s.items, ...(data.items || [])], cursor: data.nextCursor || null, error: '' }));
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, fallback) }));
    }
  };
  return [state, more];
}

const signed = (m) => (m > 0 ? `+${formatMicro(m)}` : formatMicro(m));

export function WalletHistory({ agencyId, clients, reloadKey }) {
  const fetchPage = useCallback((cursor) => getAgencyLedger(agencyId, { cursor, limit: 25 }), [agencyId]);
  const [state, more] = usePaged(fetchPage, reloadKey, 'Could not load the wallet history');
  return (
    <section className={`${cardClass} space-y-2`}>
      <h2 className="font-black">Wallet history</h2>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Date</th><th className="pr-3">What</th><th className="pr-3">Change</th><th className="pr-3">Balance after</th><th>Note</th></tr></thead>
          <tbody>
            {state.items.map((r) => {
              const change = ledgerChangeMicro(r);
              // Margin rows are informational (they do not move the wallet balance): show the amount, negative for a reversal.
              const changeText = change || (r.type !== 'agency_margin' && r.type !== 'agency_margin_reversal') ? signed(change)
                : formatMicro(r.type === 'agency_margin_reversal' ? -(r.amountMicro || 0) : (r.amountMicro || 0));
              return (
                <tr key={r.id} className="border-t border-slate-100 align-top" data-testid="agency-ledger-row">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{formatDateTime(r.ts)}</td>
                  <td className="pr-3">{ledgerLabel(r, clients)}</td>
                  <td className="pr-3 whitespace-nowrap">{changeText}</td>
                  <td className="pr-3 whitespace-nowrap">{r.balanceAfter == null ? '' : formatMicro(r.balanceAfter)}</td>
                  <td>{r.note || r.customerNote || ''}</td>
                </tr>
              );
            })}
            {!state.loading && !state.error && !state.items.length && <tr><td colSpan={5} className="py-3 text-center text-slate-500">No wallet activity yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className={btnGhost} onClick={more}>Load more</button>}
    </section>
  );
}

const DIRECTION_LABELS = { to_client: 'Sent to client', to_agency: 'Returned to agency' };
const STATE_LABELS = { done: 'Done', debited: 'Processing', failed: 'Failed' };

export function TransfersTable({ agencyId, clients, reloadKey }) {
  const fetchPage = useCallback((cursor) => listAgencyTransfers(agencyId, { cursor, limit: 25 }), [agencyId]);
  const [state, more] = usePaged(fetchPage, reloadKey, 'Could not load transfers');
  return (
    <section className={`${cardClass} space-y-2`}>
      <h2 className="font-black">Transfers</h2>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr className="text-xs text-slate-500"><th className="py-1 pr-3">Date</th><th className="pr-3">Client</th><th className="pr-3">Direction</th><th className="pr-3">Amount</th><th className="pr-3">State</th><th className="pr-3">By</th><th>Note</th></tr></thead>
          <tbody>
            {state.items.map((t) => (
              <tr key={t.id} className="border-t border-slate-100 align-top" data-testid="transfer-row">
                <td className="py-1.5 pr-3 whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                <td className="pr-3">{clientName(clients, t.ownerId) || t.ownerId}</td>
                <td className="pr-3">{DIRECTION_LABELS[t.direction] || t.direction}</td>
                <td className="pr-3 whitespace-nowrap">{formatMicro(t.amountMicro)}</td>
                <td className="pr-3">{STATE_LABELS[t.state] || t.state}{t.error ? <span className="block text-xs text-red-600">{typeof t.error === 'string' ? t.error : t.error.message}</span> : null}</td>
                <td className="pr-3">{t.actor?.type || ''}</td>
                <td>{t.note || ''}</td>
              </tr>
            ))}
            {!state.loading && !state.error && !state.items.length && <tr><td colSpan={7} className="py-3 text-center text-slate-500">No transfers yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.cursor && !state.loading && <button type="button" className={btnGhost} onClick={more}>Load more</button>}
    </section>
  );
}

const belowZeroText = (micro) => (
  <>This takes the agency wallet below zero. The agency will owe <b>{formatMicro(micro)}</b> until it is topped up.</>
);

export function WalletCard({ agency, reloadKey, onChanged }) {
  const [state, setState] = useState({ loading: true, wallet: null, error: '' });
  const [dialog, setDialog] = useState(null);
  useEffect(() => {
    let alive = true;
    getAgencyWallet(agency.id)
      .then(({ data }) => { if (alive) setState({ loading: false, wallet: data, error: '' }); })
      .catch((e) => { if (alive) setState({ loading: false, wallet: null, error: errorMessage(e, 'Could not load the agency wallet') }); });
    return () => { alive = false; };
  }, [agency.id, reloadKey]);
  const w = state.wallet;
  const t = w?.totals || {};
  return (
    <section className={`${cardClass} space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-black">Agency wallet</h2>
        <div className="ml-auto flex gap-2">
          <button type="button" className={btnPrimary} disabled={!w} onClick={() => setDialog('add')}>Add funds</button>
          <button type="button" className={btnGhost} disabled={!w} onClick={() => setDialog('reduce')}>Reduce funds</button>
        </div>
      </div>
      {state.loading && <p className="text-sm text-slate-500">Loading...</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {w && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Balance" value={formatMicro(w.balanceMicro)} testId="wallet-balance" />
          <Stat label="Held" value={formatMicro(w.heldMicro)} testId="wallet-held" />
          <Stat label="Added" value={formatMicro(t.addedMicro)} testId="wallet-added" />
          <Stat label="Reduced" value={formatMicro(t.reducedMicro)} testId="wallet-reduced" />
          <Stat label="Sent to clients" value={formatMicro(t.transferredToClientsMicro)} testId="wallet-sent" />
          <Stat label="Returned from clients" value={formatMicro(t.returnedFromClientsMicro)} testId="wallet-returned" />
        </div>
      )}
      {dialog && w && (
        <FundsDialog
          customerName={agency.name}
          balanceMicro={w.balanceMicro}
          direction={dialog}
          submit={(body) => postAgencyFunds(agency.id, body)}
          belowZeroText={belowZeroText}
          onClose={() => setDialog(null)}
          onDone={() => onChanged()}
        />
      )}
    </section>
  );
}
