import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Creator dashboard', path: '/studio', noIndex: true });

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
