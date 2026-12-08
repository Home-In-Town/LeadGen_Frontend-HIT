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
