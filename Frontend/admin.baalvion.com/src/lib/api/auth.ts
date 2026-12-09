import { authClient } from './client';
import { useAuthStore } from '@/lib/store/authStore';
import { decodeJwtClaims } from '@/lib/utils/jwt';
import { roleLevel } from '@/lib/authz/hierarchy';
import type {
  LoginPayload,
  RegisterPayload,
  LoginResponse,
  AuthUser,
  MfaVerifyPayload,
  MfaEnrollmentSetup,
  LoginOutcome,
  RefreshResponse,
  ForgotPasswordPayload,
  ResetPasswordPayload,
} from '@/lib/types/auth.types';
import type { ApiResponse } from '@/lib/types/common.types';
import type { OrgSummary } from '@/lib/types/organization.types';

// Backend returns a different shape — normalize here so the rest of the app is unchanged

interface BackendUser {
  id: string | number;
  orgId: string | null;
  email: string;
  // auth-service returns `fullName`; tolerate legacy `name` too.
  fullName?: string;
  name?: string;
  avatarUrl?: string | null;
  role: string;
  /** auth-service may send the canonical roles[]; tolerate its absence on older tokens. */
  roles?: string[];
  status: string;
  mfaEnabled: boolean;
  emailVerified: boolean;
}

interface BackendLoginData {
  // Second-step replies carry these instead of a session.
  mfa_required?: boolean;
  mfa_enrollment_required?: boolean;
  challengeToken?: string;
  // auth-service returns `accessToken`; tolerate legacy `token` too.
  accessToken?: string;
  token?: string;
  refreshToken?: string;
  user: BackendUser;
  expiresAt?: string;
}

/**
 * Highest-authority role in a list, per auth-node's hierarchy. Picking roles[0] (the previous
 * behaviour) dropped real authority whenever the token happened to list a lower role first —
 * a user carrying ['cms_author','admin'] lost admin and watched the sidebar collapse.
 * Roles outside the hierarchy score -1, so a known role always wins over an unmapped one.
 */
const highestRole = (roles: string[], fallback: string): AuthUser['role'] => {
  if (!roles.length) return fallback as AuthUser['role'];
  const best = roles.reduce((a, b) => (roleLevel(b) > roleLevel(a) ? b : a));
  // All roles unmapped → keep whatever the caller had rather than inventing authority.
  return (roleLevel(best) >= 0 ? best : (fallback ?? best)) as AuthUser['role'];
};

const toAuthUser = (raw: BackendUser): AuthUser => {
  const roles = (raw.roles?.length ? raw.roles : raw.role ? [raw.role] : []) as string[];
  return {
    id: Number(raw.id),
    email: raw.email,
    fullName: raw.fullName ?? raw.name ?? '',
    avatarUrl: raw.avatarUrl ?? null,
    status: raw.status as AuthUser['status'],
    emailVerifiedAt: raw.emailVerified ? new Date().toISOString() : null,
    mfaEnabled: raw.mfaEnabled,
    role: highestRole(roles, raw.role),
    roles: roles as AuthUser['roles'],
    orgId: raw.orgId,
    permissions: [],
    sessionId: '',
    createdAt: new Date().toISOString(),
  };
};

