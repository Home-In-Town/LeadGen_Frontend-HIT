import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const toast = vi.fn();
vi.mock('../../context/NotificationContext', () => ({ useNotifications: () => ({ addToast: toast }) }));
vi.mock('../../api', () => ({
  getEntitySequence: vi.fn(),
  saveEntitySequence: vi.fn(),
  startEntitySequence: vi.fn(),
  pauseEntitySequence: vi.fn(),
  listCareTemplates: vi.fn(),
  submitCareTemplates: vi.fn(),
  listCareReminders: vi.fn(),
}));

import * as api from '../../api';
import SequencePanel from './SequencePanel';
import CareTemplatesPanel from './CareTemplatesPanel';

const approved = [1, 2, 3, 4, 5].map((n) => ({ name: `tpl_${n}`, language: 'en', category: 'MARKETING' }));

beforeEach(() => vi.clearAllMocks());

describe('SequencePanel', () => {
  it('adds steps with alternate days, saves, and Start needs 5 saved steps', async () => {
    api.getEntitySequence.mockResolvedValue({ data: { sequence: null, approvedTemplates: approved, limits: { min: 5, max: 15 } } });
    api.saveEntitySequence.mockResolvedValue({ data: { success: true } });
    render(<SequencePanel entityKey="hosp_abc" />);
    await screen.findByText('+ Add step');
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByText('+ Add step'));
    for (let i = 0; i < 5; i++) fireEvent.change(screen.getByLabelText(`Step ${i + 1} template`), { target: { value: `tpl_${i + 1}|en` } });
    expect(screen.getByLabelText('Step 3 day').value).toBe('5');
    expect(screen.getByText('Start sequence').disabled).toBe(true);   // unsaved
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(api.saveEntitySequence).toHaveBeenCalled());
    const [key, steps] = api.saveEntitySequence.mock.calls[0];
    expect(key).toBe('hosp_abc');
    expect(steps.map((s) => s.dayOffset)).toEqual([1, 3, 5, 7, 9]);
    expect(steps[4]).toEqual({ templateName: 'tpl_5', language: 'en', dayOffset: 9 });
  });

  it('active sequence shows Pause', async () => {
    api.getEntitySequence.mockResolvedValue({ data: {
      sequence: { status: 'active', steps: approved.map((t, i) => ({ templateName: t.name, language: 'en', dayOffset: 1 + i * 2, metaStatus: 'approved' })) },
      approvedTemplates: approved, limits: { min: 5, max: 15 },
    } });
    api.pauseEntitySequence.mockResolvedValue({ data: { success: true } });
    render(<SequencePanel entityKey="hosp_abc" />);
    fireEvent.click(await screen.findByText('Pause'));
    await waitFor(() => expect(api.pauseEntitySequence).toHaveBeenCalledWith('hosp_abc'));
  });
});

describe('CareTemplatesPanel', () => {
  it('lists care messages and submits the unsubmitted ones', async () => {
    api.listCareTemplates.mockResolvedValue({ data: { data: [
      { kind: 'appt_confirm', label: 'Appointment confirmed', body: 'Namaste {{1}}, ...', status: 'approved' },
      { kind: 'appt_reminder_24h', label: 'Reminder (1 day before)', body: 'Namaste {{1}}', status: 'not_submitted' },
      { kind: 'visit_feedback', label: 'Visit feedback', body: 'Namaste {{1}}', status: 'rejected', rejectedReason: 'bad' },
    ] } });
    api.listCareReminders.mockResolvedValue({ data: { data: [{ _id: 'r1', kind: 'appt_confirm', sendAt: new Date().toISOString(), phone: '98765', status: 'sent', via: 'template' }] } });
    api.submitCareTemplates.mockResolvedValue({ data: { success: true, results: [] } });
    render(<CareTemplatesPanel hospitalId="h1" />);
    expect(await screen.findByText('Submit 1 to Meta')).toBeTruthy();
    expect(screen.getByText('Meta: bad')).toBeTruthy();
    expect(screen.getByText('Recent care messages')).toBeTruthy();
    fireEvent.click(screen.getByText('Resubmit'));
    await waitFor(() => expect(api.submitCareTemplates).toHaveBeenCalledWith('h1', { onlyKinds: ['visit_feedback'], force: true }));
  });
});
