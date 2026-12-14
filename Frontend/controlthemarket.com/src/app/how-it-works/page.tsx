import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { Flow } from '@/components/Flow';
import { NetworkStats } from '@/components/Stats';
import { meta } from '@/lib/meta';
import { publicData, type Stats } from '@/lib/public';

export const metadata = meta('How it works', 'From brand brief to creator payout: funding first, content review, view checks and two-person payout approval.', '/how-it-works');

export const revalidate = 60;

export default async function HowItWorks() {
  return (
    <Page trail={[['How it works', '/how-it-works']]}>
      <h1>From brief to payout</h1>
      <Flow />
      <h2>Network results</h2>
      <NetworkStats stats={await publicData<Stats>('/stats')} />
      <h2>How views are checked</h2>
      <p>Today creators submit the view count their platform shows, with proof, and our team checks it before it counts. Automatic collection through official platform connections will be added only where a platform approves it.</p>
      <p>A video can be claimed once. Views from bought, automated or prohibited traffic do not count. Totals across platforms are views, not unique people.</p>
      <h2>How money moves</h2>
      <p>Campaigns start only after the brand&apos;s payment is received. Rewards cannot exceed the funded pool. Payouts are prepared by one person and approved by another. See the <Link href="/policies/reward-policy">reward policy</Link>.</p>
    </Page>
  );
}
