import { describe, it, expect } from 'vitest';
import { buildAutomationToast } from './automationToast';

const ok = (skip) => ({ status: 'fulfilled', value: { data: { automationSkip: skip } } });

describe('buildAutomationToast', () => {
  it('success when no skip', () => {
    const t = buildAutomationToast([ok(null)]);
    expect(t.type).toBe('success');
    expect(t.message).not.toMatch(/failed\./);
  });
  it('names NO_PROJECT instead of saying automation failed', () => {
    const t = buildAutomationToast([ok({ code: 'NO_PROJECT' })]);
    expect(t.type).toBe('warning');
    expect(t.message).toBe('Lead created. Automation not started: project select karein');
    expect(t.message).not.toMatch(/automation failed/i);
  });
  it('names no approved templates and opt-out', () => {
    const t = buildAutomationToast([ok({ code: 'NO_APPROVED_TEMPLATE' }), ok({ code: 'OPTED_OUT' })]);
    expect(t.message).toContain('templates approved nahi');
    expect(t.message).toContain('opt-out');
  });
  it('error when every create failed', () => {
    expect(buildAutomationToast([{ status: 'rejected' }]).type).toBe('error');
  });
});

describe('buildAutomationToast when the wallet is empty', () => {
  const res = (data) => ({ status: 'fulfilled', value: { data } });
  it('says credit is finished when the call was paused', () => {
    const t = buildAutomationToast([res({ voiceCallData: { pauseReason: 'CREDIT_LIMIT' } })]);
    expect(t.type).toBe('error');
    expect(t.message).toMatch(/credit is finished/i);
    expect(t.message).not.toMatch(/will receive calls/i);
  });
  it('detects a paused WhatsApp message and counts only the blocked leads', () => {
    const t = buildAutomationToast([res({ whatsappData: { lastError: 'CREDIT_LIMIT' } }), res({})]);
    expect(t.message).toMatch(/for 1 of them/);
  });
});
