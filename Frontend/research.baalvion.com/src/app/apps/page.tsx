import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { AppCenter } from '@/components/AppCenter';

export const metadata: Metadata = { title: 'App Center', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><AppCenter /></AppShell>;
}
