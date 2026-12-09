import { describe, expect, it } from 'vitest';
import { signIdentity } from '@/server/http/identity';
import { USER_ROLES } from '@/core/roles';
import { GET } from './route';

const ORG = '7d4c2b1a-0000-4000-8000-00000000a001';
const signed = (qs: string) =>
  new Request(`http://localhost/api/hs/search?${qs}`, {
    headers: signIdentity({ actorId: 'u-1', actorRole: USER_ROLES.SELLER, organizationId: ORG }),
  });

describe('GET /api/hs/search', () => {
  it('returns matches from the full HS list for a signed-in user', async () => {
    const res = await GET(signed('q=roasted%20coffee&limit=3'));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.version).toBe('HS 2022');
    expect(data.matches).toHaveLength(3);
    expect(data.matches.every((m: { chapter: { code: string } }) => m.chapter.code === '09')).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/duty|rate/i);
  });

  it('finds a code typed with a dot', async () => {
    const { data } = await (await GET(signed('q=0901.21'))).json();
    expect(data.matches[0].code).toBe('090121');
  });

  it('refuses anonymous calls and bad input', async () => {
    expect((await GET(new Request('http://localhost/api/hs/search?q=coffee'))).status).toBe(401);
    expect((await GET(signed('q=x'))).status).toBe(400);
    expect((await GET(signed('q=coffee&limit=50'))).status).toBe(400);
  });
});
