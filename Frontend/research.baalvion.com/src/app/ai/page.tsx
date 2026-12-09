import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { AiTools } from '@/components/AiTools';

export const metadata: Metadata = { title: 'AI help', robots: { index: false, follow: false } };

export default function AiPage() {
  return <AppShell><AiTools /></AppShell>;
}
