import type { Metadata } from 'next';
import { SharedView } from '@/components/SharedView';

export const metadata: Metadata = { title: 'Shared dashboard', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedView token={token} />;
}
