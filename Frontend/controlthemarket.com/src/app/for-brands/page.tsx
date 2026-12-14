import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';

export const metadata = meta('For brands', 'Run a funded creator video campaign with content approval, a fixed reward budget and checked view reporting.', '/for-brands');

export default function ForBrands() {
  return (
    <Page trail={[['For brands', '/for-brands']]}>
      <h1>Put your video in front of new audiences</h1>
      <p className="lead">You set the brief and the budget. We review it, open it to eligible creators, check what they post and report the views we can verify.</p>
      <div className="row"><Link className="btn primary" href="/brand">Start a campaign</Link><Link className="btn" href="/contact">Ask for a pilot</Link></div>
      <h2>What you get</h2>
      <div className="grid">
        <div className="card"><h3>A fixed budget</h3><p>You approve the price before paying. Creator rewards stop at the pool you funded.</p></div>
        <div className="card"><h3>Content control</h3><p>Allowed edits, prohibited claims and the advertising disclosure are agreed up front. Each post is reviewed.</p></div>
        <div className="card"><h3>Clear reporting</h3><p>Posts, creators, checked views and budget used, in your own dashboard.</p></div>
      </div>
      <h2>Campaign steps</h2>
      <ol><li>Add your company details.</li><li>Submit the brief: goal, platforms, dates, assets and budget.</li><li>We review it and send a price.</li><li>You approve and pay. The campaign goes live after the money is received.</li><li>Follow results, then receive the final figures.</li></ol>
      <p className="note">We do not guarantee a number of views. Any estimate we share is labelled as an estimate.</p>
    </Page>
  );
}
