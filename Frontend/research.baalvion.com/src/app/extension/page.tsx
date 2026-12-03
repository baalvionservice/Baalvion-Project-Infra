import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { ExtensionConnect } from '@/components/ExtensionConnect';

export const metadata: Metadata = { title: 'Connect your browser', robots: { index: false, follow: false } };

export default function ExtensionPage() {
  return <AppShell><ExtensionConnect /></AppShell>;
}
