import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { CompareChannels } from '@/components/Tools2';

export const metadata: Metadata = { title: 'Compare channels', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><CompareChannels /></AppShell>;
}
