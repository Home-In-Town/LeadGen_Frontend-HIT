import axios from 'axios';
import { API_ORIGIN } from './utils/env';

// Sanitized backend origin (strips any stray \r\n/quotes a hosting env may add,
// which previously produced a malformed baseURL and broke every API call).
const BASE_URL = API_ORIGIN;

// Helper to create an axios instance with shared interceptors
const createApiInstance = (path) => {
    const instance = axios.create({
        baseURL: `${BASE_URL}/api${path}`,
        withCredentials: true  // Send cookie on every request
    });

    // Response interceptor: Handle 401 — redirect to /login
    instance.interceptors.response.use(
        (response) => response,
        (error) => {
            if (error.response && error.response.status === 401) {
                // Avoid redirect loop if already on login page
                if (!window.location.pathname.startsWith('/login')) {
                    window.location.href = '/login';
                }
            }
            return Promise.reject(error);
        }
    );

    return instance;
};

// Create instances for different modules
const leadsApi = createApiInstance('/leads');
// Team notes on a lead (manual calls / visits). Also used by the AI as context.
export const listLeadNotes  = (leadId)         => leadsApi.get(`/${encodeURIComponent(leadId)}/notes`);
export const addLeadNote    = (leadId, data)   => leadsApi.post(`/${encodeURIComponent(leadId)}/notes`, data);
export const deleteLeadNote = (leadId, noteId) => leadsApi.delete(`/${encodeURIComponent(leadId)}/notes/${noteId}`);
const voiceApi = createApiInstance('/voice');
const automationApi = createApiInstance('/lead-automation');
const googleApi = createApiInstance('/google');
const costingApi = createApiInstance('/costing');

// Default export (leadsApi)
export default leadsApi;

export const API_URL = `${BASE_URL}/api/leads`;

