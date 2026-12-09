/**
 * @file app/api/hs/search/route.ts
 * @description Signed-in HS code search over the full HS 2022 list (src/server/hs).
 * Used by the Trade Operations HS tab. Words or a code in, up to 10 matches out,
 * each with its heading and chapter. No duty figures: those come only from
 * published tariff data, which is not loaded yet.
 */
import { z } from 'zod';
import { ok, toErrorResponse, rateLimit, clientKey, principalFrom } from '@/server/http/api';
import { searchHs, HS_VERSION } from '@/server/hs/hs-search';

export const runtime = 'nodejs';

const querySchema = z.object({
  q: z.string().trim().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(10).default(8),
});

export async function GET(req: Request) {
  try {
    const principal = principalFrom(req);
    rateLimit(clientKey(principal, 'hs-search'), 120, 60_000);
    const url = new URL(req.url);
    const { q, limit } = querySchema.parse({
      q: url.searchParams.get('q') ?? '',
      limit: url.searchParams.get('limit') ?? undefined,
    });
    return ok({ query: q, version: HS_VERSION, matches: searchHs(q, limit) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
