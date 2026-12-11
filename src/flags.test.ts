import { describe, expect, it, afterEach } from 'vitest';
import { isEnabled, setFlagOverrides } from './flags';

describe('drapeaux', () => {
  afterEach(() => setFlagOverrides({}));
  it('V1.5 et V2 sont éteints par défaut', () => {
    for (const f of ['v15English', 'v15Categories', 'v2Availability', 'v2Suggestions', 'v2Passkeys'] as const) {
      expect(isEnabled(f, {})).toBe(false);
    }
  });
  it("s'allument seulement avec la variable d'environnement", () => {
    expect(isEnabled('v15English', { VITE_FLAG_V15_ENGLISH: 'true' })).toBe(true);
    expect(isEnabled('v15English', { VITE_FLAG_V15_ENGLISH: 'false' })).toBe(false);
  });
});
