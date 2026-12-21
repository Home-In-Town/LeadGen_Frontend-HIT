/**
 * Keep only Facebook leads that belong to the campaigns saved in "Choose Campaigns".
 * `status` is GET /api/facebook/status. When `restricted` is false (old setup) every lead stays.
 * Same rule as the backend: campaign id must be saved; a lead without campaign id
 * passes only when its form belongs to a saved campaign.
 */
export function scopeFbLeads(leads, status) {
  const list = Array.isArray(leads) ? leads : [];
  if (!status?.restricted) return list;
  const camps = new Set((status.allowedCampaignIds || []).map(String));
  const forms = new Set((status.allowedFormIds || []).map(String));
  return list.filter((l) => {
    const c = l?.metadata?.campaignId;
    if (c) return camps.has(String(c));
    const f = l?.metadata?.formId;
    return !!f && forms.has(String(f));
  });
}
