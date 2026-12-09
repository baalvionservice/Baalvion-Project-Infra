// Baalvion AI for JavaScript (Node 18+ or any runtime with fetch). No dependencies.
// Keep your API key on your server: never put it in a web page or a mobile app.
//
//   import { Baalvion } from './baalvion.mjs';
//   const ai = new Baalvion(process.env.BAALVION_API_KEY);
//   const job = await ai.generations.create({ model: 'auto', task: 'text_to_image', prompt: 'A red bicycle' });
//   const done = await ai.generations.wait(job.id);

export class BaalvionError extends Error {
  constructor(message, { code, status, details } = {}) {
    super(message);
    this.name = 'BaalvionError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const FINISHED = ['succeeded', 'failed', 'canceled'];
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const query = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();
  return s ? `?${s}` : '';
};
const part = (v) => encodeURIComponent(String(v));

export class Baalvion {
  constructor(apiKey, { baseUrl = 'https://ai.baalvion.com/api/v1', fetch: fetchImpl = globalThis.fetch, retries = 2 } = {}) {
    if (!apiKey) throw new Error('An API key is required.');
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.retries = retries;

    this.models = {
      list: () => this.request('GET', '/models'),
      get: (id) => this.request('GET', `/models/${part(id)}`),
      select: (body) => this.request('POST', '/models/select', { body }),
    };
    this.credits = () => this.request('GET', '/credits');
    this.usage = (params) => this.request('GET', `/usage${query(params)}`);
    this.generations = {
      // Give an idempotencyKey so a retry can never charge twice; one is made for you otherwise.
      create: (body, { idempotencyKey = crypto.randomUUID() } = {}) => this.request('POST', '/generations', { body, headers: { 'Idempotency-Key': idempotencyKey } }),
      get: (id) => this.request('GET', `/generations/${part(id)}`),
      list: (params) => this.request('GET', `/generations${query(params)}`),
      cancel: (id) => this.request('POST', `/generations/${part(id)}/cancel`),
      wait: (id, options) => this.waitFor(() => this.generations.get(id), options),
    };
    this.uploads = {
      // `data` is a Buffer, Uint8Array or Blob holding the file.
      create: (data, { filename, expiresInSeconds } = {}) => this.request('POST', '/uploads', {
        raw: data,
        headers: { ...(filename ? { 'X-Filename': encodeURIComponent(filename) } : {}), ...(expiresInSeconds ? { 'X-Expires-In': String(expiresInSeconds) } : {}) },
      }),
      get: (id) => this.request('GET', `/uploads/${part(id)}`),
      list: (params) => this.request('GET', `/uploads${query(params)}`),
      delete: (id) => this.request('DELETE', `/uploads/${part(id)}`),
    };
    this.workspaces = {
      list: () => this.request('GET', '/workspaces'),
      get: (ws) => this.request('GET', `/workspaces/${part(ws)}`),
      members: (ws) => this.request('GET', `/workspaces/${part(ws)}/members`),
      files: (ws, params) => this.request('GET', `/workspaces/${part(ws)}/files${query(params)}`),
      uploadFile: (ws, data, { filename } = {}) => this.request('POST', `/workspaces/${part(ws)}/files`, { raw: data, headers: filename ? { 'X-Filename': encodeURIComponent(filename) } : {} }),
      brands: (ws) => this.request('GET', `/workspaces/${part(ws)}/brands`),
      socialAccounts: (ws) => this.request('GET', `/workspaces/${part(ws)}/social-accounts`),
      analytics: (ws, params) => this.request('GET', `/workspaces/${part(ws)}/analytics${query(params)}`),
    };
    this.posts = {
      list: (ws, params) => this.request('GET', `/workspaces/${part(ws)}/posts${query(params)}`),
      get: (ws, id) => this.request('GET', `/workspaces/${part(ws)}/posts/${part(id)}`),
      create: (ws, body) => this.request('POST', `/workspaces/${part(ws)}/posts`, { body }),
      update: (ws, id, body) => this.request('PATCH', `/workspaces/${part(ws)}/posts/${part(id)}`, { body }),
      delete: (ws, id) => this.request('DELETE', `/workspaces/${part(ws)}/posts/${part(id)}`),
      schedule: (ws, id, at) => this.request('POST', `/workspaces/${part(ws)}/posts/${part(id)}/schedule`, { body: { at: new Date(at).toISOString() } }),
      unschedule: (ws, id) => this.request('POST', `/workspaces/${part(ws)}/posts/${part(id)}/unschedule`),
    };
    this.writing = {
      create: (ws, body, { idempotencyKey = crypto.randomUUID() } = {}) => this.request('POST', `/workspaces/${part(ws)}/copy`, { body, headers: { 'Idempotency-Key': idempotencyKey } }),
      get: (ws, id) => this.request('GET', `/workspaces/${part(ws)}/copy/${part(id)}`),
      wait: (ws, id, options) => this.waitFor(() => this.writing.get(ws, id), options),
    };
    this.workflows = {
      list: (ws) => this.request('GET', `/workspaces/${part(ws)}/workflows`),
      get: (ws, id) => this.request('GET', `/workspaces/${part(ws)}/workflows/${part(id)}`),
      run: (ws, id, body = {}) => this.request('POST', `/workspaces/${part(ws)}/workflows/${part(id)}/runs`, { body }),
      getRun: (ws, runId) => this.request('GET', `/workspaces/${part(ws)}/runs/${part(runId)}`),
      approve: (ws, runId, approved) => this.request('POST', `/workspaces/${part(ws)}/runs/${part(runId)}/approve`, { body: { approved } }),
      cancel: (ws, runId) => this.request('POST', `/workspaces/${part(ws)}/runs/${part(runId)}/cancel`),
    };
  }

