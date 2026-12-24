import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
vi.mock('./adminApi', () => ({
  listAgencies: vi.fn(), createAgency: vi.fn(), getAgency: vi.fn(), updateAgency: vi.fn(),
  listAgencyClients: vi.fn(), assignAgencyClient: vi.fn(), removeAgencyClient: vi.fn(), getAgencyUsage: vi.fn(), getAgencyPricing: vi.fn(), saveAgencyRule: vi.fn(),
  searchOwners: vi.fn(),
  getAgencyWallet: vi.fn(), getAgencyLedger: vi.fn(), postAgencyFunds: vi.fn(), transferAgencyFunds: vi.fn(), listAgencyTransfers: vi.fn(),
  listAgencyAdmins: vi.fn(), createAgencyAdmin: vi.fn(), resetAgencyAdminPin: vi.fn(), setAgencyAdminActive: vi.fn(),
}));
import * as admin from './adminApi';
import AgenciesPage from './AgenciesPage';
import AgencyDetailPage from './AgencyDetailPage';
import { ok, httpError } from './testUtils';

const M = 1000000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const agency = (over = {}) => ({
  id: 'ag1', name: 'dConsumeri MediaTech', slug: 'dconsumeri', status: 'active', appUrl: 'https://app.dconsumeri.com/', domains: [],
  contact: { name: '', email: '', phone: '' }, clientCount: 1, limits: { maxClients: 0 }, features: { allowSignup: true }, notes: '', balanceMicro: 500 * M,
  branding: { appName: 'dConsumeri AI', tagline: '', primaryColor: '#1E4FD8', accentColor: '#00C985', logoUrl: '', showPoweredBy: false },
  ...over,
});
const wallet = (over = {}) => ({
  agencyId: 'ag1', balanceMicro: 500 * M, heldMicro: 20 * M, nextCursor: null, recentLedger: [],
  totals: { addedMicro: 900 * M, reducedMicro: 50 * M, transferredToClientsMicro: 400 * M, returnedFromClientsMicro: 50 * M, marginMicro: 10 * M },
  ...over,
});
const row = (over) => ({ id: 'l1', type: 'topup', amountMicro: 100 * M, paidDelta: 100 * M, ts: '2026-01-05T10:00:00Z', note: 'UPI', balanceAfter: 500 * M, ...over });
const adminRow = (over = {}) => ({ id: 'a1', name: 'Neha', phone: '9000000002', isActive: true, mustChangePin: true, lastLoginAt: null, createdAt: '2026-01-01T00:00:00Z', ...over });

const renderDetail = () => render(
  <MemoryRouter initialEntries={['/admin/agencies/ag1']}>
    <Routes>
      <Route path="/admin/agencies" element={<AgenciesPage />} />
      <Route path="/admin/agencies/:agencyId" element={<AgencyDetailPage />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  admin.listAgencies.mockImplementation(() => ok({ agencies: [agency(), agency({ id: 'ag2', slug: 'nobal', balanceMicro: null })] }));
  admin.getAgency.mockImplementation(() => ok({ agency: agency() }));
  admin.listAgencyClients.mockImplementation(() => ok({ clients: [{ ownerId: 'o1', name: 'Patil Realty', email: 'p@x.in', phone: '9000000001', createdAt: null, lastLoginAt: null }] }));
  admin.getAgencyUsage.mockImplementation(() => ok({ month: '2026-01', clientCount: 1, totals: { costMicro: 0, chargeMicro: 0, profitMicro: 0, leads: 0 }, byComponent: [], byClient: [] }));
  admin.getAgencyWallet.mockImplementation(() => ok(wallet()));
  admin.getAgencyPricing.mockImplementation(() => ok({ agency: { id: 'ag1', name: 'x', slug: 'x' }, rows: [], history: [] }));
  admin.getAgencyLedger.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyTransfers.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [] }));
});

