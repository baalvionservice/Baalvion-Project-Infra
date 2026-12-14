import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';

export const metadata = meta('For creators', 'Open registration. Join eligible campaigns and earn ₹10 per 1,000 verified views of approved campaign videos.', '/for-creators');

export default function ForCreators() {
  return (
    <Page trail={[['For creators', '/for-creators']]}>
      <h1>Get paid for campaign videos that are watched</h1>
      <p className="lead">The standard rate is ₹10,000 for every 1,000,000 verified views (₹10 per 1,000), on approved campaign videos only. Each campaign shows its own rate and rules before you apply.</p>
      <div className="row"><Link className="btn primary" href="/register?next=/creator">Create a creator account</Link><Link className="btn" href="/policies/reward-policy">Reward rules</Link></div>
      <h2>Examples at the standard rate</h2>
      <div className="scroll"><table>
        <thead><tr><th>Verified views</th><th>Reward</th></tr></thead>
        <tbody>{[['100,000', '₹1,000'], ['500,000', '₹5,000'], ['1,000,000', '₹10,000'], ['2,400,000', '₹24,000']].map(([v, r]) => <tr key={v}><td>{v}</td><td>{r}</td></tr>)}</tbody>
      </table></div>
      <p className="muted small">Examples of the calculation, not a promise of views or income. Rewards stop when a campaign&apos;s reward pool is used up. A payout needs a balance of at least ₹1,000, verified identity and payout details, and a finished campaign.</p>
      <h2>Who can join</h2>
      <ul><li>Aged 18 or older.</li><li>You own or manage the social account you add.</li><li>You follow each platform&apos;s rules and label advertising.</li></ul>
      <p>We never ask for your social media password. Registration is open; each campaign has its own eligibility.</p>
    </Page>
  );
}
