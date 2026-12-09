export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'admin'
  | 'manager'
  | 'editor'
  | 'member'
  | 'viewer'
  | 'support'
  | 'developer'
  | 'analyst'
  | 'finance'
  | 'compliance'
  | 'moderator'
  | 'readonly';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  status: 'active' | 'suspended' | 'pending';
  emailVerifiedAt: string | null;
  mfaEnabled: boolean;
  /**
   * Highest-authority role, kept for existing call sites (sidebar, UserMenu, welcome).
   * Derived from `roles` — no longer roles[0], which silently dropped a user's real
   * authority when the token listed a lower role first.
   */
  role: UserRole;
  /**
   * Every role on the access token. This is what the backend enforces against
   * (auth-node reads req.auth.roles[]), so authz decisions should use this, not `role`.
   */
  roles: UserRole[];
  orgId: string | null;
  permissions: string[];
  sessionId: string;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  ownerId: number;
  logoUrl: string | null;
  createdAt: string;
  memberCount: number;
  status: 'active' | 'suspended';
  owner: {
    id: number;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface TeamMember {
  id: number;
  orgId: string;
  userId: number;
  role: UserRole;
  serviceRoles: Record<string, string>;
  joinedAt: string;
  status: 'active' | 'pending' | 'removed';
  user: {
    id: number;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface AuthTokens {
  accessToken: string;
  expiresAt: number;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName?: string;
}

export interface LoginResponse {
  user: AuthUser;
  org: Organization | null;
  accessToken: string;
  expiresIn: number;
}

/** The password was right but sign-in is not finished: enter a code, or set up an authenticator first. */
export interface MfaChallenge {
  mfaStep: 'verify' | 'enroll';
  challengeToken: string;
}

export type LoginOutcome = LoginResponse | MfaChallenge;

export const isMfaChallenge = (o: LoginOutcome): o is MfaChallenge => 'mfaStep' in o;

export interface MfaVerifyPayload {
  code: string;
  challengeToken: string;
}

export interface MfaEnrollmentSetup {
  qrCodeUrl: string;
  secret: string;
}

export interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}
