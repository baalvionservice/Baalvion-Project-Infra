import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { brandForHost } = require('../../utils/brandFromOrigin');
const config = require('../../config/appConfig');

const target = (brand) => {
  const t = config.resetTargetFor(brand);
  return `${t.base}${t.path}`;
};

describe('where a password-reset link points', () => {
  it('sends accounts with no site to the central sign-in site, not to a page that does not exist', () => {
    expect(target(null)).toBe('https://auth.baalvion.com/reset-password');
    expect(target('baalvion')).toBe('https://auth.baalvion.com/reset-password');
  });

  it('sends brands without a reset page of their own to the central site, carrying the brand', () => {
    expect(target('research')).toBe('https://auth.baalvion.com/reset-password');
    expect(config.resetTargetFor('research').brandParam).toBe(true);
  });

  it('keeps media creators on the media site, which has the page', () => {
    expect(target('brand-connector')).toBe('https://media.baalvion.com/reset-password');
    expect(config.resetTargetFor('brand-connector').brandParam).toBe(false);
  });

  it('sends media staff back to the media admin console', () => {
    const t = config.resetTargetFor('media-admin');
    expect(`${t.base}${t.path}`).toBe('https://admin.media.baalvion.com/');
    expect(t.param).toBe('reset_token');
  });

  it('recognises the media admin console as its own site', () => {
    expect(brandForHost('admin.media.baalvion.com')).toBe('media-admin');
    expect(brandForHost('media.baalvion.com')).toBe('brand-connector');
    expect(brandForHost('admin.media.baalvion.com.evil.example')).not.toBe('media-admin');
  });
});
