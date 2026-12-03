import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { MyReports } from '@/components/MyReports';

export const metadata: Metadata = { title: 'My reports', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><MyReports /></AppShell>;
}
