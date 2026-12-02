import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { brandForHost } = require('../../utils/brandFromOrigin');

describe('the research site is its own brand', () => {
  it('is recognised by its address, so its emails link back to it', () => {
    expect(brandForHost('research.baalvion.com')).toBe('research');
    expect(brandForHost('RESEARCH.baalvion.com')).toBe('research');
  });
  it('does not capture look-alike addresses', () => {
    expect(brandForHost('research.baalvion.com.evil.example')).not.toBe('research');
    expect(brandForHost('myresearch.baalvion.com')).not.toBe('research');
  });
  it('leaves the other products as they were', () => {
    expect(brandForHost('ai.baalvion.com')).toBe('ai');
    expect(brandForHost('media.baalvion.com')).toBe('brand-connector');
  });
});
