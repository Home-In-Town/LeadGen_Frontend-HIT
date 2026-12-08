/**
 * MessagePanel: the 24 h service window in the composer and the Meta 131049 text on a failed template.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MessagePanel from './MessagePanel';

const H = 3600e3;
const base = { leadId: 'L1', leadName: 'Nisarg', messages: [], onSendMessage: vi.fn(), onSendTemplate: vi.fn(), onSendMedia: vi.fn(), onLoadOlderMessages: vi.fn() };

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe('MessagePanel: 24-hour window', () => {
  it('closed: says only templates can be sent, offers the template button, blocks free text', () => {
    render(<MessagePanel {...base} windowOpen={false} />);
    const banner = screen.getByTestId('window-closed-banner');
    expect(banner).toHaveTextContent('24-hour reply window closed: only templates can be sent');
    expect(banner).toHaveTextContent('Approved template bhejiye');
    expect(screen.queryByTestId('window-open-banner')).toBeNull();
    expect(screen.getByRole('button', { name: /Send Template/ })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/24-hour window closed - use template/)).toBeDisabled();
  });

  it('open: suggests free text (no marketing limit) and says when the window closes', () => {
    render(<MessagePanel {...base} windowOpen windowClosesAt={new Date(Date.now() + 5 * H + 60e3)} />);
    const banner = screen.getByTestId('window-open-banner');
    expect(banner).toHaveTextContent('24-hour window khuli hai (5 ghante baad band hogi)');
    expect(banner).toHaveTextContent('Free text bhejiye');
    expect(screen.queryByTestId('window-closed-banner')).toBeNull();
    expect(screen.getByPlaceholderText('Type a message')).not.toBeDisabled();
  });

  it('open but the close time is unknown: no banner, composer still works', () => {
    render(<MessagePanel {...base} windowOpen />);
    expect(screen.queryByTestId('window-open-banner')).toBeNull();
    expect(screen.queryByTestId('window-closed-banner')).toBeNull();
  });

  it('closed + the lead is in a Meta marketing backoff: the banner says when to try again', () => {
    render(<MessagePanel {...base} windowOpen={false} marketingLimitedUntil={new Date(Date.now() + 30 * H)} />);
    expect(screen.getByTestId('meta-limit-note')).toHaveTextContent('Meta ne is user ke liye marketing messages limit kiye, 1 din 6 ghante baad dobara try hoga');
  });

  it('a backoff that is already over shows no note', () => {
    render(<MessagePanel {...base} windowOpen={false} marketingLimitedUntil={new Date(Date.now() - H)} />);
    expect(screen.queryByTestId('meta-limit-note')).toBeNull();
  });
});

describe('MessagePanel: failed template with Meta 131049', () => {
  const failed = (extra = {}) => ({
    _id: 'm1', sender: 'agent', messageType: 'template', content: 'Template: x', templateName: 'x', createdAt: new Date(Date.now() - H).toISOString(),
    deliveryStatus: 'failed', deliveryError: 'Not delivered, raw Meta wording', deliveryErrorCode: '131049', ...extra,
  });

  it('shows the Hinglish reason with the next attempt (24 h after the send when no backoff is known)', () => {
    render(<MessagePanel {...base} windowOpen={false} messages={[failed()]} />);
    expect(screen.getByText('Meta ne is user ke liye marketing messages limit kiye, 23 ghante baad dobara try hoga')).toBeInTheDocument();
    expect(screen.queryByText(/raw Meta wording/)).toBeNull();
  });

  it('uses the lead\'s backoff end when the server sent it', () => {
    render(<MessagePanel {...base} windowOpen={false} messages={[failed()]} marketingLimitedUntil={new Date(Date.now() + 72 * H)} />);
    // The failed bubble and (window closed) the banner both name the backoff end.
    expect(screen.getAllByText('Meta ne is user ke liye marketing messages limit kiye, 3 din baad dobara try hoga').length).toBeGreaterThan(0);
  });

  it('other failures keep the server text', () => {
    render(<MessagePanel {...base} windowOpen={false} messages={[failed({ deliveryErrorCode: '131047', deliveryError: 'Template required to re-initiate conversation.' })]} />);
    expect(screen.getByText('Template required to re-initiate conversation.')).toBeInTheDocument();
  });
});
