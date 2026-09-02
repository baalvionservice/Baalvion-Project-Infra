/**
 * @fileOverview Server-side data layer for the directory.
 *
 * Runs in RSC / route handlers only — the browser never calls the directory API directly, so
 * there is no CORS surface and no API host leaked to the client bundle.
 *
 * Every function returns `null` on a 404 rather than throwing, because "this combination has
 * no page" is a normal, expected outcome for a directory of this shape and must render a
 * proper 404 instead of an error boundary.
 */

import 'server-only';
import { directoryConfig } from '@/config/directory';
import type {
  DirectoryLandingPayload,
  DirectoryResolvePayload,
} from './types';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: { code: string; message: string };
}

class DirectoryApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'DirectoryApiError';
  }
}

async function fetchJson<T>(path: string, revalidate: number): Promise<T | null> {
  const url = `${directoryConfig.apiBaseUrl}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      next: { revalidate },
    });
  } catch (cause) {
    // Network/DNS failure is an infrastructure problem, not a missing page — surface it so
    // the error boundary shows rather than silently rendering an empty directory.
    throw new DirectoryApiError(`Directory API unreachable: ${(cause as Error).message}`, 503);
  }

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new DirectoryApiError(`Directory API returned ${response.status} for ${path}`, response.status);
  }

  const body = (await response.json()) as ApiEnvelope<T>;
  if (!body.success) {
    throw new DirectoryApiError(body.error?.message || 'Directory API error', response.status);
  }
  return body.data;
}

/** Encodes each slug segment so a crafted path can never break out of the API route. */
function encodePath(segments: string[]): string {
  return segments.map((s) => encodeURIComponent(s)).join('/');
}

export async function getDirectoryLanding(): Promise<DirectoryLandingPayload | null> {
  return fetchJson<DirectoryLandingPayload>('/', directoryConfig.revalidate.landing);
}

/**
 * Resolves any directory depth: [country], [country, region], … up to
 * [country, region, city, category, business]. One call mirrors the API's single `resolve`
 * handler, so the URL grammar is defined in exactly one place on each side.
 */
export async function resolveDirectoryPath(
  segments: string[],
  page = 1,
): Promise<DirectoryResolvePayload | null> {
  const query = page > 1 ? `?page=${encodeURIComponent(String(page))}` : '';
  const isBusinessDepth = segments.length === 5;
  return fetchJson<DirectoryResolvePayload>(
    `/${encodePath(segments)}${query}`,
    isBusinessDepth ? directoryConfig.revalidate.business : directoryConfig.revalidate.listing,
  );
}

export { DirectoryApiError };

// --- sitemap feeds ---------------------------------------------------------------------

export interface SitemapIndexEntry {
  type: string;
  page: number;
  count: number;
}

export interface SitemapUrl {
  path: string[];
  /** Canonical absolute URL, built by the backend's canonical service. */
  url?: string;
  lastmod: string | null;
}

export async function getSitemapIndex(): Promise<{ entries: SitemapIndexEntry[] } | null> {
  return fetchJson<{ entries: SitemapIndexEntry[] }>('/sitemap/index', 3600);
}

export async function getSitemapPage(
  type: string,
  page: number,
): Promise<{ urls: SitemapUrl[] } | null> {
  return fetchJson<{ urls: SitemapUrl[] }>(
    `/sitemap/${encodeURIComponent(type)}/${encodeURIComponent(String(page))}`,
    3600,
  );
}