describe('agencies list', () => {
  it('shows the wallet balance, or n/a when it is unavailable', async () => {
    render(<MemoryRouter><AgenciesPage /></MemoryRouter>);
    expect((await screen.findByTestId('agency-dconsumeri')).textContent).toMatch(/Rs 500\.00/);
    expect(screen.getByTestId('agency-nobal').textContent).toMatch(/n\/a/);
  });
});

describe('agency wallet card and funds dialog', () => {
  it('shows balance, held and totals', async () => {
    renderDetail();
    expect((await screen.findByTestId('wallet-balance')).textContent).toBe('Rs 500.00');
    expect(screen.getByTestId('wallet-held').textContent).toBe('Rs 20.00');
    expect(screen.getByTestId('wallet-added').textContent).toBe('Rs 900.00');
    expect(screen.getByTestId('wallet-reduced').textContent).toBe('Rs 50.00');
    expect(screen.getByTestId('wallet-sent').textContent).toBe('Rs 400.00');
    expect(screen.getByTestId('wallet-returned').textContent).toBe('Rs 50.00');
  });

  it('shows an error when the wallet cannot be loaded', async () => {
    admin.getAgencyWallet.mockImplementation(() => Promise.reject(httpError(500, { error: 'Wallet down' })));
    renderDetail();
    expect(await screen.findByText('Wallet down')).toBeTruthy();
  });

  it('add funds posts to the agency wallet with a UUID requestId and refreshes the wallet', async () => {
    admin.postAgencyFunds.mockResolvedValue({ data: { ok: true, duplicate: false, direction: 'add', amountInr: 100, balanceBeforeInr: 500, balanceAfterInr: 600, ledgerId: 'l9' } });
    renderDetail();
    await screen.findByTestId('wallet-balance');
    fireEvent.click(screen.getByRole('button', { name: 'Add funds' }));
    const dlg = screen.getByRole('dialog');
    fireEvent.change(within(dlg).getByLabelText('Amount'), { target: { value: '100' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'Bank transfer received' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Continue' }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Confirm add' }));
    expect((await within(dlg).findByTestId('funds-done')).textContent).toMatch(/Balance was Rs 500\.00, now Rs 600\.00/);
    const [id, body] = admin.postAgencyFunds.mock.calls[0];
    expect(id).toBe('ag1');
    expect(body).toMatchObject({ direction: 'add', amount: '100', note: 'Bank transfer received' });
    expect(body.requestId).toMatch(UUID);
    await waitFor(() => expect(admin.getAgencyWallet.mock.calls.length).toBeGreaterThan(1));
  });

  it('reduce below zero asks for explicit confirmation, then sends force', async () => {
    admin.postAgencyFunds.mockResolvedValue({ data: { ok: true, duplicate: false, direction: 'reduce', amountInr: 600, balanceBeforeInr: 500, balanceAfterInr: -100, ledgerId: 'l9' } });
    renderDetail();
    await screen.findByTestId('wallet-balance');
    fireEvent.click(screen.getByRole('button', { name: 'Reduce funds' }));
    const dlg = screen.getByRole('dialog');
    fireEvent.change(within(dlg).getByLabelText('Amount'), { target: { value: '600' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'Correction of a wrong top-up' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Continue' }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Confirm reduce' }));
    expect((await within(dlg).findByTestId('funds-below-zero')).textContent).toMatch(/agency will owe Rs 100\.00/);
    expect(admin.postAgencyFunds).not.toHaveBeenCalled();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Yes, take it below zero' }));
    await waitFor(() => expect(admin.postAgencyFunds).toHaveBeenCalledTimes(1));
    expect(admin.postAgencyFunds.mock.calls[0][1].force).toBe(true);
  });
});

