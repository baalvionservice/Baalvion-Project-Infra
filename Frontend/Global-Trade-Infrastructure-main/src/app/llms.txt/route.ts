/**
 * @file llms.txt/route.ts
 * @description Serves /llms.txt, built by src/content/llms.ts.
 */

import { buildLlmsTxt } from '@/content/llms';

export const dynamic = 'force-static';

export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