// ====== USER ENDPOINTS ======
export const createUser = (data) => leadsApi.post(`/users`, data);
export const getAllUsers = (params) => leadsApi.get(`/users`, { params });
export const uploadUser = (file, creatorData) => {
    const formData = new FormData();
    formData.append('file', file);
    if (creatorData) {
        formData.append('createdBy', JSON.stringify(creatorData));
    }
    return leadsApi.post(`/users/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    });
};
export const deleteUser = (id) => leadsApi.delete(`/users/${id}`);

// ====== LEAD ENDPOINTS ======
export const getAllLeads = (params) => leadsApi.get('', { params });
export const createLeadFromUser = (userId, creatorData) => leadsApi.post(`/from-user/${userId}`, creatorData);
export const updateWhatsapp = (id, reply) => leadsApi.post(`/${id}/whatsapp-result`, { reply });
export const updateAiCall = (id, data) => leadsApi.post(`/${id}/ai-call-result`, data);
export const updateLinkActivity = (id, data) => leadsApi.post(`/${id}/link-activity`, data);
export const getSummary = (id) => leadsApi.get(`/${id}/summary`);
export const getLeadWebConversations = (id) => leadsApi.get(`/${id}/web-conversations`);
export const deleteLead = (id) => leadsApi.delete(`/${id}`);
export const updateLead = (id, data) => leadsApi.put(`/${id}`, data);
export const bulkDeleteLeads = (ids) => leadsApi.post('/bulk-delete', { ids });
export const bulkUpdateStatus = (ids, status) => leadsApi.post('/bulk-status', { ids, status });

// ====== VOICE CALL ENDPOINTS ======
export const getCallStatus = (leadId) => voiceApi.get(`/status/${leadId}`);
export const getCallLogs = (params) => voiceApi.get('/call-logs', { params });
export const getLeadCallHistory = (leadId) => voiceApi.get(`/leads/${leadId}/calls`);

// ====== VOICE SETTINGS ENDPOINTS ======
export const getVoiceSettings = () => voiceApi.get('/settings');
export const updateVoiceSettings = (data) => voiceApi.put('/settings', data);
export const resetVoiceSettings = () => voiceApi.delete('/settings');

// ====== VOICE DOCUMENTS ENDPOINTS ======
export const uploadVoiceDocument = (file) => {
    const formData = new FormData();
    formData.append('document', file);
    return voiceApi.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    });
};
export const listVoiceDocuments = () => voiceApi.get('/documents');
export const deleteVoiceDocument = (docId) => voiceApi.delete(`/documents/${docId}`);

// ====== LEAD AUTOMATION ENDPOINTS ======
export const getWhatsappTemplates = () => automationApi.get(`/templates`);
export const getLeadAutomations = (leadId) => automationApi.get(`/lead/${leadId}`);
export const getCreatorAutomations = (userId) => automationApi.get(`/creator/${userId}`);
export const createLeadAutomation = (data) => automationApi.post('', data);
export const deleteLeadAutomation = (id) => automationApi.delete(`/${id}`);
// Per-lead nurturing control (Phase 2 need-engine ladder)
export const enrollLeadNurture   = (leadId) => automationApi.post(`/nurture/${leadId}`);
export const cancelLeadNurture   = (leadId) => automationApi.post(`/cancel-nurture/${leadId}`);
export const sendTemplateNowToLead = (leadId, kind) => automationApi.post(`/send-now/${leadId}`, { kind });
// Per-lead overview (rows with displayStatus/reason/retryable, ladder progress,
// template options, AI-call availability) + retry and AI re-call actions.
export const getLeadAutomationOverview = (leadId) => automationApi.get(`/lead/${encodeURIComponent(leadId)}/overview`);
export const retryLeadAutomation = (id) => automationApi.post(`/${encodeURIComponent(id)}/retry`);
export const callLeadNow = (leadId, idempotencyKey) => automationApi.post('/voice/call-now', { leadId, idempotencyKey });
export const scheduleLeadCall = (leadId, scheduledAt, idempotencyKey) =>
    automationApi.post('/voice/schedule', { leadId, scheduledAt, idempotencyKey });
export const cancelLeadCall = (id) => automationApi.post(`/voice/${encodeURIComponent(id)}/cancel`);

// ====== GOOGLE INTEGRATION ======
export const getGoogleMappings = () => googleApi.get('/mapping');
export const createGoogleMapping = (data) => googleApi.post('/mapping', data);
export const deleteGoogleMapping = (id) => googleApi.delete(`/mapping/${id}`);

// ====== NOTIFICATION ENDPOINTS ======
const notificationApi = createApiInstance('/notifications');
export const getNotifications = (userId) => notificationApi.get('', { params: { userId } });
export const markNotificationRead = (id) => notificationApi.patch(`/${id}/read`);
export const markAllNotificationsRead = (userId) => notificationApi.patch(`/read-all`, { userId });

// ====== MEETING ENDPOINTS ======
const meetingApi = createApiInstance('/meetings');
export const getMeetings = (params = {}) => meetingApi.get('', { params });
export const updateMeeting = (id, data) => meetingApi.patch(`/${id}`, data);
export const createMeeting = (data) => meetingApi.post('', data);

// ====== SHARED: PROJECT LIST (used by Google & Facebook integration pages) ======
const projectsApi = createApiInstance('/projects');
export const getBuilderProjects = () => projectsApi.get('/list');

// ====== CHAT ENDPOINTS ======
const chatApi = createApiInstance('/chat');
export const getChatConversations = (cursor) => chatApi.get('/conversations', { params: { ...(cursor ? { cursor } : {}) } });
export const getChatMessages = (leadId, cursor) => chatApi.get(`/${leadId}/messages`, { params: { ...(cursor ? { cursor } : {}) } });
export const sendChatMessage = (leadId, data) => chatApi.post(`/${leadId}/send`, data);
export const sendChatTemplate = (leadId, data) => chatApi.post(`/${leadId}/send-template`, data);
export const newChatConversation = (data) => chatApi.post('/new-conversation', data);
export const markChatAsRead = (leadId) => chatApi.post(`/${leadId}/read`);

// ====== EMAIL DASHBOARD ENDPOINTS ======
const emailApi = createApiInstance('/email');
export const getEmailFolder = (folder, params) => emailApi.get(`/folder/${folder}`, { params });
export const getEmailById = (id) => emailApi.get(`/${id}`);
export const sendEmail = (data) => emailApi.post('/send', data);
export const testEmailConnection = () => emailApi.get('/test-connection');
export const disconnectEmail = () => emailApi.delete('/disconnect');
export const getEmailConnectionStatus = () => emailApi.get('/connection-status');

// ====== OAUTH ENDPOINTS (email integration) ======
export const getGoogleAuthUrl = (ownerId) => `${BASE_URL}/api/auth/google/login?ownerId=${ownerId}`;
export const getMicrosoftAuthUrl = (ownerId) => `${BASE_URL}/api/auth/microsoft/login?ownerId=${ownerId}`;

// ====== CAMPAIGN ENDPOINTS ======
const campaignApi = createApiInstance('/campaigns');
export const uploadCampaign = (file, name, linkedFbCampaignId) => {
    const formData = new FormData();
    formData.append('file', file);
    if (name) formData.append('name', name);
    if (linkedFbCampaignId) formData.append('linkedFbCampaignId', linkedFbCampaignId);
    return campaignApi.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    });
};
export const listCampaigns = (params) => campaignApi.get('', { params });
export const getCampaignProgress = (id) => campaignApi.get(`/${id}/progress`);
export const getCampaignDeadLetters = (id) => campaignApi.get(`/${id}/dead-letters`);
export const retryCampaign = (id) => campaignApi.post(`/${id}/retry`);
export const pauseCampaign = (id) => campaignApi.post(`/${id}/pause`);
export const resumeCampaign = (id) => campaignApi.post(`/${id}/resume`);
export const deleteCampaign = (id) => campaignApi.delete(`/${id}`);
export const listFbCampaignsForUpload = () => campaignApi.get('/fb-campaigns');
export const getCampaignLeads = (id, params) => campaignApi.get(`/${id}/leads`, { params });
export const deleteAllCampaigns = (confirm) => campaignApi.delete('/delete-all', { data: { confirm } });

// ====== AUTH API (cookie-based, no 401 redirect) ======
// Uses a plain axios instance — 401 here means wrong credentials, not expired session
const _authAxios = axios.create({ baseURL: `${BASE_URL}/api/auth`, withCredentials: true });

export const authApi = {
    register: (data) => _authAxios.post('/register', data),
    verifyOtp: (phone, code) => _authAxios.post('/verify-otp', { phone, code }),
    login: (phone, mpin) => _authAxios.post('/login', { phone, mpin }),
    forgotMpin: (phone) => _authAxios.post('/forgot-mpin', { phone }),
    resetMpin: (phone, code, newMpin) => _authAxios.post('/reset-mpin', { phone, code, newMpin }),
    checkEmail: (email, mobile) => _authAxios.post('/check-email', { email, ...(mobile ? { mobile } : {}) }),
    verifyEmailOtp: (accessToken, name, mobile, email) => _authAxios.post('/verify-email-otp', { accessToken, name, mobile, email }),
    sendEmailOtp: (email) => _authAxios.post('/send-email-otp', { email }),
    verifyEmailOtpCode: (email, otp, reqId, name) => _authAxios.post('/verify-email-otp-code', { email, otp, reqId, name }),
    getSession: () => _authAxios.get('/session'),
    logout: () => _authAxios.post('/logout'),
    // New PIN-based auth flow
    setupPin: (tempToken, pin, name, mobile) => _authAxios.post('/setup-pin', { tempToken, pin, name, mobile }),
    loginWithPin: (email, pin) => _authAxios.post('/login-pin', { email, pin }),
    forgotPin: (email) => _authAxios.post('/forgot-pin', { email }),
    verifyResetOtp: (accessToken, email) => _authAxios.post('/verify-reset-otp', { accessToken, email }),
    resetPin: (tempToken, newPin) => _authAxios.post('/reset-pin', { tempToken, newPin }),
};

// ====== FACEBOOK INTEGRATION ENDPOINTS ======
const facebookApi = createApiInstance('/facebook');

// OAuth flow
export const initiateFBConnect  = () => {
    // Redirect browser to backend /connect which initiates OAuth
    window.location.href = `${BASE_URL}/api/facebook/connect`;
};

// Status: connection info + pages + forms + mappings
export const getFBStatus        = ()     => facebookApi.get('/status');
// Disconnect
export const disconnectFacebook = ()     => facebookApi.post('/disconnect');
// Fetch real-time leads from a specific form
export const getFBFormLeads     = (formId, limit = 25) =>
    facebookApi.get('/leads', { params: { formId, limit } });

// Form mapping CRUD
export const getFBMappings      = ()     => facebookApi.get('/mapping');
export const createFBMapping    = (data) => facebookApi.post('/mapping', data);
export const deleteFBMapping    = (id)   => facebookApi.delete(`/mapping/${id}`);
export const toggleFBMapping    = (id)   => facebookApi.patch(`/mapping/${id}/toggle`);
// Historical lead import
export const importFBHistorical = (days = 30, runAutomation = true) =>
    facebookApi.post(`/import-historical?days=${days}&runAutomation=${runAutomation}`);
export const subscribeFBWebhook = () => facebookApi.post('/subscribe-webhook');
export const getFBWebhookStatus = () => facebookApi.get('/webhook-status');
// Campaign management
export const syncFBCampaigns        = ()                  => facebookApi.post('/campaigns/sync');
export const getFBCampaigns         = (params)            => facebookApi.get('/campaigns', { params });
export const updateFBCampaignConfig = (campaignId, data)  => facebookApi.put(`/campaigns/${campaignId}/config`, data);
export const setFBCampaignVisibility = (campaignIds)      => facebookApi.put('/campaigns/visibility', { campaignIds });

// ====== EMAIL TEMPLATE ENDPOINTS ======
const emailTemplateApi = createApiInstance('/email-templates');
export const listEmailTemplates      = ()          => emailTemplateApi.get('');
export const createEmailTemplate     = (data)      => emailTemplateApi.post('', data);
export const updateEmailTemplate     = (id, data)  => emailTemplateApi.put(`/${id}`, data);
export const deleteEmailTemplate     = (id)        => emailTemplateApi.delete(`/${id}`);
export const testEmailTemplate       = (id)        => emailTemplateApi.post(`/${id}/test`);
export const deleteAllEmailTemplates = ()          => emailTemplateApi.delete('/delete-all');

// ====== AUTOMATION HISTORY ======
export const getLeadAutomationHistory = (leadId) => leadsApi.get(`/${leadId}/automation-history`);

// ====== OWNER / INTEGRATIONS ======
const ownersApi = createApiInstance('/owners');
export const getIntegrations      = ()     => ownersApi.get('/integrations');
export const syncIntegrationStatus = ()    => ownersApi.get('/integrations/sync-status');
export const getChannelStatus      = ()    => ownersApi.get('/integrations/channel-status');

const whatsappApi = createApiInstance('/whatsapp');

// Phone number management
export const listWAPhoneNumbers   = ()     => whatsappApi.get('/phone-numbers');
export const addWAPhoneNumber     = (data) => whatsappApi.post('/phone-numbers', data);
export const removeWAPhoneNumber  = (id)   => whatsappApi.delete(`/phone-numbers/${id}`);
export const disconnectAllWA      = ()     => whatsappApi.delete('/phone-numbers/disconnect-all');
export const setDefaultWAPhone    = (id)   => whatsappApi.patch(`/phone-numbers/${id}/default`);
export const connectMetaOAuth     = (code) => whatsappApi.post('/connect/meta-oauth', { code });

// White-label OAuth handoff (public pages on oneemployee.in/connect/*). No session needed:
// the signed `h` token identifies the white-label owner. Plain axios so no login redirect.
export const getOAuthHandoffInfo      = (h)       => axios.get(`${BASE_URL}/api/oauth-handoff/info`, { params: { h } });
export const connectMetaOAuthHandoff  = (code, h) => axios.post(`${BASE_URL}/api/whatsapp/connect/meta-oauth-handoff`, { code, h });
export const fbHandoffConnectUrl      = (h)       => `${BASE_URL}/api/facebook/connect-handoff?h=${encodeURIComponent(h)}`;
// { ok, expired: [{ phoneNumberId, displayPhoneNumber, since, isSending }], paused: { automations, jobs }, message }
export const getWAConnectionHealth = ()    => whatsappApi.get('/connection-health');
export const resubscribeWAWebhooks = ()     => whatsappApi.post('/resubscribe');
export const registerWAPhoneNumber = (id, pin) => whatsappApi.post(`/phone-numbers/${id}/register`, pin ? { pin } : {});

// Template management
export const listWATemplates      = ()          => whatsappApi.get('/templates');
export const createWATemplate     = (data)      => whatsappApi.post('/templates', data);
export const deleteWATemplate     = (name)      => whatsappApi.delete(`/templates/${name}`);
// Header image / video / PDF from the owner's phone or PC → { url, format, kind, filename, size }
export const uploadWATemplateMedia = (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    return whatsappApi.post('/templates/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
    });
};


// ====== PROFILE ENDPOINTS ======
export const getProfile              = ()     => ownersApi.get('/profile');
export const updateProfile           = (data) => ownersApi.put('/profile', data);
export const changePin               = (data) => ownersApi.put('/change-pin', data);
export const getUsageStats           = ()     => ownersApi.get('/usage-stats');

// ====== HOMEINTOWN LINKING ENDPOINTS ======
export const getHomeinTownStatus     = ()     => ownersApi.get('/homeintown-status');
export const verifyHitAccount        = (data) => ownersApi.post('/link-homeintown', data);
export const confirmLinkHomeintown   = (data) => ownersApi.post('/confirm-link-homeintown', data);
export const unlinkHomeintown        = ()     => ownersApi.post('/unlink-homeintown');
export const createHomeinTownAccount = ()     => ownersApi.post('/create-homeintown-account');

// ====== HIT PROJECTS ENDPOINTS ======
export const getHitProjects          = ()     => ownersApi.get('/projects');


// ====== PROJECT ENDPOINTS (HIT-connected users) ======
const projectApi = createApiInstance('/projects');
export const listProjects            = ()                   => projectApi.get('');

// ── Businesses: agency / product (StandaloneProduct) + hospitals + one combined list ──
const entitiesApi = createApiInstance('/entities');
export const listEntities = (params = {}) => entitiesApi.get('', { params });
const productsApi = createApiInstance('/products');
export const listProducts          = ()             => productsApi.get('');
export const getProduct            = (id)           => productsApi.get(`/${id}`);
export const createProduct         = (data)         => productsApi.post('', data);
export const updateProduct         = (id, data)     => productsApi.put(`/${id}`, data);
export const deleteProduct         = (id)           => productsApi.delete(`/${id}`);
export const uploadProductMedia    = (id, file, type = 'cover') => {
    const fd = new FormData(); fd.append('file', file); fd.append('type', type);
    return productsApi.post(`/${id}/media`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
};
export const generateProductTemplates = (id, data = {}) => productsApi.post(`/${id}/templates/generate`, data, { timeout: 180000 });
export const listProductTemplates  = (id)           => productsApi.get(`/${id}/templates`);
export const syncProductTemplates  = (id)           => productsApi.post(`/${id}/templates/sync`);
export const retryProductTemplate  = (id, kind)     => productsApi.post(`/${id}/templates/${kind}/retry`);
export const editProductTemplate   = (id, kind, body) => productsApi.put(`/${id}/templates/${kind}`, { body }, { timeout: 120000 });
const hospitalsApi = createApiInstance('/hospitals');
export const listHospitals         = ()             => hospitalsApi.get('');
export const getHospital           = (id)           => hospitalsApi.get(`/${id}`);
export const createHospital        = (data)         => hospitalsApi.post('', data);
export const updateHospital        = (id, data)     => hospitalsApi.put(`/${id}`, data);
export const deleteHospital        = (id)           => hospitalsApi.delete(`/${id}`);
export const getSpecialties        = ()             => hospitalsApi.get('/specialties');
export const createDoctor          = (hospitalId, data) => hospitalsApi.post(`/${hospitalId}/doctors`, data);
export const updateDoctor          = (doctorId, data)   => hospitalsApi.put(`/doctors/${doctorId}`, data);
export const deleteDoctor          = (doctorId)         => hospitalsApi.delete(`/doctors/${doctorId}`);
export const getDoctorSlots        = (doctorId, params) => hospitalsApi.get(`/doctors/${doctorId}/slots`, { params });
export const listDoctorLeaves      = (doctorId)         => hospitalsApi.get(`/doctors/${doctorId}/leaves`);
export const addDoctorLeave        = (doctorId, data)   => hospitalsApi.post(`/doctors/${doctorId}/leaves`, data);
export const deleteDoctorLeave     = (leaveId)          => hospitalsApi.delete(`/leaves/${leaveId}`);
export const listAppointments      = (params = {})      => hospitalsApi.get('/appointments', { params });
export const bookAppointment       = (data)             => hospitalsApi.post('/appointments', data);
export const setAppointmentStatus  = (id, status, reason) => hospitalsApi.patch(`/appointments/${id}/status`, { status, reason });
export const rescheduleAppointment = (id, startAt)      => hospitalsApi.post(`/appointments/${id}/reschedule`, { startAt });
export const getHospitalDashboard  = (params = {})      => hospitalsApi.get('/dashboard', { params });
const multipart = (file, extra = {}) => {
    const fd = new FormData(); fd.append('file', file);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return fd;
};
export const uploadHospitalMedia   = (id, file, type = 'cover') => hospitalsApi.post(`/${id}/media`, multipart(file, { type }), { headers: { 'Content-Type': 'multipart/form-data' } });
export const uploadDoctorPhoto     = (doctorId, file)   => hospitalsApi.post(`/doctors/${doctorId}/photo`, multipart(file), { headers: { 'Content-Type': 'multipart/form-data' } });
// Care journey: appointment confirmation / reminders / feedback (UTILITY templates)
export const listCareTemplates     = (id)               => hospitalsApi.get(`/${id}/care-templates`);
export const submitCareTemplates   = (id, data = {})    => hospitalsApi.post(`/${id}/care-templates`, data, { timeout: 120000 });
export const listCareReminders     = (id, params = {})  => hospitalsApi.get(`/${id}/care-reminders`, { params });
// Owner-built WhatsApp sequence (5-15 approved templates) for any business key (hosp_ / sp_)
export const getEntitySequence     = (key)              => entitiesApi.get(`/${encodeURIComponent(key)}/sequence`);
export const saveEntitySequence    = (key, steps)       => entitiesApi.put(`/${encodeURIComponent(key)}/sequence`, { steps });
export const startEntitySequence   = (key)              => entitiesApi.post(`/${encodeURIComponent(key)}/sequence/start`);
export const pauseEntitySequence   = (key)              => entitiesApi.post(`/${encodeURIComponent(key)}/sequence/pause`);
export const getProjectDetails       = (hitProjectId)       => projectApi.get(`/${hitProjectId}`);
export const getProjectSettings      = (hitProjectId)       => projectApi.get(`/${hitProjectId}/settings`);
export const updateProjectSettings   = (hitProjectId, data) => projectApi.put(`/${hitProjectId}/settings`, data);
// Priya (homeintown.ai voice agent) for this project
export const getProjectPriya         = (hitProjectId)       => projectApi.get(`/${hitProjectId}/priya`);
export const updateProjectPriya      = (hitProjectId, data) => projectApi.put(`/${hitProjectId}/priya`, data);
export const getProjectCampaigns     = (hitProjectId)       => projectApi.get(`/${hitProjectId}/campaigns`);
export const getProjectLeads         = (hitProjectId, params) => projectApi.get(`/${hitProjectId}/leads`, { params });
export const uploadProjectCampaign   = (hitProjectId, file, name) => {
    const formData = new FormData();
    formData.append('file', file);
    if (name) formData.append('name', name);
    return projectApi.post(`/${hitProjectId}/campaigns/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    });
};