describe('wallet history', () => {
  it('uses human labels, resolves the client name, and loads more', async () => {
    admin.getAgencyLedger
      .mockResolvedValueOnce({ data: { items: [
        row({ id: 'l1', type: 'topup' }),
        row({ id: 'l2', type: 'transfer_out', paidDelta: -40 * M, amountMicro: 40 * M, ref: { ownerId: 'o1' } }),
        row({ id: 'l3', type: 'reduction', paidDelta: -5 * M, amountMicro: 5 * M }),
      ], nextCursor: 'c1' } })
      .mockResolvedValueOnce({ data: { items: [
        row({ id: 'l4', type: 'transfer_return_in', paidDelta: 10 * M, amountMicro: 10 * M, ref: { ownerId: 'o1' } }),
        row({ id: 'l5', type: 'agency_margin', paidDelta: 0, amountMicro: 2 * M }),
      ], nextCursor: null } });
    renderDetail();
    await waitFor(() => expect(screen.getAllByTestId('agency-ledger-row')).toHaveLength(3));
    const text = screen.getAllByTestId('agency-ledger-row').map((r) => r.textContent).join('|');
    expect(text).toMatch(/Funds added/);
    expect(text).toMatch(/Funds reduced/);
    expect(text).toMatch(/Sent to client Patil Realty/);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByTestId('agency-ledger-row')).toHaveLength(5));
    expect(admin.getAgencyLedger.mock.calls[1][1]).toMatchObject({ cursor: 'c1' });
    const all = screen.getAllByTestId('agency-ledger-row').map((r) => r.textContent).join('|');
    expect(all).toMatch(/Returned from client Patil Realty/);
    expect(all).toMatch(/Margin/);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });
});

describe('transfers', () => {
  const openTransfer = async () => {
    renderDetail();
    const rowEl = await screen.findByTestId('client-o1');
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Transfer' }));
    return screen.getByRole('dialog', { name: 'Transfer funds' });
  };
  const fillAndSend = (dlg, amount = '25', label = 'Send to client') => {
    fireEvent.change(within(dlg).getByLabelText('Amount'), { target: { value: amount } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'Monthly top-up' } });
    fireEvent.click(within(dlg).getAllByRole('button', { name: label }).pop());
  };

  it('sends money to the client and shows both balances', async () => {
    admin.transferAgencyFunds.mockResolvedValue({ status: 200, data: { ok: true, duplicate: false, state: 'done', agencyBalanceAfterInr: 475, clientBalanceAfterInr: 125 } });
    const dlg = await openTransfer();
    fillAndSend(dlg);
    expect((await within(dlg).findByTestId('transfer-done')).textContent).toMatch(/Agency wallet now Rs 475\.00, Patil Realty now Rs 125\.00/);
    const [id, owner, body] = admin.transferAgencyFunds.mock.calls[0];
    expect([id, owner]).toEqual(['ag1', 'o1']);
    expect(body).toMatchObject({ direction: 'to_client', amount: '25', note: 'Monthly top-up' });
    expect(body.requestId).toMatch(UUID);
  });

  it('return to agency sends direction to_agency', async () => {
    admin.transferAgencyFunds.mockResolvedValue({ status: 200, data: { ok: true, state: 'done', agencyBalanceAfterInr: 525, clientBalanceAfterInr: 75 } });
    const dlg = await openTransfer();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Return to agency' }));
    fillAndSend(dlg, '25', 'Return to agency');
    await within(dlg).findByTestId('transfer-done');
    expect(admin.transferAgencyFunds.mock.calls[0][2].direction).toBe('to_agency');
  });

  it('shows the available and requested amounts on INSUFFICIENT_FUNDS', async () => {
    admin.transferAgencyFunds.mockRejectedValue(httpError(409, { code: 'INSUFFICIENT_FUNDS', error: 'Insufficient', availableInr: 10, requestedInr: 25 }));
    const dlg = await openTransfer();
    fillAndSend(dlg);
    expect(await within(dlg).findByText('Not enough funds. Available Rs 10.00, requested Rs 25.00.')).toBeTruthy();
    expect(within(dlg).queryByTestId('transfer-done')).toBeNull();
  });

  it('says it is processing on a 202', async () => {
    admin.transferAgencyFunds.mockResolvedValue({ status: 202, data: { pending: true, state: 'debited' } });
    const dlg = await openTransfer();
    fillAndSend(dlg);
    expect((await within(dlg).findByTestId('transfer-pending')).textContent).toMatch(/Processing/);
  });

  it('explains a suspended agency, and a retry keeps the same requestId', async () => {
    admin.transferAgencyFunds.mockRejectedValueOnce(httpError(409, { code: 'AGENCY_SUSPENDED', error: 'x' }));
    admin.transferAgencyFunds.mockResolvedValueOnce({ status: 200, data: { ok: true, state: 'done', agencyBalanceAfterInr: 1, clientBalanceAfterInr: 2 } });
    const dlg = await openTransfer();
    fillAndSend(dlg);
    expect(await within(dlg).findByText(/agency is suspended/)).toBeTruthy();
    fireEvent.click(within(dlg).getAllByRole('button', { name: 'Send to client' }).pop());
    await within(dlg).findByTestId('transfer-done');
    expect(admin.transferAgencyFunds.mock.calls[0][2].requestId).toBe(admin.transferAgencyFunds.mock.calls[1][2].requestId);
  });

  it('lists transfers with the client name, direction, state and actor, and paginates', async () => {
    const t = (over) => ({ id: 't1', requestId: 'r1', direction: 'to_client', agencyId: 'ag1', ownerId: 'o1', amountMicro: 25 * M, state: 'done', actor: { type: 'superadmin' }, note: 'Monthly top-up', createdAt: '2026-01-05T10:00:00Z', ...over });
    admin.listAgencyTransfers
      .mockResolvedValueOnce({ data: { items: [t()], nextCursor: 'tc' } })
      .mockResolvedValueOnce({ data: { items: [t({ id: 't2', direction: 'to_agency', state: 'debited' })], nextCursor: null } });
    renderDetail();
    await waitFor(() => expect(screen.getAllByTestId('transfer-row')).toHaveLength(1));
    const first = screen.getByTestId('transfer-row').textContent;
    expect(first).toMatch(/Patil Realty/);
    expect(first).toMatch(/Sent to client/);
    expect(first).toMatch(/Rs 25\.00/);
    expect(first).toMatch(/Done/);
    expect(first).toMatch(/superadmin/);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByTestId('transfer-row')).toHaveLength(2));
    expect(screen.getAllByTestId('transfer-row')[1].textContent).toMatch(/Returned to agency.*Processing/);
  });
});

