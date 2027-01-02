import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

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
  const KEY = 'sp_aaaaaaaaaaaaaaaaaaaaaaaa';
  // Routes mirror the real app enough to see where a click lands.
  const renderCard = () => render(
    <MemoryRouter initialEntries={['/businesses/agency/x']}>
      <Routes>
        <Route path="/businesses/agency/x" element={<LinkedAdCampaigns entityKey={KEY} noun="agency" />} />
        <Route path="/integrations/facebook" element={<FbLanding />} />
      </Routes>
    </MemoryRouter>,
  );
  function FbLanding() {
    const { search } = useLocation();
    return <div data-testid="fb-page">{search}</div>;
  }

  it('lists only the campaigns linked to this business key', async () => {
    getFBCampaigns.mockResolvedValue({ data: { data: [
      { campaignId: 'c1', campaignName: 'Agency leads Jan', status: 'ACTIVE', leadsCount: 4, linkedHitProjectId: KEY },
      { campaignId: 'c2', campaignName: 'Other business', status: 'PAUSED', linkedHitProjectId: 'sp_bbbbbbbbbbbbbbbbbbbbbbbb' },
      { campaignId: 'c3', campaignName: 'Unassigned', status: 'ACTIVE' },
    ] } });
    renderCard();
    expect(await screen.findByText('Agency leads Jan')).toBeTruthy();
    expect(screen.queryByText('Other business')).toBeNull();
    expect(screen.queryByText('Unassigned')).toBeNull();
    expect(screen.getByText('1 assigned')).toBeTruthy();
  });

  it('clicking a campaign opens it on the Facebook Ads page', async () => {
    getFBCampaigns.mockResolvedValue({ data: { data: [
      { campaignId: 'c 1', campaignName: 'Agency leads Jan', status: 'ACTIVE', linkedHitProjectId: KEY },
    ] } });
    renderCard();
    fireEvent.click(await screen.findByText('Agency leads Jan'));
    expect((await screen.findByTestId('fb-page')).textContent).toBe('?campaign=c%201');
  });

  it('shows the empty hint when nothing is assigned', async () => {
    getFBCampaigns.mockResolvedValue({ data: { data: [] } });
    renderCard();
    expect(await screen.findByText(/No Facebook campaigns assigned to this agency/)).toBeTruthy();
  });
});