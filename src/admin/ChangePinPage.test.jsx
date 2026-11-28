import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
import * as admin from './adminApi';
import { AdminAuthProvider } from './AdminAuthContext';
import ChangePinPage from './ChangePinPage';
import { validateNewPin } from './pinRules';
import { ok, httpError, randomPin } from './testUtils';

beforeEach(() => {
  vi.clearAllMocks();
  admin.adminMe.mockImplementation(() => ok({ admin: { role: 'superadmin', phoneLast4: '0000' }, mustChangePin: false }));
});

const fill = (cur, nw, conf) => {
  fireEvent.change(screen.getByLabelText('Current PIN'), { target: { value: cur } });
  fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: nw } });
  fireEvent.change(screen.getByLabelText('Confirm new PIN'), { target: { value: conf } });
  fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
};
const mount = async () => {
  render(<MemoryRouter><AdminAuthProvider><ChangePinPage /></AdminAuthProvider></MemoryRouter>);
  await waitFor(() => expect(admin.adminMe).toHaveBeenCalled());
};

describe('validateNewPin', () => {
  it('rejects short, same-as-current, repeated, sequential and mismatched PINs', () => {
    const cur = randomPin();
    expect(validateNewPin({ currentPin: cur, newPin: '12345', confirmPin: '12345' }).newPin).toMatch(/6 digits/);
    expect(validateNewPin({ currentPin: '', newPin: '381946', confirmPin: '381946' }).currentPin).toBeTruthy();
    expect(validateNewPin({ currentPin: cur, newPin: '777777', confirmPin: '777777' }).newPin).toMatch(/same digit/);
    expect(validateNewPin({ currentPin: cur, newPin: '123456', confirmPin: '123456' }).newPin).toMatch(/sequence/);
    expect(validateNewPin({ currentPin: cur, newPin: '654321', confirmPin: '654321' }).newPin).toMatch(/sequence/);
    expect(validateNewPin({ currentPin: cur, newPin: '381946', confirmPin: '381947' }).confirmPin).toMatch(/do not match/);
    expect(validateNewPin({ currentPin: cur, newPin: '381946', confirmPin: '381946' })).toEqual({});
  });
});

describe('ChangePinPage', () => {
  it('blocks a bad PIN client-side without calling the API', async () => {
    await mount();
    fill(randomPin(), '123456', '123456');
    expect(await screen.findByText(/sequence/)).toBeTruthy();
    expect(admin.adminChangePin).not.toHaveBeenCalled();
  });

  it('submits and refreshes /me on success', async () => {
    admin.adminChangePin.mockResolvedValue({ data: { ok: true } });
    await mount();
    const cur = randomPin();
    fill(cur, '381946', '381946');
    expect(await screen.findByText('PIN changed.')).toBeTruthy();
    expect(admin.adminChangePin).toHaveBeenCalledWith(cur, '381946');
    expect(admin.adminMe.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows the server error for a wrong current PIN', async () => {
    admin.adminChangePin.mockRejectedValue(httpError(401, { error: 'Invalid PIN' }));
    await mount();
    fill(randomPin(), '381946', '381946');
    expect(await screen.findByText('Current PIN is incorrect')).toBeTruthy();
  });
});
