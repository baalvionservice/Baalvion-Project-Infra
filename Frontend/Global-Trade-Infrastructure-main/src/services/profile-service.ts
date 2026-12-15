/**
 * @file src/services/profile-service.ts
 * @description The signed-in person and the company records behind the profile screens. Every field
 * comes from the session or the company record; nothing is filled in with an example.
 */
import { apiClient, authApi } from '@/lib/api-client';
import { resolveSessionOrgId } from './session-org';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  companyId: string;
}

export interface Company {
  id: string;
  name: string;
  type?: string;
  country?: string;
  industry?: string;
  business_type?: string;
  website?: string;
  verified_badge?: boolean;
  /** Only returned to the company itself and platform reviewers. */
  trustScore?: number;
  verificationStatus?: string;
}

export async function getProfile(): Promise<UserProfile> {
  const [me, orgId] = await Promise.all([authApi.me(), resolveSessionOrgId()]);
  return {
    id: String(me?.id ?? me?.userId ?? ''),
    name: me?.fullName ?? '',
    email: me?.email ?? '',
    companyId: orgId ?? '',
  };
}

export async function getCompany(id: string): Promise<Company | null> {
  if (!id) return null;
  const res = await apiClient.get<Company>(`/companies/${id}`);
  return res.success && res.data ? res.data : null;
}

export async function updateCompany(id: string, data: Partial<Company>): Promise<Company> {
  const res = await apiClient.patch<Company>(`/companies/${id}`, data);
  if (!res.success || !res.data) {
    throw new Error(res.error?.message || 'The company record could not be saved.');
  }
  return res.data;
}
