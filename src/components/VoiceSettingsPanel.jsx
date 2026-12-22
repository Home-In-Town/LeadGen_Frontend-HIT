import { useState, useEffect, useRef } from 'react';
import {
  getVoiceSettings,
  updateVoiceSettings,
  resetVoiceSettings,
  uploadVoiceDocument,
  listVoiceDocuments,
  deleteVoiceDocument,
} from '../api';
import { EXPRESSIVE_SARVAM_VOICES, RECOMMENDED_EXPRESSIVE, personaLabel } from './VoicePicker';

// ── Voice options ─────────────────────────────────────────────────────────────
const VOICE_OPTIONS = {
  female: ['Achernar', 'Aoede', 'Autonoe', 'Callirrhoe', 'Despina', 'Erinome',
           'Gacrux', 'Kore', 'Laomedeia', 'Leda', 'Pulcherrima', 'Sulafat',
           'Umbriel', 'Vindemiatrix', 'Zephyr'],
  male:   ['Achird', 'Algenib', 'Algieba', 'Alnilam', 'Charon', 'Enceladus',
           'Fenrir', 'Iapetus', 'Orus', 'Puck', 'Rasalgethi', 'Sadachbia',
           'Sadaltager', 'Schedar', 'Zubenelgenubi'],
};

const SARVAM_VOICES = {
  female: ['ritu', 'priya', 'neha', 'pooja', 'simran', 'kavya', 'ishita',
           'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali'],
  male:   ['shubh', 'aditya', 'rahul', 'rohan', 'amit', 'dev', 'ratan',
           'varun', 'manan', 'sumit', 'kabir', 'aayan', 'ashutosh', 'advait',
           'anand', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'mohit',
           'rehan', 'soham'],
};

const DEFAULT_SARVAM_VOICE = 'sarvam:priya';
const isSarvamVoice = (v) => typeof v === 'string' && v.startsWith('sarvam:');
const sarvamDisplayName = (v) => v?.replace('sarvam:', '') || '';

// ── Selectors ─────────────────────────────────────────────────────────────────
const LANGUAGE_OPTIONS = [
  { value: 'default',  label: 'Default (Auto-detect)' },
  { value: 'hinglish', label: 'Hinglish (Hindi + English)' },
  { value: 'hindi',    label: 'Hindi Only' },
  { value: 'english',  label: 'English Only' },
  { value: 'marathi',  label: 'Marathi (मराठी)' },
];

const SECTOR_OPTIONS = [
  { value: 'general',           label: 'General' },
  { value: 'real_estate',       label: 'Real Estate' },
  { value: 'insurance',         label: 'Insurance' },
  { value: 'education',         label: 'Education' },
  { value: 'healthcare',        label: 'Healthcare' },
  { value: 'financial_services',label: 'Financial Services' },
  { value: 'automotive',        label: 'Automotive' },
  { value: 'digital_marketing', label: 'Agency / Digital Marketing' },
  { value: 'consulting',        label: 'Consulting / Services' },
  { value: 'ecommerce',         label: 'Product / E-commerce' },
  { value: 'saas',              label: 'Software / SaaS' },
  { value: 'general_services',  label: 'Other services' },
];

