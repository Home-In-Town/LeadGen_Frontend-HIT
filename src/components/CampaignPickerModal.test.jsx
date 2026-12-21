import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../api', () => ({
    getFBCampaigns: vi.fn(),
    setFBCampaignVisibility: vi.fn(),
}));
import { getFBCampaigns, setFBCampaignVisibility } from '../api';
import CampaignPickerModal from './CampaignPickerModal';

const rows = [
    { campaignId: 'd1', campaignName: 'WhatsApp Leads', isDefault: true },
    { campaignId: 'c1', campaignName: 'leadgeneration_dci', status: 'ACTIVE', objective: 'OUTCOME_LEADS' },
    { campaignId: 'c2', campaignName: 'whatsappST_video Views', status: 'ACTIVE', objective: 'OUTCOME_ENGAGEMENT' },
    { campaignId: 'c3', campaignName: 'Old campaign', status: 'PAUSED' },
];

beforeEach(() => {
    vi.clearAllMocks();
    getFBCampaigns.mockResolvedValue({ data: { data: rows, visibleCampaignIds: [] } });
    setFBCampaignVisibility.mockResolvedValue({ data: { success: true } });
});

describe('CampaignPickerModal', () => {
    it('loads all campaigns (including hidden), hides defaults, saves chosen ids', async () => {
        const onSaved = vi.fn(); const onClose = vi.fn();
        render(<CampaignPickerModal onClose={onClose} onSaved={onSaved} />);
        await screen.findByText('leadgeneration_dci');
        expect(getFBCampaigns).toHaveBeenCalledWith({ limit: 500, includeHidden: '1' });
        expect(screen.queryByText('WhatsApp Leads')).toBeNull();

        fireEvent.click(screen.getByText('leadgeneration_dci'));
        fireEvent.click(screen.getByText('whatsappST_video Views'));
        fireEvent.click(screen.getByText('Save (2)'));

        await waitFor(() => expect(setFBCampaignVisibility).toHaveBeenCalledWith(['c1', 'c2']));
        expect(onSaved).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
    });

    it('Clear + Save disconnects every campaign', async () => {
        getFBCampaigns.mockResolvedValue({ data: { data: rows, visibleCampaignIds: ['c1'] } });
        render(<CampaignPickerModal onClose={() => {}} onSaved={() => {}} />);
        await screen.findByText('Save (1)');
        fireEvent.click(screen.getByText('Clear'));
        fireEvent.click(screen.getByText('Save (0)'));
        await waitFor(() => expect(setFBCampaignVisibility).toHaveBeenCalledWith([]));
    });

    it('Select shown ticks the filtered campaigns', async () => {
        render(<CampaignPickerModal onClose={() => {}} onSaved={() => {}} />);
        await screen.findByText('leadgeneration_dci');
        fireEvent.change(screen.getByPlaceholderText('Search campaign name or ID'), { target: { value: 'whatsapp' } });
        fireEvent.click(screen.getByText('Select shown'));
        expect(screen.getByText('Save (1)')).toBeTruthy();
    });
});
