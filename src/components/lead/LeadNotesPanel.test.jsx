import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const toast = vi.fn();
vi.mock('../../context/NotificationContext', () => ({ useNotifications: () => ({ addToast: toast }) }));
vi.mock('../../api', () => ({ listLeadNotes: vi.fn(), addLeadNote: vi.fn(), deleteLeadNote: vi.fn() }));

import * as api from '../../api';
import LeadNotesPanel from './LeadNotesPanel';

beforeEach(() => vi.clearAllMocks());

describe('LeadNotesPanel', () => {
  it('lists notes and saves a manual call note with suggested status + stop', async () => {
    api.listLeadNotes.mockResolvedValue({ data: { data: [{ _id: 'n1', text: 'Pehli baat', author: { name: 'Aniket' }, createdAt: new Date().toISOString(), outcome: 'callback', statusSet: 'WARM' }] } });
    api.addLeadNote.mockResolvedValue({ data: { success: true, effects: { statusUpdated: true, automationStopped: 2 } } });
    const onSaved = vi.fn();
    render(<LeadNotesPanel leadId="L1" onSaved={onSaved} />);
    expect(await screen.findByText('Pehli baat')).toBeTruthy();
    expect(screen.getByText('Aniket')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Kya baat hui/), { target: { value: 'Customer not interested, budget kam hai' } });
    fireEvent.change(screen.getByLabelText('Call result'), { target: { value: 'not_interested' } });
    expect(screen.getByLabelText('Lead status').value).toBe('COLD');
    expect(screen.getByRole('checkbox').checked).toBe(true);
    fireEvent.click(screen.getByText('Save note'));
    await waitFor(() => expect(api.addLeadNote).toHaveBeenCalled());
    expect(api.addLeadNote.mock.calls[0]).toEqual(['L1', { text: 'Customer not interested, budget kam hai', outcome: 'not_interested', status: 'COLD', stopAutomation: true, source: 'manual_call' }]);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(toast.mock.calls.at(-1)[0]).toMatch(/status COLD, automation stopped/);
  });

  it('empty note is not sent', async () => {
    api.listLeadNotes.mockResolvedValue({ data: { data: [] } });
    render(<LeadNotesPanel leadId="L1" />);
    await screen.findByText('Abhi koi note nahi.');
    fireEvent.click(screen.getByText('Save note'));
    expect(api.addLeadNote).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Likhiye kya baat hui', 'error');
  });
});
