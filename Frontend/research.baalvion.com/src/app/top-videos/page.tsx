import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { TopVideos } from '@/components/Strategy';

export const metadata: Metadata = { title: 'Top videos', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><TopVideos /></AppShell>;
}
