/**
 * CampaignPage — credit limit: Start Campaign says why it is off, a 402 shows the message,
 * and a campaign the wallet paused is labelled (no silent failure).
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('../api', () => ({
  uploadCampaign: vi.fn(), listCampaigns: vi.fn(), getCampaignProgress: vi.fn(), getCampaignDeadLetters: vi.fn(),
  retryCampaign: vi.fn(), pauseCampaign: vi.fn(), resumeCampaign: vi.fn(), deleteCampaign: vi.fn(),
  getChannelStatus: vi.fn(), listProjects: vi.fn(), uploadProjectCampaign: vi.fn(), getCostWallet: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'o1', role: 'owner' } }) }));
vi.mock('../context/NotificationContext', () => ({ useNotifications: () => ({ socket: null }) }));
vi.mock('../components/CampaignSelector', () => ({ default: () => null }));
vi.mock('../components/ImportedLeadsTab', () => ({ default: () => null }));
import * as api from '../api';
import CampaignPage from './CampaignPage';
import { resetCreditGate } from '../hooks/useCreditGate';
const ok = (data) => Promise.resolve({ data });
const MSG = 'Credit limit reached, contact admin to add funds.';
const pick = async () => {
  const input = await waitFor(() => { const el = document.querySelector('input[type="file"]'); if (!el) throw new Error('no input'); return el; });
  fireEvent.change(input, { target: { files: [new File([new Uint8Array(400)], 'leads.xlsx')] } });
};
beforeEach(() => {
  vi.clearAllMocks();
  resetCreditGate();
  api.listCampaigns.mockImplementation(() => ok({ campaigns: [], totalPages: 1 }));
  api.getChannelStatus.mockImplementation(() => ok({ success: true, voice: true, whatsapp: true, email: true }));
  api.getCostWallet.mockImplementation(() => ok({ mode: 'on', state: 'ok' }));
});
describe('CampaignPage — credit limit', () => {
  it('disables Start Campaign with the clear message when the limit is reached (mode on)', async () => {
    api.getCostWallet.mockImplementation(() => ok({ mode: 'on', state: 'limit_reached' }));
    render(<CampaignPage />);
    await pick();
    expect(await screen.findByTestId('campaign-credit-limit')).toHaveTextContent(MSG);
    const btn = screen.getByRole('button', { name: /Start Campaign/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('title', MSG);
    fireEvent.click(btn);
    expect(api.uploadCampaign).not.toHaveBeenCalled();
  });
  it('a 402 from the upload shows the credit message instead of "Upload failed"', async () => {
    api.uploadCampaign.mockRejectedValue({ response: { status: 402, data: { success: false, code: 'CREDIT_LIMIT', error: MSG } } });
    render(<CampaignPage />);
    await pick();
    fireEvent.click(await screen.findByRole('button', { name: /Start Campaign/ }));
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    expect(screen.queryByText(/Upload failed/)).not.toBeInTheDocument();
  });
  it('labels a campaign the wallet paused, and a hand-paused one stays plain "paused"', async () => {
    api.listCampaigns.mockImplementation(() => ok({ totalPages: 1, campaigns: [
      { campaignId: 'c1', name: 'Diwali leads', status: 'paused', pauseReason: 'CREDIT_LIMIT', totalLeads: 10, createdAt: '2026-10-20T00:00:00Z' },
      { campaignId: 'c2', name: 'Manual stop', status: 'paused', pauseReason: null, totalLeads: 5, createdAt: '2026-10-20T00:00:00Z' },
    ] }));
    render(<CampaignPage />);
    expect(await screen.findByText('Paused: credit limit')).toBeInTheDocument();
    expect(screen.getByText('paused')).toBeInTheDocument();
  });
});