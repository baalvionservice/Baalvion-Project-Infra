'use client';

import { useQuery } from '@tanstack/react-query';
import { baalvionAiApi } from '@/lib/api/baalvion-ai';

// A 403 means the viewer holds no `ai` business grant; retrying will not change that.
const noRetryOnForbidden = (count: number, err: unknown) =>
  (err as { response?: { status?: number } })?.response?.status !== 403 && count < 2;

export const useBaalvionAiOverview = () =>
  useQuery({ queryKey: ['baalvion-ai', 'overview'], queryFn: baalvionAiApi.overview, staleTime: 60_000, retry: noRetryOnForbidden });

export const useBaalvionAiHealth = () =>
  useQuery({ queryKey: ['baalvion-ai', 'health'], queryFn: baalvionAiApi.health, staleTime: 60_000, retry: noRetryOnForbidden });

export const isForbidden = (err: unknown) => (err as { response?: { status?: number } })?.response?.status === 403;