const toExpiresIn = (expiresAt?: string): number => {
  if (!expiresAt) return 900;
  return Math.max(60, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
};

/**
 * The `/me` profile endpoint returns identity fields but omits authorization claims
 * (`role`, `orgId`, `permissions`). Those claims live in the access token, which is the
 * source of truth for authz. Recover them from the token so role-gated UI (e.g. the
 * sidebar nav) renders correctly after a silent session restore on page reload.
 */
const enrichFromToken = (user: AuthUser): AuthUser => {
  const claims = decodeJwtClaims(useAuthStore.getState().accessToken);
  if (!claims) return user;

  // Prefer the token's full roles[] — it is what the backend enforces against.
  const roles = (
    user.roles?.length
      ? user.roles
      : claims.roles?.length
        ? claims.roles
        : claims.role
          ? [claims.role]
          : user.role
            ? [user.role]
            : []
  ) as AuthUser['roles'];

  return {
    ...user,
    roles,
    role: highestRole(roles, user.role ?? (claims.role as string)),
    orgId: user.orgId ?? claims.org_id ?? null,
    permissions: user.permissions.length ? user.permissions : (claims.permissions ?? []),
    sessionId: user.sessionId || (claims.sid ?? ''),
  };
};

/** A finished sign-in. Refuses a reply with no session rather than storing an empty one. */
const toSession = (raw: BackendLoginData): LoginResponse => {
  const accessToken = raw.accessToken ?? raw.token ?? '';
  if (!accessToken || !raw.user) throw new Error('Sign-in failed: the server returned no session. Please try again.');
  return { user: toAuthUser(raw.user), accessToken, expiresIn: toExpiresIn(raw.expiresAt), org: null };
};

const toLoginOutcome = (raw: BackendLoginData): LoginOutcome => {
  if (raw.mfa_required || raw.mfa_enrollment_required) {
    if (!raw.challengeToken) throw new Error('Sign-in needs a second step, but the server did not start one. Please try again.');
    return { mfaStep: raw.mfa_required ? 'verify' : 'enroll', challengeToken: raw.challengeToken };
  }
  return toSession(raw);
};

const sessionResponse = async (path: string, body: unknown) => {
  const res = await authClient.post<ApiResponse<BackendLoginData>>(path, body);
  return { ...res, data: { ...res.data, data: toSession(res.data.data) } } as typeof res & {
    data: ApiResponse<LoginResponse>;
  };
};

export const authApi = {
  login: async (payload: LoginPayload) => {
    const res = await authClient.post<ApiResponse<BackendLoginData>>('/login', payload);
    return { ...res, data: { ...res.data, data: toLoginOutcome(res.data.data) } } as typeof res & {
      data: ApiResponse<LoginOutcome>;
    };
  },

  register: async (payload: RegisterPayload) => {
    const res = await authClient.post<ApiResponse<BackendLoginData>>('/register', payload);
    const raw = res.data.data;
    const normalized: LoginResponse = {
      user: toAuthUser(raw.user),
      accessToken: raw.accessToken ?? raw.token ?? '',
      expiresIn: toExpiresIn(raw.expiresAt),
      org: null,
    };
    return { ...res, data: { ...res.data, data: normalized } } as typeof res & {
      data: ApiResponse<LoginResponse>;
    };
  },

  logout: () => authClient.post<ApiResponse<void>>('/logout'),

  refresh: async () => {
    const res = await authClient.post<ApiResponse<BackendLoginData>>('/refresh');
    const raw = res.data.data;
    const normalized: RefreshResponse = {
      accessToken: raw.accessToken ?? raw.token ?? '',
      expiresIn: toExpiresIn(raw.expiresAt),
    };
    return { ...res, data: { ...res.data, data: normalized } } as typeof res & {
      data: ApiResponse<RefreshResponse>;
    };
  },

  me: async () => {
    const res = await authClient.get<ApiResponse<BackendUser>>('/me');
    const normalized = enrichFromToken(toAuthUser(res.data.data));
    return { ...res, data: { ...res.data, data: normalized } } as typeof res & {
      data: ApiResponse<AuthUser>;
    };
  },

  updateMe: (payload: Partial<Pick<AuthUser, 'fullName' | 'avatarUrl'>>) =>
    authClient.patch<ApiResponse<AuthUser>>('/me', payload),

  /** Second step of sign-in for an account that already has an authenticator. */
  mfaChallenge: ({ challengeToken, code }: MfaVerifyPayload) =>
    sessionResponse('/mfa/challenge', { challengeToken, code }),

  /** First-time setup demanded at sign-in: fetch the QR code. Nothing is enabled yet. */
  mfaEnrollStart: (challengeToken: string) =>
    authClient.post<ApiResponse<MfaEnrollmentSetup>>('/mfa/enroll/start', { challengeToken }),

  /** Prove the authenticator works; the server then switches MFA on and signs the user in. */
  mfaEnroll: ({ challengeToken, code }: MfaVerifyPayload) =>
    sessionResponse('/mfa/enroll', { challengeToken, code }),

  /** Start authenticator-app setup. Nothing is enabled until `mfaConfirm` succeeds with a real code. */
  mfaSetupStart: () =>
    authClient.post<ApiResponse<MfaEnrollmentSetup>>('/mfa/enable'),

  /** Finish setup by proving the authenticator works. Only then is two-step sign-in switched on. */
  mfaConfirm: (code: string) => authClient.post<ApiResponse<{ message: string }>>('/mfa/verify', { code }),

  mfaDisable: (code: string) =>
    authClient.delete<ApiResponse<void>>('/mfa/disable', { data: { code } }),

  forgotPassword: (payload: ForgotPasswordPayload) =>
    authClient.post<ApiResponse<void>>('/forgot-password', payload),

  resetPassword: (payload: ResetPasswordPayload) =>
    authClient.post<ApiResponse<void>>('/reset-password', payload),

  verifyEmail: (token: string) =>
    authClient.post<ApiResponse<void>>('/verify-email', { token }),

  getOrgs: () => authClient.get<ApiResponse<OrgSummary[]>>('/orgs'),

  createOrg: (payload: { name: string; slug: string }) =>
    authClient.post<ApiResponse<OrgSummary>>('/orgs', payload),

};
