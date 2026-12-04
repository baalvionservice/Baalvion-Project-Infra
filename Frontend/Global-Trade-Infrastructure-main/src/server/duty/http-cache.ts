/**
 * @file server/duty/http-cache.ts
 * @description GET JSON from an official public source with a timeout and an in-memory
 * cache (per instance). Tariff and register data changes rarely, so a day is safe; a
 * failure is never cached, so the next request tries again.
 */

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 2000;
const cache = new Map<string, { at: number; value: unknown }>();

export class SourceUnavailableError extends Error {
  constructor(source: string, detail: string) {
    super(`${source} did not answer (${detail}).`);
    this.name = 'SourceUnavailableError';
  }
}

export class SourceNotFoundError extends Error {
  constructor(source: string) {
    super(`${source} has no entry for this.`);
    this.name = 'SourceNotFoundError';
  }
}

export async function getJson<T>(source: string, url: string, headers: Record<string, string> = {}, timeoutMs = 12_000): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'baalvion-trade/1.0', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    throw new SourceUnavailableError(source, name === 'TimeoutError' ? 'timed out' : 'network error');
  }
  if (res.status === 404) throw new SourceNotFoundError(source);
  if (!res.ok) throw new SourceUnavailableError(source, `HTTP ${res.status}`);
  const value = (await res.json()) as T;

  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(url, { at: Date.now(), value });
  return value;
}

/** For tests. */
export function clearSourceCache(): void {
  cache.clear();
}
