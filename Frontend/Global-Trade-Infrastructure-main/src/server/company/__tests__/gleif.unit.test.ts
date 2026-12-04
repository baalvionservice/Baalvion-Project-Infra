import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import completions from '@/server/duty/__fixtures__/gleif-completions-tata-steel.json';
import records from '@/server/duty/__fixtures__/gleif-records-tata-steel.json';
import { checkCompany, comparableName, rankEntities } from '../gleif';
import { clearSourceCache } from '@/server/duty/http-cache';

describe('comparableName', () => {
  it('ignores case, punctuation and legal form', () => {
    expect(comparableName('TATA STEEL LIMITED')).toBe('tata steel');
    expect(comparableName('Tata Steel Ltd.')).toBe('tata steel');
    expect(comparableName('Sunrise Textiles Pvt. Ltd')).toBe('sunrise textiles');
  });
});

describe('rankEntities', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recs = (records as any).data;

  it('puts the exact active match first and marks it', () => {
    const r = rankEntities(recs, 'Tata Steel Ltd', 'IN');
    expect(r[0]).toMatchObject({ name: 'TATA STEEL LIMITED', country: 'IN', exactName: true, entityStatus: 'ACTIVE', leiStatus: 'ISSUED' });
    expect(r[0].url).toContain(r[0].lei);
    expect(r.filter((e) => e.exactName)).toHaveLength(1);
  });

  it('prefers the requested country among similar names', () => {
    const r = rankEntities(recs, 'Tata Steel UK', 'GB');
    expect(r[0].name).toBe('TATA STEEL UK LIMITED');
  });
});

describe('checkCompany', () => {
  beforeEach(() => clearSourceCache());
  afterEach(() => vi.unstubAllGlobals());

  it('looks names up and returns ranked register records', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      const body = url.includes('fuzzycompletions') ? completions : records;
      return new Response(JSON.stringify(body), { status: 200 });
    });
    const r = await checkCompany('Tata Steel Limited', 'IN');
    expect(r.matches[0].name).toBe('TATA STEEL LIMITED');
    expect(r.source.licence).toBe('CC0 1.0');
    expect(calls[1]).toMatch(/filter\[lei\]=/);
  });

  it('returns no matches when nothing is similar', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    expect((await checkCompany('Zzqx Nonexistent Trading')).matches).toEqual([]);
  });
});
