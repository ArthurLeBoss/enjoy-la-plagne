import { describe, expect, it } from 'vitest';
import { formatCode, normalizeCode, stayError, validPseudo } from './validation';

describe('validation du compte', () => {
  it('pseudo : 3 à 20 caractères sûrs', () => {
    expect(validPseudo('marie.v')).toBe(true);
    expect(validPseudo('ab')).toBe(false);
    expect(validPseudo('a'.repeat(21))).toBe(false);
    expect(validPseudo('marie v')).toBe(false);
    expect(validPseudo('<b>')).toBe(false);
  });
  it('séjour : ordre, passé, 3 semaines au plus', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    expect(stayError('2026-12-06', '2026-12-14', 21, now)).toBeNull();
    expect(stayError('2026-12-14', '2026-12-06', 21, now)).toBe('order');
    expect(stayError('2026-12-01', '2026-12-05', 21, now)).toBe('past');
    expect(stayError('2026-12-07', '2026-12-28', 21, now)).toBe('tooLong');
    expect(stayError('2026-12-07', '2026-12-27', 21, now)).toBeNull();
  });
  it('code : casse et espaces ignorés, affiché en 2 blocs', () => {
    expect(normalizeCode('abcd efgh')).toBe('ABCDEFGH');
    expect(normalizeCode('ABCD-EFGH')).toBe('ABCDEFGH');
    expect(formatCode('abcdefgh')).toBe('ABCD EFGH');
  });
});
