import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('./adminApi', () => ({ getWalletCustomers: vi.fn(), getBillingSummary: vi.fn() }));
import * as admin from './adminApi';
import CustomersPage from './CustomersPage';
import { ok, httpError } from './testUtils';
const M = 1000000;
const cust = (over = {}) => ({ ownerId: 'o1', name: 'Asha Sharma', phone: '9000000001', balanceMicro: 500 * M, demoLeftMicro: 50 * M, demoCapMicro: 50 * M, owesMicro: 0, spendableMicro: 600 * M, usedThisMonthMicro: 40 * M, profitMicro: 12 * M, status: 'active', wouldBlockCount: 0, ...over });
const list = (customers, total = customers.length) => ({ customers, total, page: 1, limit: 25, month: '2026-10' });
const summary = { month: '2026-10', mode: 'warn', blocked: 2, low: 3, owedMicro: 0, fundsHeldMicro: 10 * M, chargedThisMonthMicro: 900 * M, profitThisMonthMicro: 250 * M };
const renderPage = () => render(<MemoryRouter><CustomersPage /></MemoryRouter>);
beforeEach(() => {
  vi.clearAllMocks();
  admin.getWalletCustomers.mockImplementation(() => ok(list([
    cust(),
    cust({ ownerId: 'o2', name: 'Ravi Kumar', phone: '9000000002', balanceMicro: -30 * M, owesMicro: 30 * M, demoLeftMicro: 0, status: 'blocked', profitMicro: -2 * M }),
    cust({ ownerId: 'o3', name: 'Meena Joshi', phone: '9000000003', balanceMicro: 80 * M, status: 'low' }),
  ])));
  admin.getBillingSummary.mockImplementation(() => ok(summary));
});
describe('CustomersPage', () => {
  it('lists name, phone, balance, demo left, used, profit and a status pill per customer', async () => {
    renderPage();
    const row = await screen.findByTestId('customer-o1');
    expect(row.textContent).toMatch(/Asha Sharma/);
    expect(row.textContent).toMatch(/9000000001/);
    expect(row.textContent).toMatch(/Rs 500\.00/);
    expect(row.textContent).toMatch(/Rs 50\.00/);
    expect(row.textContent).toMatch(/Rs 40\.00/);
    expect(row.textContent).toMatch(/Rs 12\.00/);
    expect(screen.getAllByTestId('status-pill').map((p) => p.textContent)).toEqual(['Active', 'Blocked', 'Low']);
  });
  it('shows what a customer owes under the balance and a loss in red', async () => {
    renderPage();
    const row = await screen.findByTestId('customer-o2');
    expect(row.textContent).toMatch(/Rs 30\.00 owed/);
    expect(row.textContent).toMatch(/-Rs 30\.00/);
    expect(row.querySelector('.text-red-600')).toBeTruthy();
  });
  it('links each name to the customer page', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: 'Ravi Kumar' });
    expect(link.getAttribute('href')).toBe('/admin/customers/o2');
  });
  it('summary cards and the enforcement line come from the billing summary', async () => {
    renderPage();
    expect((await screen.findByTestId('sum-blocked')).textContent).toBe('2');
    expect(screen.getByTestId('sum-low').textContent).toBe('3');
    expect(screen.getByTestId('sum-charged').textContent).toBe('Rs 900.00');
    expect(screen.getByTestId('sum-profit').textContent).toBe('Rs 250.00');
    expect(screen.getByTestId('mode-text').textContent).toMatch(/Warn only: nobody is blocked yet/);
  });
  it('the status filter and sort call the API', async () => {
    renderPage();
    await screen.findByTestId('customer-o1');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'blocked' } });
    await waitFor(() => expect(admin.getWalletCustomers.mock.calls.some((c) => c[0].status === 'blocked')).toBe(true));
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'balance' } });
    await waitFor(() => expect(admin.getWalletCustomers.mock.calls.some((c) => c[0].sort === 'balance')).toBe(true));
  });
  it('search waits a moment, then calls the API with the text', async () => {
    renderPage();
    await screen.findByTestId('customer-o1');
    fireEvent.change(screen.getByLabelText('Search customers'), { target: { value: 'Ravi' } });
    await waitFor(() => expect(admin.getWalletCustomers.mock.calls.some((c) => c[0].search === 'Ravi')).toBe(true));
  });
  it('pages through the list', async () => {
    admin.getWalletCustomers.mockImplementation(() => ok({ customers: [cust()], total: 60, page: 1, limit: 25, month: '2026-10' }));
    renderPage();
    await screen.findByText('Page 1 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(admin.getWalletCustomers.mock.calls.some((c) => c[0].page === 2)).toBe(true));
  });
  it('shows an error with Retry when the list fails, and still works without the summary', async () => {
    admin.getBillingSummary.mockRejectedValue(httpError(500, { error: 'x' }));
    admin.getWalletCustomers.mockRejectedValueOnce(httpError(500, { error: 'Something went wrong' }));
    renderPage();
    expect(await screen.findByText(/Something went wrong/)).toBeTruthy();
    fireEvent.click(screen.getByText('Retry'));
    expect(await screen.findByTestId('customer-o1')).toBeTruthy();
    expect(screen.queryByTestId('summary-cards')).toBeNull();
  });
  it('explains Low and Blocked in plain words', async () => {
    renderPage();
    expect(await screen.findByText(/Low means Rs100 or less left \(Rs10 or less if never topped up\), or under 20% of this month's allowance left/)).toBeTruthy();
  });
});