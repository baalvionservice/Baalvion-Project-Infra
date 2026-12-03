import type { Metadata } from 'next';
import { Onboarding } from '@/components/Onboarding';

export const metadata: Metadata = { title: 'Welcome', robots: { index: false, follow: false } };

export default function WelcomePage() {
  return <Onboarding />;
}
