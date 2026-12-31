import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
vi.mock('../../api', () => ({ getCostWallet: vi.fn(), getCostWalletLedger: vi.fn(), getCostPrices: vi.fn(), getPaymentConfig: vi.fn(), getPayments: vi.fn() }));
import { getCostWallet, getCostWalletLedger, getCostPrices, getPaymentConfig, getPayments } from '../../api';
import CreditsCard from './CreditsCard';

const M = 1000000;
const wallet = (over = {}) => ({
  mode: 'on', state: 'ok', balanceMicro: 500 * M, demoLeftMicro: 30 * M, demoCapMicro: 50 * M, owesMicro: 0, spendableMicro: 560 * M,
  usedThisMonthMicro: 40 * M, month: '2026-10', demoResetsOn: null, unbilledNote: false,
  services: [
    { key: 'calls', label: 'AI calling', rateLabel: 'Rs 3.50 / minute', voices: [], minutes: 12.5, chargedMicro: 75 * M },
    { key: 'whatsapp', label: 'WhatsApp', templateRateLabel: 'Rs 1.00 / message', chargedMicro: 9 * M, templates: [
      { category: 'marketing', rateLabel: 'Rs 1.00 / message', count: 8, chargedMicro: 8 * M },
      { category: 'utility', rateLabel: 'Rs 1.00 / message', count: 2, chargedMicro: 1 * M },
      { category: 'service', rateLabel: 'Free', count: 30, chargedMicro: 0 },
    ] },
    { key: 'ai', label: 'AI replies', rateLabel: 'Free', count: 4, chargedMicro: 0 },
    { key: 'number', label: 'AI calling number', rateLabel: 'Rs 500.00 / year', period: 'year', chargedMicro: 500 * M },
    { key: 'other', label: 'Other', chargedMicro: 0 },
  ],
  ...over,
});
const D = '\u2013';
const prices = { rates: [
  { component: 'call', subKey: 'google', label: `AI call ${D} Google voice`, unit: 'per minute', rateInr: 3.5 },
  { component: 'call', subKey: 'sarvam', label: `AI call ${D} Sarvam voice`, unit: 'per minute', rateInr: 4.5 },
  { component: 'call', subKey: 'elevenlabs', label: `AI call ${D} ElevenLabs voice`, unit: 'per minute', rateInr: 5.5 },
  { component: 'wa_template', subKey: '', label: 'WhatsApp template message', unit: 'per message', rateInr: 1 },
  { component: 'wa_auto_reply', subKey: '', label: 'WhatsApp AI auto-reply', unit: 'per reply', rateInr: 0 },
  { component: 'number_rent', subKey: '', label: 'AI calling number', unit: 'per year', period: 'year', rateInr: 500 },
] };
const ledger = (extra = {}) => ({ items: [
  { kind: 'topup', day: '2026-10-20', ts: null, amountMicro: 500 * M, direction: 'credit', label: 'Funds added by admin', customerNote: 'Thanks for the payment' },
  { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 12 * M, direction: 'debit', label: 'AI calling', customerNote: null },
  { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 1 * M, direction: 'debit', label: 'WhatsApp', customerNote: null },
  { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 0.5 * M, direction: 'debit', label: 'AI replies', customerNote: null },
  { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 500 * M, direction: 'debit', label: 'AI calling number', customerNote: null },
  { kind: 'usage', day: '2026-10-19', ts: null, amountMicro: -2 * M, direction: 'debit', label: 'AI calling', customerNote: null },
  { kind: 'demo_grant', day: '2026-10-01', ts: null, amountMicro: 50 * M, direction: 'credit', label: 'Free signup credit', customerNote: null },
], nextCursor: null, ...extra });
const ok = (data) => Promise.resolve({ data });

beforeEach(() => {
  vi.clearAllMocks();
  getCostWallet.mockImplementation(() => ok(wallet()));
  getCostWalletLedger.mockImplementation(() => ok(ledger()));
  getCostPrices.mockImplementation(() => ok(prices));
  getPaymentConfig.mockImplementation(() => ok({ allowed: false }));
  getPayments.mockImplementation(() => ok({ items: [], nextCursor: null }));
});

