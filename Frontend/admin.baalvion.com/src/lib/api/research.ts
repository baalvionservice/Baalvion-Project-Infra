import { mediaResearchClient } from './client';
import type { ApiResponse } from '@/lib/types/common.types';

/** research.baalvion.com applications. Counts only here; people are reviewed in the media admin panel. */
export interface ResearchAccessSummary {
  gate_on: boolean;
  counts: { waiting: number; approved: number; declined: number };
}

export const RESEARCH_REVIEW_URL = 'https://admin.media.baalvion.com/#platform';

export const researchApi = {
  accessSummary: () =>
    mediaResearchClient.get<ApiResponse<ResearchAccessSummary>>('/access-summary').then((r) => r.data.data),
};
