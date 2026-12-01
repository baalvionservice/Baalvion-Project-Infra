import 'server-only';
import { cookies } from 'next/headers';
import type { CallOptions } from './client';

// Server renders reach the gateway directly, forwarding the visitor's cookies so a signed-in
// page renders signed in. The browser never talks to the gateway or the service itself.
const GATEWAY_ORIGIN = process.env.GATEWAY_ORIGIN ?? 'http://localhost:3099';
const BASE = process.env.AI_API_BASE ?? `${GATEWAY_ORIGIN}/api/ai/v1`;

export async function serverOptions(): Promise<CallOptions> {
  const jar = await cookies();
  const cookie = jar.getAll().map((c) => `${c.name}=${c.value}`).join('; ');
  return { baseUrl: BASE, headers: cookie ? { Cookie: cookie } : {} };
}

export const publicOptions = (): CallOptions => ({ baseUrl: BASE });
