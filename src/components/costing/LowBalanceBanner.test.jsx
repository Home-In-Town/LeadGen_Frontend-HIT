import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../../api', () => ({ getCostWallet: vi.fn() }));
import { getCostWallet } from '../../api';
import { resetCreditGate } from '../../hooks/useCreditGate';
import LowBalanceBanner from './LowBalanceBanner';
import { walletStatus } from './walletStatus';

const M = 1000000;
const w = (over = {}) => ({ mode: 'on', state: 'ok', balanceMicro: 500 * M, demoLeftMicro: 0, spendableMicro: 500 * M, ...over });
const show = () => render(<MemoryRouter><LowBalanceBanner /></MemoryRouter>);

beforeEach(() => { vi.clearAllMocks(); resetCreditGate(); });

describe('LowBalanceBanner', () => {
  it('warns (amber) when low, with the amount left and a wallet link', async () => {
    getCostWallet.mockResolvedValue({ data: w({ state: 'low', spendableMicro: 42 * M }) });
    show();
    const b = await screen.findByTestId('low-balance-low');
    expect(b.textContent).toMatch(/Your balance is low: \u20B942\.00 left\. Calls and WhatsApp messages may stop when it runs out\. Contact OneEmployee support/);
    expect(screen.getByText('View wallet').getAttribute('href')).toBe('/wallet');
  });
  it('is red when empty', async () => {
    getCostWallet.mockResolvedValue({ data: w({ state: 'limit_reached', spendableMicro: 0 }) });
    show();
    const b = await screen.findByTestId('low-balance-empty');
    expect(b.className).toMatch(/red/);
    expect(b.getAttribute('role')).toBe('alert');
  });
  it('is hidden when OK', async () => {
    getCostWallet.mockResolvedValue({ data: w() });
    const { container } = show();
    await waitFor(() => expect(getCostWallet).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
  it('is hidden when the wallet cannot be read', async () => {
    getCostWallet.mockRejectedValue(new Error('down'));
    const { container } = show();
    await waitFor(() => expect(getCostWallet).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});

describe('walletStatus', () => {
  it('follows the backend state', () => {
    expect(walletStatus(w())).toBe('ok');
    expect(walletStatus(w({ state: 'low', spendableMicro: 5 * M }))).toBe('low');
    expect(walletStatus(w({ state: 'low', spendableMicro: 0 }))).toBe('empty');
    expect(walletStatus(w({ state: 'limit_reached', spendableMicro: 0 }))).toBe('empty');
    expect(walletStatus(w({ mode: 'off', state: 'low' }))).toBe('ok');
    expect(walletStatus(null)).toBe('ok');
  });
  it('falls back to below Rs 100 when the backend sends no state', () => {
    expect(walletStatus({ mode: 'on', spendableMicro: 99 * M })).toBe('low');
    expect(walletStatus({ mode: 'on', spendableMicro: 100 * M })).toBe('ok');
    expect(walletStatus({ mode: 'on', spendableMicro: 0 })).toBe('empty');
  });
});
