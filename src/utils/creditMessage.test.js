import { describe, it, expect } from 'vitest';
import { CREDIT_LIMIT_MESSAGE, creditMessage, errorOrCredit, isCreditLimit } from './creditMessage';
const e402 = (data) => ({ response: { status: 402, data } });
describe('creditMessage', () => {
  it('maps a 402 CREDIT_LIMIT to the clear message', () => {
    expect(isCreditLimit(e402({ code: 'CREDIT_LIMIT', error: CREDIT_LIMIT_MESSAGE }))).toBe(true);
    expect(creditMessage(e402({ code: 'CREDIT_LIMIT', error: CREDIT_LIMIT_MESSAGE }))).toBe('Credit limit reached, contact admin to add funds.');
  });
  it('falls back to the standard text when the body has none', () => {
    expect(creditMessage(e402({ code: 'CREDIT_LIMIT' }))).toBe(CREDIT_LIMIT_MESSAGE);
  });
  it('ignores any other error', () => {
    expect(creditMessage(e402({ code: 'SOMETHING_ELSE' }))).toBeNull();
    expect(creditMessage({ response: { status: 500, data: { code: 'CREDIT_LIMIT' } } })).toBeNull();
    expect(creditMessage(new Error('Network Error'))).toBeNull();
    expect(creditMessage(undefined)).toBeNull();
  });
  it('errorOrCredit gives the credit message first, then the server text, then the fallback', () => {
    expect(errorOrCredit(e402({ code: 'CREDIT_LIMIT', error: CREDIT_LIMIT_MESSAGE }), 'x')).toBe(CREDIT_LIMIT_MESSAGE);
    expect(errorOrCredit({ response: { status: 400, data: { error: 'Bad file' } } }, 'x')).toBe('Bad file');
    expect(errorOrCredit(new Error('n'), 'Fallback')).toBe('Fallback');
  });
});