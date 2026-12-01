import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
vi.mock('../api', () => ({ getCostWallet: vi.fn() }));
import { getCostWallet } from '../api';
import useCreditGate, { resetCreditGate } from './useCreditGate';
beforeEach(() => { vi.clearAllMocks(); resetCreditGate(); });
describe('useCreditGate', () => {
  it('is blocked only when the server reports the limit reached', async () => {
    getCostWallet.mockResolvedValue({ data: { mode: 'on', state: 'limit_reached' } });
    const { result } = renderHook(() => useCreditGate());
    await waitFor(() => expect(result.current.blocked).toBe(true));
    expect(result.current.message).toBe('Credit limit reached, contact admin to add funds.');
  });
  it('low is not blocked', async () => {
    getCostWallet.mockResolvedValue({ data: { mode: 'on', state: 'low' } });
    const { result } = renderHook(() => useCreditGate());
    await waitFor(() => expect(result.current.wallet).not.toBeNull());
    expect(result.current.blocked).toBe(false);
    expect(result.current.message).toBe('');
  });
  it('fails open when the wallet cannot be read', async () => {
    getCostWallet.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useCreditGate());
    await waitFor(() => expect(getCostWallet).toHaveBeenCalled());
    expect(result.current.blocked).toBe(false);
  });
  it('several components on one page ask the server once', async () => {
    getCostWallet.mockResolvedValue({ data: { mode: 'on', state: 'ok' } });
    renderHook(() => useCreditGate());
    renderHook(() => useCreditGate());
    renderHook(() => useCreditGate());
    await waitFor(() => expect(getCostWallet).toHaveBeenCalledTimes(1));
  });
  it('refresh asks again and picks up a top-up', async () => {
    getCostWallet.mockResolvedValueOnce({ data: { mode: 'on', state: 'limit_reached' } });
    const { result } = renderHook(() => useCreditGate());
    await waitFor(() => expect(result.current.blocked).toBe(true));
    getCostWallet.mockResolvedValueOnce({ data: { mode: 'on', state: 'ok' } });
    await act(async () => { await result.current.refresh(); });
    expect(result.current.blocked).toBe(false);
  });
});