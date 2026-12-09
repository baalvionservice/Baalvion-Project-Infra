import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Analyzer } from '@/components/Analyzer';

export const metadata: Metadata = { title: 'Title and thumbnail', robots: { index: false, follow: false } };

export default function AnalyzerPage() {
  return <AppShell><Analyzer /></AppShell>;
}