export const syncProjects             = ()     => projectApi.post('/sync');

// ── Per-project WhatsApp template engine (Phase 2) ──────────────────────────
export const generateProjectTemplates = (hitProjectId, data = {}) => projectApi.post(`/${hitProjectId}/templates/generate`, data);
export const listProjectTemplates     = (hitProjectId)            => projectApi.get(`/${hitProjectId}/templates`);
export const syncProjectTemplates      = (hitProjectId)            => projectApi.post(`/${hitProjectId}/templates/sync`);
export const retryProjectTemplate      = (hitProjectId, kind)      => projectApi.post(`/${hitProjectId}/templates/${kind}/retry`);
export const deleteProjectTemplate     = (hitProjectId, kind)      => projectApi.delete(`/${hitProjectId}/templates/${kind}`);

// ====== HIT PROJECT CRUD (create, update, delete) ======
export const createHitProject         = (data) => projectApi.post('/create', data);
export const updateHitProject         = (hitProjectId, data) => projectApi.put(`/${hitProjectId}/update`, data);
// Project photos / layout / video / brochure from the owner's device.
// type: 'cover' | 'gallery' | 'layout' | 'video' | 'brochure' → { fileUrl, fileKey }
export const uploadProjectMedia = (hitProjectId, type, file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('type', type);
    formData.append('file', file);
    return projectApi.post(`/${hitProjectId}/media`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
    });
};
export const deleteProjectMedia = (hitProjectId, type, key) =>
    projectApi.delete(`/${hitProjectId}/media`, { data: { type, key } });