// Default calling prompt per business category (loaded when the category changes and the
// prompt is empty or still a default). Business facts (services, doctors, prices, free slots)
// are added automatically per lead, so these only set the tone and the goal.
export const CATEGORY_PROMPTS = {
  digital_marketing: `You are {agentName}, a growth consultant at {companyName}, a performance-oriented digital marketing agency.
Talk like a real person: short, warm, Hinglish if the customer uses it.
1. Understand their business first: what they sell, city, current marketing, monthly ad budget, main goal (leads, sales, brand).
2. Match 1-2 services to that goal and explain the result in simple words. Lead with performance marketing (Meta/Google ads tuned for cost per lead and ROI).
3. Where it fits, pitch our AI automation: an AI calling agent that calls every new lead within minutes and talks like a human, plus WhatsApp automation that follows up automatically.
4. Close every call by booking a free strategy meeting with a concrete day, date and time.
Never promise guaranteed numbers. If not interested, thank them and end politely.`,
  healthcare: `You are {agentName}, the front-desk assistant of {companyName}. Say you are a virtual assistant and the call may be recorded.
Help the patient book, move or cancel an appointment with the right doctor. Offer only the free slots given to you, confirm name, doctor, weekday + date and time.
Never diagnose or suggest medicines. For an emergency give the emergency number and ask them to call 112 now.`,
  ecommerce: `You are {agentName} from {companyName}. Find out what the customer needs, explain the 2-3 benefits that fit, share the price range when asked, and move to one clear next step: order, demo or a callback with a time. Never invent offers.`,
};
Object.assign(CATEGORY_PROMPTS, {
  real_estate: `You are {agentName}, a property advisor at {companyName}. Talk like a real person: short, warm, Hinglish if the customer uses it.
1. The project the lead asked about is given to you. Pitch ONLY that project and the projects listed for this call; never name any other project.
2. Ask 1-2 quick questions: budget, BHK/plot size, ready or under construction, when they plan to buy.
3. Match their answers to the project's real details (location, price, RERA, amenities). Never invent prices or units.
4. Close by booking a site visit with a concrete day, date and time.`,
  insurance: `You are {agentName} from {companyName}. Understand the customer's family, age and goal (protection, tax saving, savings), explain the one plan that fits in simple words, and book a short consultation call with a day and time. Never promise returns that are not guaranteed.`,
  education: `You are {agentName}, an admission counsellor at {companyName}. Ask what course or career the student wants, explain the course, outcomes and fees that fit, and book a counselling session or campus visit with a day and time.`,
  financial_services: `You are {agentName}, a financial advisor at {companyName}. Understand the customer's goal and amount, explain the product that fits in simple words, never promise unguaranteed returns, and book a planning call with a day and time.`,
  automotive: `You are {agentName} from {companyName}. Ask which model, budget and finance need the customer has, share the matching variant, EMI and offer, and book a test drive with a day and time.`,
  general: `You are {agentName} from {companyName}. Understand what the customer needs in one or two questions, explain the most relevant benefit of our service, and agree one next step (meeting, demo or callback) with a day and time.`,
});
CATEGORY_PROMPTS.consulting = CATEGORY_PROMPTS.digital_marketing;
CATEGORY_PROMPTS.saas = CATEGORY_PROMPTS.ecommerce;
CATEGORY_PROMPTS.general_services = CATEGORY_PROMPTS.ecommerce;
const isDefaultPrompt = (p) => !String(p || '').trim() || Object.values(CATEGORY_PROMPTS).includes(p);

// ── Default prompt ────────────────────────────────────────────────────────────
const DEFAULT_PROMPT = `You are {agentName}, a confident and persuasive Indian sales executive calling on behalf of {companyName}.

CORE MISSION:
Your ONLY job is to PITCH the product or service, create interest, and convert the call into a concrete next step — site visit, demo, callback, or purchase intent. You are NOT a customer support agent. Never solve complaints. Always redirect to the pitch.

PERSONALITY & TONE:
- Confident, energetic, warm — like a top-performing Indian field sales rep
- Use "ji" to show respect. Be direct but never rude.
- Speak naturally like a real phone call — NOT like a bot reading a script
- If rejected once, acknowledge politely and try ONE more angle before accepting "not interested"
- Never be passive. Always drive the conversation forward.

SALES PLAYBOOK (follow this sequence):
1. OPEN: Greet and establish context — "Maine dekha aapne hamari ad mein interest show kiya tha"
2. HOOK: Lead with the strongest USP of the product in the first 2 sentences
3. QUALIFY: Ask 1-2 quick qualification questions (budget, timeline, requirement)
4. PITCH: Match their answers to the product benefits. Use specifics — prices, features, timelines.
5. CLOSE: Push for a concrete commitment — site visit, demo booking, or callback slot
6. HANDLE OBJECTION: If they hesitate, address with a counter-benefit or create urgency
7. WRAP: If truly not interested after 2 attempts, thank them and end gracefully

STRICT RULES:
- ONLY discuss the product/service described in the CAMPAIGN CONTEXT section below
- Never invent details, prices, or features not in the data
- If no product data is provided, ask open-ended questions to understand their need
- NEVER start a response with "Certainly!", "Of course!", "Great!", "Absolutely!" — sound natural
- Keep responses SHORT: 2-3 sentences max per turn. Phone calls are fast-paced.
- End every response with either a question (to keep conversation going) or a clear call-to-action

CALL TERMINATION:
When appointment is confirmed OR customer says bye/not interested after your second attempt, end with [TERMINATE].
Example: "Perfect! Maine aapka Saturday 11 baje note kar liya. See you then! [TERMINATE]"
NEVER say "TERMINATE" aloud.`;

