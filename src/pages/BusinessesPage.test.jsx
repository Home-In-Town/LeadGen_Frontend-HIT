import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../api', () => ({
  listProducts: vi.fn(),
  listHospitals: vi.fn(),
  getFBCampaigns: vi.fn(),
}));

import { listProducts, listHospitals, getFBCampaigns } from '../api';
import BusinessesPage from './BusinessesPage';
import LinkedAdCampaigns from '../components/business/LinkedAdCampaigns';

// Same route shape as App.jsx: hospital has its own static route, the rest use :type.
const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/businesses/hospital" element={<BusinessesPage />} />
      <Route path="/businesses/:type" element={<BusinessesPage />} />
    </Routes>
  </MemoryRouter>,
);

describe('BusinessesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listProducts.mockResolvedValue({ data: { products: [] } });
    listHospitals.mockResolvedValue({ data: { data: [{ _id: 'h1', name: 'City Care', address: { city: 'Nagpur' }, doctorCount: 2 }] } });
  });

  it('opens the hospital list on /businesses/hospital (no :type param)', async () => {
    renderAt('/businesses/hospital');
    expect(await screen.findByText('City Care')).toBeTruthy();
    expect(screen.getByText('Add hospital')).toBeTruthy();
    expect(listHospitals).toHaveBeenCalled();
    expect(listProducts).not.toHaveBeenCalled();
  });

  it('still opens the agency list on /businesses/agency', async () => {
    renderAt('/businesses/agency');
    await waitFor(() => expect(listProducts).toHaveBeenCalled());
    expect(screen.getByText('Add agency')).toBeTruthy();
    expect(listHospitals).not.toHaveBeenCalled();
  });
});

describe('LinkedAdCampaigns', () => {
  it('lists only the campaigns linked to this business key', async () => {
    getFBCampaigns.mockResolvedValue({ data: { data: [
      { campaignId: 'c1', campaignName: 'Agency leads Jan', status: 'ACTIVE', leadsCount: 4, linkedHitProjectId: 'sp_aaaaaaaaaaaaaaaaaaaaaaaa' },
      { campaignId: 'c2', campaignName: 'Other business', status: 'PAUSED', linkedHitProjectId: 'sp_bbbbbbbbbbbbbbbbbbbbbbbb' },
      { campaignId: 'c3', campaignName: 'Unassigned', status: 'ACTIVE' },
    ] } });
    render(<LinkedAdCampaigns entityKey="sp_aaaaaaaaaaaaaaaaaaaaaaaa" noun="agency" />);
    expect(await screen.findByText('Agency leads Jan')).toBeTruthy();
    expect(screen.queryByText('Other business')).toBeNull();
    expect(screen.queryByText('Unassigned')).toBeNull();
    expect(screen.getByText('1 assigned')).toBeTruthy();
  });

  it('shows the empty hint when nothing is assigned', async () => {
    getFBCampaigns.mockResolvedValue({ data: { data: [] } });
    render(<LinkedAdCampaigns entityKey="sp_aaaaaaaaaaaaaaaaaaaaaaaa" noun="agency" />);
    expect(await screen.findByText(/No Facebook campaigns assigned to this agency/)).toBeTruthy();
  });
});
