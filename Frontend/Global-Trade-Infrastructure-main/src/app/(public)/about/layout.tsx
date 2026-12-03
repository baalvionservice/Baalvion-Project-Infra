import type { Metadata } from 'next';
import { pageMetadata, organizationJsonLd, breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'About Baalvion Trade',
  description:
    'Baalvion Trade is built by Baalvion Industries Private Limited, an Indian company, to help Indian exporters and customs brokers get compliance and paperwork right. Who we are, why we built it and where we are going.',
  path: '/about',
  keywords: ['about Baalvion', 'Baalvion Industries', 'Baalvion Trade company', 'Indian export software company'],
});

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script {...jsonLdScriptProps(organizationJsonLd())} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'About', path: '/about' }]))} />
      {children}
    </>
  );
}
