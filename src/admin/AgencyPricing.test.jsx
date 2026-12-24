import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
vi.mock('./adminApi', () => ({
  listAgencies: vi.fn(), createAgency: vi.fn(), getAgency: vi.fn(), updateAgency: vi.fn(),
  listAgencyClients: vi.fn(), assignAgencyClient: vi.fn(), removeAgencyClient: vi.fn(), getAgencyUsage: vi.fn(),
  getAgencyPricing: vi.fn(), saveAgencyRule: vi.fn(), saveRule: vi.fn(),
  searchOwners: vi.fn(),
  getAgencyWallet: vi.fn(), getAgencyLedger: vi.fn(), postAgencyFunds: vi.fn(), transferAgencyFunds: vi.fn(), listAgencyTransfers: vi.fn(),
  listAgencyAdmins: vi.fn(), createAgencyAdmin: vi.fn(), resetAgencyAdminPin: vi.fn(), setAgencyAdminActive: vi.fn(),
}));
import * as admin from './adminApi';
import AgencyDetailPage from './AgencyDetailPage';
import { buildResetBody } from './ruleBody';
import { ok } from './testUtils';

const M = 1000000;
const agency = {
  id: 'ag1', name: 'dConsumeri MediaTech', slug: 'dconsumeri', status: 'active', appUrl: '', domains: [],
  contact: {}, clientCount: 1, limits: { maxClients: 0 }, features: { allowSignup: true }, notes: '', balanceMicro: 0,
  branding: { appName: 'dConsumeri AI', showPoweredBy: false },
};
const priceRow = (over = {}) => ({
  component: 'tts', subKey: '', label: 'Text to speech', unit: 'per 1,000 characters',
  baseRate: 1, defaultRate: 1.5, agencyRate: 1.5, source: 'default', agencyRule: null, profitPerUnit: 0.5, history: [], ...over,
});
const agencyRule = { ruleId: 'r9', scope: 'agency', component: 'telephony', subKey: '', mode: 'fixed', fixed: { perUnitInr: 1.2 }, effectiveFrom: '2026-01-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', createdBy: 'admin1', note: 'agency deal' };
const pricing = (rows) => ({ agency: { id: 'ag1', name: agency.name, slug: agency.slug }, rows, history: [agencyRule] });
const saveOk = (warning = null) => ok({ rule: {}, requestedEffectiveFrom: null, effectiveFrom: '2026-01-05T10:00:30.000Z', adjusted: false, warning });

const renderDetail = () => render(
  <MemoryRouter initialEntries={['/admin/agencies/ag1']}>
    <Routes><Route path="/admin/agencies/:agencyId" element={<AgencyDetailPage />} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  admin.getAgency.mockImplementation(() => ok({ agency }));
  admin.listAgencyClients.mockImplementation(() => ok({ clients: [] }));
  admin.getAgencyWallet.mockImplementation(() => ok({ agencyId: 'ag1', balanceMicro: 0, heldMicro: 0, totals: {}, recentLedger: [], nextCursor: null }));
  admin.getAgencyLedger.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyTransfers.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [] }));
  admin.getAgencyUsage.mockImplementation(() => ok({ month: '2026-01', clientCount: 0, totals: { costMicro: 0, leads: 0 }, byComponent: [], byClient: [] }));
  admin.getAgencyPricing.mockImplementation(() => ok(pricing([
    priceRow(),
    priceRow({ component: 'telephony', label: 'Calls', unit: 'per minute', baseRate: 0.8, defaultRate: 1.5, agencyRate: 1.2, source: 'agency', agencyRule, profitPerUnit: 0.4, history: [agencyRule] }),
    priceRow({ component: 'llm', label: 'AI tokens', unit: 'per 1M tokens', baseRate: { in: 10, out: 30 }, defaultRate: { in: 20, out: 60 }, agencyRate: { in: 15, out: 45 }, profitPerUnit: { in: 5, out: 15 } }),
  ])));
});

const priceRowEl = (key) => screen.findByTestId(`agency-price-${key}`);

