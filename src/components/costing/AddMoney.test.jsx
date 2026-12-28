import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../api', () => ({
  getCostWallet: vi.fn(), getCostWalletLedger: vi.fn(), getCostPrices: vi.fn(),
  getPaymentConfig: vi.fn(), createPaymentOrder: vi.fn(), verifyPayment: vi.fn(), getPayments: vi.fn(),
}));
import * as api from '../../api';
import CreditsCard from './CreditsCard';
import LowBalanceBanner from './LowBalanceBanner';
import { resetCreditGate } from '../../hooks/useCreditGate';
import { gstBreakdown, toPaise } from './gst';
import { loadRazorpay, CHECKOUT_SRC } from '../../utils/razorpayLoader';

const ok = (data, status = 200) => Promise.resolve({ data, status });
const config = (over = {}) => ({ enabled: true, keyId: 'rzp_test_x', gstPercent: 18, minInr: 500, maxInr: 500000, quickAmountsInr: [500, 1000], allowed: true, reason: null, ...over });
const order = { orderId: 'order_1', keyId: 'rzp_test_x', amountPaise: 118000, currency: 'INR', creditInr: 1000, gstInr: 180, totalInr: 1180, paymentId: 'p1' };
const response = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' };
const payment = (over = {}) => ({ id: 'p1', razorpayPaymentId: 'pay_1', status: 'credited', creditInr: 1000, gstInr: 180, totalInr: 1180, createdAt: '2026-10-20T06:00:00.000Z', ...over });

let options;
let failedHandler;
const open = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  resetCreditGate();
  options = undefined;
  window.Razorpay = vi.fn(function Razorpay(o) {
    options = o;
    this.open = open;
    this.on = (name, fn) => { if (name === 'payment.failed') failedHandler = fn; };
  });
  api.getCostWallet.mockImplementation(() => ok({ mode: 'on', state: 'ok', balanceMicro: 0, demoLeftMicro: 0, spendableMicro: 0, services: [] }));
  api.getCostWalletLedger.mockImplementation(() => ok({ items: [], nextCursor: null }));
  api.getCostPrices.mockImplementation(() => ok({ rates: [] }));
  api.getPaymentConfig.mockImplementation(() => ok(config()));
  api.getPayments.mockImplementation(() => ok({ items: [], nextCursor: null }));
  api.createPaymentOrder.mockImplementation(() => ok(order));
});
afterEach(() => { delete window.Razorpay; });

