import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../api', () => ({
  getCostSummary: vi.fn(), getCostMonth: vi.fn(), getCostMonths: vi.fn(), getCostPrices: vi.fn(),
  getLeadCost: vi.fn(), getLeadCostEvents: vi.fn(), getCostWallet: vi.fn(), getCostWalletLedger: vi.fn(),
}));
import * as api from '../api';
import CostingPanel from '../components/costing/CostingPanel';
import LeadCostBadge from '../components/costing/LeadCostBadge';
import CreditsCard from '../components/costing/CreditsCard';

const FORBIDDEN = /base cost|profit|margin|markup|actual cost|provider rate|\bfx\b/i;
const ok = (data) => Promise.resolve({ data });

const summary = {
  range: { from: '2026-10-01', to: '2026-10-30' }, totalInr: 50, byBasis: { metered: 30, estimated: 20, allocated: 0 },
  byComponent: [{ component: 'tts', label: 'Text to speech', costInr: 30, units: { chars: 1000 }, basis: { metered: 30 } }, { component: 'infra', label: 'Platform usage', costInr: 20, units: { interactions: 4 }, basis: 'allocated', rate: { status: 'final' } }],
  byVoice: [], talk: { calls: 0, minutes: 0 }, whatsapp: { templatesSent: 0, templatesFree: 0, textMessages: 0, byCategory: {} },
  daily: [{ day: '2026-10-30', totalInr: 50, byComponent: { tts: 30 } }], bySource: [], byProject: [], topLeads: [],
  priceMissing: { events: 2, components: ['llm'], rateMissing: true },
  adjustments: [{ day: '2026-10-10', label: 'Credit', amountInr: -5 }], adjustmentsInr: -5,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getCostSummary.mockImplementation(() => ok(summary));
  api.getCostMonth.mockImplementation(() => ok({ month: '2026-10', days: [], mtdInr: 50, infraRate: { status: 'final' }, projection: null, adjustments: summary.adjustments, adjustmentsInr: -5 }));
  api.getCostMonths.mockImplementation(() => ok({ months: [{ month: '2026-10', totalInr: 50, infraStatus: 'final' }] }));
  api.getCostPrices.mockImplementation(() => ok({ rates: [{ component: 'tts', subKey: '', label: 'Text to speech', unit: 'per 1,000 characters', rateInr: 2 }], methodology: 'Credits are charged at your rates.' }));
  api.getLeadCost.mockImplementation(() => ok({ leadId: 'L1', totalInr: 5, byComponent: [{ component: 'infra', label: 'Platform usage', costInr: 5, units: { interactions: 1 }, basis: 'allocated' }], voice: { byVoice: [], calls: 0, minutes: 0 }, whatsapp: { templatesSent: 0 }, infraIncluded: true, priceMissing: { events: 1, components: [], rateMissing: true } }));
  api.getLeadCostEvents.mockImplementation(() => ok({ events: [{ ts: '2026-10-30T10:00:00.000Z', component: 'tts', costInr: 1, basis: 'metered' }], nextCursor: null }));
});

describe('owner bundle shows customer price only', () => {
  it('CostingPanel (incl. the Your rates modal) has no cost-side wording', async () => {
    const { container } = render(<MemoryRouter><CostingPanel /></MemoryRouter>);
    await screen.findByTestId('total-inr');
    fireEvent.click(screen.getByText('Your rates'));
    await screen.findByText('per 1,000 characters');
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
  });

  it('LeadCostBadge popover and events have no cost-side wording', async () => {
    const { container } = render(<LeadCostBadge leadId="L1" />);
    fireEvent.click(await screen.findByTestId('lead-cost-pill'));
    fireEvent.click(screen.getByText('Recent events'));
    await screen.findByTestId('lead-cost-events');
    expect(container.textContent).not.toMatch(FORBIDDEN);
    await waitFor(() => expect(api.getLeadCostEvents).toHaveBeenCalled());
  });
});

describe('owner wallet shows customer price only', () => {
  // Shape of GET /api/costing/wallet and /wallet/ledger (backend services/wallet/views.js owner* functions).
  const wallet = {
    mode: 'on', state: 'limit_reached', balanceMicro: 0, demoLeftMicro: 0, demoCapMicro: 100000000, owesMicro: 0, spendableMicro: 0,
    usedThisMonthMicro: 100000000, month: '2026-10', demoResetsOn: '2026-11-01',
    services: [
      { key: 'calls', label: 'AI calling', rateLabel: 'Rs 6.00 / minute', minutes: 10, chargedMicro: 60000000 },
      { key: 'whatsapp', label: 'WhatsApp', chargedMicro: 8500000, templates: [{ category: 'marketing', rateLabel: 'Rs 0.85 / message', count: 10, chargedMicro: 8500000 }] },
      { key: 'ai', label: 'AI replies', chargedMicro: 1000000 }, { key: 'other', label: 'Other', chargedMicro: 500000 },
    ],
  };
  const ledger = { items: [
    { kind: 'topup', day: '2026-10-20', ts: null, amountMicro: 500000000, direction: 'credit', label: 'Funds added by admin', customerNote: 'Thanks for the payment' },
    { kind: 'usage', day: '2026-10-21', ts: null, amountMicro: 12000000, direction: 'debit', label: 'AI calling', customerNote: null },
  ], nextCursor: null };
  it('CreditsCard renders no base cost, profit, internal note or rule wording', async () => {
    api.getCostWallet.mockImplementation(() => ok(wallet));
    api.getCostWalletLedger.mockImplementation(() => ok(ledger));
    const { container } = render(<CreditsCard />);
    await screen.findByTestId('banner-limit');
    await screen.findByText('Funds added by admin');
    const text = container.textContent;
    expect(text).not.toMatch(FORBIDDEN);
    expect(text).not.toMatch(/internal|admin note|percent over|rule|uncovered|held|hold/i);
    // Rates are the customer's own per-unit rates.
    expect(text).toMatch(/Rs 6\.00 \/ minute/);
  });
});
describe('module boundaries', () => {
  const raw = import.meta.glob(['/src/components/costing/*.{js,jsx}', '/src/pages/ProfilePage.jsx', '/src/hooks/*.js', '/src/utils/creditMessage.js', '/src/admin/*.{js,jsx}'], { query: '?raw', import: 'default', eager: true });
  it('owner costing code and ProfilePage never import from src/admin', () => {
    for (const [file, src] of Object.entries(raw)) {
      if (file.startsWith('/src/admin/')) continue;
      expect(src, file).not.toMatch(/from\s+['"][^'"]*\/admin[/'"]/);
    }
  });
  it('admin code never imports the owner api client or owner auth context', () => {
    for (const [file, src] of Object.entries(raw)) {
      if (!file.startsWith('/src/admin/') || /\.test\./.test(file)) continue;
      expect(src, file).not.toMatch(/from\s+['"]\.\.\/api['"]/);
      expect(src, file).not.toMatch(/context\/AuthContext/);
    }
  });
});
