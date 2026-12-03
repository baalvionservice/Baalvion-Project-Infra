import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Your data', path: '/my-data', noIndex: true });

export default function MyDataLayout({ children }: { children: React.ReactNode }) {
  return children;
}
