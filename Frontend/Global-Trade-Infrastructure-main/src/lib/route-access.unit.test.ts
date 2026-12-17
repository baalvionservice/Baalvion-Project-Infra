import { describe, expect, it } from 'vitest';
import { skipsSessionRehydration } from './route-access';

describe('session rehydration', () => {
  it('is skipped for public marketing pages', () => {
    for (const path of ['/', '/platform', '/pricing', '/onboard/banking']) {
      expect(skipsSessionRehydration(path), path).toBe(true);
    }
  });

  it('runs for the staff organization queue under /platform', () => {
    for (const path of ['/platform/organizations', '/platform/organizations/abc']) {
      expect(skipsSessionRehydration(path), path).toBe(false);
    }
  });
});
