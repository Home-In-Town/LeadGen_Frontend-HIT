import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  adminLogin: vi.fn(), adminMe: vi.fn(), adminLogout: vi.fn(), adminChangePin: vi.fn(),
  getPricing: vi.fn(), saveRule: vi.fn(), getOwnerOverrides: vi.fn(), searchOwners: vi.fn(),
  getDashboard: vi.fn(), listEntries: vi.fn(), createEntry: vi.fn(), reverseEntry: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
import * as admin from './adminApi';
import PricingPage from './PricingPage';
import { ok, httpError } from './testUtils';

const comp = (over = {}) => ({
  component: 'tts', subKey: '', label: 'Text to speech', unit: 'per 1,000 characters',
  baseRows: [{ provider: 'sarvam', variant: 'v1', currency: 'INR', baseUnitInr: 1, customerUnitInr: 1.25, profitUnitInr: 0.25, source: 'sarvam.ai/pricing' }],
  current: { ruleId: 'r1', scope: 'global', mode: 'percent', percentBp: 2500, fixed: null, effectiveFrom: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z' },
  upcoming: [], infraAppliesFrom: null, ...over,
});
const data = (components) => ({ components, history: [{ ruleId: 'r1', scope: 'global', ownerId: null, ownerLabel: null, component: 'tts', subKey: '', mode: 'percent', percentBp: 2500, fixed: null, effectiveFrom: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', createdBy: 'admin1', note: 'initial markup' }] });

beforeEach(() => { vi.clearAllMocks(); admin.getPricing.mockImplementation(() => ok(data([comp()]))); });

const open = async () => {
  render(<PricingPage />);
  await screen.findByText('Text to speech');
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  return screen.findByRole('dialog');
};

describe('PricingPage', () => {
  it('shows base rate with source, sell rule, effective date, profit per unit and history', async () => {
    render(<PricingPage />);
    const row = await screen.findByTestId('row-tts:');
    expect(row.textContent).toMatch(/sarvam/);
    expect(row.textContent).toMatch(/sarvam\.ai\/pricing/);
    expect(row.textContent).toMatch(/25\.00% on base/);
    expect(row.textContent).toMatch(/₹0\.2500/);
    expect(await screen.findByText('initial markup')).toBeTruthy();
  });

  it('percent 25 sends percentBp 2500 and "now" omits effectiveFrom', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, infraAppliesFrom: null } });
    await open();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'raise markup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toEqual({ scope: 'global', component: 'tts', subKey: '', mode: 'percent', percentBp: 2500, note: 'raise markup' });
  });

  it('fixed INR 3.5 sends the contract shape', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false } });
    await open();
    fireEvent.click(screen.getByLabelText(/Fixed sell rate/));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '3.5' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'fixed rate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0].fixed).toEqual({ perUnitInr: 3.5 });
    expect(admin.saveRule.mock.calls[0][0].mode).toBe('fixed');
  });

  it('blocks a past effective time without calling the API', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '10' } });
    fireEvent.click(screen.getByLabelText(/Later/));
    fireEvent.change(screen.getByLabelText('Effective time'), { target: { value: '2020-01-01T10:00' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'back-dated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText(/cannot be in the past/)).toBeTruthy();
    expect(admin.saveRule).not.toHaveBeenCalled();
  });

  it('shows the adjusted notice and the stored effective time', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, requestedEffectiveFrom: '2026-10-30T10:00:00.000Z', effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: true, infraAppliesFrom: null } });
    await open();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'adjust me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    const saved = await screen.findByTestId('rule-saved');
    expect(saved.textContent).toMatch(/Moved to .* so every server sees it/);
  });

  it('infra row shows "Applies from" and the saved result repeats it', async () => {
    admin.getPricing.mockImplementation(() => ok(data([comp({ component: 'infra', label: 'Platform usage', unit: 'per interaction', infraAppliesFrom: '2026-10-31T18:30:00.000Z' })])));
    render(<PricingPage />);
    const row = await screen.findByTestId('row-infra:');
    expect(row.textContent).toMatch(/Applies from/);
    fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));
    fireEvent.change(await screen.findByLabelText('Value'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'infra change' } });
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, infraAppliesFrom: '2026-10-31T18:30:00.000Z' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect((await screen.findByTestId('rule-saved')).textContent).toMatch(/Applies from/);
  });

  it('renders negative profit per unit red with a minus sign', async () => {
    admin.getPricing.mockImplementation(() => ok(data([comp({ baseRows: [{ provider: 'p', variant: '', currency: 'INR', baseUnitInr: 2, customerUnitInr: 1.5, profitUnitInr: -0.5, source: 's' }] })])));
    render(<PricingPage />);
    const row = await screen.findByTestId('row-tts:');
    const neg = row.querySelector('[data-negative="true"]');
    expect(neg).toBeTruthy();
    expect(neg.className).toMatch(/text-red/);
    expect(neg.textContent.startsWith('-')).toBe(true);
  });

  it('shows server field errors on a 400', async () => {
    admin.saveRule.mockRejectedValue(httpError(400, { error: 'Invalid input', fields: { note: 'note must be 3 to 500 characters' } }));
    await open();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'valid note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText('note must be 3 to 500 characters')).toBeTruthy();
  });

  it('shows "base missing" when the base price is null', async () => {
    admin.getPricing.mockImplementation(() => ok(data([comp({ baseRows: [{ provider: 'p', variant: '', currency: 'USD', baseUnitInr: null, customerUnitInr: null, profitUnitInr: null, source: 's' }] })])));
    render(<PricingPage />);
    expect(await screen.findByText('base missing')).toBeTruthy();
  });
});
