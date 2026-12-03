import type { Metadata } from 'next';
import { AppShell } from '@/components/AppShell';
import { Dashboard } from '@/components/Dashboard';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false, follow: false } };

export default function DashboardPage() {
  return <AppShell><Dashboard /></AppShell>;
}
