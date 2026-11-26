import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Support', path: '/help-desk', noIndex: true });

export default function HelpDeskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
