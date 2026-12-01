import { describe, it, expect } from 'vitest';
import {
  MICRO, afterBalance, formatMicro, formatRate, formatRupees, ledgerChangeMicro, microToRupees, newRequestId, rateText, rupeesToMicro,
} from './format';
describe('rupee and micro conversion', () => {
  it('converts a plain amount with up to 2 decimals to micro-INR', () => {
    expect(rupeesToMicro('100')).toBe(100 * MICRO);
    expect(rupeesToMicro('12.34')).toBe(12340000);
    expect(rupeesToMicro('0.5')).toBe(500000);
    expect(rupeesToMicro(7)).toBe(7 * MICRO);
  });
  it('rejects anything else, exactly like the server', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1e3', '1,000', ' ', null, undefined, '1.', '.5']) expect(rupeesToMicro(bad)).toBeNull();
  });
  it('rounds micro to paise for display only', () => {
    expect(microToRupees(12345678)).toBe(12.35);
    expect(microToRupees(1)).toBe(0);
    expect(microToRupees(undefined)).toBe(0);
    expect(microToRupees(-1500000)).toBe(-1.5);
  });
  it('a round trip never drifts by a paisa', () => {
    for (const s of ['0.01', '0.10', '99.99', '1234.56']) expect(microToRupees(rupeesToMicro(s))).toBe(Number(s));
  });
});
describe('money and rate text', () => {
  it('money is always 2 decimals with Indian grouping', () => {
    expect(formatRupees(0)).toBe('Rs 0.00');
    expect(formatRupees(1234567.5)).toBe('Rs 12,34,567.50');
    expect(formatRupees(-25)).toBe('-Rs 25.00');
    expect(formatMicro(100000000)).toBe('Rs 100.00');
    expect(formatMicro(-12500000)).toBe('-Rs 12.50');
  });
  it('rates show 2 decimals, up to 4 when needed', () => {
    expect(formatRate(6)).toBe('Rs 6.00');
    expect(formatRate(1.25)).toBe('Rs 1.25');
    expect(formatRate(0.0035)).toBe('Rs 0.0035');
    expect(formatRate(0.035)).toBe('Rs 0.035');
    expect(formatRate(-0.5)).toBe('-Rs 0.50');
    expect(formatRate(null)).toBe('-');
    expect(formatRate(NaN)).toBe('-');
  });
  it('AI token rates show in and out', () => {
    expect(rateText({ in: 10, out: 40.5 })).toBe('in Rs 10.00 / out Rs 40.50');
    expect(rateText(null)).toBe('-');
  });
});
describe('funds arithmetic and request ids', () => {
  it('computes the balance after an add or a reduce', () => {
    expect(afterBalance(50 * MICRO, 'add', 25 * MICRO)).toBe(75 * MICRO);
    expect(afterBalance(10 * MICRO, 'reduce', 25 * MICRO)).toBe(-15 * MICRO);
  });
  it('makes a UUID the server accepts (version 1-8, variant 8-b)', () => {
    const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (let i = 0; i < 20; i += 1) expect(newRequestId()).toMatch(re);
    expect(newRequestId()).not.toBe(newRequestId());
  });
  it('signs a ledger row: funds in are +, usage is -', () => {
    expect(ledgerChangeMicro({ type: 'topup', paidDelta: 5 * MICRO, demoDelta: 0, amountMicro: 5 * MICRO })).toBe(5 * MICRO);
    expect(ledgerChangeMicro({ type: 'reduction', paidDelta: -2 * MICRO, amountMicro: 2 * MICRO })).toBe(-2 * MICRO);
    expect(ledgerChangeMicro({ type: 'usage', paidDelta: 0, demoDelta: 0, amountMicro: 3 * MICRO })).toBe(-3 * MICRO);
    expect(ledgerChangeMicro({ type: 'usage_reversal', amountMicro: 3 * MICRO })).toBe(3 * MICRO);
  });
});