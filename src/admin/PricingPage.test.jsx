import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
vi.mock('./adminApi', () => ({
  getPricing: vi.fn(), saveRule: vi.fn(),
}));
import * as admin from './adminApi';
import PricingPage from './PricingPage';
import { ok, httpError } from './testUtils';
const mk = (component, subKey, label, unit, baseRate, defaultRate, over = {}) => ({
  service: `${component}:${subKey}`, component, subKey, label, unit, baseRate, baseNote: baseRate == null ? `${label} cost is not configured` : null,
  defaultRate, customerRate: defaultRate, profitPerUnit: baseRate == null ? null : defaultRate - baseRate,
  effectiveFrom: null, source: 'default', ruleMode: 'fixed', builtInDefault: true, ...over,
});
const sixRows = () => [
  mk('call', 'google', 'AI call – Google voice', 'per minute', 2, 3.5),
  mk('call', 'sarvam', 'AI call – Sarvam voice', 'per minute', null, 4.5),
  mk('call', 'elevenlabs', 'AI call – ElevenLabs voice', 'per minute', null, 5.5),
  mk('wa_template', '', 'WhatsApp template message', 'per message', 0.78, 1),
  mk('wa_auto_reply', '', 'WhatsApp AI auto-reply', 'per reply', null, 0),
  mk('number_rent', '', 'AI calling number', 'per month', null, 0, { period: 'month' }),
];
const hist = { ruleId: 'r1', scope: 'global', ownerId: null, ownerLabel: null, component: 'call', subKey: 'sarvam', mode: 'fixed', percentBp: null, fixed: { perUnitInr: 4.5 }, effectiveFrom: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', createdBy: 'admin1', note: 'initial price' };
const data = (rows) => ({ rows, components: [], history: [hist] });
beforeEach(() => { vi.clearAllMocks(); admin.getPricing.mockImplementation(() => ok(data(sixRows()))); });
const edit = async (label) => {
  fireEvent.click(await screen.findByRole('button', { name: `Edit ${label}` }));
  return screen.findByRole('form', { name: `Edit rate for ${label}` });
};
const saveOk = () => admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, warning: null } });
describe('PricingPage', () => {
  it('shows the explanation and exactly the six services, each with Edit and History', async () => {
    render(<PricingPage />);
    expect(await screen.findByText(/These are the prices customers pay\. An AI call is charged per minute and includes the phone line, speech-to-text, AI and the voice\. Email, OTP and normal WhatsApp replies are free\./)).toBeTruthy();
    for (const l of ['AI call – Google voice', 'AI call – Sarvam voice', 'AI call – ElevenLabs voice', 'WhatsApp template message', 'WhatsApp AI auto-reply', 'AI calling number']) {
      expect(screen.getByText(l)).toBeTruthy();
      expect(screen.getByRole('button', { name: `Edit ${l}` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `History ${l}` })).toBeTruthy();
    }
    expect(document.querySelectorAll('[data-testid^="row-"]').length).toBe(6);
    for (const h of ['Service', 'Unit', 'Our cost', 'Profit per unit']) expect(screen.getAllByText(h).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/subKey|basis point|percentBp|tokens|Platform usage/i);
  });
  it('shows cost, default price and profit; a dash with a note when our cost is unknown; period for the number', async () => {
    render(<PricingPage />);
    const google = await screen.findByTestId('row-call:google');
    expect(google.textContent).toMatch(/per minute/);
    expect(google.textContent).toMatch(/Rs 2\.00/);
    expect(google.textContent).toMatch(/Rs 3\.50/);
    expect(google.textContent).toMatch(/Rs 1\.50/);
    const sarvam = screen.getByTestId('row-call:sarvam');
    expect(sarvam.textContent).toMatch(/Rs 4\.50/);
    expect(sarvam.textContent).toMatch(/—/);
    expect(sarvam.textContent).toMatch(/cost is not configured/);
    expect(sarvam.textContent).not.toMatch(/n\/a/);
    expect(screen.getByTestId('row-number_rent:').textContent).toMatch(/per month/);
  });
  it('shows a year number with its period', async () => {
    const rows = sixRows();
    rows[5] = mk('number_rent', '', 'AI calling number', 'per year', null, 500, { period: 'year', builtInDefault: false, effectiveFrom: '2026-10-01T00:00:00.000Z' });
    admin.getPricing.mockImplementation(() => ok(data(rows)));
    render(<PricingPage />);
    const r = await screen.findByTestId('row-number_rent:');
    expect(r.textContent).toMatch(/per year/);
    expect(r.textContent).toMatch(/Rs 500\.00/);
  });
  it('editing a call price posts a fixed rule for that voice, from now', async () => {
    saveOk();
    render(<PricingPage />);
    const form = await edit('AI call – Sarvam voice');
    expect(within(form).getByLabelText('Rate').value).toBe('4.5');
    expect(within(form).queryByLabelText('Period')).toBeNull();
    expect(within(form).queryByLabelText(/Rate (in|out)/)).toBeNull();
    expect(within(form).queryByRole('button', { name: 'Reset to default' })).toBeNull();
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: '5' } });
    expect(within(form).getByTestId('price-preview').textContent).toBe('Rs 5.00 per minute');
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    const body = admin.saveRule.mock.calls[0][0];
    expect(body).toMatchObject({ scope: 'global', component: 'call', subKey: 'sarvam', mode: 'fixed', fixed: { perUnitInr: 5 } });
    expect(body.fixed.period).toBeUndefined();
    expect(body.effectiveFrom).toBeUndefined();
    expect(await screen.findByTestId('rate-saved')).toBeTruthy();
  });
  it('editing the calling number posts the chosen period; defaults to the row period', async () => {
    saveOk();
    render(<PricingPage />);
    const form = await edit('AI calling number');
    expect(within(form).getByLabelText('Period').value).toBe('month');
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: '1200' } });
    fireEvent.change(within(form).getByLabelText('Period'), { target: { value: 'year' } });
    expect(within(form).getByTestId('price-preview').textContent).toBe('Rs 1,200.00 per year');
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toMatchObject({ scope: 'global', component: 'number_rent', subKey: '', mode: 'fixed', fixed: { perUnitInr: 1200, period: 'year' } });
  });
  it('blocks a bad price without calling the API', async () => {
    render(<PricingPage />);
    const form = await edit('AI call – Google voice');
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: 'abc' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    expect(await screen.findByText(/up to 4 decimals/)).toBeTruthy();
    expect(admin.saveRule).not.toHaveBeenCalled();
  });
  it('shows server field errors on a 400', async () => {
    admin.saveRule.mockRejectedValue(httpError(400, { error: 'Invalid input', fields: { note: 'note must be 3 to 500 characters' } }));
    render(<PricingPage />);
    const form = await edit('AI call – Google voice');
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: '10' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    expect(await screen.findByText('note must be 3 to 500 characters')).toBeTruthy();
  });
  it('shows a red banner when a rule write returns the preflight warning', async () => {
    admin.saveRule.mockResolvedValue({ data: { rule: {}, effectiveFrom: '2026-10-30T10:00:30.000Z', adjusted: false, warning: { code: 'TELEPHONY_UNPRICED', message: 'Enforcement is on but voice calls have no fixed price now.' } } });
    render(<PricingPage />);
    const form = await edit('AI call – Google voice');
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: '10' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    expect((await screen.findByTestId('rule-warning')).textContent).toMatch(/voice calls have no fixed price/);
  });
  it('renders negative profit per unit red with a minus sign', async () => {
    const rows = sixRows();
    rows[0] = mk('call', 'google', 'AI call – Google voice', 'per minute', 4, 3.5);
    admin.getPricing.mockImplementation(() => ok(data(rows)));
    render(<PricingPage />);
    const neg = (await screen.findByTestId('row-call:google')).querySelector('[data-negative="true"]');
    expect(neg).toBeTruthy();
    expect(neg.className).toMatch(/text-red/);
    expect(neg.textContent.startsWith('-')).toBe(true);
  });
  it('shows prices under Rs 1 with up to 4 decimals', async () => {
    const rows = sixRows();
    rows[3] = mk('wa_template', '', 'WhatsApp template message', 'per message', 0.002, 0.0035);
    admin.getPricing.mockImplementation(() => ok(data(rows)));
    render(<PricingPage />);
    expect((await screen.findByTestId('row-wa_template:')).textContent).toMatch(/Rs 0\.0035/);
  });
  it('the history link filters the history to that service', async () => {
    render(<PricingPage />);
    expect(await screen.findByText('initial price')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'History AI call – Sarvam voice' }));
    expect(screen.getByText('Price history: AI call – Sarvam voice')).toBeTruthy();
    expect(screen.getByText('initial price')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'History WhatsApp template message' }));
    expect(screen.queryByText('initial price')).toBeNull();
  });
  it('Advanced hides percent for calls and sends a scheduled fixed price', async () => {
    saveOk();
    render(<PricingPage />);
    await edit('AI call – Sarvam voice');
    fireEvent.click(screen.getByText('Advanced'));
    const dlg = await screen.findByRole('dialog', { name: /Edit rule for AI call – Sarvam voice/ });
    expect(within(dlg).queryByLabelText(/% over our cost/)).toBeNull();
    expect(within(dlg).getByLabelText(/Fixed price|Price/)).toBeTruthy();
    fireEvent.change(within(dlg).getByLabelText('Value'), { target: { value: '6' } });
    fireEvent.click(within(dlg).getByLabelText(/Later/));
    fireEvent.change(within(dlg).getByLabelText('Effective time'), { target: { value: '2999-01-01T10:00' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'raise price' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    const body = admin.saveRule.mock.calls[0][0];
    expect(body).toMatchObject({ scope: 'global', component: 'call', subKey: 'sarvam', mode: 'fixed', fixed: { perUnitInr: 6 }, note: 'raise price' });
    expect(body.effectiveFrom).toBe('2999-01-01T04:30:00.000Z');
  });
  it('Advanced keeps percent over cost for the WhatsApp template message', async () => {
    saveOk();
    render(<PricingPage />);
    await edit('WhatsApp template message');
    fireEvent.click(screen.getByText('Advanced'));
    const dlg = await screen.findByRole('dialog', { name: /Edit rule for WhatsApp template message/ });
    fireEvent.click(within(dlg).getByLabelText(/% over our cost/));
    fireEvent.change(within(dlg).getByLabelText('Value'), { target: { value: '25' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'raise markup' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toEqual({ scope: 'global', component: 'wa_template', subKey: '', mode: 'percent', percentBp: 2500, note: 'raise markup' });
  });
  it('Advanced for the calling number sends the period too and hides percent', async () => {
    saveOk();
    render(<PricingPage />);
    await edit('AI calling number');
    fireEvent.click(screen.getByText('Advanced'));
    const dlg = await screen.findByRole('dialog', { name: /Edit rule for AI calling number/ });
    expect(within(dlg).queryByLabelText(/% over our cost/)).toBeNull();
    fireEvent.change(within(dlg).getByLabelText('Value'), { target: { value: '99' } });
    fireEvent.change(within(dlg).getByLabelText('Period'), { target: { value: 'year' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'yearly number' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveRule).toHaveBeenCalled());
    expect(admin.saveRule.mock.calls[0][0]).toMatchObject({ component: 'number_rent', mode: 'fixed', fixed: { perUnitInr: 99, period: 'year' } });
  });
});
