import { describe, it, expect } from 'vitest';
import { formatWaitHinglish, metaLimitText, isMetaLimitCode, computeServiceWindow } from './waDelivery';

const NOW = new Date('2026-12-02T10:00:00Z');
const H = 3600e3;
const at = (ms) => new Date(NOW.getTime() + ms);

describe('formatWaitHinglish', () => {
  it.each([
    [30 * 60e3, '30 minute'],
    [5 * H, '5 ghante'],
    [24 * H, '1 din'],
    [52 * H, '2 din 4 ghante'],
    [72 * H, '3 din'],
  ])('%i ms -> %s', (ms, text) => expect(formatWaitHinglish(ms)).toBe(text));

  it('never says 0 for a bad or past value', () => {
    expect(formatWaitHinglish(0)).toBe('kuch der');
    expect(formatWaitHinglish(-5)).toBe('kuch der');
    expect(formatWaitHinglish(NaN)).toBe('kuch der');
  });
});

describe('metaLimitText (131049)', () => {
  it('says when the next attempt is possible', () => {
    expect(metaLimitText(at(24 * H), NOW)).toBe('Meta ne is user ke liye marketing messages limit kiye, 1 din baad dobara try hoga');
    expect(metaLimitText(at(9 * H).toISOString(), NOW)).toBe('Meta ne is user ke liye marketing messages limit kiye, 9 ghante baad dobara try hoga');
  });

  it('a time in the past or no time: the default 24 h wait', () => {
    expect(metaLimitText(at(-H), NOW)).toBe('Meta ne is user ke liye marketing messages limit kiye, 1 din baad dobara try hoga');
    expect(metaLimitText(null, NOW)).toBe('Meta ne is user ke liye marketing messages limit kiye, 1 din baad dobara try hoga');
  });

  it('knows the Meta limit codes', () => {
    expect(isMetaLimitCode(131049)).toBe(true);
    expect(isMetaLimitCode('130472')).toBe(true);
    expect(isMetaLimitCode(131047)).toBe(false);
  });
});

describe('computeServiceWindow (24 h)', () => {
  it('lead wrote 3 h ago: open, closes in 21 h', () => {
    const w = computeServiceWindow({ messages: [{ sender: 'lead', createdAt: at(-3 * H) }, { sender: 'agent', createdAt: at(-H) }], now: NOW });
    expect(w.open).toBe(true);
    expect(w.closesAt.getTime()).toBe(at(21 * H).getTime());
  });

  it('lead wrote 30 h ago: closed (templates only)', () => {
    expect(computeServiceWindow({ messages: [{ sender: 'lead', createdAt: at(-30 * H) }], now: NOW })).toMatchObject({ open: false, known: true });
  });

  it('lead never wrote: CLOSED, not "open" as before (that offered free text that WhatsApp refused)', () => {
    expect(computeServiceWindow({ messages: [{ sender: 'agent', createdAt: at(-H) }], now: NOW })).toMatchObject({ open: false, known: true });
    expect(computeServiceWindow({ serverWindow: { open: false, closesAt: null }, messages: [], now: NOW })).toMatchObject({ open: false, known: true });
  });

  it('older pages without the lead message: the server window decides', () => {
    expect(computeServiceWindow({ serverWindow: { open: true, closesAt: at(5 * H) }, messages: [{ sender: 'agent', createdAt: at(-H) }], now: NOW }).open).toBe(true);
    expect(computeServiceWindow({ serverWindow: { open: true, closesAt: at(-H) }, messages: [], now: NOW }).open).toBe(false);
  });

  it('a fresh reply in the list beats a stale server window', () => {
    const w = computeServiceWindow({ serverWindow: { open: false }, messages: [{ sender: 'lead', createdAt: at(-60e3) }], now: NOW });
    expect(w.open).toBe(true);
  });

  it('nothing loaded yet: unknown (no banner)', () => {
    expect(computeServiceWindow({ messages: [], now: NOW })).toMatchObject({ open: true, known: false });
  });
});