describe('agency prices', () => {
  it('renders the rows with cost, default price, agency price, profit and the Custom badge', async () => {
    renderDetail();
    expect(await screen.findByText(/This is what OneEmployee charges dConsumeri MediaTech for each use\. The agency adds its own margin for its clients\./)).toBeTruthy();
    const tts = await priceRowEl('tts:');
    expect(tts.textContent).toMatch(/Text to speech/);
    expect(tts.textContent).toMatch(/per 1,000 characters/);
    expect(tts.textContent).toMatch(/Rs 1\.00/);
    expect(tts.textContent).toMatch(/Rs 1\.50/);
    expect(tts.textContent).toMatch(/Rs 0\.50/);
    expect(tts.textContent).not.toMatch(/Custom/);
    const calls = await priceRowEl('telephony:');
    expect(calls.textContent).toMatch(/Rs 1\.20/);
    expect(within(calls).getByText('Custom')).toBeTruthy();
    const llm = await priceRowEl('llm:');
    expect(llm.textContent).toMatch(/in Rs 15\.00 \/ out Rs 45\.00/);
    for (const h of ['Our cost', "This agency's price", 'OneEmployee profit per unit']) expect(screen.getAllByText(h).length).toBeGreaterThan(0);
    expect(screen.getByText(/Default price \(what direct customers pay\)/)).toBeTruthy();
  });

  it('edit fixed price posts a fixed rule to the agency endpoint', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk());
    renderDetail();
    fireEvent.click(within(await priceRowEl('tts:')).getByRole('button', { name: 'Edit Text to speech' }));
    const form = await screen.findByRole('form', { name: /Edit rate for Text to speech/ });
    expect(within(form).getByLabelText('Rate').value).toBe('1.5');
    expect(within(form).queryByRole('button', { name: 'Reset to default' })).toBeNull();
    fireEvent.change(within(form).getByLabelText('Rate'), { target: { value: '1.75' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveAgencyRule).toHaveBeenCalled());
    const [id, body] = admin.saveAgencyRule.mock.calls[0];
    expect(id).toBe('ag1');
    expect(body).toMatchObject({ component: 'tts', subKey: '', mode: 'fixed', fixed: { perUnitInr: 1.75 } });
    expect(body.ownerId).toBeUndefined();
    expect(body.effectiveFrom).toBeUndefined();
    expect(admin.saveRule).not.toHaveBeenCalled();
    expect(await screen.findByTestId('rate-saved')).toBeTruthy();
    await waitFor(() => expect(admin.getAgencyPricing).toHaveBeenCalledTimes(2));
  });

  it('LLM edit posts in/out per 1M tokens', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk());
    renderDetail();
    fireEvent.click(within(await priceRowEl('llm:')).getByRole('button', { name: 'Edit AI tokens' }));
    const form = await screen.findByRole('form', { name: /Edit rate for AI tokens/ });
    fireEvent.change(within(form).getByLabelText('Rate in'), { target: { value: '16' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(admin.saveAgencyRule).toHaveBeenCalled());
    expect(admin.saveAgencyRule.mock.calls[0][1]).toMatchObject({ component: 'llm', mode: 'fixed', fixed: { perMTokInInr: 16, perMTokOutInr: 45 } });
  });

  it('reset to default posts inherit to the agency endpoint', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk());
    renderDetail();
    fireEvent.click(within(await priceRowEl('telephony:')).getByRole('button', { name: 'Edit Calls' }));
    const form = await screen.findByRole('form', { name: /Edit rate for Calls/ });
    fireEvent.click(within(form).getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(admin.saveAgencyRule).toHaveBeenCalled());
    const [id, body] = admin.saveAgencyRule.mock.calls[0];
    expect(id).toBe('ag1');
    expect(body).toMatchObject({ component: 'telephony', subKey: '', mode: 'inherit' });
    expect(body.fixed).toBeUndefined();
    expect(body.ownerId).toBeUndefined();
  });

  it('Advanced opens the rule form and a percent rule goes to the agency endpoint', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk());
    renderDetail();
    fireEvent.click(within(await priceRowEl('tts:')).getByRole('button', { name: 'Edit Text to speech' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Advanced' }));
    const dlg = await screen.findByRole('dialog', { name: /Edit rule for Text to speech/ });
    expect(dlg.textContent).toMatch(/this agency only/);
    fireEvent.change(within(dlg).getByLabelText('Value'), { target: { value: '40' } });
    fireEvent.change(within(dlg).getByLabelText('Note'), { target: { value: 'agency markup' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(admin.saveAgencyRule).toHaveBeenCalled());
    expect(admin.saveAgencyRule.mock.calls[0][1]).toMatchObject({ component: 'tts', mode: 'percent', percentBp: 4000, note: 'agency markup' });
    expect(admin.saveRule).not.toHaveBeenCalled();
  });

  it('shows the TELEPHONY_UNPRICED warning', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk({ code: 'TELEPHONY_UNPRICED', message: 'Calls are not priced for this agency.' }));
    renderDetail();
    fireEvent.click(within(await priceRowEl('telephony:')).getByRole('button', { name: 'Edit Calls' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reset to default' }));
    expect((await screen.findByTestId('rule-warning')).textContent).toBe('Calls are not priced for this agency.');
  });

  it('shows a readable message when the warning is only the code', async () => {
    admin.saveAgencyRule.mockImplementation(() => saveOk('TELEPHONY_UNPRICED'));
    renderDetail();
    fireEvent.click(within(await priceRowEl('telephony:')).getByRole('button', { name: 'Edit Calls' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reset to default' }));
    expect((await screen.findByTestId('rule-warning')).textContent).toMatch(/not being charged/);
  });

  it('History shows the rules for that row', async () => {
    renderDetail();
    fireEvent.click(within(await priceRowEl('telephony:')).getByRole('button', { name: 'History Calls' }));
    expect(await screen.findByText('Price history: Calls')).toBeTruthy();
    expect(screen.getByText('agency deal')).toBeTruthy();
  });
});

describe('buildResetBody for an agency', () => {
  it('needs no owner and sends no ownerId', () => {
    const { body, errors } = buildResetBody({ scope: 'agency', component: 'tts', note: 'Reset to default rate' });
    expect(errors).toEqual({});
    expect(body).toEqual({ scope: 'agency', component: 'tts', subKey: '', mode: 'inherit', note: 'Reset to default rate' });
  });
});

describe('usage split', () => {
  it('shows cost, charged to agency, charged to clients and both profits for totals, services and clients', async () => {
    admin.getAgencyUsage.mockImplementation(() => ok({
      month: '2026-01', clientCount: 1,
      totals: { costMicro: 6 * M, agencyChargedMicro: 8 * M, clientChargedMicro: 11 * M, oneEmployeeProfitMicro: 2 * M, agencyProfitMicro: 3 * M, chargeMicro: 11 * M, profitMicro: 5 * M, leads: 4 },
      byComponent: [{ component: 'telephony', costMicro: 6 * M, agencyChargedMicro: 8 * M, clientChargedMicro: 11 * M, oneEmployeeProfitMicro: 2 * M, agencyProfitMicro: 3 * M }],
      byClient: [{ ownerId: 'o1', name: 'Patil Realty', leads: 4, costMicro: 6 * M, agencyChargedMicro: 8 * M, clientChargedMicro: 11 * M, oneEmployeeProfitMicro: 2 * M, agencyProfitMicro: -1 * M }],
    }));
    renderDetail();
    expect((await screen.findByTestId('usage-cost')).textContent).toBe('Rs 6.00');
    expect(screen.getByTestId('usage-agency-charge').textContent).toBe('Rs 8.00');
    expect(screen.getByTestId('usage-client-charge').textContent).toBe('Rs 11.00');
    expect(screen.getByTestId('usage-oe-profit').textContent).toBe('Rs 2.00');
    expect(screen.getByTestId('usage-agency-profit').textContent).toBe('Rs 3.00');
    for (const h of ['Charged to agency', 'Charged to clients', 'OneEmployee profit', 'Agency profit']) expect(screen.getAllByText(h).length).toBe(3);
    const svc = screen.getByText('Calls (telephony)').closest('tr');
    expect(svc.textContent).toBe('Calls (telephony)Rs 6.00Rs 8.00Rs 11.00Rs 2.00Rs 3.00');
    const client = screen.getByText('Patil Realty').closest('tr');
    expect(client.textContent).toBe('Patil Realty4Rs 6.00Rs 8.00Rs 11.00Rs 2.00-Rs 1.00');
    expect(within(client).getByText('-Rs 1.00').className).toMatch(/text-red-600/);
  });
});

describe('margin ledger labels', () => {
  it('labels agency_margin and agency_margin_reversal rows with their amounts', async () => {
    admin.getAgencyLedger.mockImplementation(() => ok({ items: [
      { id: 'm1', type: 'agency_margin', amountMicro: 2 * M, paidDelta: 0, ts: '2026-01-05T10:00:00Z', balanceAfter: 100 * M },
      { id: 'm2', type: 'agency_margin_reversal', amountMicro: 1 * M, paidDelta: 0, ts: '2026-01-06T10:00:00Z', balanceAfter: 100 * M },
    ], nextCursor: null }));
    renderDetail();
    await waitFor(() => expect(screen.getAllByTestId('agency-ledger-row')).toHaveLength(2));
    const [earned, reversed] = screen.getAllByTestId('agency-ledger-row');
    expect(earned.textContent).toMatch(/Margin earned/);
    expect(earned.textContent).toMatch(/Rs 2\.00/);
    expect(reversed.textContent).toMatch(/Margin reversed/);
    expect(reversed.textContent).toMatch(/-Rs 1\.00/);
  });
});
