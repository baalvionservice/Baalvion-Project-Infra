import { AppShell } from '@/components/AppShell';
import type { Metadata } from 'next';
import { Outliers } from '@/components/Outliers';

export const metadata: Metadata = {
  title: 'Outlier videos: topics that beat their channel’s size',
  description: 'Videos from small channels that got far more views than their channel’s size, found in real searches. A sign the topic, not the channel, pulled the audience.',
  alternates: { canonical: '/outliers' },
};

export default function OutliersPage() {
  return (
    <AppShell>
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Outliers</span>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}>Small channels, big views</h1>
      <p style={{ marginTop: 14, color: 'var(--muted)', fontSize: 18, maxWidth: 680 }}>Videos longer than three minutes, from channels under 100,000 subscribers, with views at least three times their channel’s size. They show topics worth studying. Study the idea, never copy the video.</p>
      <Outliers />
    </div>
    </AppShell>
  );
}
