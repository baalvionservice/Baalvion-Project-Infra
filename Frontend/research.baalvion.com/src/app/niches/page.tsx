import type { Metadata } from 'next';
import { AppShell } from '@/components/AppShell';
import { NicheBoard } from '@/components/NicheBoard';

// Built from visitors' searches and loaded in the browser, so it is not offered to search engines.
export const metadata: Metadata = {
  title: 'Niche board',
  description: 'YouTube topics searched lately, each with an Enter now, Wait or Avoid verdict and the videos behind it.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/niches' },
};

export default function NichesPage() {
  return <AppShell><NicheBoard /></AppShell>;
}
