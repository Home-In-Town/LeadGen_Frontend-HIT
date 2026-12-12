import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('../api', () => ({ getWAConnectionHealth: vi.fn() }));
const handlers = {};
const socket = {
  on: vi.fn((ev, fn) => { handlers[ev] = fn; }),
  off: vi.fn((ev) => { delete handlers[ev]; }),
};
vi.mock('../context/NotificationContext', () => ({ useNotifications: () => ({ socket }) }));

import { getWAConnectionHealth } from '../api';
import WAConnectionBanner from './WAConnectionBanner';

const EXPIRED = {
  ok: false,
  expired: [{ phoneNumberId: 'pn1', displayPhoneNumber: '+91 94350 67000', isSending: true }],
  paused: { automations: 40, jobs: 2 },
};

const show = (path = '/dashboard') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="*" element={<WAConnectionBanner />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => { vi.clearAllMocks(); });

describe('WAConnectionBanner', () => {
  it('shows nothing while every number is healthy', async () => {
    getWAConnectionHealth.mockResolvedValue({ data: { ok: true, expired: [] } });
    show();
    await waitFor(() => expect(getWAConnectionHealth).toHaveBeenCalled());
    expect(screen.queryByTestId('wa-connection-banner')).toBeNull();
  });

  it('one expired error with the number, what is paused, and a Reconnect button', async () => {
    getWAConnectionHealth.mockResolvedValue({ data: EXPIRED });
    show();
    const banner = await screen.findByTestId('wa-connection-banner');
    expect(banner.textContent).toMatch(/WhatsApp connection expired \(\+91 94350 67000\)/);
    expect(banner.textContent).toMatch(/paused \(42 waiting\)/);
    expect(screen.getByRole('button', { name: 'Reconnect' })).toBeTruthy();
  });

  it('no Reconnect link on the WhatsApp Setup page itself (the number row has it)', async () => {
    getWAConnectionHealth.mockResolvedValue({ data: EXPIRED });
    show('/whatsapp-setup');
    await screen.findByTestId('wa-connection-banner');
    expect(screen.queryByRole('button', { name: 'Reconnect' })).toBeNull();
  });

  it('refreshes on the wa_connection socket event (reconnect clears it)', async () => {
    getWAConnectionHealth.mockResolvedValueOnce({ data: EXPIRED }).mockResolvedValue({ data: { ok: true, expired: [] } });
    show();
    await screen.findByTestId('wa-connection-banner');
    await act(async () => { handlers.wa_connection({ state: 'connected' }); });
    await waitFor(() => expect(screen.queryByTestId('wa-connection-banner')).toBeNull());
  });

  it('API error → no banner, no crash', async () => {
    getWAConnectionHealth.mockRejectedValue(new Error('network'));
    show();
    await waitFor(() => expect(getWAConnectionHealth).toHaveBeenCalled());
    expect(screen.queryByTestId('wa-connection-banner')).toBeNull();
  });

  it('Reconnect button opens WhatsApp Setup', async () => {
    getWAConnectionHealth.mockResolvedValue({ data: EXPIRED });
    render(
      <MemoryRouter initialEntries={['/crm']}>
        <Routes>
          <Route path="/crm" element={<WAConnectionBanner />} />
          <Route path="/whatsapp-setup" element={<p>setup page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Reconnect' }));
    expect(await screen.findByText('setup page')).toBeTruthy();
  });
});
