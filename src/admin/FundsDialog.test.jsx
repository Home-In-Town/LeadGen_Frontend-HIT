import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
vi.mock('./adminApi', () => ({ postFunds: vi.fn() }));
import * as admin from './adminApi';
import FundsDialog from './FundsDialog';
import { httpError } from './testUtils';
const M = 1000000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const done = (over = {}) => ({ data: { ok: true, duplicate: false, direction: 'add', amountInr: 100, balanceBeforeInr: 50, balanceAfterInr: 150, ledgerId: 'l1', ...over } });
const show = (direction = 'add', balanceMicro = 50 * M, props = {}) => render(
  <FundsDialog ownerId="o1" customerName="Asha Sharma" balanceMicro={balanceMicro} direction={direction} onClose={() => {}} onDone={() => {}} {...props} />,
);
const fill = (amount, note = 'UPI payment received', customer) => {
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText('Note'), { target: { value: note } });
  if (customer) fireEvent.change(screen.getByLabelText('Message to customer'), { target: { value: customer } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};
beforeEach(() => { vi.clearAllMocks(); });
describe('FundsDialog', () => {
  it('has an internal note and an optional customer message', () => {
    show();
    expect(screen.getByLabelText('Note')).toBeTruthy();
    expect(screen.getByLabelText('Message to customer')).toBeTruthy();
  });
  it('validates amount and note before the confirm step', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/Enter an amount in rupees/)).toBeTruthy();
    expect(screen.getByText(/Note must be 3 to 200 characters/)).toBeTruthy();
    expect(screen.queryByTestId('funds-confirm')).toBeNull();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '10.555' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/up to 2 decimals/)).toBeTruthy();
  });
  it('the confirm step shows the balance now and after, and nothing is sent yet', () => {
    show('add', 50 * M);
    fill('100');
    expect(screen.getByTestId('funds-confirm').textContent).toMatch(/Balance now Rs 50\.00, after Rs 150\.00/);
    expect(admin.postFunds).not.toHaveBeenCalled();
  });
  it('add sends direction, amount, both notes and a UUID requestId, without force', async () => {
    admin.postFunds.mockResolvedValue(done());
    show('add');
    fill('100', 'UPI payment received', 'Thanks for the payment');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm add' }));
    await waitFor(() => expect(admin.postFunds).toHaveBeenCalledTimes(1));
    const [id, body] = admin.postFunds.mock.calls[0];
    expect(id).toBe('o1');
    expect(body).toMatchObject({ direction: 'add', amount: '100', note: 'UPI payment received', customerNote: 'Thanks for the payment' });
    expect(body.requestId).toMatch(UUID);
    expect(body.force).toBeUndefined();
  });
  it('shows the server before and after once saved', async () => {
    admin.postFunds.mockResolvedValue(done({ balanceBeforeInr: 50, balanceAfterInr: 150 }));
    const onDone = vi.fn();
    show('add', 50 * M, { onDone });
    fill('100');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm add' }));
    expect((await screen.findByTestId('funds-done')).textContent).toMatch(/Balance was Rs 50\.00, now Rs 150\.00/);
    expect(onDone).toHaveBeenCalled();
  });
  it('a double click on confirm sends one request, and a retry reuses the same requestId', async () => {
    let resolve;
    admin.postFunds.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
    show('add');
    fill('100');
    const btn = screen.getByRole('button', { name: 'Confirm add' });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(admin.postFunds).toHaveBeenCalledTimes(1);
    resolve(done());
    await screen.findByTestId('funds-done');
  });
  it('after a network error, trying again keeps the same requestId', async () => {
    admin.postFunds.mockRejectedValueOnce(Object.assign(new Error('Network Error'), {}));
    admin.postFunds.mockResolvedValueOnce(done());
    show('add');
    fill('100');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm add' }));
    await screen.findByText('Network Error');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm add' }));
    await screen.findByTestId('funds-done');
    expect(admin.postFunds.mock.calls[0][1].requestId).toBe(admin.postFunds.mock.calls[1][1].requestId);
  });
  it('a reduce that stays at or above zero needs one confirmation and no force', async () => {
    admin.postFunds.mockResolvedValue(done({ direction: 'reduce', balanceBeforeInr: 50, balanceAfterInr: 30 }));
    show('reduce', 50 * M);
    fill('20', 'Refund for a wrong top-up');
    expect(screen.getByTestId('funds-confirm').textContent).toMatch(/Balance now Rs 50\.00, after Rs 30\.00/);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reduce' }));
    await waitFor(() => expect(admin.postFunds).toHaveBeenCalled());
    expect(admin.postFunds.mock.calls[0][1].force).toBeUndefined();
    expect(admin.postFunds.mock.calls[0][1].direction).toBe('reduce');
  });
  it('a reduce below zero asks a second time and sends force only after it', async () => {
    admin.postFunds.mockResolvedValue(done({ direction: 'reduce', balanceBeforeInr: 50, balanceAfterInr: -10 }));
    show('reduce', 50 * M);
    fill('60', 'Chargeback from the bank');
    expect(screen.getByTestId('funds-confirm').textContent).toMatch(/after -Rs 10\.00/);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reduce' }));
    const warn = await screen.findByTestId('funds-below-zero');
    expect(warn.textContent).toMatch(/owe Rs 10\.00/);
    expect(warn.textContent).toMatch(/repaid from their next top-up/);
    expect(admin.postFunds).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, take it below zero' }));
    await waitFor(() => expect(admin.postFunds).toHaveBeenCalledTimes(1));
    expect(admin.postFunds.mock.calls[0][1].force).toBe(true);
  });
  it('if the server says the balance would go below zero, it asks for the explicit confirmation', async () => {
    admin.postFunds.mockRejectedValueOnce(httpError(409, { code: 'WOULD_GO_BELOW_ZERO', error: 'This would take the balance below zero.' }));
    show('reduce', 100 * M);
    fill('60', 'Reduce after a refund');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reduce' }));
    expect(await screen.findByTestId('funds-below-zero')).toBeTruthy();
  });
  it('shows server field errors on a 400', async () => {
    admin.postFunds.mockRejectedValue(httpError(400, { error: 'Invalid input', fields: { note: 'note must be 3 to 200 characters' } }));
    show('add');
    fill('100');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm add' }));
    expect(await screen.findByText('note must be 3 to 200 characters')).toBeTruthy();
  });
});