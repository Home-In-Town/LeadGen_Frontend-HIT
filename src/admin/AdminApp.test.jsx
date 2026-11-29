import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
vi.mock('../api', () => ({ default: {}, getCostSummary: vi.fn(), getCostMonth: vi.fn(), getCostMonths: vi.fn(), getCostPrices: vi.fn(), getLeadCost: vi.fn(), getLeadCostEvents: vi.fn() }));

import * as admin from './adminApi';
import * as ownerApi from '../api';
import AdminApp from './AdminApp';
import { randomPhone, randomPin, ok, httpError } from './testUtils';

const dash = { range: {}, totals: { baseInr: 0, customerInr: 0, profitInr: 0, manualCostInr: 0, manualRevenueInr: 0, netProfitInr: 0 }, baseMissingEvents: 0, byComponent: [], byDay: [], topOwners: { byRevenue: [], byProfit: [] }, projection: null };

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/admin/*" element={<AdminApp />} /><Route path="/login" element={<div>OWNER LOGIN</div>} /></Routes>
  </MemoryRouter>,
);

let session;
beforeEach(() => {
  vi.clearAllMocks();
  session = { authed: false, mustChangePin: true };
  admin.adminMe.mockImplementation(() => (session.authed
    ? ok({ admin: { role: 'superadmin', phoneLast4: '0000' }, mustChangePin: session.mustChangePin })
    : Promise.reject(httpError(401, { error: 'Unauthorized' }))));
  admin.adminLogin.mockImplementation(async () => { session.authed = true; return { data: { ok: true, mustChangePin: session.mustChangePin } }; });
  admin.adminLogout.mockImplementation(async () => { session.authed = false; return { data: { ok: true } }; });
  admin.getDashboard.mockImplementation(() => ok(dash));
  admin.getPricing.mockImplementation(() => ok({ components: [], history: [] }));
  admin.listEntries.mockImplementation(() => ok({ entries: [] }));
});

describe('AdminApp', () => {
  it('redirects an anonymous visit to /admin/login, not the owner login', async () => {
    renderAt('/admin/pricing');
    expect(await screen.findByText('Admin sign in')).toBeTruthy();
    expect(screen.queryByText('OWNER LOGIN')).toBeNull();
  });

  it('login lands on the dashboard with its own layout (no owner sidebar)', async () => {
    renderAt('/admin/login');
    fireEvent.change(await screen.findByLabelText('Phone'), { target: { value: randomPhone() } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: randomPin() } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByText('OneEmployee Admin')).toBeTruthy();
    expect(document.querySelector('meta[name="robots"][content="noindex"]')).toBeTruthy();
  });

  it('shows "Invalid phone or PIN" on 401', async () => {
    admin.adminLogin.mockRejectedValue(httpError(401, { error: 'Invalid phone or PIN' }));
    renderAt('/admin/login');
    fireEvent.change(await screen.findByLabelText('Phone'), { target: { value: randomPhone() } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: randomPin() } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Invalid phone or PIN')).toBeTruthy();
  });

  it('shows the lock message with minutes from retryAfterSec on 423', async () => {
    admin.adminLogin.mockRejectedValue(httpError(423, { error: 'Account locked', retryAfterSec: 600 }));
    renderAt('/admin/login');
    fireEvent.change(await screen.findByLabelText('Phone'), { target: { value: randomPhone() } });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: randomPin() } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Try again in 10 minutes/)).toBeTruthy();
  });

  it('shows the change-PIN banner while mustChangePin and hides it after', async () => {
    session.authed = true;
    renderAt('/admin');
    expect(await screen.findByText(/still using the initial PIN/)).toBeTruthy();
    session.mustChangePin = false;
    admin.adminChangePin.mockResolvedValue({ data: { ok: true } });
    fireEvent.click(screen.getAllByText('Change PIN')[0]);
    const cur = randomPin();
    fireEvent.change(await screen.findByLabelText('Current PIN'), { target: { value: cur } });
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '381946' } });
    fireEvent.change(screen.getByLabelText('Confirm new PIN'), { target: { value: '381946' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
    await waitFor(() => expect(screen.queryByText(/still using the initial PIN/)).toBeNull());
  });

  it('logout returns to the admin login', async () => {
    session.authed = true;
    renderAt('/admin');
    fireEvent.click(await screen.findByText('Logout'));
    expect(await screen.findByText('Admin sign in')).toBeTruthy();
  });

  it('never calls the owner api module', async () => {
    session.authed = true;
    renderAt('/admin');
    await screen.findByRole('heading', { name: 'Dashboard' });
    const called = Object.values(ownerApi).filter((f) => typeof f === 'function' && f.mock && f.mock.calls.length);
    expect(called.length).toBe(0);
  });
});
