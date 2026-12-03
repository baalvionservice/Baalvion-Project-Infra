import { describe, expect, it } from 'vitest';
import { APP_PLANS, API_PLANS, AUDIENCES, FAQ, FEATURES, ONE_LINER, formatInr } from './site';
import { faqPageJsonLd, organizationJsonLd, softwareApplicationJsonLd, webSiteJsonLd } from '@/lib/seo';

describe('site content', () => {
  it('describes the product in one plain sentence', () => {
    expect(ONE_LINER).toMatch(/Indian exporters/);
    expect(ONE_LINER.length).toBeLessThan(300);
  });

  it('gives every feature a status and at least one audience', () => {
    const ids = new Set<string>();
    for (const f of FEATURES) {
      expect(['available', 'coming']).toContain(f.status);
      expect(f.audiences.length).toBeGreaterThan(0);
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
    }
  });

  it('does not claim unreleased capabilities are available', () => {
    const live = FEATURES.filter((f) => f.status === 'available').map((f) => f.id);
    for (const unreleased of ['kyc', 'duty', 'doc-generation', 'tracking', 'broker-workspace', 'api']) {
      expect(live).not.toContain(unreleased);
    }
  });

  it('prices plans in rupees', () => {
    expect(formatInr(2999)).toBe('₹2,999');
    expect(formatInr(19999)).toBe('₹19,999');
    expect(formatInr(0)).toBe('₹0');
    expect(formatInr(null)).toBe('Custom');
    expect([...APP_PLANS, ...API_PLANS].every((p) => p.priceInr === null || p.priceInr >= 0)).toBe(true);
  });

  it('routes each audience to its own page', () => {
    expect(AUDIENCES.map((a) => a.path)).toEqual(['/exporters', '/customs-brokers', '/developers']);
  });
});

describe('structured data', () => {
  it('mirrors the visible FAQ exactly', () => {
    const ld = faqPageJsonLd(FAQ);
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(FAQ.length);
    expect(ld.mainEntity[0].acceptedAnswer.text).toBe(FAQ[0].answer);
  });

  it('offers the app in INR, never the old USD price', () => {
    const app = softwareApplicationJsonLd();
    expect(app.offers.priceCurrency).toBe('INR');
    expect(app.offers.lowPrice).toBe('0');
    expect(JSON.stringify(app)).not.toContain('USD');
  });

  it('describes the organisation with the product summary and no fake search box', () => {
    expect(organizationJsonLd().description).toMatch(/exporters/i);
    expect(JSON.stringify(webSiteJsonLd())).not.toContain('SearchAction');
  });
});
