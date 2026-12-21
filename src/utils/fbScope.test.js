import { describe, it, expect } from 'vitest';
import { scopeFbLeads } from './fbScope';

const leads = [
  { id: 1, metadata: { campaignId: 'c1', formId: 'f1' } },
  { id: 2, metadata: { campaignId: 'c9', formId: 'f1' } },
  { id: 3, metadata: { formId: 'f1' } },
  { id: 4, metadata: { formId: 'f7' } },
  { id: 5 },
];

describe('scopeFbLeads', () => {
  it('old setup keeps everything', () => {
    expect(scopeFbLeads(leads, { restricted: false })).toHaveLength(5);
    expect(scopeFbLeads(leads, null)).toHaveLength(5);
  });
  it('strict: saved campaign, or no campaign but saved form', () => {
    const out = scopeFbLeads(leads, { restricted: true, allowedCampaignIds: ['c1'], allowedFormIds: ['f1'] });
    expect(out.map((l) => l.id)).toEqual([1, 3]);
  });
  it('strict with nothing saved shows nothing', () => {
    expect(scopeFbLeads(leads, { restricted: true, allowedCampaignIds: [], allowedFormIds: [] })).toEqual([]);
  });
});