describe('remove client', () => {
  it('mentions the wallet in the confirmation and shows the returned amount', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    admin.removeAgencyClient.mockResolvedValue({ data: { ok: true, returnedMicro: 40 * M } });
    renderDetail();
    fireEvent.click(within(await screen.findByTestId('client-o1')).getByRole('button', { name: 'Remove' }));
    expect(confirm.mock.calls[0][0]).toMatch(/returns to the agency wallet/);
    expect((await screen.findByRole('status')).textContent).toBe('Rs 40.00 returned to the agency wallet');
  });

  it('shows no returned message when nothing was returned', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    admin.removeAgencyClient.mockResolvedValue({ data: { ok: true, returnedMicro: 0 } });
    renderDetail();
    fireEvent.click(within(await screen.findByTestId('client-o1')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(admin.removeAgencyClient).toHaveBeenCalledWith('ag1', 'o1'));
    expect(screen.queryByText(/returned to the agency wallet/)).toBeNull();
  });

  it('on BALANCE_RETURN_FAILED shows the error and keeps the client listed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    admin.removeAgencyClient.mockRejectedValue(httpError(409, { code: 'BALANCE_RETURN_FAILED', error: 'Could not return the balance to the agency' }));
    renderDetail();
    fireEvent.click(within(await screen.findByTestId('client-o1')).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Could not return the balance to the agency')).toBeTruthy();
    expect(screen.getByTestId('client-o1')).toBeTruthy();
  });
});

