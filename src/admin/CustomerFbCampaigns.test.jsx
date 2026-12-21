import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('./adminApi', () => ({ getCustomerFbCampaigns: vi.fn(), saveCustomerFbCampaigns: vi.fn() }));
import { getCustomerFbCampaigns, saveCustomerFbCampaigns } from './adminApi';
import CustomerFbCampaigns from './CustomerFbCampaigns';

const payload = (over = {}) => ({ data: {
  fbConnected: true, pageName: 'DConsumerI', restricted: true, locked: false, visibleCampaignIds: [],
  campaigns: [{ campaignId: 'c1', campaignName: 'leadgeneration_dci' }, { campaignId: 'c2', campaignName: 'other' }], ...over,
} });

beforeEach(() => { vi.clearAllMocks(); saveCustomerFbCampaigns.mockResolvedValue({ data: { success: true } }); });

describe('CustomerFbCampaigns', () => {
  it('saves the ticked campaigns', async () => {
    getCustomerFbCampaigns.mockResolvedValue(payload());
    render(<CustomerFbCampaigns ownerId="o1" />);
    fireEvent.click(await screen.findByText('leadgeneration_dci'));
    fireEvent.click(screen.getByText('Save connected campaigns (1)'));
    await waitFor(() => expect(saveCustomerFbCampaigns).toHaveBeenCalledWith('o1', { campaignIds: ['c1'] }));
  });

  it('toggles the lock', async () => {
    getCustomerFbCampaigns.mockResolvedValue(payload());
    render(<CustomerFbCampaigns ownerId="o1" />);
    fireEvent.click(await screen.findByTestId('fb-lock'));
    await waitFor(() => expect(saveCustomerFbCampaigns).toHaveBeenCalledWith('o1', { locked: true }));
  });
});