export const deleteHitProject         = (hitProjectId) => projectApi.delete(`/${hitProjectId}/delete`);
export const listHitProjects          = ()     => ownersApi.get('/projects');

// ====== META SOCIAL ENDPOINTS ======
const metaSocialApi = createApiInstance('/meta-social');

// OAuth & Connection
export const initiateMetaSocialConnect = () => {
    window.location.href = `${BASE_URL}/api/meta-social/connect`;
};
export const getMetaSocialStatus       = ()     => metaSocialApi.get('/status');
export const disconnectMetaSocial      = ()     => metaSocialApi.post('/disconnect');
export const getMetaSocialPages        = ()     => metaSocialApi.get('/pages');
// Instagram Login (separate from the Facebook connection above). Connect is a
// top-level redirect so the backend's state cookie stays first-party.
export const initiateInstagramLogin    = ()     => {
    window.location.href = `${BASE_URL}/api/meta-social/instagram/connect`;
};
export const getInstagramLoginStatus   = ()     => metaSocialApi.get('/instagram/status');
export const disconnectInstagramLogin  = ()     => metaSocialApi.post('/instagram/disconnect');
export const subscribeFeedWebhook      = ()     => metaSocialApi.post('/subscribe-feed');

// Create & Manage Posts (from OneEmployee)
const socialPostsApi = createApiInstance('/meta-social/posts');
export const createSocialPost          = (data) => socialPostsApi.post('', data);
export const listSocialPosts           = (params) => socialPostsApi.get('', { params });
export const getSocialPost             = (postId) => socialPostsApi.get(`/${postId}`);
export const updateSocialPost          = (postId, data) => socialPostsApi.put(`/${postId}`, data);
export const deleteSocialPost          = (postId) => socialPostsApi.delete(`/${postId}`);
export const publishSocialPostNow      = (postId) => socialPostsApi.post(`/${postId}/publish-now`);
export const getSocialPostsCalendar    = (from, to) => socialPostsApi.get('/calendar', { params: { from, to } });

