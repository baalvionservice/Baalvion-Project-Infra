import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Thumbnails } from '@/components/Thumbnails';

export const metadata: Metadata = { title: 'Thumbnails', robots: { index: false, follow: false } };

export default function ThumbnailsPage() {
  return <AppShell><Thumbnails /></AppShell>;
}