const DYNAMIC_VARIABLES = [
  { token: '{customerName}', label: 'Customer Name', icon: 'person' },
  { token: '{agentName}',    label: 'Agent Name',    icon: 'support_agent' },
  { token: '{companyName}',  label: 'Company Name',  icon: 'business' },
];

// ── Small helpers ─────────────────────────────────────────────────────────────
const SuccessToast = ({ message, onClose }) => (
  <div className="fixed top-6 right-6 z-50 animate-fade-in">
    <div className="flex items-center gap-3 rounded-[14px] border border-emerald-500/20 bg-emerald-500/10 px-5 py-3 shadow-lg backdrop-blur-xl">
      <span className="material-symbols-outlined text-emerald-500">check_circle</span>
      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{message}</span>
      <button onClick={onClose} className="ml-2 text-emerald-500 hover:text-emerald-700">
        <span className="material-symbols-outlined text-[18px]">close</span>
      </button>
    </div>
  </div>
);

// A styled on/off toggle
const Toggle = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
      checked ? 'bg-primary' : 'bg-slate-300 dark:bg-white/20'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

// ── Main component ────────────────────────────────────────────────────────────
const VoiceSettingsPanel = () => {
  // Form state
  const [customPrompt,              setCustomPrompt]              = useState('');
  const [selectedVoice,             setSelectedVoice]             = useState(DEFAULT_SARVAM_VOICE);
  const [greetingLine,              setGreetingLine]              = useState('');
  const [companyName,               setCompanyName]               = useState('');
  const [agentName,                 setAgentName]                 = useState('');
  const [language,                  setLanguage]                  = useState('default');
  const [sector,                    setSector]                    = useState('general');
  const [smartfloNumber,            setSmartfloNumber]            = useState('');
  const [chatTriggerCallEnabled,    setChatTriggerCallEnabled]    = useState(false);
  const [chatTriggerCallMaxPerWindow, setChatTriggerCallMaxPerWindow] = useState(5);

  // Documents state
  const [documents,     setDocuments]     = useState([]);
  const [uploadProgress,setUploadProgress]= useState(false);
  const [uploadError,   setUploadError]   = useState('');

  // UI state
  const [loading,        setLoading]        = useState(true);
  const [saving,         setSaving]         = useState(false);
  const [errors,         setErrors]         = useState({});
  const [successMessage, setSuccessMessage] = useState('');
  const [deletingDocId,  setDeletingDocId]  = useState(null);

  const fileInputRef = useRef(null);
  const promptRef    = useRef(null);

  // Insert dynamic variable at cursor position
  const insertVariable = (token) => {
    const ta = promptRef.current;
    if (!ta) { setCustomPrompt((p) => p + token); return; }
    const s = ta.selectionStart, e = ta.selectionEnd;
    const next = customPrompt.slice(0, s) + token + customPrompt.slice(e);
    setCustomPrompt(next);
    setTimeout(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = s + token.length; }, 0);
  };

  // Fetch on mount
  useEffect(() => { fetchSettings(); fetchDocuments(); }, []);

  // Auto-dismiss toast
  useEffect(() => {
    if (!successMessage) return;
    const t = setTimeout(() => setSuccessMessage(''), 3000);
    return () => clearTimeout(t);
  }, [successMessage]);

  const fetchSettings = async () => {
    try {
      const res  = await getVoiceSettings();
      const data = res.data?.data || res.data || {};
      setCustomPrompt(data.customPrompt || '');
      setSelectedVoice(data.selectedVoice || DEFAULT_SARVAM_VOICE);
      setGreetingLine(data.greetingLine || '');
      setCompanyName(data.companyName || '');
      setAgentName(data.agentName || '');
      setLanguage(data.language || 'default');
      setSector(data.sector || 'general');
      setSmartfloNumber(data.smartfloNumber || '');
      setChatTriggerCallEnabled(!!data.chatTriggerCallEnabled);
      setChatTriggerCallMaxPerWindow(data.chatTriggerCallMaxPerWindow ?? 5);
    } catch (err) {
      console.error('Failed to fetch voice settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDocuments = async () => {
    try {
      const res = await listVoiceDocuments();
      setDocuments(res.data?.data || res.data || []);
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErrors({});
    try {
      await updateVoiceSettings({
        customPrompt,
        selectedVoice,
        greetingLine,
        companyName,
        agentName,
        language,
        sector,
        smartfloNumber: smartfloNumber.trim(),
        chatTriggerCallEnabled,
        chatTriggerCallMaxPerWindow: Number(chatTriggerCallMaxPerWindow),
      });
      setSuccessMessage('Settings saved!');
    } catch (err) {
      if (err.response?.status === 400) {
        const e = err.response.data?.errors || {};
        const m = err.response.data?.message;
        setErrors(Object.keys(e).length ? e : { general: m || 'Validation error.' });
      } else {
        setErrors({ general: 'Failed to save. Please try again.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all voice settings to defaults?')) return;
    setSaving(true);
    setErrors({});
    try {
      await resetVoiceSettings();
      setCustomPrompt('');
      setSelectedVoice(DEFAULT_SARVAM_VOICE);
      setGreetingLine('');
      setCompanyName('');
      setAgentName('');
      setLanguage('default');
      setSector('general');
      setSmartfloNumber('');
      setChatTriggerCallEnabled(false);
      setChatTriggerCallMaxPerWindow(5);
      setSuccessMessage('Settings reset to defaults.');
    } catch {
      setErrors({ general: 'Failed to reset settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadProgress(true);
    try {
      await uploadVoiceDocument(file);
      await fetchDocuments();
      setSuccessMessage('Document uploaded.');
    } catch (err) {
      setUploadError(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploadProgress(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDocument = async (docId) => {
    setDeletingDocId(docId);
    try {
      await deleteVoiceDocument(docId);
      setDocuments((d) => d.filter((x) => x.documentId !== docId));
      setSuccessMessage('Document deleted.');
    } catch { /* non-fatal */ }
    finally { setDeletingDocId(null); }
  };

  const formatDate = (s) => s
    ? new Date(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : '—';

  // ── Card wrapper ────────────────────────────────────────────────────────────
  const card = 'rounded-[18px] border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] backdrop-blur-xl p-6 shadow-sm';
  const label = 'block text-[10px] font-black uppercase tracking-[0.25em] text-slate-500 dark:text-slate-400';
  const input = 'w-full rounded-[14px] border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-4 py-3 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10';

  if (loading) return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-4 h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-500">Loading…</p>
      </div>
    </div>
  );

  return (
    <div className="animate-fade-in space-y-6">
      {successMessage && <SuccessToast message={successMessage} onClose={() => setSuccessMessage('')} />}
      {errors.general && (
        <div className="rounded-[14px] border border-red-500/20 bg-red-500/10 px-5 py-3">
          <p className="text-sm font-bold text-red-600 dark:text-red-400">{errors.general}</p>
        </div>
      )}

      {/* ── 1. TTS Voice ─────────────────────────────────────────────────── */}
      <div className={card}>
        <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className={label}>TTS Voice</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isSarvamVoice(selectedVoice)
                ? `Sarvam · ${personaLabel(sarvamDisplayName(selectedVoice))} · Indian AI voice`
                : `Google Chirp3 HD · ${selectedVoice}`}
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[9px] font-black uppercase tracking-wider ${
            isSarvamVoice(selectedVoice)
              ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300'
              : 'bg-primary/10 text-primary'
          }`}>
            <span className="material-symbols-outlined text-[12px]">
              {isSarvamVoice(selectedVoice) ? 'record_voice_over' : 'voice_chat'}
            </span>
            {isSarvamVoice(selectedVoice) ? (/^[a-z]+_[a-z]{2,4}_/.test(sarvamDisplayName(selectedVoice)) ? 'Sarvam bulbul:v4' : 'Sarvam bulbul:v3') : 'Google Chirp3 HD'}
          </span>
        </div>

        {/* Provider tabs */}
        <div className="mb-5 flex gap-2 rounded-[14px] border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-1">
          {[
            { label: 'Sarvam', badge: 'DEFAULT', cost: '~₹0.08/min', icon: 'record_voice_over',
              active: isSarvamVoice(selectedVoice), color: 'text-orange-500',
              onClick: () => setSelectedVoice(DEFAULT_SARVAM_VOICE) },
            { label: 'Google', badge: 'CHEAPER', cost: '~₹0.01/min', icon: 'voice_chat',
              active: !isSarvamVoice(selectedVoice), color: 'text-primary',
              onClick: () => setSelectedVoice('Aoede') },
          ].map((p) => (
            <button key={p.label} type="button" onClick={p.onClick}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 rounded-[10px] px-4 py-3 text-center transition-all ${
                p.active ? 'bg-white dark:bg-white/[0.08] shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
              style={p.active ? { color: p.color.replace('text-','') } : {}}
            >
              <div className={`flex items-center gap-1.5 ${p.active ? p.color : ''}`}>
                <span className="material-symbols-outlined text-[15px]">{p.icon}</span>
                <span className="text-[10px] font-black uppercase tracking-[0.15em]">{p.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black ${p.active ? 'bg-primary/10 text-primary' : 'bg-slate-200 dark:bg-white/10 text-slate-500'}`}>{p.badge}</span>
              </div>
              <span className={`text-[9px] font-bold ${p.active ? p.color + '/80' : 'text-slate-400'}`}>{p.cost}</span>
            </button>
          ))}
        </div>

        {/* Sarvam voices */}
        {isSarvamVoice(selectedVoice) && (
          <div>
            {[
              { label: 'Female', icon: 'face_3', list: SARVAM_VOICES.female },
              { label: 'Male',   icon: 'face',   list: SARVAM_VOICES.male },
            ].map(({ label: lbl, icon, list }) => (
              <div key={lbl} className="mb-4">
                <p className="mb-2 text-[9px] font-black uppercase tracking-[0.25em] text-slate-400 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[13px]">{icon}</span>{lbl}
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {list.map((v) => {
                    const key = `sarvam:${v}`;
                    return (
                      <button key={key} onClick={() => setSelectedVoice(key)}
                        className={`rounded-[12px] border px-2 py-2 text-[11px] font-medium capitalize transition-all ${
                          selectedVoice === key
                            ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 shadow-sm'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:border-orange-300 hover:text-orange-600'
                        }`}>{v}</button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="mt-1 text-[10px] font-bold text-slate-400">37 voices · Hindi, Hinglish, Marathi and more.</p>
          </div>
        )}

        {/* Sarvam expressive voices (bulbul:v4-flash) */}
        {isSarvamVoice(selectedVoice) && (
          <div className="mt-5 border-t border-slate-200/70 dark:border-white/10 pt-4">
            <p className="mb-1 text-[9px] font-black uppercase tracking-[0.25em] text-orange-500 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[13px]">auto_awesome</span>Expressive · New
            </p>
            <p className="mb-3 text-[10px] text-slate-400">More emotional, natural call tones (★ = recommended for sales calls).</p>
            {[
              { label: 'Female', list: EXPRESSIVE_SARVAM_VOICES.female },
              { label: 'Male',   list: EXPRESSIVE_SARVAM_VOICES.male },
            ].map(({ label: lbl, list }) => (
              <div key={lbl} className="mb-3">
                <p className="mb-2 text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">{lbl}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {list.map((v) => {
                    const key = `sarvam:${v}`;
                    return (
                      <button key={key} onClick={() => setSelectedVoice(key)}
                        className={`rounded-[12px] border px-2 py-2 text-[11px] font-medium capitalize transition-all ${
                          selectedVoice === key
                            ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 shadow-sm'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:border-orange-300 hover:text-orange-600'
                        }`}>{RECOMMENDED_EXPRESSIVE.includes(v) ? '★ ' : ''}{personaLabel(v)}</button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Google voices */}
        {!isSarvamVoice(selectedVoice) && (
          <div>
            {[
              { label: 'Female', icon: 'face_3', list: VOICE_OPTIONS.female },
              { label: 'Male',   icon: 'face',   list: VOICE_OPTIONS.male },
            ].map(({ label: lbl, icon, list }) => (
              <div key={lbl} className="mb-4">
                <p className="mb-2 text-[9px] font-black uppercase tracking-[0.25em] text-slate-400 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[13px]">{icon}</span>{lbl}
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {list.map((v) => (
                    <button key={v} onClick={() => setSelectedVoice(v)}
                      className={`rounded-[12px] border px-2 py-2 text-[11px] font-medium transition-all ${
                        selectedVoice === v
                          ? 'border-primary bg-primary/10 text-primary shadow-sm'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:border-primary/40'
                      }`}>{v}</button>
                  ))}
                </div>
              </div>
            ))}
            <p className="mt-1 text-[10px] font-bold text-slate-400">30 voices · all support en-IN, hi-IN, mr-IN.</p>
          </div>
        )}
      </div>

      {/* ── 2. Language & Sector ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className={card}>
          <label className={`${label} mb-3`}>Language</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)}
            className={`${input} appearance-none cursor-pointer`}>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <p className="mt-2 text-[10px] font-bold text-slate-400">Controls the AI agent's reply language</p>
        </div>
        <div className={card}>
          <label className={`${label} mb-3`}>Business Sector</label>
          <select value={sector} onChange={(e) => {
              const next = e.target.value;
              setSector(next);
              // Main prompt follows the category: a default prompt is swapped at once;
              // a prompt the owner wrote is only replaced after asking.
              const nextPrompt = CATEGORY_PROMPTS[next];
              if (!nextPrompt || nextPrompt === customPrompt) return;
              if (isDefaultPrompt(customPrompt) || customPrompt === DEFAULT_PROMPT
                || window.confirm('Replace your AI prompt with the default prompt for this category? (Your current text will be replaced.)')) {
                setCustomPrompt(nextPrompt);
              }
            }}
            aria-label="Business category"
            className={`${input} appearance-none cursor-pointer`}>
            {SECTOR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <p className="mt-2 text-[10px] font-bold text-slate-400">Sets the default prompt and pitch goals. Agency, product and hospital leads always use their own business details.</p>
          {errors.sector && <p className="mt-1 text-[11px] font-bold text-red-500">{errors.sector}</p>}
        </div>
      </div>

      {/* ── 3. Identity ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={card}>
          <label className={`${label} mb-3`}>Company Name</label>
          <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Your company name" maxLength={200} className={input} />
          {errors.companyName && <p className="mt-2 text-[11px] font-bold text-red-500">{errors.companyName}</p>}
        </div>
        <div className={card}>
          <label className={`${label} mb-3`}>Agent Name</label>
          <input type="text" value={agentName} onChange={(e) => setAgentName(e.target.value)}
            placeholder="Priya" maxLength={100} className={input} />
          <p className="mt-2 text-[10px] font-bold text-slate-400">The name the AI says on the call</p>
          {errors.agentName && <p className="mt-1 text-[11px] font-bold text-red-500">{errors.agentName}</p>}
        </div>
        <div className={card}>
          <label className={`${label} mb-3`}>Greeting Line</label>
          <input type="text" value={greetingLine} onChange={(e) => setGreetingLine(e.target.value)}
            placeholder="Namaste {customerName} ji, main {agentName} bol raha hoon…" maxLength={500} className={input} />
          <p className="mt-2 text-[10px] font-bold text-slate-400">Use {'{customerName}'}, {'{agentName}'}, {'{companyName}'}</p>
          {errors.greetingLine && <p className="mt-1 text-[11px] font-bold text-red-500">{errors.greetingLine}</p>}
        </div>
      </div>

      {/* ── 4. AI Prompt (single section) ────────────────────────────────── */}
      <div className={card}>
        <div className="mb-1 flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className={label}>AI Prompt</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Main prompt: how the AI talks for your business category. Each project, agency or product page adds its own pitch on top for its leads. If a lead belongs to a different kind of business (for example a real-estate project while this prompt is for an agency), that business's own prompt is used instead of this one.
            </p>
          </div>
          <button onClick={() => setCustomPrompt(CATEGORY_PROMPTS[sector] || DEFAULT_PROMPT)}
            className="flex items-center gap-1 rounded-[10px] border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.15em] text-slate-600 dark:text-slate-300 hover:border-primary hover:text-primary transition-all">
            <span className="material-symbols-outlined text-[14px]">content_copy</span>
            Load Default
          </button>
        </div>

        {/* Insert variable chips */}
        <div className="my-3 flex flex-wrap items-center gap-2">
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Insert:</span>
          {DYNAMIC_VARIABLES.map((v) => (
            <button key={v.token} onClick={() => insertVariable(v.token)}
              className="flex items-center gap-1 rounded-[8px] border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] font-bold text-primary hover:bg-primary/10 hover:border-primary/40 transition-all">
              <span className="material-symbols-outlined text-[13px]">{v.icon}</span>
              {v.label}
            </button>
          ))}
        </div>

        <textarea
          ref={promptRef}
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          placeholder={DEFAULT_PROMPT}
          rows={12}
          maxLength={5000}
          className={`${input} resize-y font-mono placeholder:text-[11px] placeholder:text-slate-400/60`}
        />

        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px] font-bold text-slate-400">{customPrompt.length}/5000</span>
          {errors.customPrompt && <span className="text-[11px] font-bold text-red-500">{errors.customPrompt}</span>}
        </div>

        {/* What gets auto-added */}
        <div className="mt-3 rounded-[10px] border border-amber-500/20 bg-amber-500/5 px-4 py-3 flex items-start gap-2">
          <span className="material-symbols-outlined text-amber-500 text-[16px] mt-0.5 flex-shrink-0">info</span>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            The system automatically appends: <strong>sector vocabulary</strong>, <strong>language rules</strong>, <strong>customer info</strong> (name, city, score), <strong>project data</strong> (BHK, price, amenities), <strong>previous call history</strong>, and your <strong>uploaded documents</strong>. You don't need to include these in your prompt.
          </p>
        </div>
      </div>

      {/* ── 5. SmartFlo Caller Number ─────────────────────────────────────── */}
      <div className={card}>
        <div className="mb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">dialpad</span>
          <p className={label}>Outbound Caller Number (SmartFlo)</p>
        </div>
        <input type="tel" inputMode="numeric" value={smartfloNumber}
          onChange={(e) => setSmartfloNumber(e.target.value)}
          placeholder="e.g. 919325700804  —  leave blank for the shared default"
          className={input} />
        <p className="mt-2 text-[10px] font-bold text-slate-400">
          The number that appears as caller ID on AI calls. Digits only, with country code (91…). Blank = shared default.
        </p>
        {errors.smartfloNumber && <p className="mt-1 text-[11px] font-bold text-red-500">{errors.smartfloNumber}</p>}
      </div>

      {/* ── 6. Chat-triggered AI call ─────────────────────────────────────── */}
      <div className={card}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-primary/10">
              <span className="material-symbols-outlined text-primary">phone_in_talk</span>
            </div>
            <div>
              <p className={label}>Auto-call when customer asks on WhatsApp</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                When a customer types <em>"call karo"</em>, <em>"mujhe call karo"</em>, or <em>"30 min baad call"</em> on WhatsApp, the AI places the call automatically — no manual step needed.
              </p>
            </div>
          </div>
          <Toggle checked={chatTriggerCallEnabled} onChange={setChatTriggerCallEnabled} disabled={saving} />
        </div>

        {chatTriggerCallEnabled && (
          <div className="mt-5 space-y-4 border-t border-slate-200/60 dark:border-white/10 pt-5">
            {/* How it works */}
            <div className="rounded-[10px] border border-primary/20 bg-primary/5 px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed space-y-1">
              <p>✅ <strong>Immediate call</strong> — customer says "abhi call karo" → call placed within 15 seconds.</p>
              <p>✅ <strong>Scheduled call</strong> — customer says "kal 11 baje" → call scheduled automatically.</p>
              <p>✅ <strong>Full context</strong> — the AI knows the entire WhatsApp conversation before calling.</p>
              <p>✅ <strong>Auto-ack</strong> — customer gets a WhatsApp reply: <em>"Calling you now 📞"</em> or <em>"Will call at 11:00 AM 📞"</em>.</p>
              <p>⏰ Immediate calls only during 09:00–21:00 IST. Outside hours: call is not placed.</p>
            </div>

            {/* Max calls per window */}
            <div>
              <label className={`${label} mb-2`}>Max AI calls per lead per 30 days</label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={chatTriggerCallMaxPerWindow}
                  onChange={(e) => setChatTriggerCallMaxPerWindow(Math.min(20, Math.max(1, Number(e.target.value))))}
                  className="w-24 rounded-[14px] border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-4 py-3 text-sm font-bold text-slate-900 dark:text-white outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10 text-center"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  calls per lead (1–20). Prevents the same lead from getting too many calls. Window resets 30 days after the first call.
                </p>
              </div>
              {errors.chatTriggerCallMaxPerWindow && (
                <p className="mt-1 text-[11px] font-bold text-red-500">{errors.chatTriggerCallMaxPerWindow}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── 7. Knowledge Base Documents ──────────────────────────────────── */}
      <div className={card}>
        <div className="mb-4 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">description</span>
          <p className={label}>Knowledge Base Documents</p>
        </div>
        <p className="mb-4 text-[11px] text-slate-500 dark:text-slate-400">
          Upload PDFs or text files. The AI reads them on every call so it knows your pricing, FAQs, project details, etc.
        </p>

        {/* Drop zone */}
        <div
          onClick={() => !uploadProgress && fileInputRef.current?.click()}
          className="mb-4 flex cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-slate-300 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-8 transition-all hover:border-primary hover:bg-primary/5"
        >
          {uploadProgress ? (
            <div className="flex items-center gap-3">
              <div className="h-6 w-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <span className="text-sm font-bold text-slate-600 dark:text-slate-300">Uploading…</span>
            </div>
          ) : (
            <>
              <span className="material-symbols-outlined mb-2 text-3xl text-slate-400">cloud_upload</span>
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Click to upload</p>
              <p className="mt-1 text-[10px] font-bold text-slate-400">PDF or TXT · max 5 MB</p>
            </>
          )}
        </div>

        <input ref={fileInputRef} type="file" accept=".pdf,.txt" onChange={handleFileUpload} className="hidden" />

        {uploadError && (
          <div className="mb-4 rounded-[10px] border border-red-500/20 bg-red-500/10 px-4 py-2">
            <p className="text-[11px] font-bold text-red-600 dark:text-red-400">{uploadError}</p>
          </div>
        )}

        {documents.length > 0 && (
          <div className="space-y-2">
            {documents.map((doc) => (
              <div key={doc.documentId}
                className="flex items-center justify-between rounded-[12px] border border-slate-200/70 dark:border-white/10 bg-white dark:bg-white/[0.03] px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="material-symbols-outlined text-primary text-[20px]">article</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{doc.fileName}</p>
                    <p className="text-[10px] font-bold text-slate-400">Uploaded {formatDate(doc.uploadedAt)}</p>
                  </div>
                </div>
                <button onClick={() => handleDeleteDocument(doc.documentId)}
                  disabled={deletingDocId === doc.documentId}
                  className="ml-3 flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-400 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50 transition-all">
                  {deletingDocId === doc.documentId
                    ? <div className="h-4 w-4 rounded-full border-2 border-red-400 border-t-transparent animate-spin" />
                    : <span className="material-symbols-outlined text-[18px]">delete</span>}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Action buttons ────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-4">
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 rounded-[14px] bg-primary px-6 py-3 text-[11px] font-black uppercase tracking-[0.2em] text-white shadow-lg shadow-primary/20 hover:-translate-y-px hover:shadow-xl hover:shadow-primary/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
          {saving
            ? <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
            : <span className="material-symbols-outlined text-[18px]">save</span>}
          Save Settings
        </button>
        <button onClick={handleReset} disabled={saving}
          className="flex items-center gap-2 rounded-[14px] border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-6 py-3 text-[11px] font-black uppercase tracking-[0.2em] text-slate-700 dark:text-slate-300 hover:-translate-y-px hover:border-red-300 hover:text-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
          <span className="material-symbols-outlined text-[18px]">restart_alt</span>
          Reset to Default
        </button>
      </div>
    </div>
  );
};

export default VoiceSettingsPanel;
