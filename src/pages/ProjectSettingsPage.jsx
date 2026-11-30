import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';
import {
  getProjectDetails,
  getProjectSettings,
  updateProjectSettings,
  getProjectCampaigns,
  listWATemplates,
  listEmailTemplates,
  getChannelStatus,
  getFBCampaigns,
  generateProjectTemplates,
  listProjectTemplates,
  syncProjectTemplates,
  retryProjectTemplate,
  deleteProjectTemplate,
} from '../api';
import { KIND_LABEL, friendlyTemplateName as sharedFriendlyName } from '../utils/templateNames';
import TemplateImagePicker from '../components/project/TemplateImagePicker';
import PriyaAgentTab from '../components/project/PriyaAgentTab';
import { buildHeaderImages, buildResubmitBody } from '../components/project/templateImageUtils';

// The 15 need-based templates (one-month ladder). `label` is what the client sees,
// `need` is the customer question it answers, `when` explains when the system
// sends it — so the whole nurturing set is self-explanatory in the UI.
// `label` is sourced from the shared canonical KIND_LABEL so this page matches
// the Automation + global Templates pages exactly. `need`/`when` are extra
// context shown only here. Order follows the alternate-day nurturing sequence.
const TEMPLATE_KIND_META = {
  voice_guide:  { label: KIND_LABEL.voice_guide,  need: 'What is this project?',             when: 'Sent first, as soon as the lead comes in' },
  ecosystem:    { label: KIND_LABEL.ecosystem,    need: 'Schools, hospitals, markets near?', when: 'Auto-sent on day 3 if the lead is silent' },
  tour_3d:      { label: KIND_LABEL.tour_3d,      need: 'How does the site look?',           when: 'Auto-sent on day 5 if the lead is silent' },
  progress:     { label: KIND_LABEL.progress,     need: 'Will the builder deliver on time?', when: 'Auto-sent on day 7 if the lead is silent' },
  rera:         { label: KIND_LABEL.rera,         need: 'Is it legally approved?',           when: 'Auto-sent on day 9 if the lead is silent' },
  emi:          { label: KIND_LABEL.emi,          need: 'Is it affordable? What is the EMI?',when: 'Auto-sent on day 11 if the lead is silent' },
  inventory:    { label: KIND_LABEL.inventory,    need: 'Which units are still available?',  when: 'Auto-sent on day 13 if the lead is silent' },
  traffic:      { label: KIND_LABEL.traffic,      need: 'How far is it from my office?',     when: 'Auto-sent on day 15 if the lead is silent' },
  amenities:    { label: KIND_LABEL.amenities,    need: 'What facilities does it have?',     when: 'Auto-sent on day 17 if the lead is silent' },
  floor_plan:   { label: KIND_LABEL.floor_plan,   need: 'How big are the rooms? Which layout?', when: 'Auto-sent on day 19 if the lead is silent' },
  street_view:  { label: KIND_LABEL.street_view,  need: 'What do the road and area look like?', when: 'Auto-sent on day 21 if the lead is silent' },
  ai_assistant: { label: KIND_LABEL.ai_assistant, need: 'I have a question',                 when: 'Auto-sent on day 23 if the lead is silent' },
  brochure:     { label: KIND_LABEL.brochure,     need: 'Send me all the details',           when: 'Auto-sent on day 25 if the lead is silent' },
  site_visit:   { label: KIND_LABEL.site_visit,   need: 'How do I reach the site?',          when: 'Auto-sent on day 27 if the lead is silent' },
  final_check:  { label: KIND_LABEL.final_check,  need: 'Still looking?',                    when: 'Auto-sent on day 29 — last message of the month' },
};

// What each {{n}} placeholder is filled with at send time. Shown in the UI so the
// client understands the templates are personalised per lead automatically.
const TEMPLATE_VARS = [
  { token: '{{1}}', meaning: "Customer's first name" },
  { token: '{{2}}', meaning: 'Project name' },
];

const TEMPLATE_STATUS_STYLES = {
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  pending:  'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  paused:   'bg-slate-100 text-slate-500 dark:bg-slate-700/50 dark:text-slate-300',
  draft:    'bg-slate-100 text-slate-500 dark:bg-slate-700/50 dark:text-slate-300',
  missing:  'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
  not_created: 'bg-slate-100 text-slate-500 dark:bg-slate-700/50 dark:text-slate-400',
};

// Human-friendly status labels shown on the badge (Meta's raw words are terse).
const TEMPLATE_STATUS_LABEL = {
  approved: 'Approved',
  pending:  'Under review',
  rejected: 'Rejected',
  paused:   'Paused',
  draft:    'Draft',
  missing:  'Not on Meta',
  not_created: 'Not created',
};

// Every project is expected to have exactly these templates. Rendering all of
// them (even the ones that failed to submit) keeps the nurturing set predictable
// and makes gaps obvious instead of silently missing from the list.
const EXPECTED_KINDS = Object.keys(TEMPLATE_KIND_META);

