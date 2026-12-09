import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { KeywordTracking } from '@/components/Tools';

export const metadata: Metadata = { title: 'Keyword tracking', robots: { index: false, follow: false } };

export default function TrackingPage() {
  return <AppShell><KeywordTracking /></AppShell>;
}
