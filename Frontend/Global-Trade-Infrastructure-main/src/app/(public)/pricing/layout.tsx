import type { Metadata } from 'next';
import { pageMetadata, breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Pricing in rupees',
  description:
    'Baalvion Trade is free during beta. Planned plans after launch: Free, Exporter ₹2,999, Exporter Pro ₹9,999 and Broker ₹14,999 a month, plus API plans from ₹0. Prices exclude GST.',
  path: '/pricing',
  keywords: ['Baalvion Trade pricing', 'export compliance software price India', 'CHA software price', 'HS code API price', 'sanctions screening API price'],
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }]))} />
      {children}
    </>
  );
}
