import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
import * as admin from './adminApi';
import OwnerOverridesPage from './OwnerOverridesPage';
import { ok } from './testUtils';

beforeEach(() => {
  vi.clearAllMocks();
  admin.getPricing.mockImplementation(() => ok({ components: [{ component: 'tts', subKey: '', label: 'Text to speech', unit: 'per 1,000 characters', baseRows: [], current: null, upcoming: [] }], history: [] }));
  admin.searchOwners.mockImplementation(() => ok({ owners: [{ id: 'o1', name: 'Asha', phoneLast4: '4321' }] }));
  admin.getOwnerOverrides.mockImplementation(() => ok({ owner: { id: 'o1', name: 'Asha', phoneLast4: '4321' }, overrides: [], history: [] }));
});
afterEach(() => { vi.useRealTimers(); });

describe('OwnerOverridesPage', () => {
  it('searches only from 2 characters, then sets an owner-scoped rule', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false } });
    render(<OwnerOverridesPage />);
    const box = screen.getByLabelText('Search owner');
    fireEvent.change(box, { target: { value: 'a' } });
    await new Promise((r) => setTimeout(r, 400));
    expect(admin.searchOwners).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: 'as' } });
    fireEvent.click(await screen.findByText(/Asha ••4321/));
    expect(admin.searchOwners).toHaveBeenCalledWith('as');
    await waitFor(() => expect(admin.getOwnerOverrides).toHaveBeenCalledWith('o1'));
    expect(screen.getByText('Overrides the global rule for this owner only')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Set rule' }));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'vip owner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toMatchObject({ scope: 'owner', ownerId: 'o1', component: 'tts', mode: 'percent', percentBp: 4000 });
  });
});
