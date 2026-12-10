import type { Metadata } from 'next';
import { AppShell } from '@/components/AppShell';
import { ToolDirectory } from '@/components/ToolDirectory';

export const metadata: Metadata = { title: 'All tools', description: 'Every Baalvion Research tool in one searchable list.', alternates: { canonical: '/tools' }, robots: { index: false, follow: true } };

export default function ToolsPage() {
  return (
    <AppShell>
      <div className="wrap page-top ds-page">
        <h1>All tools</h1>
        <p className="muted">Every tool that works today, in one place.</p>
        <ToolDirectory />
      </div>
    </AppShell>
  );
}
