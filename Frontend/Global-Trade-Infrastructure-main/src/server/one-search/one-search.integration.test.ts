/**
 * @file server/one-search/one-search.integration.test.ts
 * @description The one-search API route end to end against real PostgreSQL: signed
 * identity, HS matching, trade agreements for the route, destination authorities and
 * the restricted-goods rule set. Official tariff and GLEIF calls are stubbed with saved
 * real responses, so the test never touches the network.
 */
import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from 'vitest';
import usRows from '../duty/__fixtures__/us-6302.21.json';
import gleifCompletions from '../duty/__fixtures__/gleif-completions-tata-steel.json';
import gleifRecords from '../duty/__fixtures__/gleif-records-tata-steel.json';
import { clearSourceCache } from '../duty/http-cache';
import { resetDatabase, seedOrganization, disconnect } from '../test/db';
import { gckbService, type KbActorContext } from '../services/gckb-service';
import { seedRestrictedGoodsBaseline } from '../rules/baseline';
import { signIdentity } from '../http/identity';
import { USER_ROLES } from '@/core/roles';
import { POST } from '@/app/api/one-search/route';
import type { OneSearchResult } from './one-search';

const GLOBAL: KbActorContext = { organizationId: null, actorId: 'kb-admin', actorRole: 'PLATFORM_ADMIN', source: 'test' };
const URL = 'http://localhost/api/one-search';

function signed(orgId: string, body: unknown): Request {
  const headers = signIdentity({ actorId: 'u-1', actorRole: USER_ROLES.SELLER, organizationId: orgId });
  return new Request(URL, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

async function call(orgId: string, body: unknown): Promise<{ status: number; data: OneSearchResult }> {
  const res = await POST(signed(orgId, body));
  const json = await res.json();
  return { status: res.status, data: json.data };
}

async function seedWorld() {
  await gckbService.create(GLOBAL, 'country', { name: 'India', code: 'IN', status: 'PUBLISHED', attributes: { alpha2: 'IN', alpha3: 'IND' } });
  await gckbService.create(GLOBAL, 'country', { name: 'United Arab Emirates', code: 'AE', status: 'PUBLISHED', attributes: { alpha2: 'AE', alpha3: 'ARE' } });
  await gckbService.create(GLOBAL, 'country', { name: 'United States', code: 'US', status: 'PUBLISHED', attributes: { alpha2: 'US', alpha3: 'USA' } });
  await gckbService.create(GLOBAL, 'trade_agreement', {
    name: 'India–UAE CEPA', code: 'IND-UAE-CEPA', status: 'PUBLISHED',
    attributes: { kind: 'FTA', memberCountryCodes: ['IND', 'ARE'], rulesOfOriginSummary: '40% regional value content.' },
  });
  await gckbService.create(GLOBAL, 'authority', {
    name: 'UAE Federal Customs Authority', code: 'AE-FCA', countryCode: 'AE', status: 'PUBLISHED',
    attributes: { kind: 'CUSTOMS', website: 'https://www.fca.gov.ae' },
  });
}

describe('one-search API (PostgreSQL)', () => {
  let org: string;

  beforeEach(async () => {
    await resetDatabase();
    org = await seedOrganization('Exporter');
    await seedWorld();
    await seedRestrictedGoodsBaseline();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    clearSourceCache();
  });
  afterAll(async () => {
    await disconnect();
  });

  it('answers a product and route on one call', async () => {
    const { status, data } = await call(org, { product: 'cotton bed linen', origin: 'in', destination: 'AE' });
    expect(status).toBe(200);
    expect(data.product.version).toBe('HS 2022');
    expect(data.product.selected?.code.startsWith('6302')).toBe(true);
    expect(data.route.origin?.name).toBe('India');
    expect(data.route.destination?.name).toBe('United Arab Emirates');
    expect(data.agreements.map((a) => a.recordKey)).toEqual(['IND-UAE-CEPA']);
    expect(data.destination.authorities.map((a) => a.name)).toEqual(['UAE Federal Customs Authority']);
    expect(data.restrictions?.decision).toBe('ALLOW');
    expect(data.duty.available).toBe(false);
    expect(data.documents.available).toBe(false);
  });

  it('flags a prohibited product through the restricted-goods rules', async () => {
    const { data } = await call(org, { product: 'ivory', hsCode: '0507.10', origin: 'IN', destination: 'AE' });
    expect(data.product.selected?.code).toBe('050710');
    expect(data.restrictions?.decision).toBe('DENY');
    expect(data.restrictions?.reasons.join(' ')).toMatch(/ivory/i);
  });

  it('shows no agreement for a route none of them covers', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });
    const { data } = await call(org, { product: 'steel screws', origin: 'IN', destination: 'US' });
    expect(data.agreements).toEqual([]);
    // The US tariff is wired in but unreachable here: say so, never guess a rate.
    expect(data.duty).toMatchObject({ available: true, result: null });
    expect(data.duty.error).toMatch(/did not answer/);
  });

  it('reads the official US tariff and checks the company register', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      const host = new globalThis.URL(url).hostname;
      const body = host === 'hts.usitc.gov' ? usRows : url.includes('fuzzycompletions') ? gleifCompletions : gleifRecords;
      return new Response(JSON.stringify(body), { status: 200 });
    });
    const { status, data } = await call(org, {
      product: 'cotton bed linen', hsCode: '6302.21', origin: 'IN', destination: 'US', party: 'Tata Steel Limited', partyCountry: 'IN',
    });
    expect(status).toBe(200);
    expect(data.duty.result?.destination).toBe('US');
    expect(data.duty.result?.lines.map((l) => l.standard)).toEqual(['11.9%', '20.9%', '2.5%', '6.7%']);
    expect(data.company?.result?.matches[0]).toMatchObject({ name: 'TATA STEEL LIMITED', exactName: true });
    expect(calls.some((u) => new globalThis.URL(u).hostname === 'api.gleif.org')).toBe(true);
  });

  it('skips the company check when no party is given', async () => {
    const { data } = await call(org, { product: 'rice', origin: 'IN', destination: 'AE' });
    expect(data.company).toBeNull();
  });

  it('rejects anonymous calls and bad input', async () => {
    const anon = await POST(new Request(URL, { method: 'POST', body: JSON.stringify({ product: 'rice', origin: 'IN', destination: 'AE' }) }));
    expect(anon.status).toBe(401);
    expect((await call(org, { product: 'rice', origin: 'India', destination: 'AE' })).status).toBe(400);
    expect((await call(org, { product: 'x', origin: 'IN', destination: 'AE' })).status).toBe(400);
  });
});
