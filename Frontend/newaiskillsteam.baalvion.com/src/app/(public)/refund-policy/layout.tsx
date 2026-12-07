import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site-url';

const description = 'When and how NEW AI Skills Team payments are refunded.';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description,
  alternates: { canonical: absoluteUrl('/refund-policy') },
  openGraph: {
    url: absoluteUrl('/refund-policy'),
    title: 'Refund Policy | NEW AI Skills Team',
    description,
    images: ['/opengraph-image'],
  },
};

export default function RefundPolicyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
