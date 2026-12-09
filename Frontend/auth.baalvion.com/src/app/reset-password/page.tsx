import { resolveBrand } from '@/lib/brand';
import { nextStepFor } from '@/lib/themes';
import { ResetPassword } from '@/components/ResetPassword';
import type { CSSProperties } from 'react';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Choose a new password · Baalvion', robots: { index: false, follow: false } };

// Same shell as the sign-in page, themed for the site the reset email came from (?brand=).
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
      <ResetPassword brandName={theme.brandName} tagline={theme.tagline} token={pick(params.token) ?? null} next={nextStepFor(theme)} />
    </main>
  );
}