/**
 * Turn a raw Meta template name (proj_<slug>_<kind>_v33) into the friendly label
 * the client understands ("8. Commute & Distance"). Falls back to the raw name
 * for anything that isn't one of our per-project templates.
 */
const friendlyTemplateName = (rawName) => sharedFriendlyName(rawName);

/**
 * Replace {{1}}/{{2}} with real sample values so the client reads the message the
 * way their customer will receive it, instead of raw placeholders.
 */
const fillTemplateVars = (text, leadName, projectName) =>
  String(text || '')
    .replace(/\{\{1\}\}/g, leadName)
    .replace(/\{\{2\}\}/g, projectName);

const cardClass = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm';
const inputClass = 'w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-800/60 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all';
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-emerald-600 px-5 py-2.5 text-[11px] font-black uppercase tracking-[0.15em] text-white shadow-lg shadow-primary/25 hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed';
const btnOutline = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-[11px] font-black uppercase tracking-[0.15em] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all disabled:opacity-50';

const TABS = [
  { id: 'settings', label: 'Automation', icon: 'settings_suggest' },
  { id: 'templates', label: 'WhatsApp Templates', icon: 'chat' },
  { id: 'campaigns', label: 'Linked Sources', icon: 'campaign' },
  { id: 'priya', label: 'Priya Voice Agent', icon: 'record_voice_over' },
];