  async request(method, path, { body, raw, headers = {} } = {}) {
    // Only requests that cannot do something twice are retried.
    const repeatable = method === 'GET' || Boolean(headers['Idempotency-Key']);
    for (let attempt = 0; ; attempt += 1) {
      let response;
      try {
        response = await this.fetch(`${this.baseUrl}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(raw ? { 'Content-Type': 'application/octet-stream' } : {}),
            ...headers,
          },
          body: raw ?? (body ? JSON.stringify(body) : undefined),
        });
      } catch (err) {
        if (repeatable && attempt < this.retries) { await sleep(500 * 2 ** attempt); continue; }
        throw new BaalvionError(`Could not reach Baalvion AI: ${err.message}`, { code: 'NETWORK_ERROR' });
      }
      if (repeatable && attempt < this.retries && (response.status === 429 || response.status >= 502)) {
        await sleep(Number(response.headers.get('retry-after')) * 1000 || 500 * 2 ** attempt);
        continue;
      }
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        const e = payload?.error || {};
        throw new BaalvionError(e.message || `Request failed (${response.status}).`, { code: e.code, status: response.status, details: e.details });
      }
      return payload.data;
    }
  }

  async waitFor(read, { intervalMs = 2000, timeoutMs = 15 * 60_000 } = {}) {
    const until = Date.now() + timeoutMs;
    for (;;) {
      const current = await read();
      if (FINISHED.includes(current.status)) return current;
      if (Date.now() > until) throw new BaalvionError('Timed out waiting. The work continues; read it again later.', { code: 'WAIT_TIMEOUT' });
      await sleep(intervalMs);
    }
  }
}

// True when a webhook really came from Baalvion. `body` must be the exact bytes received.
export async function verifyWebhook(body, signatureHeader, secret, { toleranceSec = 300 } = {}) {
  const fields = Object.fromEntries(String(signatureHeader || '').split(',').map((p) => p.split('=')));
  if (!fields.t || !fields.v1 || Math.abs(Date.now() / 1000 - Number(fields.t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signature = Uint8Array.from(fields.v1.match(/.{1,2}/g) || [], (h) => parseInt(h, 16));
  const text = typeof body === 'string' ? body : new TextDecoder().decode(body);
  return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(`${fields.t}.${text}`));
}
