import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { NotAvailable } from '@/components/NotAvailable';

export const metadata: Metadata = { title: 'What YouTube data cannot show', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><NotAvailable /></AppShell>;
}
