/**
 * @file app/api/one-search/route.ts
 * @description Authenticated one-search: product + route in, codes, trade agreements,
 * destination customs and the restricted-goods check out. Identity and tenant come
 * only from the gateway-signed principal; the restricted-goods evaluation is audited.
 */
import { z } from 'zod';
import { ok, toErrorResponse, rateLimit, clientKey } from '@/server/http/api';
import { ruleRequest } from '@/server/rules/http';
import { oneSearch } from '@/server/one-search/one-search';

export const runtime = 'nodejs';

const countryCode = z.string().trim().regex(/^[A-Za-z]{2}$/, 'Use a two-letter country code.');

const bodySchema = z.object({
  product: z.string().trim().min(2).max(200),
  hsCode: z.string().trim().regex(/^[\d.\s]{6,12}$/).optional(),
  origin: countryCode,
  destination: countryCode,
  party: z.string().trim().max(200).optional(),
  partyCountry: countryCode.optional().or(z.literal('')),
});

export async function POST(req: Request) {
  try {
    const { principal, ctx } = ruleRequest(req);
    rateLimit(clientKey(principal, 'one-search'), 60, 60_000);
    const body = bodySchema.parse(await req.json());
    return ok(await oneSearch(ctx, body));
  } catch (err) {
    return toErrorResponse(err);
  }
}
