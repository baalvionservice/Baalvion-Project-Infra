import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ShortsResults } from '@/components/ShortsResults';
import { SearchForm } from '@/components/SearchForm';
import { countryByCode, languageFor } from '@/lib/countries';

type Search = { q?: string; country?: string; lang?: string };

// Searches belong to the visitor, so they are not offered to search engines.
export const metadata: Metadata = {
  title: 'Shorts research',
  description: 'See which YouTube Shorts rank for a keyword in any country, how small channels are doing, and when winning Shorts were posted.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/shorts' },
};

const clean = (v: string | undefined) => (v ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);

export default async function ShortsResearch({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const q = clean(params.q);
  const country = countryByCode(params.country ?? 'US')?.code ?? 'US';
  const language = /^[a-z]{2,3}$/.test(params.lang ?? '') ? (params.lang as string) : languageFor(country);

  return (
    <AppShell>
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '70vh' }}>
      <SearchForm key={`${q}|${country}`} initialQ={q} initialCountry={country} compact autoFocus={!q} to="/shorts" button="Research Shorts" />
      <div style={{ marginTop: 34 }}>
        {q.length >= 2 ? (
          <ShortsResults key={`${q}|${country}|${language}`} q={q} region={country} language={language} />
        ) : (
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <h1 style={{ fontSize: 30 }}>Which keyword do you want to make a Short about?</h1>
            <p style={{ marginTop: 12 }}>Type a keyword above, or start from what is trending.</p>
            <p style={{ marginTop: 22 }}><Link href="/trending/united-states" className="btn">See what is trending</Link></p>
          </div>
        )}
      </div>
    </div>
    </AppShell>
  );
}
