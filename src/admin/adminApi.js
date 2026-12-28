import axios from 'axios';
import { API_ORIGIN } from '../utils/env';

// Separate client on purpose. The owner client in src/api.js sends every 401 to /login and uses the owner
// session; the admin panel has its own cookie (oe_admin) and must never touch either.
// X-Requested-With is the backend's CSRF guard for non-GET admin requests.
const client = axios.create({
  baseURL: `${API_ORIGIN}/api/admin`,
  withCredentials: true,
  headers: { 'X-Requested-With': 'oe-admin' },
});

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

// A 401 on a normal call means the admin session ended: tell the auth context, which routes to /admin/login.
// Login and change-PIN also answer 401 for a wrong PIN; those pass `noSessionEnd` so a typo does not log out.
client.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401 && !error.config?.noSessionEnd && onUnauthorized) onUnauthorized();
    return Promise.reject(error);
  },
);

const quiet = { noSessionEnd: true };

export const adminLogin = (phone, pin) => client.post('/auth/login', { phone, pin }, quiet);
export const adminMe = () => client.get('/auth/me', quiet);
export const adminLogout = () => client.post('/auth/logout', {}, quiet);
export const adminChangePin = (currentPin, newPin) => client.post('/auth/change-pin', { currentPin, newPin }, quiet);

export const getPricing = () => client.get('/pricing');
export const saveRule = (body) => client.post('/pricing/rules', body);
export const getOwnerOverrides = (ownerId) => client.get(`/pricing/owners/${encodeURIComponent(ownerId)}`);
export const searchOwners = (search) => client.get('/owners', { params: { search } });

export const getDashboard = (params) => client.get('/dashboard', { params });

export const getCustomerFbCampaigns = (ownerId) => client.get(`/customers/${encodeURIComponent(ownerId)}/fb-campaigns`);
export const saveCustomerFbCampaigns = (ownerId, body) => client.put(`/customers/${encodeURIComponent(ownerId)}/fb-campaigns`, body);

export const listPayments = (params) => client.get('/payments', { params });
export const listEntries = (params) => client.get('/entries', { params });
export const createEntry = (body) => client.post('/entries', body);
export const reverseEntry = (id, note) => client.post(`/entries/${encodeURIComponent(id)}/reverse`, { note });
// ---- Wallet, funds and billing (backend routes/adminWalletRoutes.js) ----
export const getWalletCustomers = (params) => client.get('/wallet/customers', { params });
export const getWalletCustomer = (ownerId) => client.get(`/wallet/customers/${encodeURIComponent(ownerId)}`);
export const getWalletLedger = (ownerId, params) => client.get(`/wallet/customers/${encodeURIComponent(ownerId)}/ledger`, { params });
export const postFunds = (ownerId, body) => client.post(`/wallet/customers/${encodeURIComponent(ownerId)}/funds`, body);
export const recheckWallet = (ownerId) => client.post(`/wallet/customers/${encodeURIComponent(ownerId)}/recheck`, {});
export const getBillingConfig = () => client.get('/billing/config');
export const patchBillingConfig = (body) => client.patch('/billing/config', body);
export const getBillingPreflight = () => client.get('/billing/preflight');
export const getBillingSummary = () => client.get('/billing/summary');
export const resumeBilling = () => client.post('/billing/resume', {});
// ---- White-label agencies (backend routes/adminAgencyRoutes.js) ----
export const listAgencies = (params) => client.get('/agencies', { params });
export const createAgency = (body) => client.post('/agencies', body);
export const getAgency = (id) => client.get(`/agencies/${encodeURIComponent(id)}`);
export const updateAgency = (id, body) => client.patch(`/agencies/${encodeURIComponent(id)}`, body);
export const listAgencyClients = (id, params) => client.get(`/agencies/${encodeURIComponent(id)}/clients`, { params });
export const assignAgencyClient = (id, ownerId) => client.post(`/agencies/${encodeURIComponent(id)}/clients`, { ownerId });
export const removeAgencyClient = (id, ownerId) => client.delete(`/agencies/${encodeURIComponent(id)}/clients/${encodeURIComponent(ownerId)}`);
export const getAgencyUsage = (id, params) => client.get(`/agencies/${encodeURIComponent(id)}/usage`, { params });
// ---- Agency wallet, transfers and agency admins ----
const ag = (id) => `/agencies/${encodeURIComponent(id)}`;
export const getAgencyWallet = (id) => client.get(`${ag(id)}/wallet`);
export const getAgencyLedger = (id, params) => client.get(`${ag(id)}/wallet/ledger`, { params });
export const postAgencyFunds = (id, body) => client.post(`${ag(id)}/wallet/funds`, body);
export const transferAgencyFunds = (id, ownerId, body) => client.post(`${ag(id)}/clients/${encodeURIComponent(ownerId)}/transfer`, body);
export const listAgencyTransfers = (id, params) => client.get(`${ag(id)}/transfers`, { params });
export const listAgencyAdmins = (id) => client.get(`${ag(id)}/admins`);
export const createAgencyAdmin = (id, body) => client.post(`${ag(id)}/admins`, body);
export const resetAgencyAdminPin = (id, adminId, pin) => client.post(`${ag(id)}/admins/${encodeURIComponent(adminId)}/reset-pin`, { pin });
export const getAgencyPricing = (id) => client.get(`${ag(id)}/pricing`);
export const saveAgencyRule = (id, body) => client.post(`${ag(id)}/pricing/rules`, body);
export const setAgencyAdminActive = (id, adminId, isActive) => client.patch(`${ag(id)}/admins/${encodeURIComponent(adminId)}`, { isActive });
