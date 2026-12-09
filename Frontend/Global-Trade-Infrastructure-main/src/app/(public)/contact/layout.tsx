import type { Metadata } from 'next';
import { Suspense } from 'react';
import { pageMetadata, breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Contact us',
  description:
    'Contact the Baalvion Trade team about getting started as an exporter or customs broker, API early access, or security and privacy. We reply by email, usually within one business day.',
  path: '/contact',
  keywords: ['contact Baalvion Trade', 'Baalvion contact', 'export compliance software demo', 'HS code API early access'],
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact' }]))} />
      {/* The form reads ?topic= with useSearchParams, which needs a Suspense boundary. */}
      <Suspense>{children}</Suspense>
    </>
  );
}
