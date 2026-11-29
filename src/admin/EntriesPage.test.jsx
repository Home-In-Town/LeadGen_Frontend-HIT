import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
import * as admin from './adminApi';
import EntriesPage from './EntriesPage';
import { buildEntryBody } from './entryBody';
import { ok, httpError } from './testUtils';

const entry = (over = {}) => ({ id: 'e1', ownerId: null, ownerLabel: null, entryDay: '2026-10-12', kind: 'cost', component: null, costDeltaInr: 40, revenueDeltaInr: 0, customerVisible: false, customerLabel: null, note: 'server rent', createdBy: 'a', createdAt: '2026-10-12T00:00:00.000Z', reverses: null, isReversal: false, reversed: false, ...over });
beforeEach(() => { vi.clearAllMocks(); admin.listEntries.mockImplementation(() => ok({ entries: [entry()] })); });

describe('buildEntryBody', () => {
  const base = { kind: 'revenue', amount: '25.5', entryDay: '2026-10-12', owner: null, component: '', note: 'manual', customerVisible: false, customerLabel: '' };
  it('sends no cost or revenue deltas', () => {
    const { body } = buildEntryBody(base);
    expect(body).toEqual({ kind: 'revenue', entryDay: '2026-10-12', amountInr: 25.5, note: 'manual' });
    expect(Object.keys(body).some((k) => /delta/i.test(k))).toBe(false);
  });
  it('requires a label and owner when customer visible, and ignores the flag for cost kinds', () => {
    expect(buildEntryBody({ ...base, customerVisible: true }).errors.customerLabel).toBeTruthy();
    expect(buildEntryBody({ ...base, customerVisible: true, customerLabel: 'Credit', owner: { id: 'o1' } }).body).toMatchObject({ customerVisible: true, customerLabel: 'Credit', ownerId: 'o1' });
    expect(buildEntryBody({ ...base, kind: 'cost', customerVisible: true }).body.customerVisible).toBeUndefined();
  });
  it('rejects bad amounts and short notes', () => {
    expect(buildEntryBody({ ...base, amount: '0' }).errors.amountInr).toBeTruthy();
    expect(buildEntryBody({ ...base, amount: '1.234' }).errors.amountInr).toBeTruthy();
    expect(buildEntryBody({ ...base, note: 'ab' }).errors.note).toBeTruthy();
  });
});

describe('EntriesPage', () => {
  it('creates an entry without deltas', async () => {
    admin.createEntry.mockResolvedValue({ data: { entry: entry() } });
    render(<EntriesPage />);
    await screen.findByText('server rent');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '99' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'hosting bill' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    await waitFor(() => expect(admin.createEntry).toHaveBeenCalled());
    const body = admin.createEntry.mock.calls[0][0];
    expect(body).toMatchObject({ kind: 'cost', amountInr: 99, note: 'hosting bill' });
    expect(Object.keys(body).some((k) => /delta/i.test(k))).toBe(false);
  });

  it('customer-visible checkbox is disabled for cost and one-off cost, enabled for revenue kinds', async () => {
    render(<EntriesPage />);
    await screen.findByText('server rent');
    const box = screen.getByLabelText('Customer visible');
    expect(box.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'one_off_cost' } });
    expect(box.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'credit' } });
    expect(box.disabled).toBe(false);
    fireEvent.click(box);
    expect(screen.getByLabelText('Customer label')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'cost' } });
    expect(screen.queryByLabelText('Customer label')).toBeNull();
  });

  it('reverses with a note after confirm', async () => {
    admin.reverseEntry.mockResolvedValue({ data: { entry: entry({ id: 'e2', isReversal: true }) } });
    render(<EntriesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse' }));
    fireEvent.change(screen.getByLabelText('Reversal note'), { target: { value: 'entered twice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reverse' }));
    await waitFor(() => expect(admin.reverseEntry).toHaveBeenCalledWith('e1', 'entered twice'));
  });

  it('shows "Already reversed" on 409', async () => {
    admin.reverseEntry.mockRejectedValue(httpError(409, { error: 'Entry is already reversed' }));
    render(<EntriesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse' }));
    fireEvent.change(screen.getByLabelText('Reversal note'), { target: { value: 'again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reverse' }));
    expect(await screen.findByText('Already reversed')).toBeTruthy();
  });

  it('has no edit or delete controls, and no Reverse on reversed rows or reversals', async () => {
    admin.listEntries.mockImplementation(() => ok({ entries: [entry({ id: 'a', reversed: true }), entry({ id: 'b', isReversal: true, reverses: 'a' })] }));
    render(<EntriesPage />);
    await screen.findAllByText('server rent');
    expect(screen.queryByRole('button', { name: /delete|edit|remove entry/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reverse' })).toBeNull();
    expect(screen.getByText('Reversed')).toBeTruthy();
  });
});
