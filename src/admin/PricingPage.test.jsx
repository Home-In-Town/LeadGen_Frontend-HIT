import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  getPricing: vi.fn(), saveRule: vi.fn(),
}));
import * as admin from './adminApi';
import PricingPage from './PricingPage';
import { ok, httpError } from './testUtils';
const row = (over = {}) => ({
  service: 'tts:', component: 'tts', subKey: '', label: 'Text to speech', unit: 'per 1,000 characters',
  baseRate: 1, defaultRate: 1.25, customerRate: 1.25, profitPerUnit: 0.25, effectiveFrom: '2026-10-01T00:00:00.000Z', source: 'default', ruleMode: 'percent', ...over,
});
const hist = { ruleId: 'r1', scope: 'global', ownerId: null, ownerLabel: null, component: 'tts', subKey: '', mode: 'percent', percentBp: 2500, fixed: null, effectiveFrom: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', createdBy: 'admin1', note: 'initial markup' };
const data = (rows, components = []) => ({ rows, components, history: [hist] });
beforeEach(() => { vi.clearAllMocks(); admin.getPricing.mockImplementation(() => ok(data([row()]))); });
const openEdit = async () => {
  render(<PricingPage />);
  await screen.findByText('Text to speech');
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  return screen.findByRole('form', { name: /Edit rate for Text to speech/ });
};
describe('PricingPage', () => {
  it('is one simple table: service, our cost, default rate, profit per unit', async () => {
    render(<PricingPage />);
    const r = await screen.findByTestId('row-tts:');
    expect(r.textContent).toMatch(/Rs 1\.00/);
    expect(r.textContent).toMatch(/Rs 1\.25/);
    expect(r.textContent).toMatch(/Rs 0\.25/);
    expect(screen.getByText('Our cost')).toBeTruthy();
    expect(screen.getByText(/Default rate/)).toBeTruthy();
    expect(screen.getByText('Profit per unit')).toBeTruthy();
    // No subKey or basis-point jargon.
    expect(document.body.textContent).not.toMatch(/subKey|basis point|percentBp/i);
  });
  it('single-number edit posts a fixed rule that applies from now', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, warning: null } });
    await openEdit();
    expect(screen.getByText('Applies from now. Earlier usage keeps its old price.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Rate'), { target: { value: '3.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    const body = admin.saveRule.mock.calls[0][0];
    expect(body).toMatchObject({ scope: 'global', component: 'tts', subKey: '', mode: 'fixed', fixed: { perUnitInr: 3.5 } });
    expect(body.effectiveFrom).toBeUndefined();
    expect(await screen.findByTestId('rate-saved')).toBeTruthy();
  });
  it('blocks a bad rate without calling the API', async () => {
    await openEdit();
    fireEvent.change(screen.getByLabelText('Rate'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    expect(await screen.findByText(/up to 4 decimals/)).toBeTruthy();
    expect(admin.saveRule).not.toHaveBeenCalled();
  });
  it('shows server field errors on a 400', async () => {
    admin.saveRule.mockRejectedValue(httpError(400, { error: 'Invalid input', fields: { note: 'note must be 3 to 500 characters' } }));
    await openEdit();
    fireEvent.change(screen.getByLabelText('Rate'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    expect(await screen.findByText('note must be 3 to 500 characters')).toBeTruthy();
  });
  it('shows a red "No rate: not being charged" row for an unpriced service', async () => {
    admin.getPricing.mockImplementation(() => ok(data([row({ defaultRate: null, customerRate: null, baseRate: null, profitPerUnit: null })])));
    render(<PricingPage />);
    const r = await screen.findByTestId('row-tts:');
    expect(r.textContent).toMatch(/No rate: not being charged/);
    expect(r.className).toMatch(/bg-red/);
  });
  it('shows a red banner when a rule write returns the preflight warning', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, warning: { code: 'TELEPHONY_UNPRICED', message: 'Enforcement is on but voice calls have no fixed price now.' } } });
    await openEdit();
    fireEvent.change(screen.getByLabelText('Rate'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    expect((await screen.findByTestId('rule-warning')).textContent).toMatch(/voice calls have no fixed price/);
  });
  it('says "Our cost is not set" instead of n/a when the base is missing', async () => {
    admin.getPricing.mockImplementation(() => ok(data([row({ baseRate: null, profitPerUnit: null })])));
    render(<PricingPage />);
    const r = await screen.findByTestId('row-tts:');
    expect(r.textContent).toMatch(/Our cost is not set/);
    expect(r.textContent).not.toMatch(/n\/a/);
  });
  it('renders negative profit per unit red with a minus sign', async () => {
    admin.getPricing.mockImplementation(() => ok(data([row({ baseRate: 2, defaultRate: 1.5, profitPerUnit: -0.5 })])));
    render(<PricingPage />);
    const r = await screen.findByTestId('row-tts:');
    const neg = r.querySelector('[data-negative="true"]');
    expect(neg).toBeTruthy();
    expect(neg.className).toMatch(/text-red/);
    expect(neg.textContent.startsWith('-')).toBe(true);
  });
  it('shows rates under Rs 1 with up to 4 decimals', async () => {
    admin.getPricing.mockImplementation(() => ok(data([row({ baseRate: 0.002, defaultRate: 0.0035, profitPerUnit: 0.0015 })])));
    render(<PricingPage />);
    const r = await screen.findByTestId('row-tts:');
    expect(r.textContent).toMatch(/Rs 0\.0035/);
  });
  it('the history link filters the history to that service', async () => {
    render(<PricingPage />);
    await screen.findByTestId('row-tts:');
    expect(await screen.findByText('initial markup')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('row-tts:')).getByText('History'));
    expect(screen.getByText(/Rate history: Text to speech/)).toBeTruthy();
  });
  it('Advanced opens the full rule form (percent over cost)', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false } });
    await openEdit();
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.change(await screen.findByLabelText('Value'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'raise markup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toEqual({ scope: 'global', component: 'tts', subKey: '', mode: 'percent', percentBp: 2500, note: 'raise markup' });
  });
  it('platform usage keeps its own rule form and the "applies from" note', async () => {
    const infra = { component: 'infra', subKey: '', label: 'Platform usage', unit: 'per interaction', baseRows: [], current: null, upcoming: [], infraAppliesFrom: '2026-10-31T18:30:00.000Z' };
    admin.getPricing.mockImplementation(() => ok(data([row()], [infra])));
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, infraAppliesFrom: '2026-10-31T18:30:00.000Z' } });
    render(<PricingPage />);
    const box = (await screen.findByText('Platform usage (shared servers)')).closest('div').parentElement;
    fireEvent.click(within(box).getByRole('button', { name: 'Edit' }));
    fireEvent.change(await screen.findByLabelText('Value'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'infra change' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect((await screen.findByTestId('rule-saved')).textContent).toMatch(/Applies from/);
  });
});
