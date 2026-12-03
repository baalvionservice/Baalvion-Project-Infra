import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { TopicGap } from '@/components/Tools';

export const metadata: Metadata = { title: 'Topic gap', robots: { index: false, follow: false } };

export default function GapPage() {
  return <AppShell><TopicGap /></AppShell>;
}
