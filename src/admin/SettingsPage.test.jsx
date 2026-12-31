import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('./adminApi', () => ({ getBillingConfig: vi.fn(), getBillingPreflight: vi.fn(), patchBillingConfig: vi.fn(), resumeBilling: vi.fn() }));
import * as admin from './adminApi';
import SettingsPage from './SettingsPage';
import { ok, httpError } from './testUtils';
const cfg = (over = {}) => ({ mode: 'warn', signupCreditMicro: 50000000, overdraftCapMicro: 50000000, voiceHoldMinutes: 5, voiceMaxDurationConfirmed: false, propagationSeconds: 15, ...over });
const pre = (over = {}) => ({
  canEnableOn: false, telephonyUnpriced: true, wouldBlockCount: 4,
  checks: [
    { name: 'telephony_rate', ok: false, detail: 'Voice calls have no fixed price yet, so call charges cannot be stated.' },
    { name: 'voice_duration_confirmed', ok: false, detail: 'The maximum length of a voice call has not been confirmed.' },
    { name: 'would_block_now', ok: true, detail: '4 customer(s) have used credits and have no paid funds.' },
  ], ...over,
});
const renderPage = () => render(<MemoryRouter><SettingsPage /></MemoryRouter>);
beforeEach(() => {
  vi.clearAllMocks();
  admin.getBillingConfig.mockImplementation(() => ok(cfg()));
  admin.getBillingPreflight.mockImplementation(() => ok(pre()));
});
describe('SettingsPage', () => {
  it('shows Off, Warn only and On with a plain explanation each, and marks the current one', async () => {
    renderPage();
    expect(await screen.findByText(/Nobody is limited and customers see nothing about credits/)).toBeTruthy();
    expect(screen.getByText(/Customers see low-balance warnings. Nothing is blocked/)).toBeTruthy();
    expect(screen.getByText(/cannot start paid actions/)).toBeTruthy();
    expect(screen.getByLabelText('Warn only').checked).toBe(true);
    expect(screen.getByText('Current')).toBeTruthy();
    expect(screen.getByText(/take effect within 15 seconds/)).toBeTruthy();
  });
  it('shows how many customers would be blocked right now', async () => {
    renderPage();
    expect((await screen.findByTestId('would-block')).textContent).toMatch(/would be blocked right now: 4/);
  });
  it('choosing On opens a confirm that lists the checks and disables the switch while they fail', async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText('On'));
    const dlg = await screen.findByRole('dialog', { name: 'Switch to On' });
    expect(within(dlg).getByTestId('preflight-checks').textContent).toMatch(/Voice calls have no fixed price/);
    expect(within(dlg).getByText(/On is not available yet/)).toBeTruthy();
    expect(within(dlg).getByRole('button', { name: 'Switch to On' }).disabled).toBe(true);
    expect(admin.patchBillingConfig).not.toHaveBeenCalled();
  });
  it('On can be confirmed once the checks pass', async () => {
    admin.getBillingPreflight.mockImplementation(() => ok(pre({ canEnableOn: true, telephonyUnpriced: false })));
    admin.patchBillingConfig.mockResolvedValue({ data: cfg({ mode: 'on', voiceMaxDurationConfirmed: true }) });
    renderPage();
    fireEvent.click(await screen.findByLabelText('On'));
    const dlg = await screen.findByRole('dialog', { name: 'Switch to On' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Switch to On' }));
    await waitFor(() => expect(admin.patchBillingConfig).toHaveBeenCalledWith({ mode: 'on' }));
    expect(await screen.findByText(/Enforcement is now On/)).toBeTruthy();
  });
  it('shows the server reason when On is refused', async () => {
    admin.getBillingPreflight.mockImplementation(() => ok(pre({ canEnableOn: true })));
    admin.patchBillingConfig.mockRejectedValue(httpError(409, { error: 'Enforcement cannot be turned on yet.', code: 'PREFLIGHT_FAILED', checks: pre().checks }));
    renderPage();
    fireEvent.click(await screen.findByLabelText('On'));
    const dlg = await screen.findByRole('dialog', { name: 'Switch to On' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Switch to On' }));
    expect(await within(dlg).findByText('Enforcement cannot be turned on yet.')).toBeTruthy();
  });
  it('switching to Off asks first and then saves', async () => {
    admin.patchBillingConfig.mockResolvedValue({ data: cfg({ mode: 'off' }) });
    renderPage();
    fireEvent.click(await screen.findByLabelText('Off'));
    const dlg = await screen.findByRole('dialog', { name: 'Switch to Off' });
    expect(admin.patchBillingConfig).not.toHaveBeenCalled();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Switch to Off' }));
    await waitFor(() => expect(admin.patchBillingConfig).toHaveBeenCalledWith({ mode: 'off' }));
  });
  it('Cancel leaves the mode alone', async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText('Off'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(admin.patchBillingConfig).not.toHaveBeenCalled();
  });
  it('the call length confirmation is a separate, explicit step', async () => {
    admin.patchBillingConfig.mockResolvedValue({ data: cfg({ voiceMaxDurationConfirmed: true }) });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'I confirm the call length' }));
    await waitFor(() => expect(admin.patchBillingConfig).toHaveBeenCalledWith({ voiceMaxDurationConfirmed: true }));
  });
  it('Resume paused work calls the resume endpoint', async () => {
    admin.resumeBilling.mockResolvedValue({ data: {} });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Resume paused work' }));
    expect(await screen.findByText('Paused work was put back in the queue.')).toBeTruthy();
  });
  it('keeps the Change PIN link', async () => {
    renderPage();
    expect((await screen.findByText('Change PIN')).getAttribute('href')).toBe('/admin/change-pin');
  });
});