import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
vi.mock('../../api', () => ({ getCostWallet: vi.fn(), getCostWalletLedger: vi.fn() }));
import { getCostWallet, getCostWalletLedger } from '../../api';
import CreditsCard from './CreditsCard';
const M = 1000000;
const wallet = (over = {}) => ({
  mode: 'on', state: 'ok', balanceMicro: 500 * M, demoLeftMicro: 60 * M, demoCapMicro: 100 * M, owesMicro: 0, spendableMicro: 560 * M,
  usedThisMonthMicro: 40 * M, month: '2026-10', demoResetsOn: '2026-11-01', unbilledNote: false,
  services: [
    { key: 'calls', label: 'AI calling', rateLabel: 'Rs 6.00 / minute', minutes: 12.5, chargedMicro: 75 * M },
    { key: 'whatsapp', label: 'WhatsApp', chargedMicro: 9 * M, templates: [
      { category: 'marketing', rateLabel: 'Rs 0.85 / message', count: 10, chargedMicro: 8500000 },
      { category: 'utility', rateLabel: 'Rs 0.20 / message', count: 2, chargedMicro: 400000 },
      { category: 'authentication', rateLabel: 'Not priced yet', count: 0, chargedMicro: 0 },
    ] },
    { key: 'ai', label: 'AI replies', chargedMicro: 3 * M },
    { key: 'other', label: 'Other', chargedMicro: 1 * M },
  ],
  ...over,
});
const ledger = { items: [
  { kind: 'topup', day: '2026-10-20', ts: null, amountMicro: 500 * M, direction: 'credit', label: 'Funds added by admin', customerNote: 'Thanks for the payment' },
  { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 12 * M, direction: 'debit', label: 'AI calling', customerNote: null },
], nextCursor: null };
const ok = (data) => Promise.resolve({ data });
beforeEach(() => {
  vi.clearAllMocks();
  getCostWallet.mockImplementation(() => ok(wallet()));
  getCostWalletLedger.mockImplementation(() => ok(ledger));
});
describe('CreditsCard', () => {
  it('shows balance, free demo credit with its reset date, and used this month', async () => {
    render(<CreditsCard />);
    expect((await screen.findByTestId('credit-balance')).textContent).toBe('₹500.00');
    expect(screen.getByTestId('credit-demo').textContent).toBe('₹60.00');
    expect(screen.getByText(/of ₹100\.00, resets 1 Nov/)).toBeTruthy();
    expect(screen.getByTestId('credit-used').textContent).toBe('₹40.00');
  });
  it('lists calling, each WhatsApp template category, AI replies and other with the current rate', async () => {
    render(<CreditsCard />);
    const calls = await screen.findByTestId('svc-calls');
    expect(calls.textContent).toMatch(/Rs 6\.00 \/ minute/);
    expect(calls.textContent).toMatch(/12\.5 min/);
    expect(calls.textContent).toMatch(/₹75\.00/);
    expect(screen.getByTestId('svc-wa-marketing').textContent).toMatch(/Marketing template.*Rs 0\.85 \/ message.*10 sent.*₹8\.50/);
    expect(screen.getByTestId('svc-wa-utility').textContent).toMatch(/Rs 0\.20 \/ message/);
    expect(screen.getByTestId('svc-wa-authentication').textContent).toMatch(/Not priced yet/);
    expect(screen.getByTestId('svc-ai').textContent).toMatch(/₹3\.00/);
    expect(screen.getByTestId('svc-other').textContent).toMatch(/₹1\.00/);
  });
  it('shows the credit history: top-ups with the message, and usage', async () => {
    render(<CreditsCard />);
    const h = await screen.findByTestId('credit-history');
    await waitFor(() => expect(h.textContent).toMatch(/Funds added by admin/));
    expect(h.textContent).toMatch(/\+₹500\.00/);
    expect(h.textContent).toMatch(/Thanks for the payment/);
    expect(h.textContent).toMatch(/-₹12\.00/);
  });
  it('loads older history with the cursor', async () => {
    getCostWalletLedger.mockImplementationOnce(() => ok({ ...ledger, nextCursor: '2026-10-20' }));
    render(<CreditsCard />);
    fireEvent.click(await screen.findByText('Show older'));
    await waitFor(() => expect(getCostWalletLedger).toHaveBeenLastCalledWith({ cursor: '2026-10-20', limit: 15 }));
  });
  it('shows the red limit banner when the limit is reached (mode on)', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ state: 'limit_reached', balanceMicro: 0, demoLeftMicro: 0, spendableMicro: 0 })));
    render(<CreditsCard />);
    expect((await screen.findByTestId('banner-limit')).textContent).toBe('Credit limit reached, contact admin to add funds.');
  });
  it('shows an amber low banner in mode on', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ state: 'low', spendableMicro: 30 * M })));
    render(<CreditsCard />);
    expect((await screen.findByTestId('banner-low')).textContent).toMatch(/Running low: ₹30\.00 left/);
    expect(screen.queryByTestId('banner-limit')).toBeNull();
  });
  it('in warn mode the low text is the soft one and there is never a red limit banner', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ mode: 'warn', state: 'low' })));
    render(<CreditsCard />);
    expect((await screen.findByTestId('banner-low')).textContent).toBe('You are close to your limit. Funds will be required soon.');
    expect(screen.queryByTestId('banner-limit')).toBeNull();
  });
  it('shows no banner for a healthy account, and for a warn-mode owner who was never funded', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ mode: 'warn', state: 'ok', balanceMicro: 0 })));
    render(<CreditsCard />);
    await screen.findByTestId('credit-balance');
    expect(screen.queryByTestId('banner-low')).toBeNull();
    expect(screen.queryByTestId('banner-limit')).toBeNull();
  });
  it('says when part of the balance is owed', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ balanceMicro: -20 * M, owesMicro: 20 * M })));
    render(<CreditsCard />);
    expect(await screen.findByText(/Includes ₹20\.00 owed, taken from your next top-up/)).toBeTruthy();
  });
  it('renders nothing when credits are off or cannot be loaded', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ mode: 'off' })));
    const a = render(<CreditsCard />);
    await waitFor(() => expect(getCostWallet).toHaveBeenCalled());
    expect(a.container.textContent).toBe('');
    getCostWallet.mockImplementation(() => Promise.reject(new Error('down')));
    const b = render(<CreditsCard />);
    await waitFor(() => expect(getCostWallet).toHaveBeenCalledTimes(2));
    expect(b.container.textContent).toBe('');
  });
});