import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Outliers } from '@/components/Outliers';

export const metadata: Metadata = {
  title: 'Discover: outlier videos, title formats and thumbnails',
  description: 'Videos from small channels that got far more views than their channel’s size, found in real searches, with the title shapes and thumbnails they share.',
  alternates: { canonical: '/outliers' },
};

export default function OutliersPage() {
  return (
    <AppShell>
      <div className="wrap page-top ds-page">
        <h1>Discover what small channels win with</h1>
        <p className="muted">Videos from channels under 100,000 subscribers with views at least three times their size, from searches made here. Study the idea, never copy the video.</p>
        <Outliers />
      </div>
    </AppShell>
  );
}
