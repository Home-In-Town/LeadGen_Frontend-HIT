import { useCallback, useEffect, useRef, useState } from 'react';
import { getProjectPriya, updateProjectPriya } from '../../api';
import { API_ORIGIN } from '../../utils/env';

/**
 * Projects > (project) > Priya Voice Agent
 * What Priya, the voice agent on this project's homeintown.ai page, says: her greeting,
 * quick questions visitors can tap, answers you write, and the questions she asks the visitor.
 * Answers to her questions show on the lead (CRM > lead > Activity).
 */

const card = 'rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 shadow-sm p-5';
const input = 'w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-800/60 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all';
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-emerald-600 px-5 py-2.5 text-[11px] font-black uppercase tracking-[0.15em] text-white shadow-lg shadow-primary/25 hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all disabled:opacity-50';
const label = 'block text-[11px] font-black uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-1.5';
const hint = 'text-xs text-slate-500 dark:text-slate-400 mt-1';

const LIMITS = { greeting: 400, welcomeBack: 300, closingMessage: 300, quickQuestions: 6, faqs: 20, leadQuestions: 5 };

const EMPTY = { enabled: false, greeting: '', welcomeBack: '', quickQuestions: [], faqs: [], leadQuestions: [], closingMessage: '' };

const suggested = (name) => ({
  greeting: `नमस्ते! ${name || 'हमारे प्रोजेक्ट'} में आपका स्वागत है। मैं प्रिया हूँ। कीमत, लोकेशन या साइट विज़िट, कुछ भी पूछिए।`,
  welcomeBack: `वापस स्वागत है! ${name || 'इस प्रोजेक्ट'} के बारे में और क्या जानना चाहेंगे?`,
  quickQuestions: ['कीमत क्या है?', 'लोकेशन कहाँ है?', 'कौन से साइज़ उपलब्ध हैं?', 'साइट विज़िट कैसे बुक करें?'],
  leadQuestions: [
    { key: 'Interest', question: 'आप किसमें रुचि रखते हैं, फ्लैट या प्लॉट?' },
    { key: 'Budget', question: 'आपका बजट लगभग कितना है?' },
    { key: 'Requirement', question: 'आपको कितने BHK या कितना बड़ा प्लॉट चाहिए?' },
    { key: 'Timeline', question: 'आप कब तक खरीदने का सोच रहे हैं?' },
    { key: 'Site visit', question: 'क्या आप साइट विज़िट करना चाहेंगे? कौन सा दिन ठीक रहेगा?' },
  ],
  closingMessage: 'धन्यवाद! हमारी टीम जल्दी ही आपसे संपर्क करेगी।',
});

const Counter = ({ value, max }) => (
  <span className={`text-[10px] ${value.length > max * 0.9 ? 'text-amber-600' : 'text-slate-400'}`}>{value.length}/{max}</span>
);

