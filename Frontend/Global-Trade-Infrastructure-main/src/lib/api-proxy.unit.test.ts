import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { USER_ROLES, type UserRole } from '@/core/roles';
import { signIdentity } from '@/server/http/identity';
import { proxyToBackend } from './api-proxy';
import { GET as getOne, DELETE as deleteOne } from '@/app/api/v1/[entity]/[id]/route';

const PRINCIPAL = {
  actorId: 'u-proxy',
  actorRole: USER_ROLES.BUYER as UserRole,
  organizationId: '33333333-3333-3333-3333-333333333333',
};

const params = (entity: string, id: string) => ({ params: Promise.resolve({ entity, id }) });

describe('proxyToBackend', () => {
  beforeAll(() => {
    process.env.GATEWAY_SIGNING_SECRET ||= 'test_gateway_signing_secret_min_32_chars_long';
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects an anonymous caller without contacting the backend', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await proxyToBackend(new Request('http://localhost/api/v1/rfqs'), 'rfqs');
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a forged signature without contacting the backend', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const headers = signIdentity(PRINCIPAL);
    headers['x-identity-signature'] = headers['x-identity-signature'].replace(/.$/, (c) => (c === 'a' ? 'b' : 'a'));
    const res = await proxyToBackend(new Request('http://localhost/api/v1/rfqs', { headers }), 'rfqs');
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards a verified caller with the identity envelope and nothing else sensitive', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const headers = { ...signIdentity(PRINCIPAL), authorization: 'Bearer client-token', cookie: 'a=b' };
    const res = await proxyToBackend(new Request('http://localhost/api/v1/rfqs?page=2', { headers }), 'rfqs', 'r/1');
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/rfqs\/r%2F1\?page=2$/);
    expect(init.headers['x-identity-envelope']).toBe(headers['x-identity-envelope']);
    expect(init.headers.authorization).toBeUndefined();
    expect(init.headers.cookie).toBeUndefined();
  });

  it('does not reveal why the backend was unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND internal-host')));
    const res = await proxyToBackend(new Request('http://localhost/api/v1/rfqs', { headers: signIdentity(PRINCIPAL) }), 'rfqs');
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('internal-host');
  });

  it('protects the single-entity routes, which had no check of their own', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await getOne(new Request('http://localhost/api/v1/rfqs/1'), params('rfqs', '1'))).status).toBe(401);
    expect((await deleteOne(new Request('http://localhost/api/v1/rfqs/1', { method: 'DELETE' }), params('rfqs', '1'))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