// Manage Existing Platform Posts (FB + IG)
const managePostsApi = createApiInstance('/meta-social/manage-posts');
export const getAllPlatformPosts       = (params) => managePostsApi.get('/all', { params });
export const getFacebookPosts          = (params) => managePostsApi.get('/facebook', { params });
export const getFacebookScheduledPosts = (params) => managePostsApi.get('/facebook/scheduled', { params });
export const getFacebookPostDetail     = (postId, params) => managePostsApi.get(`/facebook/${postId}`, { params });
export const editFacebookPost          = (postId, data, params) => managePostsApi.put(`/facebook/${postId}`, data, { params });
export const deleteFacebookPost        = (postId, params) => managePostsApi.delete(`/facebook/${postId}`, { params });
export const getFacebookPostComments   = (postId, params) => managePostsApi.get(`/facebook/${postId}/comments`, { params });
export const replyToFacebookComment    = (commentId, data, params) => managePostsApi.post(`/facebook/${commentId}/reply`, data, { params });
export const getInstagramPosts         = (params) => managePostsApi.get('/instagram', { params });
export const getInstagramPostDetail    = (mediaId, params) => managePostsApi.get(`/instagram/${mediaId}`, { params });
export const editInstagramPost         = (mediaId, data, params) => managePostsApi.put(`/instagram/${mediaId}`, data, { params });
export const deleteInstagramPost       = (mediaId, params) => managePostsApi.delete(`/instagram/${mediaId}`, { params });
export const getInstagramPostComments  = (mediaId, params) => managePostsApi.get(`/instagram/${mediaId}/comments`, { params });
export const replyToInstagramComment   = (commentId, data, params) => managePostsApi.post(`/instagram/${commentId}/reply`, data, { params });

