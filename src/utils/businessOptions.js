import { listProjects, listEntities } from '../api';

export const BUSINESS_LABELS = { real_estate: 'Real Estate', agency: 'Agency / Services', product: 'Product', hospital: 'Hospital' };

/**
 * Every business a lead can be linked to: HIT real-estate projects (when linked)
 * + agencies / products / hospitals. Shape: { hitProjectId, projectName, city, businessType }.
 * Never throws; a failing source just contributes nothing.
 */
export async function loadBusinessOptions({ hitLinked } = {}) {
  const [pR, eR] = await Promise.allSettled([
    hitLinked ? listProjects() : Promise.resolve({ data: { projects: [] } }),
    listEntities(),
  ]);
  const hit = (pR.status === 'fulfilled' ? pR.value?.data?.projects || [] : [])
    .map((p) => ({ hitProjectId: p.hitProjectId, projectName: p.projectName, city: p.city || '', businessType: 'real_estate' }));
  const seen = new Set(hit.map((p) => p.hitProjectId));
  const others = (eR.status === 'fulfilled' ? eR.value?.data?.data || [] : [])
    .filter((e) => e.isActive !== false && !seen.has(e.key) && e.businessType !== 'real_estate')
    .map((e) => ({ hitProjectId: e.key, projectName: e.name, city: e.city || '', businessType: e.businessType }));
  return [...hit, ...others];
}
