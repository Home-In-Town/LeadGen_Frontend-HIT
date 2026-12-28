import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../api', () => ({
  getProfile: vi.fn(() => Promise.resolve({ data: { name: 'Owner', companyName: 'Acme', email: 'o@x.in', mobile: '9999999999' } })),
  updateProfile: vi.fn(), changePin: vi.fn(),
  getHomeinTownStatus: vi.fn(() => Promise.resolve({ data: { linked: false } })),
  verifyHitAccount: vi.fn(), confirmLinkHomeintown: vi.fn(), unlinkHomeintown: vi.fn(),
  getUsageStats: vi.fn(() => Promise.resolve({ data: { stats: { leads: { total: 1, hot: 0, warm: 0, cold: 1 }, voice: { totalMinutes: 0 }, whatsapp: { templatesSent: 0, aiReplies: 0 } } } })),
  syncIntegrationStatus: vi.fn(() => Promise.resolve({ data: { integrations: {} } })),
  getCostSummary: vi.fn(), getCostMonth: vi.fn(), getCostMonths: vi.fn(), getCostPrices: vi.fn(),
  getCostWallet: vi.fn(), getCostWalletLedger: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'owner' }, checkAuth: vi.fn() }) }));
vi.mock('../context/NotificationContext', () => ({ useNotifications: () => ({ addToast: vi.fn() }) }));
import ProfilePage from './ProfilePage';
import * as api from '../api';
beforeEach(() => vi.clearAllMocks());

describe('ProfilePage wallet link', () => {
  it('shows a See Wallet link instead of the costing panel, and does not call the costing API', async () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    const link = await screen.findByText('See Wallet');
    expect(link.closest('a').getAttribute('href')).toBe('/wallet');
    expect(screen.queryByTestId('costing-panel')).toBeNull();
    expect(screen.queryByTestId('credits-card')).toBeNull();
    expect(screen.queryByText('Costing / Usage')).toBeNull();
    expect(api.getCostSummary).not.toHaveBeenCalled();
    expect(api.getCostWallet).not.toHaveBeenCalled();
    expect(screen.getByText(/Account ID:/)).toBeTruthy();
  });
});