describe('Wallet (CreditsCard)', () => {
  it('hides the free-credit box when there was no signup grant and nothing is left', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ demoLeftMicro: 0, demoCapMicro: 0 })));
    render(<CreditsCard />);
    await screen.findByTestId('wallet-balance');
    expect(screen.queryByTestId('wallet-demo')).toBeNull();
    expect(document.body.textContent).not.toMatch(/signup credit left/i);
  });

  it('shows available balance, one-time signup credit, and status OK', async () => {
    render(<CreditsCard />);
    expect((await screen.findByTestId('wallet-balance')).textContent).toBe('\u20B9500.00');
    expect(screen.getByTestId('wallet-demo').textContent).toBe('\u20B930.00');
    expect(screen.getByText('of \u20B950.00')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/resets|each month/i);
    expect(screen.getByTestId('wallet-status').textContent).toBe('OK');
  });
  it('shows Low and Empty from the backend state', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ state: 'low', spendableMicro: 30 * M })));
    const a = render(<CreditsCard />);
    expect((await within(a.container).findByTestId('wallet-status')).textContent).toBe('Low');
    a.unmount();
    getCostWallet.mockImplementation(() => ok(wallet({ state: 'limit_reached', balanceMicro: 0, demoLeftMicro: 0, spendableMicro: 0 })));
    render(<CreditsCard />);
    expect((await screen.findByTestId('wallet-status')).textContent).toBe('Empty');
  });
  it('says when part of the balance is owed', async () => {
    getCostWallet.mockImplementation(() => ok(wallet({ balanceMicro: -20 * M, owesMicro: 20 * M })));
    render(<CreditsCard />);
    expect(await screen.findByText(/Includes \u20B920\.00 owed, taken from your next top-up/)).toBeTruthy();
  });
  it('explains how to add money: contact support, no payment gateway', async () => {
    render(<CreditsCard />);
    const box = await screen.findByTestId('how-to-add');
    expect(box.textContent).toMatch(/Online payment is not available yet/);
    expect(box.textContent).toMatch(/Contact OneEmployee support/);
  });
  it('lists the 6 prices with unit and the calling-number period', async () => {
    render(<CreditsCard />);
    await waitFor(() => expect(screen.getAllByTestId('price-row')).toHaveLength(6));
    const rows = screen.getAllByTestId('price-row').map((r) => r.textContent);
    expect(rows[0]).toMatch(/Google voice.*per minute.*\u20B93\.50/);
    expect(rows[1]).toMatch(/Sarvam voice.*\u20B94\.50/);
    expect(rows[2]).toMatch(/ElevenLabs voice.*\u20B95\.50/);
    expect(rows[3]).toMatch(/WhatsApp template message.*per message.*\u20B91\.00/);
    expect(rows[4]).toMatch(/auto-reply.*per reply.*Free/);
    expect(rows[5]).toMatch(/AI calling number.*per year.*\u20B9500\.00/);
    expect(screen.getAllByText(/Email, OTP and normal WhatsApp replies are free\./).length).toBeGreaterThan(0);
  });
  it('shows a price with no fixed rate as a custom rate', async () => {
    getCostPrices.mockImplementation(() => ok({ rates: [{ ...prices.rates[0], rateInr: null }] }));
    render(<CreditsCard />);
    expect(await screen.findByText('Custom rate')).toBeTruthy();
  });
  it('shows this month usage: total and each service with counts', async () => {
    render(<CreditsCard />);
    expect((await screen.findByTestId('usage-total')).textContent).toBe('\u20B940.00');
    expect(screen.getByTestId('usage-calls').textContent).toMatch(/AI calls.*12\.5 min.*\u20B975\.00/);
    expect(screen.getByTestId('usage-whatsapp').textContent).toMatch(/WhatsApp templates.*10 messages.*\u20B99\.00/);
    expect(screen.getByTestId('usage-ai').textContent).toMatch(/auto-replies.*4 replies/);
    expect(screen.getByTestId('usage-number').textContent).toMatch(/AI calling number.*per year.*\u20B9500\.00/);
    expect(screen.queryByTestId('usage-other')).toBeNull();
  });
  it('labels transactions in plain words with +/- amounts', async () => {
    render(<CreditsCard />);
    await waitFor(() => expect(screen.getAllByTestId('ledger-row')).toHaveLength(7));
    const h = screen.getByTestId('wallet-history').textContent;
    expect(h).toMatch(/Funds added.*\+\u20B9500\.00/);
    expect(h).toMatch(/Thanks for the payment/);
    expect(h).toMatch(/Call charge.*-\u20B912\.00/);
    expect(h).toMatch(/WhatsApp template.*-\u20B91\.00/);
    expect(h).toMatch(/Auto-reply.*-\u20B90\.5000/);
    expect(h).toMatch(/Calling number rent.*-\u20B9500\.00/);
    expect(h).toMatch(/Refund \/ reversal: Call charge.*\+\u20B92\.00/);
    expect(h).toMatch(/Free signup credit.*\+\u20B950\.00/);
  });
  it('loads older history with the cursor and appends it', async () => {
    getCostWalletLedger.mockImplementationOnce(() => ok(ledger({ nextCursor: '2026-10-01' })));
    getCostWalletLedger.mockImplementationOnce(() => ok({ items: [{ kind: 'topup', day: '2026-09-02', amountMicro: 10 * M, direction: 'credit', label: 'Funds added by admin' }], nextCursor: null }));
    render(<CreditsCard />);
    fireEvent.click(await screen.findByText('Load more'));
    await waitFor(() => expect(getCostWalletLedger).toHaveBeenLastCalledWith({ cursor: '2026-10-01', limit: 15 }));
    await waitFor(() => expect(screen.getAllByTestId('ledger-row')).toHaveLength(8));
    expect(screen.queryByText('Load more')).toBeNull();
  });
  it('shows a retry when the wallet cannot be loaded', async () => {
    getCostWallet.mockImplementation(() => Promise.reject(new Error('down')));
    render(<CreditsCard />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load your wallet/);
  });
});
