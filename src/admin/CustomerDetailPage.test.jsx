import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
vi.mock('./adminApi', () => ({
  getWalletCustomer: vi.fn(), getWalletLedger: vi.fn(), getOwnerOverrides: vi.fn(), getDashboard: vi.fn(),
  postFunds: vi.fn(), recheckWallet: vi.fn(), saveRule: vi.fn(),
  getCustomerFbCampaigns: vi.fn(() => new Promise(() => {})), saveCustomerFbCampaigns: vi.fn(),
}));
import * as admin from './adminApi';
import CustomerDetailPage from './CustomerDetailPage';
import { ok, httpError } from './testUtils';
const M = 1000000;
const customer = (over = {}) => ({
  ownerId: 'o1', name: 'Asha Sharma', phone: '9000000001', status: 'active', mode: 'on', balanceMicro: 500 * M, heldMicro: 0, demoLeftMicro: 60 * M, demoCapMicro: 100 * M,
  owesMicro: 0, spendableMicro: 560 * M, usedThisMonthMicro: 40 * M, costThisMonthMicro: 30 * M, profitThisMonthMicro: 10 * M, unbilledCount: 0, wouldBlockCount: 0, recentLedger: [],
  audit: [{ at: '2026-10-20T10:00:00.000Z', adminId: 'a1', adminPhone: '9000000000', action: 'fund_add', amountMicro: 500 * M, balanceBefore: { paid: 0 }, balanceAfter: { paid: 500 * M }, note: 'UPI ref 123', forced: false, result: 'ok' }],
  ...over,
});
const priceRows = [
  { service: 'telephony:', component: 'telephony', subKey: '', label: 'AI calling', unit: 'per minute', baseRate: 4, defaultRate: 6, customerRate: 6, profitPerUnit: 2, effectiveFrom: null, source: 'default', ruleMode: 'fixed' },
  { service: 'whatsapp:marketing', component: 'whatsapp', subKey: 'marketing', label: 'WhatsApp marketing', unit: 'per message', baseRate: 0.78, defaultRate: 0.9, customerRate: 0.85, profitPerUnit: 0.07, effectiveFrom: '2026-10-01T00:00:00.000Z', source: 'custom', ruleMode: 'fixed' },
  { service: 'otp:', component: 'otp', subKey: '', label: 'OTP SMS', unit: 'per message', baseRate: null, defaultRate: 0.5, customerRate: 0.5, profitPerUnit: null, effectiveFrom: null, source: 'default', ruleMode: null },
];
const ledgerItem = (over = {}) => ({ id: 'l1', type: 'topup', ts: '2026-10-20T10:00:00.000Z', amountMicro: 500 * M, paidDelta: 500 * M, demoDelta: 0, balanceAfter: { paid: 500 * M, demo: 100 * M }, note: 'UPI ref 123', customerNote: 'Thanks', actor: { kind: 'admin', phone: '9000000000' }, ...over });
const dash = { totals: { baseInr: 30, customerInr: 40, profitInr: 10 }, byComponent: [{ component: 'telephony', label: 'AI calling', baseInr: 30, customerInr: 40, profitInr: 10 }] };
const renderPage = () => render(
  <MemoryRouter initialEntries={['/admin/customers/o1']}>
    <Routes><Route path="/admin/customers/:ownerId" element={<CustomerDetailPage />} /><Route path="/admin" element={<div>CUSTOMER LIST</div>} /></Routes>
  </MemoryRouter>,
);
beforeEach(() => {
  vi.clearAllMocks();
  admin.getWalletCustomer.mockImplementation(() => ok(customer()));
  admin.getOwnerOverrides.mockImplementation(() => ok({ owner: { id: 'o1' }, overrides: [], rows: priceRows, history: [] }));
  admin.getWalletLedger.mockImplementation(() => ok({ items: [ledgerItem()], nextCursor: null }));
  admin.getDashboard.mockImplementation(() => ok(dash));
});
describe('CustomerDetailPage', () => {
  it('shows the three numbers and two big buttons', async () => {
    renderPage();
    expect((await screen.findByTestId('balance')).textContent).toBe('Rs 500.00');
    expect(screen.getByTestId('demo-left').textContent).toBe('Rs 60.00');
    expect(screen.getByTestId('used').textContent).toBe('Rs 40.00');
    expect(screen.getByRole('button', { name: 'Add funds' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reduce funds' })).toBeTruthy();
    expect(screen.getByTestId('customer-name').textContent).toBe('Asha Sharma');
  });
  it('shows what the customer owes', async () => {
    admin.getWalletCustomer.mockImplementation(() => ok(customer({ balanceMicro: -20 * M, owesMicro: 20 * M, status: 'blocked' })));
    renderPage();
    expect(await screen.findByText(/Rs 20\.00 owed, repaid from the next top-up/)).toBeTruthy();
  });
  it('Add funds opens the dialog; saving refreshes the customer', async () => {
    admin.postFunds.mockResolvedValue({ data: { ok: true, duplicate: false, direction: 'add', amountInr: 100, balanceBeforeInr: 500, balanceAfterInr: 600, ledgerId: 'l2' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add funds' }));
    const dlg = await screen.findByRole('dialog', { name: 'Add funds' });
    fireEvent.change(within(dlg).getByLabelText('Amount'), { target: { value: '100' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'UPI payment' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Continue' }));
    expect(within(dlg).getByTestId('funds-confirm').textContent).toMatch(/Balance now Rs 500\.00, after Rs 600\.00/);
    const before = admin.getWalletCustomer.mock.calls.length;
    fireEvent.click(within(dlg).getByRole('button', { name: 'Confirm add' }));
    await within(dlg).findByTestId('funds-done');
    await waitFor(() => expect(admin.getWalletCustomer.mock.calls.length).toBeGreaterThan(before));
  });
  it('price table: service, our default rate, their rate, profit per unit; no jargon', async () => {
    renderPage();
    const calls = await screen.findByTestId('price-telephony:');
    expect(calls.textContent).toMatch(/AI calling/);
    expect(calls.textContent).toMatch(/Rs 6\.00/);
    expect(calls.textContent).toMatch(/Rs 2\.00/);
    const wa = screen.getByTestId('price-whatsapp:marketing');
    expect(wa.textContent).toMatch(/Rs 0\.90/);
    expect(wa.textContent).toMatch(/Rs 0\.85/);
    expect(wa.textContent).toMatch(/Custom/);
    expect(screen.getByTestId('price-otp:').textContent).toMatch(/Our cost is not set/);
    expect(document.body.textContent).not.toMatch(/subKey|basis point|percentBp/i);
  });
  it('editing sets a fixed rate for this customer only, from now', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, warning: null } });
    renderPage();
    const calls = await screen.findByTestId('price-telephony:');
    fireEvent.click(within(calls).getByRole('button', { name: 'Edit' }));
    expect(screen.getByText('Applies from now. Earlier usage keeps its old price.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Rate'), { target: { value: '5.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toMatchObject({ scope: 'owner', ownerId: 'o1', component: 'telephony', subKey: '', mode: 'fixed', fixed: { perUnitInr: 5.5 } });
    expect(admin.saveRule.mock.calls[0][0].effectiveFrom).toBeUndefined();
  });
  it('Reset to default posts an inherit rule and is offered only for a custom price', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false } });
    renderPage();
    const calls = await screen.findByTestId('price-telephony:');
    fireEvent.click(within(calls).getByRole('button', { name: 'Edit' }));
    expect(screen.queryByRole('button', { name: 'Reset to default' })).toBeNull();
    fireEvent.click(within(calls).getByRole('button', { name: 'Edit' }));
    fireEvent.click(within(screen.getByTestId('price-whatsapp:marketing')).getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toMatchObject({ scope: 'owner', ownerId: 'o1', component: 'whatsapp', subKey: 'marketing', mode: 'inherit' });
    expect(admin.saveRule.mock.calls[0][0].fixed).toBeUndefined();
  });
  it('shows usage and profit per service for the month', async () => {
    renderPage();
    expect((await screen.findByTestId('usage-totals')).textContent).toMatch(/Charged ₹40\.00, our cost ₹30\.00, profit ₹10\.00/);
    expect(admin.getDashboard).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'o1' }));
  });
  it('ledger rows show type, signed amount, balance after, note and who', async () => {
    renderPage();
    const rows = await screen.findAllByTestId('ledger-row');
    expect(rows[0].textContent).toMatch(/Funds added/);
    expect(rows[0].textContent).toMatch(/\+Rs 500\.00/);
    expect(rows[0].textContent).toMatch(/UPI ref 123/);
    expect(rows[0].textContent).toMatch(/Customer sees: Thanks/);
    expect(rows[0].textContent).toMatch(/Admin \.\.0000/);
  });
  it('ledger filter by type and load more', async () => {
    admin.getWalletLedger.mockImplementationOnce(() => ok({ items: [ledgerItem()], nextCursor: 'c1' }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(admin.getWalletLedger.mock.calls.some((c) => c[1].cursor === 'c1')).toBe(true));
    fireEvent.change(screen.getByLabelText('Ledger type'), { target: { value: 'usage' } });
    await waitFor(() => expect(admin.getWalletLedger.mock.calls.some((c) => c[1].type === 'usage')).toBe(true));
  });
  it('the admin actions tab lists the audit rows', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Admin actions' }));
    expect(screen.getByText('Added funds')).toBeTruthy();
    expect(screen.getByText('UPI ref 123')).toBeTruthy();
  });
  it('Recheck balance calls the server and reports the result', async () => {
    admin.recheckWallet.mockResolvedValue({ data: { converged: true, busy: false, changed: [] } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Recheck balance' }));
    expect(await screen.findByText('Balance checked. Everything adds up.')).toBeTruthy();
    expect(admin.recheckWallet).toHaveBeenCalledWith('o1');
  });
  it('a missing customer shows the error and a way back', async () => {
    admin.getWalletCustomer.mockRejectedValue(httpError(404, { error: 'Customer not found' }));
    renderPage();
    expect(await screen.findByText(/Customer not found/)).toBeTruthy();
    expect(screen.getByText('Back to customers')).toBeTruthy();
  });
  it('says in Warn only mode that the customer is not blocked yet', async () => {
    admin.getWalletCustomer.mockImplementation(() => ok(customer({ mode: 'warn' })));
    renderPage();
    expect(await screen.findByText(/Warn only: this customer is not blocked yet/)).toBeTruthy();
  });
});