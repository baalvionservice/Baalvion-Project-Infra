import type { Metadata } from 'next';
import { AccessApplication } from '@/components/AccessApplication';

export const metadata: Metadata = { title: 'Apply for access', robots: { index: false, follow: false } };

export default function WaitlistPage() {
  return <AccessApplication />;
}