const startPayment = async () => {
  render(<CreditsCard />);
  fireEvent.click(await screen.findByRole('button', { name: '\u20B91,000' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pay with Razorpay' }));
  await waitFor(() => expect(open).toHaveBeenCalled());
};
const message = () => screen.getByTestId('payment-message').textContent;

describe('GST maths', () => {
  it('works in integer paise and rounds half up', () => {
    expect(gstBreakdown(toPaise('1000'), 18)).toEqual({ creditPaise: 100000, gstPaise: 18000, payPaise: 118000 });
    expect(gstBreakdown(toPaise('500.25'), 18).gstPaise).toBe(9005); // 9004.5
    expect(gstBreakdown(toPaise('500.24'), 18).gstPaise).toBe(9004); // 9004.32
    expect(toPaise('1.234')).toBeNull();
    expect(toPaise('-5')).toBeNull();
  });
});

describe('Add money', () => {
  it('keeps the contact support text when payments are not allowed', async () => {
    api.getPaymentConfig.mockImplementation(() => ok(config({ allowed: false, reason: 'AGENCY_CLIENT' })));
    render(<CreditsCard />);
    expect(await screen.findByTestId('how-to-add')).toBeTruthy();
    expect(screen.queryByTestId('add-money')).toBeNull();
    expect(screen.queryByTestId('payments-list')).toBeNull();
  });

  it('shows the breakdown and enforces min and max', async () => {
    render(<CreditsCard />);
    const input = await screen.findByLabelText('Top-up amount');
    const button = screen.getByRole('button', { name: 'Pay with Razorpay' });
    expect(button.disabled).toBe(true);
    for (const [value, error] of [['499.99', /minimum/], ['500000.01', /maximum/], ['12.345', /at most 2 decimals/]]) {
      fireEvent.change(input, { target: { value } });
      expect(screen.getByRole('alert').textContent).toMatch(error);
      expect(button.disabled).toBe(true);
    }
    for (const value of ['500', '500000']) {
      fireEvent.change(input, { target: { value } });
      expect(button.disabled).toBe(false);
    }
    fireEvent.change(input, { target: { value: '1000' } });
    expect(screen.getByTestId('gst-breakdown').textContent).toBe('Wallet credit \u20B91,000.00 + GST 18% \u20B9180.00 = You pay \u20B91,180.00');
  });

  it('creates one order, opens checkout, verifies and refreshes', async () => {
    api.verifyPayment.mockImplementation(() => ok({ status: 'credited', creditInr: 1000, balanceInr: 1000 }));
    render(<CreditsCard />);
    fireEvent.click(await screen.findByRole('button', { name: '\u20B91,000' }));
    const button = screen.getByRole('button', { name: 'Pay with Razorpay' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(api.createPaymentOrder).toHaveBeenCalledTimes(1);
    expect(api.createPaymentOrder).toHaveBeenCalledWith(1000);
    expect(options).toMatchObject({ key: 'rzp_test_x', order_id: 'order_1', amount: 118000, currency: 'INR', description: 'Wallet top-up' });
    await act(() => options.handler(response));
    expect(api.verifyPayment).toHaveBeenCalledWith(response);
    expect(message()).toMatch(/Payment successful/);
    await waitFor(() => expect(api.getCostWallet).toHaveBeenCalledTimes(2));
    expect(api.getCostWalletLedger).toHaveBeenCalledTimes(2);
    expect(api.getPayments).toHaveBeenCalledTimes(2);
  });

  it('shows the pending message on 202', async () => {
    api.verifyPayment.mockImplementation(() => ok({ status: 'pending' }, 202));
    await startPayment();
    await act(() => options.handler(response));
    expect(message()).toMatch(/Payment received, wallet will update shortly/);
  });

  it('tells the customer not to pay again when verify fails', async () => {
    api.verifyPayment.mockRejectedValue({ response: { status: 409, data: { error: 'The payment does not match this order.', code: 'PAYMENT_MISMATCH' } } });
    await startPayment();
    await act(() => options.handler(response));
    expect(message()).toMatch(/does not match this order.*do not pay again.*pay_1/);
  });

  it('unlocks the button when checkout is dismissed, and reports payment.failed', async () => {
    await startPayment();
    act(() => failedHandler({ error: { description: 'Card declined.' } }));
    expect(message()).toMatch(/Payment failed\. Card declined\./);
    expect(screen.getByRole('button', { name: 'Please wait...' }).disabled).toBe(true);
    act(() => options.modal.ondismiss());
    expect(screen.getByRole('button', { name: 'Pay with Razorpay' }).disabled).toBe(false);
    expect(api.verifyPayment).not.toHaveBeenCalled();
  });

  it('shows the server error when the order cannot be created', async () => {
    api.createPaymentOrder.mockRejectedValue({ response: { data: { error: 'The payment provider did not respond. Please try again.' } } });
    render(<CreditsCard />);
    fireEvent.click(await screen.findByRole('button', { name: '\u20B9500' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pay with Razorpay' }));
    expect((await screen.findByTestId('payment-message')).textContent).toMatch(/did not respond/);
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pay with Razorpay' }).disabled).toBe(false);
  });
});

describe('Razorpay script loader', () => {
  const scripts = () => document.querySelectorAll(`script[src="${CHECKOUT_SRC}"]`);
  it('adds one script, and retries after a load failure', async () => {
    delete window.Razorpay;
    const first = loadRazorpay();
    expect(loadRazorpay()).toBe(first);
    expect(scripts()).toHaveLength(1);
    scripts()[0].onerror();
    await expect(first).rejects.toThrow(/Could not load/);
    expect(scripts()).toHaveLength(0);
    const second = loadRazorpay();
    window.Razorpay = function Fake() {};
    scripts()[0].onload();
    await expect(second).resolves.toBe(window.Razorpay);
    scripts()[0].remove();
  });
});

describe('Payments list', () => {
  it('lists payments and loads more', async () => {
    api.getPayments
      .mockImplementationOnce(() => ok({ items: [payment()], nextCursor: 'c1' }))
      .mockImplementationOnce(() => ok({ items: [payment({ id: 'p0', razorpayPaymentId: 'pay_0' })], nextCursor: null }));
    render(<CreditsCard />);
    const row = await screen.findByTestId('payment-row');
    expect(row.textContent).toMatch(/20 Oct 2026.*1,000\.00.*180\.00.*1,180\.00.*Credited.*pay_1/);
    fireEvent.click(screen.getByRole('button', { name: 'Load more payments' }));
    await waitFor(() => expect(screen.getAllByTestId('payment-row')).toHaveLength(2));
    expect(api.getPayments).toHaveBeenLastCalledWith({ cursor: 'c1', limit: 10 });
  });
});

describe('Low balance banner', () => {
  it('offers Add money when payments are allowed', async () => {
    api.getCostWallet.mockImplementation(() => ok({ mode: 'on', state: 'low', spendableMicro: 1000000 }));
    render(<MemoryRouter><LowBalanceBanner /></MemoryRouter>);
    expect((await screen.findByText('Add money')).getAttribute('href')).toBe('/wallet');
  });
});