// Analytics
const analyticsApi = createApiInstance('/meta-social/analytics');
export const getSocialOverview         = (params) => analyticsApi.get('/overview', { params });
export const getSocialTopPosts         = (params) => analyticsApi.get('/top-posts', { params });
export const getFBPageInsights         = (params) => analyticsApi.get('/facebook/page', { params });
export const getFBFollowers            = (params) => analyticsApi.get('/facebook/followers', { params });
export const getFBPostInsights         = (postId, params) => analyticsApi.get(`/facebook/post/${postId}`, { params });
export const getIGAccountInsights      = (params) => analyticsApi.get('/instagram/account', { params });
export const getIGAccountInfo          = (params) => analyticsApi.get('/instagram/info', { params });
export const getIGPostInsights         = (mediaId, params) => analyticsApi.get(`/instagram/post/${mediaId}`, { params });

// Comment Auto-Reply Config
const commentReplyApi = createApiInstance('/meta-social/comment-reply');
export const getCommentReplyConfig     = ()     => commentReplyApi.get('/config');
export const updateCommentReplyConfig  = (data) => commentReplyApi.put('/config', data);
export const getCommentReplyLogs       = (params) => commentReplyApi.get('/logs', { params });
export const getCommentReplyStats      = ()     => commentReplyApi.get('/stats');
// AI DM auto-reply shares the same config document, exposed via /config as `dmReply`
export const getDmReplyLogs            = (params) => commentReplyApi.get('/dm-logs', { params });
export const getDmReplyStats           = ()     => commentReplyApi.get('/dm-stats');
export const setActiveMetaPage         = (pageId) => metaSocialApi.put('/active-page', { pageId });
export const testCommentReplyPrompt    = (data) => commentReplyApi.post('/test', data);
export const clearCommentReplyLogs     = ()     => commentReplyApi.delete('/logs', { data: { confirm: 'CLEAR_ALL' } });

