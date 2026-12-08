import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
import * as admin from './adminApi';
import AdminDashboardPage from './AdminDashboardPage';
import { ok } from './testUtils';

const dash = (over = {}) => ({
  range: { from: '2026-10-01', to: '2026-10-30', tz: 'Asia/Kolkata' },
  totals: { baseInr: 100, customerInr: 150, profitInr: 50, manualCostInr: 10, manualRevenueInr: 5, netProfitInr: 45 },
  baseMissingEvents: 0,
  byComponent: [{ component: 'tts', label: 'Text to speech', baseInr: 100, customerInr: 150, profitInr: 50 }],
  byDay: [{ day: '2026-10-29', baseInr: 40, customerInr: 60, profitInr: 20 }, { day: '2026-10-30', baseInr: 60, customerInr: 90, profitInr: 30 }],
  topOwners: { byRevenue: [{ ownerId: 'o1', name: 'Asha', customerInr: 150, profitInr: 50 }], byProfit: [{ ownerId: 'o1', name: 'Asha', customerInr: 150, profitInr: 50 }] },
  projection: { baseInr: 300, customerInr: 450, profitInr: 150, label: 'estimate', confidence: 'medium' },
  ...over,
});
beforeEach(() => { vi.clearAllMocks(); admin.getDashboard.mockImplementation(() => ok(dash())); });

describe('AdminDashboardPage', () => {
  it('shows base, customer price and profit totals and the owner tables', async () => {
    render(<AdminDashboardPage />);
    expect((await screen.findByTestId('t-base')).textContent).toBe('₹100.00');
    expect(screen.getByTestId('t-customer').textContent).toBe('₹150.00');
    expect(screen.getByTestId('t-profit').textContent).toBe('₹50.00');
    expect(screen.getByTestId('t-net').textContent).toBe('₹45.00');
    expect(screen.getByText('Top owners by revenue')).toBeTruthy();
    expect(screen.getByText('Top owners by profit')).toBeTruthy();
    expect(screen.getByText('Text to speech')).toBeTruthy();
  });

  it('requests the selected month by default', async () => {
    render(<AdminDashboardPage />);
    await screen.findByTestId('t-base');
    expect(admin.getDashboard.mock.calls[0][0]).toEqual({ month: expect.stringMatching(/^\d{4}-\d{2}$/) });
  });

  it('labels the projection as an estimate', async () => {
    render(<AdminDashboardPage />);
    const card = await screen.findByTestId('projection');
    expect(card.textContent).toMatch(/Estimate/);
    expect(card.textContent).toMatch(/₹450\.00/);
  });

  it('hides the projection when it is null', async () => {
    admin.getDashboard.mockImplementation(() => ok(dash({ projection: null })));
    render(<AdminDashboardPage />);
    await screen.findByTestId('t-base');
    expect(screen.queryByTestId('projection')).toBeNull();
  });

  it('shows negative profit as red with a minus sign, and marks the day on the trend', async () => {
    admin.getDashboard.mockImplementation(() => ok(dash({
      totals: { baseInr: 100, customerInr: 80, profitInr: -20, manualCostInr: 0, manualRevenueInr: 0, netProfitInr: -20 },
      byDay: [{ day: '2026-10-30', baseInr: 100, customerInr: 80, profitInr: -20 }],
    })));
    render(<AdminDashboardPage />);
    const p = await screen.findByTestId('t-profit');
    const neg = p.querySelector('[data-negative="true"]');
    expect(neg.textContent).toBe('-₹20.00');
    expect(neg.className).toMatch(/text-red/);
    expect(screen.getAllByTestId('neg-point').length).toBe(1);
  });

  it('blocks a range longer than 366 days without calling the API', async () => {
    render(<AdminDashboardPage />);
    await screen.findByTestId('t-base');
        fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-01-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-01-01' } });
    expect(await screen.findByText(/at most 366 days/)).toBeTruthy();
    const last = admin.getDashboard.mock.calls[admin.getDashboard.mock.calls.length - 1][0];
    expect(last.from === '2024-01-01' && last.to === '2026-01-01').toBe(false);
  });

  it('shows the missing-base banner', async () => {
    admin.getDashboard.mockImplementation(() => ok(dash({ baseMissingEvents: 7 })));
    render(<AdminDashboardPage />);
    expect(await screen.findByText(/7 events have no base cost; profit on these is overstated/)).toBeTruthy();
  });
});
