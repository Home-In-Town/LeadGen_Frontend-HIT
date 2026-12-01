import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../../api', () => ({ getProjectPriya: vi.fn(), updateProjectPriya: vi.fn() }));
import { getProjectPriya, updateProjectPriya } from '../../api';
import PriyaAgentTab from './PriyaAgentTab';

beforeEach(() => vi.clearAllMocks());

const loaded = (priya = {}) => getProjectPriya.mockResolvedValue({ data: { priya: { enabled: false, greeting: '', welcomeBack: '', quickQuestions: [], faqs: [], leadQuestions: [], closingMessage: '', ...priya }, previewUrl: 'https://homeintown.ai/view-property-details?slug=shiv-kailasa' } });

describe('PriyaAgentTab', () => {
  it('loads the project settings and links to the project page', async () => {
    loaded({ greeting: 'Namaste!' });
    render(<PriyaAgentTab hitProjectId="P1" projectName="Shiv Kailasa" addToast={vi.fn()} />);
    expect(await screen.findByDisplayValue('Namaste!')).toBeTruthy();
    expect(getProjectPriya).toHaveBeenCalledWith('P1');
    expect(screen.getByText('Open the project page').closest('a').getAttribute('href')).toContain('slug=shiv-kailasa');
  });

  it('fills suggestions, turns Priya on and saves the whole script', async () => {
    loaded();
    updateProjectPriya.mockImplementation(async (_id, body) => ({ data: { priya: body, previewUrl: 'x' } }));
    const toast = vi.fn();
    render(<PriyaAgentTab hitProjectId="P1" projectName="Shiv Kailasa" addToast={toast} />);
    await screen.findByText('Greeting');
    fireEvent.click(screen.getByText(/Fill empty fields with suggestions/));
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByText(/Add answer/));
    fireEvent.change(screen.getByLabelText('Answer question 1'), { target: { value: 'लोन मिलेगा?' } });
    fireEvent.change(screen.getByLabelText('Answer 1'), { target: { value: 'हाँ, 90% तक।' } });
    fireEvent.click(screen.getByText(/Save Priya settings/));
    await waitFor(() => expect(updateProjectPriya).toHaveBeenCalled());
    const [id, body] = updateProjectPriya.mock.calls[0];
    expect(id).toBe('P1');
    expect(body.enabled).toBe(true);
    expect(body.greeting).toContain('Shiv Kailasa');
    expect(body.leadQuestions.map((q) => q.key)).toEqual(['Interest', 'Budget', 'Requirement', 'Timeline', 'Site visit']);
    expect(body.faqs).toEqual([{ question: 'लोन मिलेगा?', answer: 'हाँ, 90% तक।' }]);
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/Saved/), 'success');
  });

  it('reorders and removes the questions Priya asks', async () => {
    loaded({ leadQuestions: [{ key: 'Budget', question: 'B?' }, { key: 'Timeline', question: 'T?' }] });
    updateProjectPriya.mockResolvedValue({ data: {} });
    render(<PriyaAgentTab hitProjectId="P1" projectName="X" addToast={vi.fn()} />);
    await screen.findByDisplayValue('Budget');
    fireEvent.click(screen.getAllByLabelText('Move down')[0]);
    fireEvent.click(screen.getByText(/Save Priya settings/));
    await waitFor(() => expect(updateProjectPriya).toHaveBeenCalled());
    expect(updateProjectPriya.mock.calls[0][1].leadQuestions.map((q) => q.key)).toEqual(['Timeline', 'Budget']);
  });

  it('shows the server error when saving fails', async () => {
    loaded();
    updateProjectPriya.mockRejectedValue({ response: { data: { error: 'Project not found in your HomeInTown account' } } });
    const toast = vi.fn();
    render(<PriyaAgentTab hitProjectId="P1" projectName="X" addToast={toast} />);
    await screen.findByText('Greeting');
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByText(/Save Priya settings/));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Project not found in your HomeInTown account', 'error'));
  });
});
