import type { Metadata } from 'next';
import { pageMetadata, breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Pricing',
  description:
    'Baalvion Trade is free during beta. Launch prices per company, users included: Starter $2,500 a year, Business $6,000 a year, Enterprise from $15,000, plus API plans from $0.',
  path: '/pricing',
  keywords: ['Baalvion Trade pricing', 'trade compliance software price', 'export compliance software cost', 'customs broker software price', 'HS code API price'],
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }]))} />
      {children}
    </>
  );
}
