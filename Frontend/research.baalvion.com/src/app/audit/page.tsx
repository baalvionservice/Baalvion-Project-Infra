import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { ChannelAudit } from '@/components/Audit';

export const metadata: Metadata = { title: 'Channel audit', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><ChannelAudit /></AppShell>;
}
