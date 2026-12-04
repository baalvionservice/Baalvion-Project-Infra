'use client';

/**
 * @file trade-ops/_components/hs-panel.tsx
 * @description HS classification tab. Searches the full HS 2022 list (the trade app's own
 * /api/hs/search) by product words or by code and shows each match with its heading and
 * chapter. It shows no duty figures: those will come only from published tariff data.
 */
import { useState } from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Search } from 'lucide-react';
import { fetchLocalApi } from '@/lib/local-api-client';
import type { Shipment } from '@/api';
import type { HsMatch } from '@/server/hs/hs-search';

interface SearchResult {
  query: string;
  version: string;
  matches: HsMatch[];
}

async function searchCodes(q: string): Promise<SearchResult> {
  const res = await fetchLocalApi(`/api/hs/search?q=${encodeURIComponent(q)}&limit=8`);
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.data) {
    const msg = payload?.error?.message ?? payload?.error ?? `Search failed (${res.status}).`;
    throw new Error(typeof msg === 'string' ? msg : `Search failed (${res.status}).`);
  }
  return payload.data as SearchResult;
}

// The shipment is passed for future use (pre-filling from its goods); search does not need it.
export function HsPanel(_props: { shipment: Shipment | undefined }) {
  const [product, setProduct] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);

  async function run() {
    const q = product.trim();
    if (q.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await searchCodes(q));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Search failed. Try again.');
    } finally {
      setLoading(false);
    }
  }

  const matches = result?.matches ?? [];

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">HS code</CardTitle>
          <CardDescription>
            Describe the goods (material and use work best) or type a code. Results come from the full HS 2022 list;
            the first six digits are the same in every country. Confirm the code with your customs broker before you
            file.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="hs-product" className="text-xs">
              Product or code
            </Label>
            <div className="flex gap-2">
              <Input
                id="hs-product"
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                placeholder="e.g. roasted coffee, not decaffeinated, or 0901.21"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void run();
                }}
              />
              <Button onClick={run} disabled={loading || product.trim().length < 2}>
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Search
              </Button>
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {result && matches.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No code matched those words. Try the material and use, for example &quot;cotton knitted t-shirts&quot;.
            </p>
          )}
        </CardContent>
      </Card>

      {matches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Possible codes</CardTitle>
            <CardDescription>
              Best match first. Duty rates are not shown yet: they will appear once official rates are loaded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-md border">
              {matches.map((m, i) => (
                <li key={m.code} className={`p-3 text-sm ${i === 0 ? 'bg-primary/5' : ''}`}>
                  <p>
                    <span className="font-mono font-semibold">{m.display}</span> {m.description}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={`Chapter ${m.chapter.code}: ${m.chapter.description} · Heading ${m.heading.code}: ${m.heading.description}`}>
                    Chapter {m.chapter.code}: {m.chapter.description} · Heading {m.heading.code}: {m.heading.description}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              To check restrictions, sanctions and trade agreements for this product and route, use{' '}
              <Link href="/one-search" className="text-primary hover:underline">
                One Search
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
