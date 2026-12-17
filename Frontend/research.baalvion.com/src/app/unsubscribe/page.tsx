import type { Metadata } from 'next';
import { Unsubscribe } from '@/components/Unsubscribe';

export const metadata: Metadata = { title: 'Stop the weekly email', robots: { index: false, follow: false } };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <Unsubscribe token={typeof token === 'string' ? token : ''} />;
}
