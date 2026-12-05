// Only this server knows the key; visitors never talk to the service directly.
const ORIGIN = process.env.SEO_SERVICE_ORIGIN ?? 'http://localhost:3124';

export function publicService(path: string, init: { method?: string; body?: string; visitor?: string } = {}) {
  return fetch(new URL(`/public${path}`, ORIGIN), {
    method: init.method ?? 'GET',
    body: init.body,
    headers: {
      'x-public-key': process.env.SEO_PUBLIC_KEY ?? '',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.visitor ? { 'x-visitor-address': init.visitor } : {}),
    },
    cache: 'no-store',
  });
}

export async function publicData<T>(path: string): Promise<T | null> {
  const response = await publicService(path);
  if (response.status === 404) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error('The free check is not available right now.');
  return payload.data as T;
}