// Ad Campaign Launcher
const adLauncherApi = createApiInstance('/meta-social/ad-launcher');
export const createAdDraft             = (data) => adLauncherApi.post('/draft', data);
export const listAdDrafts              = (params) => adLauncherApi.get('/drafts', { params });
export const getAdDraft                = (draftId) => adLauncherApi.get(`/draft/${draftId}`);
export const updateAdDraft             = (draftId, data) => adLauncherApi.put(`/draft/${draftId}`, data);
export const deleteAdDraft             = (draftId) => adLauncherApi.delete(`/draft/${draftId}`);
export const launchAdDraft             = (draftId) => adLauncherApi.post(`/draft/${draftId}/launch`);
export const scheduleAdDraft           = (draftId, data) => adLauncherApi.post(`/draft/${draftId}/schedule`, data);
export const previewAdDraft            = (draftId) => adLauncherApi.post(`/draft/${draftId}/preview`);
export const searchAdInterests         = (q) => adLauncherApi.get('/targeting/interests', { params: { q } });
export const searchAdLocations         = (q) => adLauncherApi.get('/targeting/locations', { params: { q } });
export const getAdAccounts             = () => adLauncherApi.get('/ad-accounts');
export const getAdLeadForms            = (pageId) => adLauncherApi.get('/lead-forms', { params: { pageId } });
// Reporting — params: { adAccountId, datePreset | since+until }
export const getAdPerformance          = (params) => adLauncherApi.get('/performance', { params });
export const getAdCampaigns            = (params) => adLauncherApi.get('/campaigns', { params });
export const getAdObjectInsights       = (objectId, params) => adLauncherApi.get(`/insights/${objectId}`, { params });

