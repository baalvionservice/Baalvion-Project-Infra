import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { MyChannels } from '@/components/MyChannels';

export const metadata: Metadata = { title: 'My channels', robots: { index: false, follow: false } };

export default function ChannelsPage() {
  return <AppShell><MyChannels /></AppShell>;
}
