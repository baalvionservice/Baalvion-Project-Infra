import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Workspace } from '@/components/Workspace';

export const metadata: Metadata = { title: 'Workspace: plan and publish', robots: { index: false, follow: false } };

export default function WorkspacePage() {
  return <AppShell><Workspace /></AppShell>;
}
