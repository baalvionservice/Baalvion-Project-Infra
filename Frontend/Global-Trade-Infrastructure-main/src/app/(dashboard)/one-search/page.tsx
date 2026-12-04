'use client';

/**
 * @file app/(dashboard)/one-search/page.tsx
 * @description One search: a product, a route and (optionally) a counterparty in; the
 * likely HS codes, a sanctions and trade-ban check, the restricted-goods check, the
 * trade agreements covering the route and the destination's customs authorities out,
 * on one screen. Sections whose data is not loaded yet say so instead of guessing.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, CheckCircle2, ExternalLink, FileText, Globe2, Hash, Landmark, Loader2,
  Percent, Search, ShieldAlert, ShieldCheck, XCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { fetchLocalApi } from '@/lib/local-api-client';
import { screeningApi, errorMessage } from '@/api';
import type { OneSearchResult } from '@/server/one-search/one-search';
import type { HsMatch } from '@/server/hs/hs-search';

interface CountryOption {
  code: string;
  name: string;
  flagEmoji?: string;
}

interface PartyCheck {
  decision: 'clear' | 'review' | 'block';
  violations: { check: string; severity: string; message: string; subject?: string }[] | null;
}

interface Query {
  product: string;
  hsCode?: string;
  origin: string;
  destination: string;
  party: string;
  partyCountry: string;
}

const selectClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

async function runOneSearch(q: Query): Promise<OneSearchResult> {
  const res = await fetchLocalApi('/api/one-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: q.product, hsCode: q.hsCode, origin: q.origin, destination: q.destination }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.data) {
    const msg = payload?.error?.message ?? payload?.error ?? `Search failed (${res.status}).`;
    throw new Error(typeof msg === 'string' ? msg : `Search failed (${res.status}).`);
  }
  return payload.data as OneSearchResult;
}

export default function OneSearchPage() {
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [form, setForm] = useState<Query>({ product: '', origin: '', destination: '', party: '', partyCountry: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OneSearchResult | null>(null);
  const [party, setParty] = useState<{ name: string; check: PartyCheck | null; error: string | null } | null>(null);
  const [lastQuery, setLastQuery] = useState<Query | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/gckb/public/countries')
      .then((r) => r.json())
      .then((p) => {
        if (cancelled) return;
        const items: CountryOption[] = (p?.data?.items ?? []).map((c: CountryOption) => ({
          code: c.code,
          name: c.name,
          flagEmoji: c.flagEmoji,
        }));
        setCountries(items.sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load the country list. Refresh the page to try again.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (k: keyof Query) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function run(q: Query) {
    setLoading(true);
    setError(null);
    setLastQuery(q);
    try {
      const r = await runOneSearch(q);
      setResult(r);
      const name = q.party.trim();
      if (name) {
        try {
          const check = await screeningApi.screen({
            parties: [{ name, role: 'counterparty', country: q.partyCountry || q.destination }],
            goods: r.product.selected
              ? [{ description: q.product, hs_code: r.product.selected.code }]
              : [{ description: q.product }],
            origin_country: q.origin,
            destination_country: q.destination,
          });
          setParty({ name, check: check as unknown as PartyCheck, error: null });
        } catch (err) {
          setParty({ name, check: null, error: errorMessage(err) });
        }
      } else {
        setParty(null);
      }
    } catch (err) {
      setResult(null);
      setParty(null);
      setError(err instanceof Error ? err.message : 'Search failed. Try again.');
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void run({ ...form, hsCode: undefined });
  }

  function pickCode(m: HsMatch) {
    if (!lastQuery) return;
    void run({ ...lastQuery, hsCode: m.code });
  }

  const ready = form.product.trim().length >= 2 && form.origin && form.destination;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Search className="h-6 w-6 text-primary" aria-hidden /> One search
        </h1>
        <p className="text-sm text-muted-foreground">
          Type a product, where it ships from and to, and who you are trading with. See the product code, sanctions
          check, restrictions, trade agreements and the customs authority on one screen.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-6">
            <div className="space-y-2 md:col-span-6">
              <Label htmlFor="os-product">Product</Label>
              <Input
                id="os-product"
                placeholder="e.g. cotton bed linen, frozen shrimp, lithium-ion batteries, or a code like 6302.21"
                value={form.product}
                onChange={set('product')}
                disabled={loading}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label htmlFor="os-origin">Ships from</Label>
              <select id="os-origin" className={selectClass} value={form.origin} onChange={set('origin')} disabled={loading}>
                <option value="">Choose a country</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flagEmoji ? `${c.flagEmoji} ` : ''}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label htmlFor="os-destination">Ships to</Label>
              <select
                id="os-destination"
                className={selectClass}
                value={form.destination}
                onChange={set('destination')}
                disabled={loading}
              >
                <option value="">Choose a country</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flagEmoji ? `${c.flagEmoji} ` : ''}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 md:col-span-4">
              <Label htmlFor="os-party">
                Buyer or supplier <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="os-party"
                placeholder="Company or person to check against sanctions lists"
                value={form.party}
                onChange={set('party')}
                disabled={loading}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="os-party-country">
                Their country <span className="text-muted-foreground">(optional)</span>
              </Label>
              <select
                id="os-party-country"
                className={selectClass}
                value={form.partyCountry}
                onChange={set('partyCountry')}
                disabled={loading}
              >
                <option value="">Same as destination</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-6">
              <Button type="submit" disabled={loading || !ready} className="w-full sm:w-auto">
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                {loading ? 'Searching…' : 'Search'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && !loading && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Search failed</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{error}</p>
            {lastQuery && (
              <Button size="sm" variant="outline" onClick={() => void run(lastQuery)}>
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {result && <Results result={result} party={party} onUseCode={pickCode} busy={loading} />}
    </div>
  );
}

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">{children}</CardContent>
    </Card>
  );
}

function Results({
  result,
  party,
  onUseCode,
  busy,
}: {
  result: OneSearchResult;
  party: { name: string; check: PartyCheck | null; error: string | null } | null;
  onUseCode: (m: HsMatch) => void;
  busy: boolean;
}) {
  const { product, route, agreements, destination, restrictions, restrictionsError, duty } = result;
  const sel = product.selected;
  const routeLabel = `${route.origin?.name ?? '—'} → ${route.destination?.name ?? '—'}`;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* PRODUCT CODE */}
      <div className="lg:col-span-2">
        <Section
          icon={<Hash className="h-4 w-4 text-primary" aria-hidden />}
          title="Product code (HS)"
          description={`Matched against the ${product.version} code list. The first six digits are the same in every country; the destination adds its own 2–4 digits. Confirm the code with your customs broker before you file.`}
        >
          {!sel ? (
            <p className="text-muted-foreground">
              No code matched those words. Try the material and use, for example &quot;cotton knitted t-shirts&quot;.
            </p>
          ) : (
            <>
              <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Checked with this code</p>
                <p className="font-mono text-2xl font-bold">{sel.display}</p>
                <p className="mt-1">{sel.description}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Chapter {sel.chapter.code}: {sel.chapter.description} · Heading {sel.heading.code}: {sel.heading.description}
                </p>
              </div>
              {product.matches.filter((m) => m.code !== sel.code).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Other possible codes</p>
                  <ul className="divide-y rounded-md border">
                    {product.matches
                      .filter((m) => m.code !== sel.code)
                      .map((m) => (
                        <li key={m.code} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <span className="font-mono font-semibold">{m.display}</span>{' '}
                            <span className="text-muted-foreground">{m.description}</span>
                          </div>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => onUseCode(m)}>
                            Use this code
                          </Button>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Section>
      </div>

      {/* SANCTIONS */}
      <Section
        icon={<ShieldCheck className="h-4 w-4 text-primary" aria-hidden />}
        title="Sanctions and trade-ban check"
        description="Buyer or supplier checked against the US OFAC, UN and EU sanctions lists, plus country embargoes and controlled goods on this route."
      >
        {!party ? (
          <p className="text-muted-foreground">Add a buyer or supplier name above to check them.</p>
        ) : party.error ? (
          <p className="text-destructive">The check could not run: {party.error}</p>
        ) : party.check ? (
          <PartyResult name={party.name} check={party.check} />
        ) : null}
      </Section>

      {/* RESTRICTIONS */}
      <Section
        icon={<ShieldAlert className="h-4 w-4 text-primary" aria-hidden />}
        title="Restrictions and licences"
        description={sel ? `For ${sel.display} on ${routeLabel}.` : undefined}
      >
        {restrictionsError ? (
          <p className="text-destructive">{restrictionsError}</p>
        ) : !restrictions ? (
          <p className="text-muted-foreground">Pick a product code to check restrictions.</p>
        ) : (
          <>
            <DecisionBadge decision={restrictions.decision} />
            {restrictions.reasons.length > 0 && (
              <ul className="list-disc space-y-1 pl-5">
                {restrictions.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {restrictions.requiredLicenses.length > 0 && (
              <p>
                <span className="font-semibold">Licences needed:</span> {restrictions.requiredLicenses.join(', ')}
              </p>
            )}
            {restrictions.requiredCertificates.length > 0 && (
              <p>
                <span className="font-semibold">Certificates needed:</span> {restrictions.requiredCertificates.join(', ')}
              </p>
            )}
            {restrictions.decision === 'ALLOW' &&
              restrictions.requiredLicenses.length === 0 &&
              restrictions.requiredCertificates.length === 0 && (
                <p className="text-muted-foreground">
                  No rule in our restricted-goods list matched. The destination may still have its own rules; ask your
                  broker for anything country-specific.
                </p>
              )}
          </>
        )}
      </Section>

      {/* TRADE AGREEMENTS */}
      <Section
        icon={<Globe2 className="h-4 w-4 text-primary" aria-hidden />}
        title="Trade agreements on this route"
        description={routeLabel}
      >
        {agreements.length === 0 ? (
          <p className="text-muted-foreground">
            None of the major agreements we track so far covers both countries. Other agreements may still apply: check
            with your broker before assuming standard duty rates.
          </p>
        ) : (
          <ul className="space-y-3">
            {agreements.map((a) => (
              <li key={a.id} className="rounded-md border p-3">
                <Link href={`/fta/${encodeURIComponent(a.recordKey)}`} className="font-semibold text-primary hover:underline">
                  {a.name}
                </Link>
                {a.dutyPreferenceNote && <p className="mt-1">{a.dutyPreferenceNote}</p>}
                {a.rulesOfOriginSummary && (
                  <p className="mt-1 text-xs text-muted-foreground">Rules of origin: {a.rulesOfOriginSummary}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* DESTINATION CUSTOMS */}
      <Section
        icon={<Landmark className="h-4 w-4 text-primary" aria-hidden />}
        title={`Customs in ${route.destination?.name ?? 'the destination'}`}
      >
        {destination.authorities.length === 0 ? (
          <p className="text-muted-foreground">We do not list a customs authority for this country yet.</p>
        ) : (
          <ul className="space-y-2">
            {destination.authorities.map((a) => (
              <li key={a.id}>
                <span className="font-semibold">{a.name}</span>
                {a.website && (
                  <a
                    href={a.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    Website <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground">
          {destination.portCount > 0 ? `${destination.portCount} ports and entry points listed. ` : ''}
          {route.destination && (
            <Link href={`/countries/${route.destination.code.toLowerCase()}`} className="text-primary hover:underline">
              Open the {route.destination.name} country guide
            </Link>
          )}
        </p>
      </Section>

      {/* DUTY */}
      <Section icon={<Percent className="h-4 w-4 text-primary" aria-hidden />} title="Duty and taxes">
        {duty.available ? (
          <p>
            <Link href="/tariffs" className="text-primary hover:underline">
              Estimate duty and taxes for {sel?.display ?? 'this code'}
            </Link>
          </p>
        ) : (
          <p className="text-muted-foreground">
            Coming soon. We are loading official duty and tax rates country by country and will not show an estimate
            until the rates are real.
          </p>
        )}
      </Section>

      {/* DOCUMENTS */}
      <Section icon={<FileText className="h-4 w-4 text-primary" aria-hidden />} title="Documents needed">
        <p className="text-muted-foreground">
          Coming soon: the document list for each route. Until then, most shipments need a commercial invoice, packing
          list and bill of lading or air waybill; your broker will confirm what else the destination asks for.
        </p>
      </Section>
    </div>
  );
}

function DecisionBadge({ decision }: { decision: 'ALLOW' | 'DENY' | 'REVIEW' }) {
  if (decision === 'DENY')
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3.5 w-3.5" aria-hidden /> Prohibited
      </Badge>
    );
  if (decision === 'REVIEW')
    return (
      <Badge className="gap-1 bg-amber-500 text-black hover:bg-amber-500">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Needs review
      </Badge>
    );
  return (
    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> No restriction found
    </Badge>
  );
}

function PartyResult({ name, check }: { name: string; check: PartyCheck }) {
  const violations = check.violations ?? [];
  return (
    <>
      <p>
        <span className="font-semibold">{name}</span>
      </p>
      {check.decision === 'block' ? (
        <Badge variant="destructive" className="gap-1">
          <XCircle className="h-3.5 w-3.5" aria-hidden /> Blocked: do not proceed
        </Badge>
      ) : check.decision === 'review' ? (
        <Badge className="gap-1 bg-amber-500 text-black hover:bg-amber-500">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Possible match: review before you proceed
        </Badge>
      ) : (
        <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> No match found
        </Badge>
      )}
      {violations.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {violations.map((v, i) => (
            <li key={`${v.check}-${i}`}>
              {v.message}
              {v.severity && <span className="text-muted-foreground"> ({v.severity})</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
