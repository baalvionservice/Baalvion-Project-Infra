import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { brandEmail } = require('../../utils/brandEmail');
const { accountName, senderName } = require('../../utils/accountName');

describe('Control The Market account emails', () => {
  const url = 'https://controlthemarket.com/verify-email?token=abc123';

  it('carries the product name, not only Baalvion', () => {
    expect(accountName('ctm')).toBe('Control The Market');
    expect(senderName('ctm')).toBe('Control The Market');
    const mail = brandEmail('ctm', 'verify', url);
    expect(mail.subject).toBe('Confirm your email for Control The Market');
    expect(mail.html).toContain('Powered by Baalvion');
    expect(mail.html).toContain(`href="${url}"`);
    expect(mail.text).toContain(url);
  });

  it('has its own password reset message', () => {
    expect(brandEmail('ctm', 'reset', url).subject).toBe('Reset your Control The Market password');
  });

  it('cannot be broken out of by the link', () => {
    expect(brandEmail('ctm', 'verify', 'https://x.test/"><script>').html).not.toContain('<script>');
  });

  it('leaves every other product as it was', () => {
    for (const brand of ['baalvion', 'research', 'rankdesk', 'brand-connector', 'constructor', undefined]) {
      expect(brandEmail(brand, 'verify', url)).toBeNull();
    }
  });
});
