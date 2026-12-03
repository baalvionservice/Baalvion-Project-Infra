import { describe, expect, it } from 'vitest';
import { buildLlmsTxt } from './llms';
import { FAQ, FEATURES } from './site';

describe('llms.txt', () => {
  const txt = buildLlmsTxt();

  it('starts with the product name and one-line summary, as the format requires', () => {
    const lines = txt.split('\n');
    expect(lines[0]).toBe('# Baalvion Trade');
    expect(lines[2]).toMatch(/^> Baalvion Trade is a trade compliance/);
  });

  it('separates what is available from what is coming', () => {
    const [availablePart, comingPart] = txt.split('## Coming soon (not yet available)');
    for (const f of FEATURES) {
      expect(f.status === 'available' ? availablePart : comingPart).toContain(f.title);
    }
  });

  it('carries every FAQ answer and the launch prices', () => {
    for (const f of FAQ) expect(txt).toContain(f.question);
    expect(txt).toContain('Starter: $2,500 a year');
    expect(txt).toContain('Enterprise: From $15,000 a year');
    expect(txt).not.toContain('₹');
  });

  it('links to absolute URLs on the public site only', () => {
    const links = [...txt.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(10);
    for (const l of links) expect(l).toMatch(/^https?:\/\/[^/]+\/(platform|exporters|customs-brokers|developers|pricing|faq|about|contact|countries|ports|tariffs|fta|authorities|compare)?$/);
  });
});
