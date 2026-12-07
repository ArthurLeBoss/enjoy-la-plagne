import { describe, expect, it } from 'vitest';
import { addDays, dateRange, formatTime, localDay, relativeDay, zonedToUtc } from './dates';

describe('dates à La Plagne', () => {
  it('convertit une heure de Paris en UTC, été comme hiver', () => {
    expect(zonedToUtc('2026-12-07', '19:00').toISOString()).toBe('2026-12-07T18:00:00.000Z');
    expect(zonedToUtc('2026-07-07', '19:00').toISOString()).toBe('2026-07-07T17:00:00.000Z');
  });
  it('formate les heures comme les maquettes', () => {
    expect(formatTime('2026-12-07T18:00:00Z')).toBe('19h00');
    expect(formatTime('2026-12-08T07:30:00Z')).toBe('8h30');
  });
  it('le jour local bascule à minuit à Paris, pas en UTC', () => {
    expect(localDay('2026-12-07T23:30:00Z')).toBe('2026-12-08');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('aujourd’hui, demain, hier', () => {
    const now = new Date('2026-12-07T15:42:00Z');
    expect(relativeDay('2026-12-07T18:00:00Z', now)).toBe('today');
    expect(relativeDay('2026-12-08T07:30:00Z', now)).toBe('tomorrow');
    expect(relativeDay('2026-12-06T07:30:00Z', now)).toBe('yesterday');
  });
  it('filtre « Demain » : de minuit à minuit', () => {
    const r = dateRange('tomorrow', new Date('2026-12-07T15:42:00Z'));
    expect(r.from.toISOString()).toBe('2026-12-07T23:00:00.000Z');
    expect(r.to?.toISOString()).toBe('2026-12-08T23:00:00.000Z');
  });
});
