/**
 * Business categories: one list for the business pages and the AI voice "Business sector".
 * Agency / Services tab = service businesses; Products tab = products. Values are the backend
 * StandaloneProduct categories (= voice sectors).
 */
export const AGENCY_CATEGORIES = [
  ['digital_marketing', 'Digital marketing agency'],
  ['consulting', 'Consulting'],
  ['education', 'Education / coaching classes'],
  ['financial_services', 'Financial services'],
  ['general_services', 'Other services'],
];
export const PRODUCT_CATEGORIES = [
  ['ecommerce', 'E-commerce product'],
  ['saas', 'Software / SaaS'],
  ['automotive', 'Automotive'],
  ['healthcare', 'Health product / wellness'],
];
export const SERVICE_CATEGORY_SET = new Set(AGENCY_CATEGORIES.map(([v]) => v));

/** Voice "Business sector" options, grouped like the business tabs. */
export const SECTOR_GROUPS = [
  { label: 'Default', options: [['general', 'General (all businesses)']] },
  { label: 'Real Estate', options: [['real_estate', 'Real Estate']] },
  { label: 'Agency / Services', options: AGENCY_CATEGORIES },
  { label: 'Products', options: PRODUCT_CATEGORIES.filter(([v]) => v !== 'healthcare') },
  { label: 'Hospitals', options: [['healthcare', 'Hospital / healthcare']] },
];
export const SECTOR_VALUES = new Set(SECTOR_GROUPS.flatMap((g) => g.options.map(([v]) => v)));
