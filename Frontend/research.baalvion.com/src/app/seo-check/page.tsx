import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { VideoSeoCheck } from '@/components/Tools2';

export const metadata: Metadata = { title: 'Video SEO check', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><VideoSeoCheck /></AppShell>;
}
