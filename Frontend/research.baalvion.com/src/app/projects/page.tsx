import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Projects } from '@/components/Projects';

export const metadata: Metadata = { title: 'Projects', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><Projects /></AppShell>;
}
