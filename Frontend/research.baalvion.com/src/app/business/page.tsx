import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Business } from '@/components/Business';

export const metadata: Metadata = { title: 'Business: deals, invoices and media kit', robots: { index: false, follow: false } };

export default function BusinessPage() {
  return <AppShell><Business /></AppShell>;
}
