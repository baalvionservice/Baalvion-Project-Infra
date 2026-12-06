import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicFooter, PublicHeader } from '@/components/landing/chrome';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-lg px-5 py-20">
        <h1 className="text-[28px] font-semibold">This page was not found</h1>
        <p className="mt-3 text-muted">The address may be mistyped, or the page has moved. These may help:</p>
        <ul className="mt-5 space-y-2">
          <li><Link href="/" className="link">The home page</Link></li>
          <li><Link href="/#book" className="link">Book a demonstration</Link></li>
          <li><Link href="/contact" className="link">Contact us</Link></li>
          <li><Link href="/accounts" className="link">Sign in to your account</Link></li>
        </ul>
      </main>
      <PublicFooter />
    </>
  );
}
