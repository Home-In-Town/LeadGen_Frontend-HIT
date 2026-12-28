import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('./adminApi', () => ({ listPayments: vi.fn() }));
import { listPayments } from './adminApi';
import PaymentsPage from './PaymentsPage';
import { ok, httpError } from './testUtils';

const totals = { month: '2026-10', count: 2, creditInr: 1500, gstInr: 270, totalInr: 1770 };
const row = (over = {}) => ({ id: 'p1', kind: 'owner', payerName: 'Asha Homes', status: 'credited', creditInr: 1000, gstInr: 180, totalInr: 1180, razorpayPaymentId: 'pay_1', createdAt: '2026-10-20T06:00:00.000Z', refundedInr: 0, extraPaymentIds: [], error: null, ...over });

beforeEach(() => {
  vi.clearAllMocks();
  listPayments.mockImplementation(() => ok({ items: [row()], nextCursor: null, totals }));
});

describe('Admin PaymentsPage', () => {
  it('shows month totals, rows and refund/duplicate warnings', async () => {
    listPayments.mockImplementation(() => ok({ items: [row(), row({ id: 'p2', kind: 'agency', payerName: 'Acme', status: 'refunded', refundedInr: 590, extraPaymentIds: ['pay_dup'] })], nextCursor: null, totals }));
    render(<PaymentsPage />);
    const rows = await screen.findAllByTestId('payment-row');
    expect(screen.getByTestId('month-credit').textContent).toBe('Rs 1,500.00');
    expect(screen.getByTestId('month-gst').textContent).toBe('Rs 270.00');
    expect(screen.getByTestId('month-total').textContent).toBe('Rs 1,770.00');
    expect(rows[0].textContent).toMatch(/Asha Homes.*Customer.*Credited.*pay_1/);
    expect(rows[1].textContent).toMatch(/Acme.*Agency.*Refunded Rs 590\.00.*Duplicate payment.*pay_dup/);
  });

  it('sends filters and pages with the cursor', async () => {
    listPayments.mockImplementation((p) => ok({ items: [row({ id: p.cursor ? 'p2' : 'p1' })], nextCursor: p.cursor ? null : 'c1', totals }));
    render(<PaymentsPage />);
    await screen.findByTestId('payment-row');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'credited' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'agency' } });
    await waitFor(() => expect(listPayments).toHaveBeenLastCalledWith({ limit: 25, status: 'credited', kind: 'agency' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByTestId('payment-row')).toHaveLength(2));
    expect(listPayments).toHaveBeenLastCalledWith({ limit: 25, status: 'credited', kind: 'agency', cursor: 'c1' });
  });

  it('shows an error', async () => {
    listPayments.mockImplementation(() => Promise.reject(httpError(500, { error: 'Something went wrong' })));
    render(<PaymentsPage />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Something went wrong/);
  });
});
