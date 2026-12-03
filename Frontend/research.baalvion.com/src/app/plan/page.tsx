import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Plan } from '@/components/Plan';

export const metadata: Metadata = { title: 'My plan', robots: { index: false, follow: false } };

export default function PlanPage() {
  return <AppShell><Plan /></AppShell>;
}
