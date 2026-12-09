import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Clips } from '@/components/Clips';

export const metadata: Metadata = { title: 'Short clips', robots: { index: false, follow: false } };

export default function ClipsPage() {
  return <AppShell><Clips /></AppShell>;
}
