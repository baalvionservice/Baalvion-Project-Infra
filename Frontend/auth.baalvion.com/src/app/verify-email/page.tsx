import { resolveBrand } from '@/lib/brand';
import { nextStepFor } from '@/lib/themes';
import { VerifyEmail } from '@/components/VerifyEmail';
import type { CSSProperties } from 'react';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Confirm your email · Baalvion', robots: { index: false, follow: false } };

// Same shell as the sign-in page, themed for the site the sign-up email came from (?brand=).
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const { theme } = resolveBrand({ brand: pick(params.brand) });

  return (
    <main className="stage" style={theme.vars as unknown as CSSProperties} data-mode={theme.mode}>
      <VerifyEmail brandName={theme.brandName} tagline={theme.tagline} token={pick(params.token) ?? null} next={nextStepFor(theme)} />
    </main>
  );
}