const PriyaAgentTab = ({ hitProjectId, projectName, addToast }) => {
  const [priya, setPriya] = useState(EMPTY);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [playing, setPlaying] = useState('');
  const audioRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getProjectPriya(hitProjectId);
      setPriya({ ...EMPTY, ...(res.data?.priya || {}) });
      setPreviewUrl(res.data?.previewUrl || '');
      setDirty(false);
    } catch {
      addToast?.('Could not load Priya settings', 'error');
    } finally {
      setLoading(false);
    }
  }, [hitProjectId, addToast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  const set = (field, value) => { setPriya((p) => ({ ...p, [field]: value })); setDirty(true); };
  const setRow = (field, i, value) => set(field, priya[field].map((r, j) => (j === i ? value : r)));
  const addRow = (field, row) => set(field, [...priya[field], row]);
  const removeRow = (field, i) => set(field, priya[field].filter((_, j) => j !== i));
  const moveRow = (field, i, d) => {
    const list = [...priya[field]];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set(field, list);
  };

  const fillSuggested = () => {
    const s = suggested(projectName);
    setPriya((p) => ({
      ...p,
      greeting: p.greeting || s.greeting,
      welcomeBack: p.welcomeBack || s.welcomeBack,
      quickQuestions: p.quickQuestions.length ? p.quickQuestions : s.quickQuestions,
      leadQuestions: p.leadQuestions.length ? p.leadQuestions : s.leadQuestions,
      closingMessage: p.closingMessage || s.closingMessage,
    }));
    setDirty(true);
  };

  /** Hear a line in Priya's real voice (same voice the website uses). */
  const listen = async (text, id) => {
    const t = (text || '').trim();
    if (!t) return;
    audioRef.current?.pause();
    setPlaying(id);
    try {
      const res = await fetch(`${API_ORIGIN}/api/web-chat/speak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: t.slice(0, 400), lang: /[\u0900-\u097F]/.test(t) ? 'hi-IN' : 'en-IN' }),
      });
      const data = await res.json();
      if (!data?.audio) throw new Error('no audio');
      const a = new Audio(`data:${data.mime || 'audio/mpeg'};base64,${data.audio}`);
      audioRef.current = a;
      a.onended = () => setPlaying('');
      await a.play();
    } catch {
      setPlaying('');
      addToast?.('Could not play the voice right now', 'error');
    }
  };

  const save = async () => {
    try {
      setSaving(true);
      const res = await updateProjectPriya(hitProjectId, priya);
      setPriya({ ...EMPTY, ...(res.data?.priya || priya) });
      setPreviewUrl(res.data?.previewUrl || previewUrl);
      setDirty(false);
      addToast?.(priya.enabled ? 'Saved. Priya will use this on the website within a minute.' : 'Saved. Priya is using her default script.', 'success');
    } catch (err) {
      addToast?.(err.response?.data?.error || 'Failed to save Priya settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const ListenBtn = ({ text, id }) => (
    <button type="button" className={btnGhost} onClick={() => listen(text, id)} disabled={!text?.trim() || playing === id} title="Hear it in Priya's voice">
      <span className="material-symbols-outlined text-sm">{playing === id ? 'graphic_eq' : 'volume_up'}</span>
      {playing === id ? 'Playing…' : 'Listen'}
    </button>
  );

  if (loading) {
    return <div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary" /></div>;
  }

  return (
    <div className="space-y-5" data-testid="priya-agent-tab">
      {/* On / off */}
      <div className={card}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-primary">record_voice_over</span>
              Priya on homeintown.ai
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Priya is the voice agent on this project's page. Turn this on to make her use your greeting, your answers and your questions.
              When off, she uses her default script. Her other answers come from the project details on HomeInTown.
            </p>
            {previewUrl && (
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-primary hover:underline">
                <span className="material-symbols-outlined text-sm">open_in_new</span> Open the project page
              </a>
            )}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={priya.enabled}
            aria-label="Use these settings for Priya"
            onClick={() => set('enabled', !priya.enabled)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${priya.enabled ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${priya.enabled ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>
        <div className="mt-4">
          <button type="button" className={btnGhost} onClick={fillSuggested}>
            <span className="material-symbols-outlined text-sm">auto_fix_high</span> Fill empty fields with suggestions
          </button>
        </div>
      </div>

      {/* Greeting */}
      <div className={card}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Greeting</h3>
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between"><label className={label} htmlFor="priya-greeting">First thing Priya says when the page opens</label><Counter value={priya.greeting} max={LIMITS.greeting} /></div>
            <textarea id="priya-greeting" rows={3} maxLength={LIMITS.greeting} className={input} value={priya.greeting} onChange={(e) => set('greeting', e.target.value)} placeholder="नमस्ते! … में आपका स्वागत है। मैं प्रिया हूँ।" />
            <div className="flex items-center justify-between mt-1"><p className={hint}>Empty = her default greeting with the project name.</p><ListenBtn text={priya.greeting} id="greeting" /></div>
          </div>
          <div>
            <div className="flex items-center justify-between"><label className={label} htmlFor="priya-welcome">When the visitor opens Priya again</label><Counter value={priya.welcomeBack} max={LIMITS.welcomeBack} /></div>
            <textarea id="priya-welcome" rows={2} maxLength={LIMITS.welcomeBack} className={input} value={priya.welcomeBack} onChange={(e) => set('welcomeBack', e.target.value)} placeholder="वापस स्वागत है! और क्या जानना चाहेंगे?" />
            <div className="flex justify-end mt-1"><ListenBtn text={priya.welcomeBack} id="welcome" /></div>
          </div>
        </div>
      </div>

      {/* Quick questions */}
      <div className={card}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quick questions</h3>
        <p className={`${hint} mb-3`}>Buttons under Priya's greeting that the visitor can tap instead of typing (up to {LIMITS.quickQuestions}).</p>
        <div className="space-y-2">
          {priya.quickQuestions.map((q, i) => (
            <div key={i} className="flex gap-2">
              <input className={input} maxLength={120} value={q} onChange={(e) => setRow('quickQuestions', i, e.target.value)} placeholder="कीमत क्या है?" aria-label={`Quick question ${i + 1}`} />
              <button type="button" className={btnGhost} onClick={() => removeRow('quickQuestions', i)} aria-label="Remove"><span className="material-symbols-outlined text-sm">delete</span></button>
            </div>
          ))}
        </div>
        {priya.quickQuestions.length < LIMITS.quickQuestions && (
          <button type="button" className={`${btnGhost} mt-3`} onClick={() => addRow('quickQuestions', '')}><span className="material-symbols-outlined text-sm">add</span> Add quick question</button>
        )}
      </div>

      {/* FAQs */}
      <div className={card}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Your answers</h3>
        <p className={`${hint} mb-3`}>
          When a visitor asks something like one of these questions, Priya speaks your answer word for word instead of writing her own (up to {LIMITS.faqs}).
          Use it for offers, payment plans, loan tie-ups, possession dates, anything you want said exactly.
        </p>
        <div className="space-y-3">
          {priya.faqs.map((f, i) => (
            <div key={i} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
              <div className="flex gap-2">
                <input className={input} maxLength={200} value={f.question} onChange={(e) => setRow('faqs', i, { ...f, question: e.target.value })} placeholder="Question, e.g. लोन मिलेगा?" aria-label={`Answer question ${i + 1}`} />
                <button type="button" className={btnGhost} onClick={() => removeRow('faqs', i)} aria-label="Remove"><span className="material-symbols-outlined text-sm">delete</span></button>
              </div>
              <textarea rows={2} className={input} maxLength={600} value={f.answer} onChange={(e) => setRow('faqs', i, { ...f, answer: e.target.value })} placeholder="Answer Priya will speak, e.g. हाँ, SBI और HDFC से 90% तक लोन मिल जाता है।" aria-label={`Answer ${i + 1}`} />
              <div className="flex justify-end"><ListenBtn text={f.answer} id={`faq-${i}`} /></div>
            </div>
          ))}
        </div>
        {priya.faqs.length < LIMITS.faqs && (
          <button type="button" className={`${btnGhost} mt-3`} onClick={() => addRow('faqs', { question: '', answer: '' })}><span className="material-symbols-outlined text-sm">add</span> Add answer</button>
        )}
      </div>

      {/* Lead questions */}
      <div className={card}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Questions Priya asks the visitor</h3>
        <p className={`${hint} mb-3`}>
          Priya asks the first one right after her greeting, then the rest one by one after each answer, in this order (up to {LIMITS.leadQuestions}).
          The visitor's mic turns on by itself after each question, so they just speak their answer.
          For leads from your OneEmployee links, the answers appear on the lead (CRM › lead › Activity) under the label you give.
        </p>
        <div className="space-y-2">
          {priya.leadQuestions.map((q, i) => (
            <div key={i} className="flex flex-col sm:flex-row gap-2">
              <input className={`${input} sm:max-w-[160px]`} maxLength={40} value={q.key} onChange={(e) => setRow('leadQuestions', i, { ...q, key: e.target.value })} placeholder="Label, e.g. Budget" aria-label={`Label ${i + 1}`} />
              <input className={input} maxLength={200} value={q.question} onChange={(e) => setRow('leadQuestions', i, { ...q, question: e.target.value })} placeholder="आपका बजट लगभग कितना है?" aria-label={`Visitor question ${i + 1}`} />
              <div className="flex gap-1">
                <button type="button" className={btnGhost} onClick={() => moveRow('leadQuestions', i, -1)} disabled={i === 0} aria-label="Move up"><span className="material-symbols-outlined text-sm">arrow_upward</span></button>
                <button type="button" className={btnGhost} onClick={() => moveRow('leadQuestions', i, 1)} disabled={i === priya.leadQuestions.length - 1} aria-label="Move down"><span className="material-symbols-outlined text-sm">arrow_downward</span></button>
                <button type="button" className={btnGhost} onClick={() => removeRow('leadQuestions', i)} aria-label="Remove"><span className="material-symbols-outlined text-sm">delete</span></button>
              </div>
            </div>
          ))}
        </div>
        {priya.leadQuestions.length < LIMITS.leadQuestions && (
          <button type="button" className={`${btnGhost} mt-3`} onClick={() => addRow('leadQuestions', { key: '', question: '' })}><span className="material-symbols-outlined text-sm">add</span> Add question</button>
        )}
        <div className="mt-4">
          <div className="flex items-center justify-between"><label className={label} htmlFor="priya-closing">After the last question</label><Counter value={priya.closingMessage} max={LIMITS.closingMessage} /></div>
          <textarea id="priya-closing" rows={2} maxLength={LIMITS.closingMessage} className={input} value={priya.closingMessage} onChange={(e) => set('closingMessage', e.target.value)} placeholder="धन्यवाद! हमारी टीम जल्दी ही आपसे संपर्क करेगी।" />
          <div className="flex justify-end mt-1"><ListenBtn text={priya.closingMessage} id="closing" /></div>
        </div>
      </div>

      {/* Save */}
      <div className="sticky bottom-4 flex items-center justify-end gap-3">
        {dirty && <span className="text-xs text-amber-600 font-semibold">Unsaved changes</span>}
        <button type="button" className={btnPrimary} onClick={save} disabled={saving || !dirty}>
          <span className="material-symbols-outlined text-sm">save</span>{saving ? 'Saving…' : 'Save Priya settings'}
        </button>
      </div>
    </div>
  );
};

export default PriyaAgentTab;
