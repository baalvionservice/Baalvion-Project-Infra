import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Protect } from '@/components/Protect';

export const metadata: Metadata = { title: 'Protect: check a video before you publish', robots: { index: false, follow: false } };

export default function ProtectPage() {
  return <AppShell><Protect /></AppShell>;
}
