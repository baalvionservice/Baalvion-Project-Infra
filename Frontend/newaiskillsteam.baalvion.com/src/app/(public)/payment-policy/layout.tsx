import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site-url';

const description = 'How payments to NEW AI Skills Team are made and billed.';

export const metadata: Metadata = {
  title: 'Payment Policy',
  description,
  alternates: { canonical: absoluteUrl('/payment-policy') },
  openGraph: {
    url: absoluteUrl('/payment-policy'),
    title: 'Payment Policy | NEW AI Skills Team',
    description,
    images: ['/opengraph-image'],
  },
};

export default function PaymentPolicyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
