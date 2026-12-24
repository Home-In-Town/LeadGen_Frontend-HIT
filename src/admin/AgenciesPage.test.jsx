import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
vi.mock('./adminApi', () => ({
  listAgencies: vi.fn(), createAgency: vi.fn(), getAgency: vi.fn(), updateAgency: vi.fn(),
  listAgencyClients: vi.fn(), assignAgencyClient: vi.fn(), removeAgencyClient: vi.fn(), getAgencyUsage: vi.fn(), getAgencyPricing: vi.fn(), saveAgencyRule: vi.fn(),
  searchOwners: vi.fn(),
  getAgencyWallet: vi.fn(), getAgencyLedger: vi.fn(), postAgencyFunds: vi.fn(), transferAgencyFunds: vi.fn(), listAgencyTransfers: vi.fn(),
  listAgencyAdmins: vi.fn(), createAgencyAdmin: vi.fn(), resetAgencyAdminPin: vi.fn(), setAgencyAdminActive: vi.fn(),
}));
import * as admin from './adminApi';
import AgenciesPage from './AgenciesPage';
import AgencyDetailPage from './AgencyDetailPage';
import { ok, httpError } from './testUtils';

const M = 1000000;
const agency = (over = {}) => ({
  id: 'ag1', name: 'dConsumeri MediaTech', slug: 'dconsumeri', status: 'active', appUrl: 'https://app.dconsumeri.com', domains: ['https://app.dconsumeri.com'],
  contact: { name: '', email: '', phone: '' }, clientCount: 2, limits: { maxClients: 0 }, features: { allowSignup: true, projects: false }, notes: '',
  branding: { appName: 'dConsumeri AI', tagline: 'Digital Consumer Insights', primaryColor: '#1E4FD8', accentColor: '#00C985', logoUrl: '', showPoweredBy: false },
  ...over,
});

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/admin/agencies" element={<AgenciesPage />} />
      <Route path="/admin/agencies/:agencyId" element={<AgencyDetailPage />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  admin.listAgencies.mockImplementation(() => ok({ agencies: [agency()] }));
  admin.getAgency.mockImplementation(() => ok({ agency: agency() }));
  admin.listAgencyClients.mockImplementation(() => ok({ clients: [{ ownerId: 'o1', name: 'Patil Realty', email: 'p@x.in', phone: '9000000001', createdAt: null, lastLoginAt: null }] }));
  admin.getAgencyWallet.mockImplementation(() => ok({ agencyId: 'ag1', balanceMicro: 0, heldMicro: 0, totals: {}, recentLedger: [], nextCursor: null }));
  admin.getAgencyPricing.mockImplementation(() => ok({ agency: { id: 'ag1', name: 'x', slug: 'x' }, rows: [], history: [] }));
  admin.getAgencyLedger.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyTransfers.mockImplementation(() => ok({ items: [], nextCursor: null }));
  admin.listAgencyAdmins.mockImplementation(() => ok({ admins: [] }));
  admin.getAgencyUsage.mockImplementation(() => ok({
    month: '2026-12', clientCount: 2,
    totals: { costMicro: 6 * M, chargeMicro: 9 * M, profitMicro: 3 * M, agencyChargedMicro: 7 * M, clientChargedMicro: 9 * M, oneEmployeeProfitMicro: 1 * M, agencyProfitMicro: 2 * M, leads: 7 },
    byComponent: [{ component: 'telephony', costMicro: 6 * M, chargeMicro: 9 * M, profitMicro: 3 * M, events: 2 }],
    byClient: [{ ownerId: 'o1', name: 'Patil Realty', costMicro: 6 * M, chargeMicro: 9 * M, profitMicro: 3 * M, leads: 7 }],
  }));
});

describe('AgenciesPage', () => {
  it('lists agencies with key, app URL and client count', async () => {
    renderAt('/admin/agencies');
    const row = await screen.findByTestId('agency-dconsumeri');
    expect(row.textContent).toMatch(/dConsumeri MediaTech/);
    expect(row.textContent).toMatch(/https:\/\/app\.dconsumeri\.com/);
    expect(row.textContent).toMatch(/Active/);
  });

  it('creates an agency and sends the slug, domains and branding', async () => {
    admin.createAgency.mockImplementation(() => ok({ agency: agency({ id: 'new1' }) }));
    renderAt('/admin/agencies');
    fireEvent.click(await screen.findByText('New agency'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'dConsumeri MediaTech' } });
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'DConsumeri' } });
    fireEvent.change(screen.getByLabelText('App URL'), { target: { value: 'https://app.dconsumeri.com' } });
    fireEvent.change(screen.getByLabelText('Other allowed domains'), { target: { value: 'https://dconsumeri-wl.vercel.app' } });
    fireEvent.change(screen.getByLabelText('Primary colour hex'), { target: { value: '#1E4FD8' } });
    fireEvent.click(screen.getByText('Create agency'));
    await waitFor(() => expect(admin.createAgency).toHaveBeenCalled());
    const body = admin.createAgency.mock.calls[0][0];
    expect(body).toMatchObject({ name: 'dConsumeri MediaTech', slug: 'dconsumeri', appUrl: 'https://app.dconsumeri.com', domains: ['https://dconsumeri-wl.vercel.app'] });
    expect(body.branding.primaryColor).toBe('#1E4FD8');
  });

  it('shows field errors from the server', async () => {
    admin.createAgency.mockImplementation(() => Promise.reject(httpError(400, { error: 'Invalid input', fields: { slug: 'slug must be 1-40 lowercase letters' } })));
    renderAt('/admin/agencies');
    fireEvent.click(await screen.findByText('New agency'));
    fireEvent.click(screen.getByText('Create agency'));
    expect(await screen.findByText('slug must be 1-40 lowercase letters')).toBeTruthy();
  });
});

describe('AgencyDetailPage', () => {
  it('shows usage totals and clients', async () => {
    renderAt('/admin/agencies/ag1');
    expect(await screen.findByTestId('usage-client-charge')).toHaveProperty('textContent', 'Rs 9.00');
    expect(screen.getByTestId('usage-oe-profit').textContent).toBe('Rs 1.00');
    expect(screen.getByTestId('usage-leads').textContent).toBe('7');
    expect((await screen.findByTestId('client-o1')).textContent).toMatch(/Patil Realty/);
  });

  it('suspends after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    admin.updateAgency.mockImplementation(() => ok({ agency: agency({ status: 'suspended' }) }));
    renderAt('/admin/agencies/ag1');
    fireEvent.click(await screen.findByText('Suspend'));
    await waitFor(() => expect(admin.updateAgency).toHaveBeenCalledWith('ag1', { status: 'suspended' }));
    expect((await screen.findByTestId('agency-status')).textContent).toBe('Suspended');
  });
});
