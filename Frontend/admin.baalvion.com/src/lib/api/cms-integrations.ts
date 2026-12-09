import { cmsApiClient } from './client';
import type {
  Integration,
  UpsertIntegrationPayload,
  IntegrationTestResult,
  WebsiteIntegrationSummary,
} from '@/lib/types/cms-integration.types';
import type { ApiResponse } from '@/lib/types/common.types';

export interface KeyInventoryItem {
  id: string; websiteId: string; website: string; slug: string; domain: string | null;
  provider: string; category: string; label: string; enabled: boolean; status: string;
  fieldsSet: number; fieldsMissing: string[];
  lastTestedAt: string | null; lastTestOk: boolean | null; lastTestMessage: string | null;
  liveChecked: boolean; updatedAt: string | null; ageDays: number | null;
  flags: Array<'disabled' | 'incomplete' | 'never_tested' | 'last_test_failed' | 'old'>;
}
export interface KeyInventory {
  generatedAt: string;
  totals: { keys: number; websites: number; needAttention: number; incomplete: number; neverTested: number; failedTest: number; old: number; disabled: number };
  items: KeyInventoryItem[];
}

export interface KeyHistoryEvent {
  id: number; websiteSlug: string; provider: string; category: string | null;
  action: 'created' | 'rotated' | 'updated' | 'enabled' | 'disabled' | 'tested' | 'removed';
  fields: string[]; actorId: number | null; detail: string | null; createdAt: string;
}

export const integrationsApi = {
  // Who changed which key and when. Names only, never values. Platform staff only.
  history: (limit = 50) =>
    cmsApiClient.get<ApiResponse<KeyHistoryEvent[]>>('/cms/integrations/history', { params: { limit } }),

  // Live-check every enabled key, one after another. Platform staff only.
  testAll: () =>
    cmsApiClient.post<ApiResponse<{ tested: number; passed: number; failed: number }>>('/cms/integrations/test-all'),

  // Every key across every website, no secret values. Platform staff only.
  inventory: () =>
    cmsApiClient.get<ApiResponse<KeyInventory>>('/cms/integrations/inventory'),

  list: (websiteId: string) =>
    cmsApiClient.get<ApiResponse<Integration[]>>(`/cms/websites/${websiteId}/integrations`),

  upsert: (websiteId: string, provider: string, payload: UpsertIntegrationPayload) =>
    cmsApiClient.put<ApiResponse<Integration>>(`/cms/websites/${websiteId}/integrations/${provider}`, payload),

  test: (websiteId: string, provider: string) =>
    cmsApiClient.post<ApiResponse<IntegrationTestResult>>(`/cms/websites/${websiteId}/integrations/${provider}/test`),

  remove: (websiteId: string, provider: string) =>
    cmsApiClient.delete<ApiResponse<void>>(`/cms/websites/${websiteId}/integrations/${provider}`),

  // Org-wide rollup for the dashboard "Website Connections" widget.
  summary: () =>
    cmsApiClient.get<ApiResponse<WebsiteIntegrationSummary[]>>(`/cms/integrations/summary`),
};
