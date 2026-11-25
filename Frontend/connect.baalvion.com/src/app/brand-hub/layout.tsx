import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Brand dashboard', path: '/brand-hub', noIndex: true });

export default function BrandHubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
