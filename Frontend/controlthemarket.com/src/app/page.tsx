import Link from 'next/link';
import { Page, Json } from '@/components/Chrome';
import { Showcase } from '@/components/Showcase';
import { NetworkStats } from '@/components/Stats';
import { Ico } from '@/components/Mark';
import { meta } from '@/lib/meta';
import { publicData, type Stats } from '@/lib/public';
import { count, SITE } from '@/lib/site';

export const revalidate = 60;
export const metadata = {
  ...meta('Creator campaign network', 'Upload one video, approve many versions, and have creators post them. Rewards are paid for checked views, within your budget.', '/'),
  title: { absolute: 'Control The Market: One platform. Every creator. Global reach.' },
};

const FAQ: [string, string][] = [
  ['What do I get?', 'Versions of your video that you approve, posts by creators from their own accounts, and a dashboard showing the posts, the checked views and the budget used.'],
  ['Who posts my videos?', 'Creators accepted into your campaign. Each shows that an account is theirs with a code in its profile, which our team checks.'],
  ['Can I approve what goes out?', 'Yes. You approve the versions before creators can take them, and each post is reviewed.'],
  ['What does it cost?', 'Two separate things: credits make versions of your video, and a campaign budget pays creators for verified views.'],
  ['How do I start a campaign?', 'Send a brief with your goal, platforms, dates and budget. We review it and send a price. Nothing goes live until you approve it and pay.'],
  ['Are views guaranteed?', 'No. Any estimate we share is labelled as an estimate.'],
  ['What happens if the reward pool runs out?', 'The campaign stops adding rewards and creators are told. You are not charged more.'],
];

const strip = ['product/v1', 'app/v4', 'podcast/v1', 'product/v4', 'app/v1', 'podcast/v5', 'product/source', 'app/source'];

export default async function Home() {
  const stats = await publicData<Stats>('/stats');
  return (
    <Page>
      <section className="hero">
        <span className="pill">{SITE.poweredBy}</span>
        <h1>One platform. Every creator.<br /><span className="grad">Global reach.</span></h1>
        <p className="lead">Upload one video. We turn it into new versions, and creators post them from their own accounts. You reward the views we can check.</p>
        <div className="row">
          <Link href="/register?next=/brand" className="btn primary big-btn">Get started</Link>
          <a href="#how" className="btn big-btn">Watch how it works →</a>
        </div>
        <p className="eyebrow">Campaigns for</p>
        <ul className="platforms" aria-label="Platforms">{['YouTube', 'Instagram', 'Facebook', 'TikTok'].map((p) => <li key={p}><i />{p}</li>)}</ul>
      </section>

      <section className="facts" aria-label="At a glance">
        {stats && stats.views > 0
          ? <div><strong className="grad">{count(stats.views)}</strong><span>Verified video views</span></div>
          : <div><strong className="grad">12 looks</strong><span>Each in vertical, square and wide, from one video</span></div>}
        <div><strong>2 people</strong><span>Approve every payout before money moves</span></div>
      </section>

      <section className="band">
        <p className="eyebrow-s">Built for trust</p>
        <h2>Every step is <span className="grad">checked</span></h2>
        <div className="trust">
          <article><div className="ic"><Ico name="eye" /></div><h3>Only checked views earn</h3><p>Rewards are paid for views we verify, never for numbers a creator reports.</p></article>
          <article><div className="ic"><Ico name="layers" /></div><h3>You approve every version</h3><p>Nothing reaches a creator until you have approved it.</p></article>
          <article><div className="ic"><Ico name="label" /></div><h3>Labelled paid promotion</h3><p>Every post carries the advertising label the campaign names.</p></article>
          <article><div className="ic"><Ico name="shield" /></div><h3>Two people approve payouts</h3><p>No single person can both prepare and approve a payout.</p></article>
        </div>
      </section>

      <section className="band">
        <h2>Your one video turns into <span className="grad">many</span></h2>
        <p className="lead">Each version gets its own opening line, look and shape.</p>
        <Showcase />
      </section>

      <section className="band" id="how">
        <h2>How it works, in 24 seconds</h2>
        <div className="film">
          <video controls preload="none" playsInline poster="/video/how-it-works.webp" width={1280} height={720} aria-label="How a campaign works. The same steps are written below.">
            <source src="/video/how-it-works.mp4" type="video/mp4" />
          </video>
        </div>
        <ol className="steps">
          <li><strong>Upload one video</strong> Set your brief, dates and budget.</li>
          <li><strong>Get many versions</strong> You approve them.</li>
          <li><strong>Creators post them</strong> From accounts they own, marked as paid promotion.</li>
          <li><strong>Pay for checked views</strong> Rewards never pass your budget.</li>
        </ol>
        <p><Link href="/how-it-works">Read how views are checked and rewards are paid</Link></p>
      </section>

      {stats && stats.views > 0 && (
        <section className="band">
          <h2>Network results</h2>
          <NetworkStats stats={stats} />
        </section>
      )}

      <section className="band">
        <h2>Questions from brands</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>

      <section className="cta">
        <div className="reel" aria-hidden="true">
          <div>{[...strip, ...strip].map((s, i) => <img key={i} src={`/samples/${s}.webp`} alt="" loading="lazy" />)}</div>
        </div>
        <h2>Put your first video to work</h2>
        <p>Upload it, approve the versions and open your campaign to creators.</p>
        <Link href="/register?next=/brand" className="btn primary big-btn">Get started</Link>
      </section>
      <Json data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }} />
    </Page>
  );
}
