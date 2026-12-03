import { describe, expect, it } from 'vitest';
import { APP_PLANS, API_PLANS, AUDIENCES, FAQ, FEATURES, ONE_LINER, formatPrice } from './site';
import { faqPageJsonLd, organizationJsonLd, softwareApplicationJsonLd, webSiteJsonLd } from '@/lib/seo';

describe('site content', () => {
  it('describes the product in one plain sentence', () => {
    expect(ONE_LINER).toMatch(/exporters, importers and customs brokers in any country/);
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
    for (const unreleased of ['one-search', 'kyc', 'duty', 'doc-generation', 'tracking', 'broker-workspace', 'api']) {
      expect(live).not.toContain(unreleased);
    }
  });

  it('prices plans per company in US dollars, starting at $2,500 a year', () => {
    expect(formatPrice({ priceUsd: 2500 })).toBe('$2,500');
    expect(formatPrice({ priceUsd: 15000 })).toBe('$15,000');
    expect(formatPrice({ priceUsd: 0 })).toBe('$0');
    expect(formatPrice({ priceUsd: null })).toBe('Custom');
    const starter = APP_PLANS.find((p) => p.name === 'Starter');
    expect(starter).toMatchObject({ priceUsd: 2500, period: 'year' });
    expect([...APP_PLANS, ...API_PLANS].every((p) => p.priceUsd === null || p.priceUsd >= 0)).toBe(true);
  });

  it('keeps the FAQ price answer in step with the plans', () => {
    const priceAnswer = FAQ.find((f) => f.question === 'How much does Baalvion Trade cost?')?.answer ?? '';
    for (const p of APP_PLANS.filter((x) => x.priceUsd)) expect(priceAnswer).toContain(formatPrice(p));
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

  it('offers the app in USD from free up to the Enterprise starting price', () => {
    const app = softwareApplicationJsonLd();
    expect(app.offers.priceCurrency).toBe('USD');
    expect(app.offers.lowPrice).toBe('0');
    expect(app.offers.highPrice).toBe('15000');
  });

  it('describes the organisation with the product summary and no fake search box', () => {
    expect(organizationJsonLd().description).toMatch(/exporters/i);
    expect(JSON.stringify(webSiteJsonLd())).not.toContain('SearchAction');
  });
});
