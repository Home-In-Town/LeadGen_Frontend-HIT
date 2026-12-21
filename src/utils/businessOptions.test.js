import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../api', () => ({ listProjects: vi.fn(), listEntities: vi.fn() }));
import { listProjects, listEntities } from '../api';
import { loadBusinessOptions } from './businessOptions';

beforeEach(() => vi.clearAllMocks());

describe('loadBusinessOptions', () => {
  it('HIT projects + agencies/products/hospitals, no duplicates, inactive dropped', async () => {
    listProjects.mockResolvedValue({ data: { projects: [{ hitProjectId: 'h1', projectName: 'Devansh', city: 'Nagpur' }] } });
    listEntities.mockResolvedValue({ data: { data: [
      { key: 'h1', businessType: 'real_estate', name: 'Devansh' },
      { key: 'sp_1', businessType: 'agency', name: 'dConsumerI', city: 'Nagpur' },
      { key: 'hosp_1', businessType: 'hospital', name: 'Old', isActive: false },
    ] } });
    const out = await loadBusinessOptions({ hitLinked: true });
    expect(out).toEqual([
      { hitProjectId: 'h1', projectName: 'Devansh', city: 'Nagpur', businessType: 'real_estate' },
      { hitProjectId: 'sp_1', projectName: 'dConsumerI', city: 'Nagpur', businessType: 'agency' },
    ]);
  });

  it('not HIT-linked: skips HIT call, still lists businesses; survives API errors', async () => {
    listEntities.mockRejectedValue(new Error('x'));
    expect(await loadBusinessOptions({ hitLinked: false })).toEqual([]);
    expect(listProjects).not.toHaveBeenCalled();
  });
});