const ProjectSettingsPage = () => {
  const { hitProjectId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useNotifications();

  const [tab, setTab] = useState('settings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false); // collapsible WA/email template pickers
  const [project, setProject] = useState(null);
  const [config, setConfig] = useState(null);
  const [dirty, setDirty] = useState(false);

  // Campaign & FB data
  const [campaigns, setCampaigns] = useState([]);
  const [fbCampaignsLinked, setFbCampaignsLinked] = useState([]);
  const [campaignsLoading, setCampaignsLoading] = useState(false);

  // Template options
  const [waTemplates, setWaTemplates] = useState([]);
  const [emailTemplates, setEmailTemplates] = useState([]);

  // Channel connectivity
  const [channelStatus, setChannelStatus] = useState({ voice: true, whatsapp: null, email: null });

  // ── WhatsApp per-project templates (Phase 2 template engine) ────────────────
  const [projTemplates, setProjTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [syncingTemplates, setSyncingTemplates] = useState(false);
  const [retryingKind, setRetryingKind] = useState(null);
  // Optional per-template header images: { kind: { url, preview, name } }. `touched`
  // marks kinds the user changed locally, so a status refresh never overwrites a pick
  // that has not been submitted yet.
  const [headerImages, setHeaderImages] = useState({});
  const [imagesBusy, setImagesBusy] = useState(false);
  const [resubmittingKind, setResubmittingKind] = useState(null);
  const touchedImages = useRef(new Set());  // Authoritative WhatsApp state from the templates endpoint itself (stricter and
  // more accurate than channel-status): connected = WABA + usable token,
  // ready = number is live on Cloud API (not PENDING / under verification).
  const [waConnectedForTemplates, setWaConnectedForTemplates] = useState(null);
  const [waReady, setWaReady] = useState(null);
  const [waStatusInfo, setWaStatusInfo] = useState({ status: null, reason: null, displayNumber: null });

  const fetchTemplates = useCallback(async () => {
    try {
      setTemplatesLoading(true);
      const res = await listProjectTemplates(hitProjectId);
      const d = res.data || {};
      setWaConnectedForTemplates(d.waConnected ?? null);
      setWaReady(d.waReady ?? null);
      setWaStatusInfo({ status: d.waStatus || null, reason: d.waReason || null, displayNumber: d.waDisplayNumber || null });
      // Only show templates once WhatsApp is actually connected. When it isn't,
      // any rows are stale (left over from a previous connection) and must not be
      // presented as live — the UI shows a "connect first" state instead.
      setProjTemplates(d.waConnected ? (d.templates || []) : []);
      // Show the image the server already holds for each template (customHeaderImageUrl).
      setHeaderImages((prev) => {
        const next = { ...prev };
        for (const k of EXPECTED_KINDS) {
          if (touchedImages.current.has(k)) continue;
          const row = d.waConnected ? (d.templates || []).find((t) => t.kind === k) : null;
          if (row?.customHeaderImageUrl) next[k] = { url: row.customHeaderImageUrl, preview: row.customHeaderImageUrl, name: '' };
          else delete next[k];
        }
        return next;
      });    } catch {
      setProjTemplates([]);
      setWaConnectedForTemplates(null);
      setWaReady(null);
      setWaStatusInfo({ status: null, reason: null, displayNumber: null });
    }
    finally { setTemplatesLoading(false); }
  }, [hitProjectId]);

  const handleGenerateTemplates = async () => {
    try {
      setGenerating(true);
      // If templates already exist, pass force=true to delete old Meta templates
      // and re-submit with fresh content (covers image updates, text changes, rejected retries).
      const isReapply = projTemplates.length > 0;
      // Only images the user changed are sent; with none, the body is exactly as before.
      const picked = buildHeaderImages(headerImages, storedImages);
      const res = await generateProjectTemplates(hitProjectId, { force: isReapply, ...(picked ? { headerImages: picked } : {}) });      const results = res.data?.results || [];
      // `results` mixes successes with { status: 'error' } entries — count them
      // separately so a batch that entirely failed is never reported as success.
      const failed = results.filter(r => r.status === 'error');
      const ok = results.length - failed.length;

      if (res.data?.rateLimited) {
        // Meta throttled template creation — some templates were deferred on purpose.
        addToast(`${ok} template(s) submitted. WhatsApp limited further submissions — the rest will go out automatically shortly. Please wait a bit before retrying.`, 'warning');
      } else if (ok === 0 && failed.length) {
        // Surface the distinct reasons rather than just the first one, so the user
        // knows whether this is a content problem, a cooldown, or a Meta outage.
        const reasons = [...new Set(failed.map(f => f.error).filter(Boolean))];
        addToast(
          `All ${failed.length} templates failed. ${reasons[0] || 'Unknown Meta error'}${reasons.length > 1 ? ` (+${reasons.length - 1} other reason${reasons.length > 2 ? 's' : ''})` : ''}`,
          'error'
        );
      } else {
        const verb = isReapply ? 're-submitted' : 'submitted to Meta for approval';
        addToast(
          failed.length
            ? `${ok} templates ${verb}, ${failed.length} failed: ${failed[0].error || 'unknown error'}`
            : `${ok} templates ${verb}`,
          failed.length ? 'warning' : 'success'
        );
      }
      touchedImages.current.clear();
      await fetchTemplates();
    } catch (err) {
      const bad = err.response?.data;
      addToast(bad?.code === 'HEADER_IMAGE_INVALID' && bad.kind
        ? `${TEMPLATE_KIND_META[bad.kind]?.label || bad.kind}: ${bad.error}`
        : (bad?.error || 'Failed to generate templates'), 'error');
    } finally {
      setGenerating(false);
    }
  };

  // Image the server holds per kind, and which created kinds the user changed since.
  const storedImages = Object.fromEntries(projTemplates.filter((t) => t.customHeaderImageUrl).map((t) => [t.kind, t.customHeaderImageUrl]));
  const createdKinds = Object.fromEntries(projTemplates.map((t) => [t.kind, true]));
  const changedImageKinds = Object.fromEntries(EXPECTED_KINDS
    .filter((k) => (headerImages[k]?.url || '') !== (storedImages[k] || '')).map((k) => [k, true]));

  const handleImagesChange = (next) => {
    for (const k of EXPECTED_KINDS) if (headerImages[k]?.url !== next[k]?.url) touchedImages.current.add(k);
    setHeaderImages(next);
  };

  // Replace (or remove) the image of one template that already exists: a new
  // version is submitted and the live one keeps sending until it is approved.
  const handleResubmitImage = async (kind) => {
    const label = TEMPLATE_KIND_META[kind]?.label || kind;
    try {
      setResubmittingKind(kind);
      const res = await generateProjectTemplates(hitProjectId, buildResubmitBody(kind, headerImages[kind]));
      const r = (res.data?.results || [])[0];
      if (r?.status === 'error') addToast(`"${label}": ${r.error || 'Resubmit nahi ho paaya'}`, 'error');
      else addToast(`"${label}" nayi image ke saath resubmit ho gaya`, 'success');
      touchedImages.current.delete(kind);
      await fetchTemplates();
    } catch (err) {
      addToast(err.response?.data?.error || `Could not resubmit "${label}"`, 'error');
    } finally {
      setResubmittingKind(null);
    }
  };

  const handleRetryTemplate = async (kind) => {
    const label = TEMPLATE_KIND_META[kind]?.label || kind;
    try {
      setRetryingKind(kind);
      const res = await retryProjectTemplate(hitProjectId, kind);
      const r = res.data?.template;
      if (res.data?.rateLimited) {
        addToast(`WhatsApp limited submissions right now — "${label}" will be retried automatically shortly.`, 'warning');
      } else if (r?.status === 'error') {
        addToast(`"${label}" could not be submitted: ${r.error || 'Unknown Meta error'}`, 'error');
      } else if (r) {
        addToast(`"${label}" submitted to Meta — status: ${r.status || 'pending'}`, 'success');
      } else {
        addToast(`"${label}" re-submitted`, 'success');
      }
      await fetchTemplates();
    } catch (err) {
      addToast(err.response?.data?.error || `Could not submit "${label}"`, 'error');
    } finally {
      setRetryingKind(null);
    }
  };

  const handleSyncTemplates = async () => {
    try {
      setSyncingTemplates(true);
      const res = await syncProjectTemplates(hitProjectId);
      addToast(`Synced — ${res.data?.updated || 0} status update(s)`, 'success');
      await fetchTemplates();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to sync status', 'error');
    } finally {
      setSyncingTemplates(false);
    }
  };

  const handleDeleteTemplate = async (kind) => {
    try {
      await deleteProjectTemplate(hitProjectId, kind);
      addToast('Template deleted', 'success');
      await fetchTemplates();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to delete template', 'error');
    }
  };

  // ── Fetch project + settings ────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [projRes, settingsRes, channelRes] = await Promise.allSettled([
        getProjectDetails(hitProjectId),
        getProjectSettings(hitProjectId),
        getChannelStatus(),
      ]);

      if (projRes.status === 'fulfilled') {
        setProject(projRes.value.data?.project || null);
      } else {
        addToast('Failed to load project', 'error');
        navigate('/projects');
        return;
      }

      if (settingsRes.status === 'fulfilled') {
        setConfig(settingsRes.value.data?.settings || {
          autoCallEnabled: true,
          autoWaEnabled: false,
          autoEmailEnabled: false,
          voiceSettings: { aiPrompt: '' },
          waTemplateName: '',
          emailTemplateName: '',
          isActive: true,
        });
      }

      if (channelRes.status === 'fulfilled' && channelRes.value.data?.success) {
        setChannelStatus(channelRes.value.data);
      }

      // Fetch templates (non-blocking)
      Promise.allSettled([listWATemplates(), listEmailTemplates()]).then(([waRes, emailRes]) => {
        if (waRes.status === 'fulfilled') {
          const d = waRes.value.data;
          setWaTemplates(Array.isArray(d) ? d : Array.isArray(d?.templates) ? d.templates : Array.isArray(d?.data) ? d.data : []);
        }
        if (emailRes.status === 'fulfilled') {
          const d = emailRes.value.data;
          setEmailTemplates(Array.isArray(d) ? d : Array.isArray(d?.templates) ? d.templates : Array.isArray(d?.data) ? d.data : []);
        }
      });
    } catch (err) {
      addToast('Failed to load project', 'error');
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  }, [hitProjectId, addToast, navigate]);

  const fetchCampaigns = useCallback(async () => {
    try {
      setCampaignsLoading(true);
      const [bulkRes, fbRes] = await Promise.allSettled([
        getProjectCampaigns(hitProjectId),
        getFBCampaigns({ limit: 200 }),
      ]);

      if (bulkRes.status === 'fulfilled') {
        setCampaigns(bulkRes.value.data?.campaigns || []);
      }

      // Filter FB campaigns that are linked to this project
      if (fbRes.status === 'fulfilled') {
        const allFb = fbRes.value.data?.data || fbRes.value.data?.campaigns || [];
        const linked = allFb.filter(c => c.linkedHitProjectId === hitProjectId);
        setFbCampaignsLinked(linked);
      }
    } catch { /* silent */ } finally {
      setCampaignsLoading(false);
    }
  }, [hitProjectId]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { if (tab === 'campaigns') fetchCampaigns(); }, [tab, fetchCampaigns]);
  useEffect(() => { if (tab === 'templates') fetchTemplates(); }, [tab, fetchTemplates]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const updateConfig = (path, value) => {
    setConfig(prev => {
      const copy = { ...prev };
      if (path.includes('.')) {
        const [parent, child] = path.split('.');
        copy[parent] = { ...(copy[parent] || {}), [child]: value };
      } else {
        copy[path] = value;
      }
      return copy;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateProjectSettings(hitProjectId, {
        ...config,
        projectName: project?.projectName,
        city: project?.city,
      });
      addToast('Project settings saved', 'success');
      setDirty(false);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-2xl mx-auto p-6 text-center">
        <p className="text-slate-500">Project not found</p>
        <button onClick={() => navigate('/projects')} className={`${btnOutline} mt-4`}>Back to Projects</button>
      </div>
    );
  }

  const waConnected = channelStatus.whatsapp === true;
  const emailConnected = channelStatus.email === true;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/projects')}
          className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
        >
          <span className="material-symbols-outlined text-slate-500">arrow_back</span>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white truncate">{project.projectName}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="material-symbols-outlined text-xs">location_on</span>
            {project.city || project.location || '—'}
            {project.reraApproved && <span className="ml-2 text-emerald-600 font-bold">RERA</span>}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/50 p-1">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-black uppercase tracking-[0.12em] transition-all ${
              tab === t.id
                ? 'bg-white dark:bg-slate-700 text-primary shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ═══════ Automation Tab ═══════ */}
      {tab === 'settings' && (
        <div className="space-y-5">
          {/* ── Master AI switch ──────────────────────────────────────────────
              One clear control: "is the AI running for this project?" Everything
              below only applies while this is on. Defaults ON. */}
          {(() => {
            const aiOn = config?.aiEnabled !== false;
            return (
              <div className={`${cardClass} p-5`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span className="material-symbols-outlined text-base text-primary">smart_toy</span>
                      AI for this project
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      When on, the AI calls, messages, and follows up with every lead in this project automatically.
                      Turn it off to pause all automation for this project.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={aiOn}
                    onClick={() => updateConfig('aiEnabled', !aiOn)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${aiOn ? 'bg-primary' : 'bg-slate-300 dark:bg-white/15'}`}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${aiOn ? 'translate-x-5' : 'translate-x-0.5'}`} />
                  </button>
                </div>

                {/* Channels — compact group, only meaningful while AI is on */}
                <div className={`mt-4 transition-opacity ${aiOn ? '' : 'opacity-40 pointer-events-none select-none'}`}>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-2">Channels</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {/* Voice — always available */}
                    <label className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer transition-all ${
                      config?.autoCallEnabled ? 'border-blue-200 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-500/5' : 'border-slate-200 dark:border-white/10'
                    }`}>
                      <input type="checkbox" checked={config?.autoCallEnabled || false} onChange={(e) => updateConfig('autoCallEnabled', e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary/40" />
                      <span className={`material-symbols-outlined text-base ${config?.autoCallEnabled ? 'text-blue-500' : 'text-slate-400'}`}>call</span>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Voice Call</span>
                    </label>

                    {/* WhatsApp — locked if not connected */}
                    <label className={`flex items-center gap-2.5 rounded-xl border p-3 transition-all ${
                      !waConnected ? 'border-slate-200 dark:border-white/10 opacity-50 cursor-not-allowed' :
                      config?.autoWaEnabled ? 'border-green-200 dark:border-green-500/30 bg-green-50/50 dark:bg-green-500/5 cursor-pointer' : 'border-slate-200 dark:border-white/10 cursor-pointer'
                    }`}>
                      <input type="checkbox" checked={waConnected ? (config?.autoWaEnabled || false) : false}
                        onChange={(e) => updateConfig('autoWaEnabled', e.target.checked)}
                        disabled={!waConnected}
                        className="rounded border-slate-300 text-primary focus:ring-primary/40" />
                      <span className={`material-symbols-outlined text-base ${waConnected && config?.autoWaEnabled ? 'text-green-500' : 'text-slate-400'}`}>chat</span>
                      <div>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">WhatsApp</span>
                        {!waConnected && <span className="text-[9px] text-amber-600 font-bold">Not connected</span>}
                      </div>
                    </label>

                    {/* Email — locked if not connected */}
                    <label className={`flex items-center gap-2.5 rounded-xl border p-3 transition-all ${
                      !emailConnected ? 'border-slate-200 dark:border-white/10 opacity-50 cursor-not-allowed' :
                      config?.autoEmailEnabled ? 'border-purple-200 dark:border-purple-500/30 bg-purple-50/50 dark:bg-purple-500/5 cursor-pointer' : 'border-slate-200 dark:border-white/10 cursor-pointer'
                    }`}>
                      <input type="checkbox" checked={emailConnected ? (config?.autoEmailEnabled || false) : false}
                        onChange={(e) => updateConfig('autoEmailEnabled', e.target.checked)}
                        disabled={!emailConnected}
                        className="rounded border-slate-300 text-primary focus:ring-primary/40" />
                      <span className={`material-symbols-outlined text-base ${emailConnected && config?.autoEmailEnabled ? 'text-purple-500' : 'text-slate-400'}`}>mail</span>
                      <div>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Email</span>
                        {!emailConnected && <span className="text-[9px] text-amber-600 font-bold">Not connected</span>}
                      </div>
                    </label>
                  </div>

                  {/* Connection warnings */}
                  {(!waConnected || !emailConnected) && (
                    <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-900/10 border border-amber-200/60 dark:border-amber-500/20 px-3 py-2">
                      <p className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">
                        {!waConnected && !emailConnected ? 'WhatsApp & Email not connected — ' :
                         !waConnected ? 'WhatsApp not connected — ' : 'Email not connected — '}
                        <a href="/integrations" className="underline hover:no-underline">Connect in Integrations</a>
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* AI Pitch — the one per-project knob. Feeds both the voice call and the
              WhatsApp AI, so it's named "pitch" rather than "voice prompt". */}
          <div className={`${cardClass} p-5 transition-opacity ${config?.aiEnabled !== false ? '' : 'opacity-40 pointer-events-none select-none'}`}>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">AI Pitch</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              What should the AI say about this project? Describe the USPs, pricing, and the action to push for (e.g. book a site visit). Used on calls and WhatsApp.
            </p>
            <textarea
              value={config?.voiceSettings?.aiPrompt || ''}
              onChange={(e) => updateConfig('voiceSettings.aiPrompt', e.target.value)}
              className={`${inputClass} min-h-[120px] resize-y`}
              placeholder="Example: This project is Aaditya Residency, 2BHK starting at ₹45L, RERA approved, ready possession, Manish Nagar Nagpur. Push for site visit booking."
              maxLength={5000}
            />
            <p className="text-[10px] text-slate-400 mt-1 text-right">{(config?.voiceSettings?.aiPrompt || '').length}/5000</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 flex items-start gap-1.5">
              <span className="material-symbols-outlined text-xs mt-0.5 text-primary">info</span>
              <span>Voice, greeting, language &amp; sector come from your account defaults (set once in <a href="/call-logs" className="underline hover:no-underline text-primary font-semibold">Voice Calls → Voice Settings</a>). Only this pitch is per-project.</span>
            </p>
          </div>

          {/* Advanced — template pickers tucked away; defaults work for most users. */}
          {/* Removed Advanced section — the first approved template is used automatically */}

          {/* Save */}
          <div className="flex justify-end">
            <button onClick={handleSave} disabled={!dirty || saving} className={btnPrimary}>
              {saving && <span className="animate-spin h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full" />}
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      )}

      {/* ═══════ WhatsApp Templates Tab ═══════ */}
      {tab === 'templates' && templatesLoading && waConnectedForTemplates === null && (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>
      )}

      {/* Not connected → single clear call-to-action. No stale template cards. */}
      {tab === 'templates' && waConnectedForTemplates === false && (
        <div className={`${cardClass} p-8 text-center max-w-lg mx-auto`}>
          <span className="material-symbols-outlined text-5xl text-emerald-500/70 block mb-3">chat</span>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Connect WhatsApp to use templates</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto">
            Need-based WhatsApp templates are generated from this project and submitted to Meta on your own WhatsApp Business Account. Connect your WhatsApp number first, then generate and track template approvals here.
          </p>
          <a href="/whatsapp-setup" className={`${btnPrimary} mt-5`}>
            <span className="material-symbols-outlined text-sm">link</span>
            Connect WhatsApp
          </a>
        </div>
      )}

      {/* Connected but number not live yet (PENDING / under verification / token issue) */}
      {tab === 'templates' && waConnectedForTemplates === true && waReady === false && (
        <div className={`${cardClass} p-8 text-center max-w-lg mx-auto`}>
          <span className="material-symbols-outlined text-5xl text-amber-500/80 block mb-3">hourglass_top</span>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {waStatusInfo.reason === 'TOKEN_EXPIRED' ? 'Reconnect your WhatsApp number' : 'Your WhatsApp number is under verification'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto">
            {waStatusInfo.reason === 'TOKEN_EXPIRED'
              ? 'Your WhatsApp access token has expired. Reconnect the number to continue generating templates.'
              : <>Your number{waStatusInfo.displayNumber ? <> <b className="text-slate-700 dark:text-slate-200">{waStatusInfo.displayNumber}</b></> : ''} is connected but not live on WhatsApp yet{waStatusInfo.status ? <> (status: <b>{waStatusInfo.status}</b>)</> : ''}. Meta needs to finish registering it. Templates can be generated once the number is active — no action needed, just wait for verification to complete.</>}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button onClick={() => fetchTemplates()} disabled={templatesLoading} className={btnOutline}>
              <span className="material-symbols-outlined text-sm">refresh</span>
              Check again
            </button>
            {waStatusInfo.reason === 'TOKEN_EXPIRED' && (
              <a href="/whatsapp-setup" className={btnPrimary}>Reconnect</a>
            )}
          </div>
          <p className="mt-4 text-[10px] text-slate-400">Number registration usually completes within a few minutes to a few hours.</p>
        </div>
      )}

      {tab === 'templates' && waConnectedForTemplates === true && waReady === true && !(templatesLoading && waConnectedForTemplates === null) && (
        <div className="space-y-5">
          {/* Intro + actions */}
          <div className={`${cardClass} p-5`}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Need-based WhatsApp Templates</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg">
                  Auto-generates one template per customer need (3D tour, EMI, progress, RERA, etc.) from this project's content and submits them to Meta for approval. Each is sent to a lead only when its question comes up.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button onClick={handleSyncTemplates} disabled={syncingTemplates || generating} className={btnOutline}>
                  {syncingTemplates && <span className="animate-spin h-3 w-3 border-2 border-slate-400/40 border-t-slate-500 rounded-full" />}
                  {syncingTemplates ? 'Syncing…' : 'Sync Status'}
                </button>
                <button onClick={handleGenerateTemplates} disabled={generating || imagesBusy} className={btnPrimary}>
                  {generating && <span className="animate-spin h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full" />}
                  {generating ? 'Submitting…' : (projTemplates.length ? 'Regenerate & Submit' : 'Generate Templates')}
                </button>
              </div>
            </div>

            <TemplateImagePicker
              kinds={EXPECTED_KINDS.map((k) => ({ kind: k, label: TEMPLATE_KIND_META[k].label, need: TEMPLATE_KIND_META[k].need }))}
              images={headerImages}
              onChange={handleImagesChange}
              created={createdKinds}
              changed={changedImageKinds}
              onResubmit={handleResubmitImage}
              resubmittingKind={resubmittingKind}
              onBusyChange={setImagesBusy}
              disabled={generating}
              btnClass={btnOutline}
            />

            {/* ── Submission status summary ─────────────────────────────── */}
            {projTemplates.length > 0 && (() => {
              // Denominator is the FULL expected set, so "3/8 ready" is honest even
              // when some templates failed to submit and have no row yet.
              const total    = EXPECTED_KINDS.length;
              const created  = projTemplates.length;
              const approved = projTemplates.filter(t => t.status === 'approved').length;
              const pending  = projTemplates.filter(t => t.status === 'pending').length;
              const rejected = projTemplates.filter(t => t.status === 'rejected').length;
              const missing  = projTemplates.filter(t => t.status === 'missing').length;
              const notCreated = Math.max(0, total - created);
              const other    = created - approved - pending - rejected - missing;
              const allApproved = approved === total;
              return (
                <div className="mt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">
                      {created} of {total} created
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {approved} approved
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      {pending} under verification
                    </span>
                    {rejected > 0 && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300">
                        {rejected} rejected
                      </span>
                    )}
                    {missing > 0 && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                        {missing} not on Meta
                      </span>
                    )}
                    {notCreated > 0 && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-700/50 dark:text-slate-400">
                        {notCreated} not created
                      </span>
                    )}
                    {other > 0 && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-500">
                        {other} draft
                      </span>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.round((approved / total) * 100)}%` }} />
                  </div>

                  {/* Automation readiness */}
                  <div className={`mt-3 rounded-lg px-3 py-2 border ${allApproved
                    ? 'bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200/60 dark:border-emerald-500/20'
                    : 'bg-slate-50 dark:bg-white/5 border-slate-200/60 dark:border-white/10'}`}>
                    <p className={`text-[10px] font-bold flex items-center gap-1.5 ${allApproved
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400'}`}>
                      <span className="material-symbols-outlined text-sm">{allApproved ? 'check_circle' : 'hourglass_top'}</span>
                      {allApproved
                        ? 'All templates approved — need-based automation is active for this project.'
                        : `Automation runs on approved templates only. ${approved}/${total} ready${rejected > 0 ? ` · ${rejected} rejected (retry to resubmit with revised wording)` : ''}.`}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Personalisation legend — explains the {{n}} placeholders */}
            <div className="mt-3 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-xs">auto_awesome</span>
                Each message is personalised automatically
              </p>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                {TEMPLATE_VARS.map(v => (
                  <span key={v.token} className="text-[10px] text-slate-500 dark:text-slate-400">
                    <code className="font-mono text-[9px] px-1 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-200">{v.token}</code>
                    <span className="mx-1">→</span>{v.meaning}
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                Previews below show sample values. All 15 messages read as one series (a checklist the buyer goes through) and every one carries a project photo as its header — photos rotate so back-to-back messages look different. Use JPG/PNG photos; a default image is used when a project has none.
              </p>
            </div>

            <div className="mt-3 rounded-lg bg-blue-50 dark:bg-blue-900/10 border border-blue-200/60 dark:border-blue-500/20 px-3 py-2">
              <p className="text-[10px] text-blue-700 dark:text-blue-300">
                Meta approval takes a few minutes to a few hours. Use <b>Sync Status</b> to refresh, or approvals update automatically once your WABA webhook is subscribed. If a template is <b>rejected</b>, it is automatically resubmitted with simpler wording — you can also press <b>Retry</b> on that card.
              </p>
            </div>
          </div>

          {/* Template list */}
          {templatesLoading ? (
            <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {EXPECTED_KINDS.map(k => projTemplates.find(r => r.kind === k) || { kind: k, status: 'not_created', components: [], templateName: '' }).map(t => {
                const meta = TEMPLATE_KIND_META[t.kind] || { label: t.kind, need: '' };
                const notCreatedCard = t.status === 'not_created';
                const st = TEMPLATE_STATUS_STYLES[t.status] || TEMPLATE_STATUS_STYLES.draft;
                const bodyComp = Array.isArray(t.components) ? t.components.find(c => c.type === 'BODY') : null;
                const btnComp = Array.isArray(t.components) ? t.components.find(c => c.type === 'BUTTONS') : null;
                const isWelcome = t.kind === 'voice_guide';
                const hasImage = !!t.headerImageUrl;
                return (
                  <div key={t.kind} className={`${cardClass} p-4`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {meta.label}
                          {isWelcome && <span className="text-[8px] bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 font-black uppercase px-1.5 py-0.5 rounded-full">Welcome</span>}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{meta.need}</p>
                        {meta.when && (
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[11px]">schedule</span>
                            {meta.when}
                          </p>
                        )}
                      </div>
                      <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full flex-shrink-0 ${st}`}>{TEMPLATE_STATUS_LABEL[t.status] || t.status}</span>
                    </div>

                    {hasImage ? (
                      <div className="relative mt-3">
                        <img src={t.headerImageUrl} alt={`${meta.label} header`} className="w-full h-24 object-cover rounded-lg" onError={e => { e.target.style.display = 'none'; }} />
                        <span className="absolute bottom-1 right-1 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-black/60 text-white">Header image</span>
                      </div>
                    ) : (
                      <div className="mt-3 w-full rounded-lg bg-slate-50 dark:bg-white/5 border border-dashed border-slate-200 dark:border-white/10 px-3 py-3 text-center">
                        <span className="material-symbols-outlined text-base text-slate-300 dark:text-slate-600 block">image_not_supported</span>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {notCreatedCard
                            ? 'A project photo will be used as the header'
                            : 'Older text-only version — it is replaced with an image version automatically.'}
                        </span>
                      </div>
                    )}

                    {bodyComp?.text && (
                      <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-4 whitespace-pre-wrap">
                        {fillTemplateVars(bodyComp.text, 'Rahul', project?.projectName || 'this project')}
                      </p>
                    )}

                    {btnComp?.buttons?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {btnComp.buttons.map((b, i) => (
                          <span key={i} className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">
                            {b.text || b.type}
                          </span>
                        ))}
                      </div>
                    )}

                    {t.liveTemplateName && t.status !== 'approved' && (
                      <p className="mt-2 text-[10px] flex items-start gap-1 text-emerald-700 dark:text-emerald-400">
                        <span className="material-symbols-outlined text-xs mt-0.5">sync</span>
                        <span>Updated version is with Meta. Leads keep getting the previous approved version (<span className="font-mono">{t.liveTemplateName}</span>) until this one is approved.</span>
                      </p>
                    )}

                    {(t.status === 'rejected' || t.status === 'missing') && t.rejectedReason && (
                      <p className={`mt-2 text-[10px] flex items-start gap-1 ${t.status === 'missing' ? 'text-orange-600 dark:text-orange-400' : 'text-red-600 dark:text-red-400'}`}>
                        <span className="material-symbols-outlined text-xs mt-0.5">{t.status === 'missing' ? 'sync_problem' : 'error'}</span>
                        {t.rejectedReason}
                      </p>
                    )}

                    {notCreatedCard && (
                      <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                        <span className="material-symbols-outlined text-xs mt-0.5">info</span>
                        Not submitted yet. Use Create to submit this template to Meta.
                      </p>
                    )}

                    <div className="mt-3 flex justify-between items-center">
                      <span className="text-[9px] text-slate-400 font-mono truncate" title={`Meta template ID: ${t.templateName || 'not created yet'}`}>
                        {t.templateName ? `ID: ${t.templateName}` : '—'}
                      </span>
                      <div className="flex items-center gap-2">
                        {(t.status === 'rejected' || t.status === 'missing' || notCreatedCard) && (
                          <button onClick={() => handleRetryTemplate(t.kind)} disabled={retryingKind === t.kind}
                            className="text-[9px] font-black uppercase tracking-wider text-amber-600 hover:text-amber-700 disabled:opacity-40">
                            {retryingKind === t.kind ? 'Working…' : (notCreatedCard ? 'Create' : (t.status === 'missing' ? 'Resubmit' : 'Retry'))}
                          </button>
                        )}
                        {!notCreatedCard && (
                          <button onClick={() => handleDeleteTemplate(t.kind)}
                            className="text-[9px] font-black uppercase tracking-wider text-red-500 hover:text-red-600">
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════ Priya Voice Agent Tab (homeintown.ai) ═══════ */}
      {tab === 'priya' && (
        <PriyaAgentTab hitProjectId={hitProjectId} projectName={project.projectName} addToast={addToast} />
      )}

      {/* ═══════ Linked Sources Tab ═══════ */}
      {tab === 'campaigns' && (
        <div className="space-y-5">
          {campaignsLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
            </div>
          ) : (
            <>
              {/* Assigned FB Campaigns */}
              <div className={`${cardClass} p-5`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-blue-500 text-base">data_exploration</span>
                    Facebook Ad Campaigns
                  </h3>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-full">
                    {fbCampaignsLinked.length} assigned
                  </span>
                </div>

                {fbCampaignsLinked.length === 0 ? (
                  <div className="text-center py-6 text-slate-400">
                    <span className="material-symbols-outlined text-2xl mb-1 block">link_off</span>
                    <p className="text-xs">No Facebook campaigns assigned to this project.</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Go to <a href="/integrations/facebook" className="text-primary underline">Facebook Ads</a> → expand a campaign → "Assign to Project"
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {fbCampaignsLinked.map(c => (
                      <div key={c.campaignId} className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white text-[10px] font-bold flex-shrink-0">f</div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.campaignName}</p>
                            <p className="text-[10px] text-slate-500">{c.leadsCount || 0} leads &middot; {c.status}</p>
                          </div>
                        </div>
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                          c.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-slate-100 text-slate-500'
                        }`}>{c.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bulk Import Campaigns */}
              <div className={`${cardClass} p-5`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-base">upload_file</span>
                    Lead Imports
                  </h3>
                  <button
                    onClick={() => navigate('/campaigns')}
                    className="text-[10px] font-black uppercase tracking-wider text-primary hover:text-emerald-700 transition-colors flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-xs">add</span>
                    Import Leads
                  </button>
                </div>

                {campaigns.length === 0 ? (
                  <div className="text-center py-6 text-slate-400">
                    <span className="material-symbols-outlined text-2xl mb-1 block">upload_file</span>
                    <p className="text-xs">No lead imports yet for this project.</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Go to <a href="/campaigns" className="text-primary underline">Campaigns</a> page and select this project when uploading.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {campaigns.map(c => (
                      <div key={c.campaignId || c._id} className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name || c.campaignId}</p>
                          <p className="text-[10px] text-slate-500">
                            {c.totalLeads} leads &middot; {new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                          </p>
                        </div>
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                          c.status === 'completed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' :
                          c.status === 'active' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' : 'bg-slate-100 text-slate-500'
                        }`}>{c.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default ProjectSettingsPage;
