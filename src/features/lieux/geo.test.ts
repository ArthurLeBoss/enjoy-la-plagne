import { describe, expect, it } from 'vitest';
import { distanceKm, formatDistance, STATION } from './geo';

describe('distances', () => {
  it('distance entre Plagne Centre et Belle Plagne (environ 2 km)', () => {
    const d = distanceKm({ lat: 45.5056, lng: 6.6774 }, { lat: 45.5003, lng: 6.7006 });
    expect(d).toBeGreaterThan(1.7);
    expect(d).toBeLessThan(2.1);
  });
  it('affichage court', () => {
    expect(formatDistance(0.853)).toBe('850 m');
    expect(formatDistance(2.34)).toBe('2,3 km');
    expect(formatDistance(48.2)).toBe('48 km');
    expect(distanceKm(STATION, { lat: 45.764, lng: 4.8357 })).toBeGreaterThan(100); // Lyon
  });
});
