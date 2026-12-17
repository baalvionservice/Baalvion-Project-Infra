import Link from 'next/link';
import { Page, Json } from '@/components/Chrome';
import { Showcase } from '@/components/Showcase';
import { NetworkStats } from '@/components/Stats';
import { Ico } from '@/components/Mark';
import { PlatformLogo } from '@/components/Platforms';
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

type Rules = { affiliate_percent: number; affiliate_hold_days: number; min_payout_paise: number; creator_referral_percent: number; creator_referral_window_days: number; creator_referral_hold_days: number };
type Plans = { plans: { id: number; name: string; price_minor: number; currency: string; kind: 'monthly' | 'pack' }[] };
const money = (minor: number, currency: string) => new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: currency === 'INR' ? 0 : 2 }).format(minor / 100);

export default async function Home() {
  const [stats, rules, data] = await Promise.all([publicData<Stats>('/stats'), publicData<Rules>('/rules'), publicData<Plans>('/plans')]);
  const monthly = (data?.plans ?? []).filter((p) => p.kind === 'monthly');
  const share = rules?.affiliate_percent;
  return (
    <Page>
      <section className="hero">
        <span className="pill">{SITE.poweredBy}</span>
        <h1>One platform. Every creator.<br /><span className="grad">Global reach.</span></h1>
        <p className="lead">Upload one video. Turn it into 100, 360 or even 500 versions, and creators post them from their own accounts. You reward the views we can check.</p>
        <div className="row">
          <Link href="/register?next=/brand" className="btn primary big-btn">Get started</Link>
          <a href="#how" className="btn big-btn">Watch how it works →</a>
        </div>
        <p className="eyebrow">Campaigns for</p>
        <ul className="platforms" aria-label="Platforms">{['YouTube', 'Instagram', 'Facebook', 'TikTok'].map((p) => <li key={p}><PlatformLogo name={p} />{p}</li>)}</ul>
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
        <p className="eyebrow-s">Where we are going</p>
        <h2>Our goal: thousands of posts a day,<br /><span className="grad">on thousands of real accounts</span></h2>
        <p className="lead">We are building the network now, towards 10,000 creators. You send one video, we turn it into hundreds of new ones, and real people upload them.</p>
        <p className="buttons"><Link href="/for-creators" className="btn primary big-btn">Be one of the first creators</Link></p>
      </section>

      <section className="band earn" id="earn">
        <p className="eyebrow-s">For creators and partners</p>
        <h2>Share your link. <span className="grad">Get paid.</span></h2>
        <p className="lead">Creators and anyone with an audience can earn with us, for free. Here is what you get in return.</p>
        <div className="trust">
          <article>
            <div className="ic"><Ico name="globe" /></div>
            <h3>Refer companies</h3>
            <p>{share ? `Earn ${share}% of the first monthly plan payment of every company you refer.` : 'Earn a share of the first monthly plan payment of every company you refer.'} No limit on how many.</p>
            {share && monthly.length > 0 && <p className="quiet">{monthly.map((p) => `${p.name}: ${money(Math.floor((p.price_minor * share) / 100), p.currency)}`).join(' · ')} per company, paid in rupees</p>}
          </article>
          {rules && rules.creator_referral_percent > 0 && (
            <article>
              <div className="ic"><Ico name="people" /></div>
              <h3>Invite creators</h3>
              <p>Earn {rules.creator_referral_percent}% of the rewards a creator you invite is paid, for {rules.creator_referral_window_days} days.</p>
            </article>
          )}
          <article>
            <div className="ic"><Ico name="eye" /></div>
            <h3>Post and get rewarded</h3>
            <p>Join campaigns, post the versions, and get paid for the views we check.</p>
          </article>
          <article>
            <div className="ic"><Ico name="shield" /></div>
            <h3>See and trust every rupee</h3>
            <p>Your dashboard shows visits, sign-ups and every payout. Earnings are held {rules?.affiliate_hold_days ?? 14} days, then paid by UPI or bank after two of our staff approve.</p>
          </article>
        </div>
        <p className="buttons"><Link href="/affiliates" className="btn primary big-btn">Join the affiliate program</Link> <Link href="/for-creators" className="btn big-btn">Join as a creator</Link></p>
      </section>

      <section className="band">
        <h2>One video. <span className="grad">100 to 500 versions.</span></h2>
        <p className="lead">Make up to 360 at a time, and run it again for more. Each version gets its own opening line, look and shape. Once you approve them, creators pick them up and upload them.</p>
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
