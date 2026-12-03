import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { StrategyBuilder } from '@/components/Strategy';

export const metadata: Metadata = { title: 'Strategy builder', robots: { index: false, follow: false } };

export default function Page() {
  return <AppShell><StrategyBuilder /></AppShell>;
}
