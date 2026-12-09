export interface ApiError {
  code: string;
  message: string;
  details: Record<string, unknown>;
  status: number;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };
export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export interface CallOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  fetchImpl?: FetchImpl;
  signal?: AbortSignal;
}

// Before configureApi runs (or on a plain fetch) the full same-origin path is needed;
// authFetch adds the /auth-bff/api prefix itself, so its base is shorter.
const DEFAULT_BASE = '/auth-bff/api/ai/v1';
let defaults: { baseUrl?: string; fetchImpl?: FetchImpl } = {};

export function configureApi(options: { baseUrl?: string; fetchImpl?: FetchImpl }) {
  defaults = { ...defaults, ...options };
}

const failure = (status: number, code: string, message: string, details: Record<string, unknown> = {}): ApiError => ({ status, code, message, details });

async function call<T>(method: string, path: string, body?: unknown, options: CallOptions = {}): Promise<Result<T>> {
  const url = `${options.baseUrl ?? defaults.baseUrl ?? DEFAULT_BASE}${path}`;
  const send = options.fetchImpl ?? defaults.fetchImpl ?? fetch;
  const isRaw = body instanceof Blob || body instanceof ArrayBuffer;
  let response: Response;
  try {
    response = await send(url, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body === undefined || isRaw ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
      body: body === undefined ? undefined : isRaw ? (body as BodyInit) : JSON.stringify(body),
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') return { ok: false, error: failure(0, 'ABORTED', 'Cancelled.') };
    return { ok: false, error: failure(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.') };
  }
  const payload = (await response.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error?: { code?: string; message?: string; details?: Record<string, unknown> } }
    | null;
  if (!response.ok || !payload || payload.success === false) {
    const err = payload && payload.success === false ? payload.error : undefined;
    if (response.status === 401) return { ok: false, error: failure(401, 'UNAUTHORIZED', 'Sign in to continue.') };
    return { ok: false, error: failure(response.status, err?.code ?? 'REQUEST_FAILED', err?.message ?? 'Something went wrong. Please try again.', err?.details ?? {}) };
  }
  return { ok: true, data: payload.data };
}

export const api = {
  get: <T>(path: string, o?: CallOptions) => call<T>('GET', path, undefined, o),
  post: <T>(path: string, body?: unknown, o?: CallOptions) => call<T>('POST', path, body, o),
  put: <T>(path: string, body?: unknown, o?: CallOptions) => call<T>('PUT', path, body, o),
  patch: <T>(path: string, body?: unknown, o?: CallOptions) => call<T>('PATCH', path, body, o),
  delete: <T>(path: string, body?: unknown, o?: CallOptions) => call<T>('DELETE', path, body, o),
};

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
}
