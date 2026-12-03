import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const forecast = vi.fn();
vi.mock('@/services/predictive-delay-service', () => ({
  predictiveDelayService: { forecastShipmentDelay: (id: string) => forecast(id) },
}));
vi.mock('@/services/observability-service', () => ({
  logger: { error: vi.fn(), info: vi.fn() },
}));

import { USER_ROLES, type UserRole } from '@/core/roles';
import { signIdentity, type Principal } from '@/server/http/identity';
import { GET } from './route';

const URL_BASE = 'http://localhost/api/v1/intelligence/delay-prediction';

function principal(actorId: string): Principal {
  return {
    actorId,
    actorRole: USER_ROLES.BUYER as UserRole,
    organizationId: '22222222-2222-2222-2222-222222222222',
  };
}

function signedRequest(query: string, actorId = 'u-delay-1'): Request {
  return new Request(`${URL_BASE}${query}`, { headers: signIdentity(principal(actorId)) });
}

describe('GET /api/v1/intelligence/delay-prediction', () => {
  beforeAll(() => {
    process.env.GATEWAY_SIGNING_SECRET ||= 'test_gateway_signing_secret_min_32_chars_long';
  });
  beforeEach(() => {
    forecast.mockReset();
    forecast.mockResolvedValue({ expectedDelayHours: 6 });
  });

  it('rejects an anonymous caller without running the AI model', async () => {
    const res = await GET(new Request(`${URL_BASE}?shipmentId=s-1`));
    expect(res.status).toBe(401);
    expect(forecast).not.toHaveBeenCalled();
  });

  it('rejects a forged identity header', async () => {
    const headers = signIdentity(principal('u-forged'));
    headers['x-identity-signature'] = headers['x-identity-signature'].replace(/.$/, (c) => (c === 'a' ? 'b' : 'a'));
    const res = await GET(new Request(`${URL_BASE}?shipmentId=s-1`, { headers }));
    expect(res.status).toBe(401);
    expect(forecast).not.toHaveBeenCalled();
  });

  it('asks a signed-in caller for a shipmentId', async () => {
    const res = await GET(signedRequest('', 'u-delay-missing'));
    expect(res.status).toBe(400);
    expect(forecast).not.toHaveBeenCalled();
  });

  it('returns the forecast for a signed-in caller', async () => {
    const res = await GET(signedRequest('?shipmentId=s-42', 'u-delay-ok'));
    expect(res.status).toBe(200);
    expect(forecast).toHaveBeenCalledWith('s-42');
    expect((await res.json()).data).toEqual({ expectedDelayHours: 6 });
  });

  it('hides internal errors from the caller', async () => {
    forecast.mockRejectedValueOnce(new Error('model quota exceeded: key abc'));
    const res = await GET(signedRequest('?shipmentId=s-1', 'u-delay-err'));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('quota');
  });

  it('rate-limits each user to 10 forecasts a minute', async () => {
    for (let i = 0; i < 10; i++) {
      expect((await GET(signedRequest('?shipmentId=s-1', 'u-delay-burst'))).status).toBe(200);
    }
    expect((await GET(signedRequest('?shipmentId=s-1', 'u-delay-burst'))).status).toBe(429);
    // Another user is unaffected.
    expect((await GET(signedRequest('?shipmentId=s-1', 'u-delay-other'))).status).toBe(200);
  });
});
