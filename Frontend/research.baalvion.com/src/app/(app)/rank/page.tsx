import type { Metadata } from 'next';
import { RankTracking } from '@/components/Rank';

export const metadata: Metadata = { title: 'Rank tracking', robots: { index: false, follow: false } };

export default function Page() {
  return <><RankTracking /></>;
}