describe('agency admins card', () => {
  it('lists admins with status badges and the login URL hint', async () => {
    admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [adminRow(), adminRow({ id: 'a2', name: 'Ravi', phone: '9000000003', isActive: false, mustChangePin: false, lastLoginAt: '2026-01-02T05:00:00Z' })] }));
    renderDetail();
    const r1 = await screen.findByTestId('admin-a1');
    expect(r1.textContent).toMatch(/Neha.*9000000002.*Active.*Must change PIN.*Never/);
    expect(screen.getByTestId('admin-a2').textContent).toMatch(/Disabled/);
    expect(screen.getByTestId('admin-a2').textContent).not.toMatch(/Must change PIN/);
    expect(screen.getByText('https://app.dconsumeri.com/admin')).toBeTruthy();
  });

  it('adds an admin with a valid temporary PIN and reloads the list', async () => {
    admin.createAgencyAdmin.mockResolvedValue({ data: { admin: adminRow() } });
    renderDetail();
    await screen.findByText('Agency admins');
    fireEvent.change(screen.getByLabelText('Admin name'), { target: { value: 'Neha' } });
    fireEvent.change(screen.getByLabelText('Admin phone'), { target: { value: '9000000002' } });
    fireEvent.change(screen.getByLabelText('Temporary PIN'), { target: { value: '135792' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add admin' }));
    await waitFor(() => expect(admin.createAgencyAdmin).toHaveBeenCalledWith('ag1', { name: 'Neha', phone: '9000000002', pin: '135792' }));
    await waitFor(() => expect(admin.listAgencyAdmins.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByRole('status').textContent).toMatch(/must change the temporary PIN/);
  });

  it('rejects a weak PIN and a bad phone before calling the server', async () => {
    renderDetail();
    await screen.findByText('Agency admins');
    fireEvent.change(screen.getByLabelText('Admin phone'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Temporary PIN'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add admin' }));
    expect(screen.getByText('Phone must be 10 digits')).toBeTruthy();
    expect(screen.getByText(/Do not use a sequence/)).toBeTruthy();
    expect(admin.createAgencyAdmin).not.toHaveBeenCalled();
  });

  it('shows the server message when the phone is already used', async () => {
    admin.createAgencyAdmin.mockRejectedValue(httpError(409, { error: 'This phone number is already used' }));
    renderDetail();
    await screen.findByText('Agency admins');
    fireEvent.change(screen.getByLabelText('Admin phone'), { target: { value: '9000000002' } });
    fireEvent.change(screen.getByLabelText('Temporary PIN'), { target: { value: '135792' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add admin' }));
    expect(await screen.findByText('This phone number is already used')).toBeTruthy();
  });

  it('resets a PIN from the prompt, and ignores a weak one', async () => {
    admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [adminRow()] }));
    admin.resetAgencyAdminPin.mockResolvedValue({ data: { ok: true, admin: adminRow() } });
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('111111').mockReturnValueOnce('246813');
    renderDetail();
    const r = await screen.findByTestId('admin-a1');
    fireEvent.click(within(r).getByRole('button', { name: 'Reset PIN' }));
    expect(await screen.findByText(/same digit repeated/)).toBeTruthy();
    expect(admin.resetAgencyAdminPin).not.toHaveBeenCalled();
    fireEvent.click(within(r).getByRole('button', { name: 'Reset PIN' }));
    await waitFor(() => expect(admin.resetAgencyAdminPin).toHaveBeenCalledWith('ag1', 'a1', '246813'));
    expect(prompt).toHaveBeenCalledTimes(2);
  });

  it('disables an active admin and enables a disabled one', async () => {
    admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [adminRow(), adminRow({ id: 'a2', phone: '9000000003', isActive: false })] }));
    admin.setAgencyAdminActive.mockResolvedValue({ data: { ok: true, admin: adminRow() } });
    renderDetail();
    fireEvent.click(within(await screen.findByTestId('admin-a1')).getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(admin.setAgencyAdminActive).toHaveBeenCalledWith('ag1', 'a1', false));
    fireEvent.click(within(screen.getByTestId('admin-a2')).getByRole('button', { name: 'Enable' }));
    await waitFor(() => expect(admin.setAgencyAdminActive).toHaveBeenCalledWith('ag1', 'a2', true));
  });
});
