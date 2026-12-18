/**
 * Thin client for the same-origin auth BFF (/auth-bff/* → auth-service /v1/auth/*). All calls are
 * first-party with credentials so the auth-service refresh cookie is set on the shared
 * .baalvion.com domain (cross-subdomain SSO).
 */
export interface ApiError {
  code: string;
  message: string;
}

export interface RequestOtpResult {
  sentTo: string;
  expiresAt: string;
  resendAvailableInSeconds: number;
  resendsRemaining: number;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  initials: string;
  avatarUrl: string | null;
}

export interface VerifyOtpResult {
  accessToken: string;
  user: AuthUser;
  expiresAt: string;
  isNewUser: boolean;
}

/** The auth-service envelope: { success, data, error }. Throws an ApiError on failure. */
async function call<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/auth-bff/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });
  } catch {
    throw { code: 'NETWORK', message: 'Network error. Check your connection and try again.' } as ApiError;
  }

  let json: { success?: boolean; data?: T; error?: { code?: string; message?: string } } = {};
  try {
    json = await res.json();
  } catch {
    /* non-JSON response */
  }

  if (!res.ok || json.success === false) {
    throw {
      code: json.error?.code || `HTTP_${res.status}`,
      message: json.error?.message || 'Something went wrong. Please try again.',
    } as ApiError;
  }
  return json.data as T;
}

export function requestEmailOtp(input: {
  firstName: string;
  lastName: string;
  email: string;
  captchaToken?: string;
}): Promise<RequestOtpResult> {
  return call<RequestOtpResult>('email/otp/request', input);
}

export function verifyEmailOtp(input: { email: string; code: string }): Promise<VerifyOtpResult> {
  return call<VerifyOtpResult>('email/otp/verify', input);
}

/** Confirms an email address with the one-time link sent at sign-up. */
export function verifyEmail(input: { token: string }): Promise<unknown> {
  return call<unknown>('verify-email', input);
}

/** Sets a new password from the one-time link in the reset email. */
export function resetPassword(input: { token: string; newPassword: string }): Promise<{ message: string }> {
  return call<{ message: string }>('reset-password', input);
}
