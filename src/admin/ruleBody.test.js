import { describe, it, expect } from 'vitest';
import { buildResetBody, buildRuleBody, localIstToIso, minLocalIst } from './ruleBody';

const base = { scope: 'global', component: 'tts', subKey: '', mode: 'percent', value: '25', when: 'now', note: 'a note' };

describe('buildRuleBody', () => {
  it('percent 25 -> percentBp 2500; negative and fractional percents', () => {
    expect(buildRuleBody(base).body.percentBp).toBe(2500);
    expect(buildRuleBody({ ...base, value: '-10.5' }).body.percentBp).toBe(-1050);
    expect(buildRuleBody({ ...base, value: '1001' }).errors.value).toBeTruthy();
    expect(buildRuleBody({ ...base, value: '1.234' }).errors.value).toBeTruthy();
  });
  it('fixed shapes incl. LLM in/out and 4-decimal limit', () => {
    expect(buildRuleBody({ ...base, mode: 'fixed', value: '3.5' }).body.fixed).toEqual({ perUnitInr: 3.5 });
    expect(buildRuleBody({ ...base, mode: 'fixed', value: '3.12345' }).errors.value).toBeTruthy();
    expect(buildRuleBody({ ...base, component: 'llm', mode: 'fixed', value: '10', valueOut: '30' }).body.fixed).toEqual({ perMTokInInr: 10, perMTokOutInr: 30 });
    expect(buildRuleBody({ ...base, component: 'llm', mode: 'fixed', value: '10', valueOut: '' }).errors.valueOut).toBeTruthy();
  });
  it('owner scope needs an owner', () => {
    expect(buildRuleBody({ ...base, scope: 'owner' }).errors.ownerId).toBeTruthy();
    expect(buildRuleBody({ ...base, scope: 'owner', ownerId: 'o1' }).body.ownerId).toBe('o1');
  });
  it('now omits effectiveFrom; past is rejected; future sends ISO read as IST', () => {
    const now = Date.parse('2026-10-30T10:00:00Z');
    expect(buildRuleBody(base, now).body.effectiveFrom).toBeUndefined();
    expect(buildRuleBody({ ...base, when: 'later', local: '2026-10-30T15:00' }, now).errors.effectiveFrom).toMatch(/past/); // 15:00 IST = 09:30Z
    expect(buildRuleBody({ ...base, when: 'later', local: '2026-10-30T16:00' }, now).body.effectiveFrom).toBe('2026-10-30T10:30:00.000Z');
    expect(buildRuleBody({ ...base, when: 'later', local: '' }, now).errors.effectiveFrom).toBeTruthy();
  });
  it('note must be 3 to 500 characters', () => {
    expect(buildRuleBody({ ...base, note: 'ab' }).errors.note).toBeTruthy();
    expect(buildRuleBody({ ...base, note: 'x'.repeat(501) }).errors.note).toBeTruthy();
  });
  it('helpers', () => {
    expect(localIstToIso('bad')).toBeNull();
    expect(minLocalIst(Date.parse('2026-10-30T10:00:10Z'))).toBe('2026-10-30T15:31');
  });
});

describe('buildResetBody (reset a customer to the default rate)', () => {
  it('posts an inherit rule with no rate', () => {
    const { body, errors } = buildResetBody({ ownerId: 'o1', component: 'whatsapp', subKey: 'marketing', note: 'Reset to default rate' });
    expect(errors).toEqual({});
    expect(body).toEqual({ scope: 'owner', ownerId: 'o1', component: 'whatsapp', subKey: 'marketing', mode: 'inherit', note: 'Reset to default rate' });
  });
  it('needs a customer and a note', () => {
    const r = buildResetBody({ component: 'tts', note: 'x' });
    expect(r.body).toBeNull();
    expect(r.errors.ownerId).toBeTruthy();
    expect(r.errors.note).toBeTruthy();
  });
});
