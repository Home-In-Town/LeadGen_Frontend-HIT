import { describe, it, expect } from 'vitest';
import { istToday, addDays, formatIst } from './ist';

describe('utils/ist', () => {
  it('istToday uses IST, not the device timezone', () => {
    expect(istToday(Date.parse('2026-12-23T18:29:00Z'))).toBe('2026-12-23');   // 23:59 IST
    expect(istToday(Date.parse('2026-12-23T18:30:00Z'))).toBe('2026-12-24');   // 00:00 IST
  });
  it('addDays across month/year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('formatIst styles and empty input', () => {
    const d = '2026-12-24T06:00:00Z';   // 11:30 IST
    expect(formatIst(d, 'time')).toMatch(/11:30\s?am/i);
    expect(formatIst(d, 'short')).toMatch(/24 Dec/);
    expect(formatIst(d, 'full')).toMatch(/2026/);
    expect(formatIst('')).toBe('');
    expect(formatIst('nope')).toBe('nope');
  });
});
