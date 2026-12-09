import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Account } from '@/components/Account';

export const metadata: Metadata = { title: 'My keywords', robots: { index: false, follow: false } };

export default function AccountPage() {
  return <AppShell><Account /></AppShell>;
}