// ====== META SOCIAL MESSAGING (FB Messenger + IG DMs) ======
const messagingApi = createApiInstance('/meta-social/messages');
export const getMetaConversations       = (params) => messagingApi.get('/conversations', { params });
export const getFBConversationMessages  = (conversationId, params) => messagingApi.get(`/facebook/${conversationId}`, { params });
export const sendFBMessageReply         = (data) => messagingApi.post('/facebook/send', data);
export const getIGConversationMessages  = (conversationId, params) => messagingApi.get(`/instagram/${conversationId}`, { params });
export const sendIGMessageReply         = (data) => messagingApi.post('/instagram/send', data);

// ====== COSTING / USAGE (owner-only, read-only) ======
// The backend scopes everything to the logged-in owner; no owner id is ever sent from here.
export const getCostSummary = (params) => costingApi.get('/summary', { params });
export const getCostMonth = (month) => costingApi.get('/month', { params: month ? { month } : {} });
export const getCostMonths = (count) => costingApi.get('/months', { params: count ? { count } : {} });
export const getLeadCost = (leadId) => costingApi.get(`/leads/${encodeURIComponent(leadId)}`);
export const getLeadCostEvents = (leadId, params) => costingApi.get(`/leads/${encodeURIComponent(leadId)}/events`, { params });
export const getCostPrices = () => costingApi.get('/prices');export const getCostWallet = () => costingApi.get('/wallet');
export const getCostWalletLedger = (params) => costingApi.get('/wallet/ledger', { params });

// ====== ONLINE TOP-UPS (Razorpay) ======
// The wallet comes from the session. Only the public key id ever reaches the browser.
const paymentsApi = createApiInstance('/payments');
export const getPaymentConfig = () => paymentsApi.get('/config');
export const createPaymentOrder = (amountInr) => paymentsApi.post('/orders', { amountInr });
export const verifyPayment = (body) => paymentsApi.post('/verify', body);
export const getPayments = (params) => paymentsApi.get('', { params });
