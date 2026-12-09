import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('./client', () => ({ authClient: { post: (...a: unknown[]) => post(...a), get: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

import { authApi } from './auth';
import { isMfaChallenge } from '@/lib/types/auth.types';

const reply = (data: unknown) => post.mockResolvedValueOnce({ data: { success: true, data } });
const session = { accessToken: 'a.b.c', expiresAt: new Date(Date.now() + 900_000).toISOString(), user: { id: '7', orgId: null, email: 'x@example.test', role: 'super_admin', status: 'active', mfaEnabled: true, emailVerified: true } };
const login = () => authApi.login({ email: 'x@example.test', password: 'p' }).then((r) => r.data.data);

describe('sign-in with a second step', () => {
  beforeEach(() => post.mockReset());

  it('keeps the plain sign-in working', async () => {
    reply(session);
    const out = await login();
    expect(isMfaChallenge(out)).toBe(false);
    expect(out).toMatchObject({ accessToken: 'a.b.c', user: { id: 7, role: 'super_admin' } });
  });

  it('turns an "enter your code" reply into a challenge instead of failing', async () => {
    reply({ mfa_required: true, challengeToken: 'ch1' });
    expect(await login()).toEqual({ mfaStep: 'verify', challengeToken: 'ch1' });
  });

  it('turns a "set up your authenticator" reply into an enrolment challenge', async () => {
    reply({ mfa_enrollment_required: true, challengeToken: 'ch2' });
    expect(await login()).toEqual({ mfaStep: 'enroll', challengeToken: 'ch2' });
  });

  it('never accepts a reply that has neither a session nor a challenge', async () => {
    reply({});
    await expect(login()).rejects.toThrow(/no session/);
    reply({ mfa_required: true });
    await expect(login()).rejects.toThrow(/second step/);
  });

  it('sends the code to the public challenge route, not the signed-in setup route', async () => {
    reply(session);
    await authApi.mfaChallenge({ challengeToken: 'ch1', code: '123456' });
    expect(post).toHaveBeenCalledWith('/mfa/challenge', { challengeToken: 'ch1', code: '123456' });
  });

  it('uses the enrolment routes for first-time setup', async () => {
    reply({ qrCodeUrl: 'data:,', secret: 'S' });
    await authApi.mfaEnrollStart('ch2');
    reply(session);
    const done = await authApi.mfaEnroll({ challengeToken: 'ch2', code: '654321' });
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/mfa/enroll/start', '/mfa/enroll']);
    expect(done.data.data.accessToken).toBe('a.b.c');
  });
});
