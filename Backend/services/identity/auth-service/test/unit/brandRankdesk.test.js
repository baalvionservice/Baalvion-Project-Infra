import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { brandForHost } = require('../../utils/brandFromOrigin');
const { accountName } = require('../../utils/accountName');

describe('RankDesk emails carry the product name', () => {
  it('is recognised by its address', () => {
    expect(brandForHost('seo.baalvion.com')).toBe('rankdesk');
    expect(brandForHost('seo.baalvion.com.evil.example')).not.toBe('rankdesk');
  });
  it('names the product in the subject line', () => {
    expect(accountName('rankdesk')).toBe('Baalvion RankDesk');
    expect(`Verify your ${accountName('rankdesk')} account`).toBe('Verify your Baalvion RankDesk account');
  });
  it('leaves the other products as they were', () => {
    expect(accountName('research')).toBe('Baalvion Research');
    expect(accountName('brand-connector')).toBe('Baalvion Media');
    expect(accountName('baalvion')).toBe('Baalvion');
    expect(accountName(undefined)).toBe('Baalvion');
  });
});
