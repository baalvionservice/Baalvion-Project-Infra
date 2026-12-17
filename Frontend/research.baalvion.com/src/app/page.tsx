import Image from 'next/image';
import Link from 'next/link';
import { AddToChrome } from '@/components/AddToChrome';
import { Icon } from '@/components/Icon';
import { JsonLd } from '@/components/JsonLd';
import { ResultView } from '@/components/Results';
import { SearchForm } from '@/components/SearchForm';
import { faqs, site } from '@/config/site';
import { SAMPLE } from '@/lib/sample';

const FEATURES = [
  { icon: 'search', title: 'Who really ranks', text: 'The top videos in the order YouTube showed them, with each channel’s size, so you can tell a topic that works from a channel that is simply huge.' },
  { icon: 'sprout', title: 'Small-channel openings', text: 'An opportunity score that rises when small channels already win a keyword and falls when giants own the top results.' },
  { icon: 'hash', title: 'Tags and hashtags that repeat', text: 'The tags and hashtags used by several of the top videos, ready to copy into your upload.' },
  { icon: 'clock', title: 'When winners post', text: 'The day and hour that videos beating their channel’s size were published, in that country’s local time.' },
  { icon: 'trend', title: 'Trending by country', text: 'What is most watched right now in 30+ countries and by category, with the hashtags it carries.' },
  { icon: 'globe', title: 'Any niche, any language', text: 'Cooking, finance, gaming, mythology, news. Search in the language your audience uses.' },
] as const;

const MEMBERS = [
  { icon: 'sprout', title: 'One-press thumbnail', text: 'Type your video title. We make the picture, put the title on it, check it at phone size and suggest changes.' },
  { icon: 'trend', title: 'Proven thumbnails', text: 'See real thumbnails from videos that did at least three times their channel’s size on your topic, beside your own.' },
  { icon: 'clock', title: 'Short clips from your video', text: 'Cut the best moments from your own video on your own device, with captions you already have.' },
  { icon: 'users', title: 'Brand deals and media kit', text: 'A public media kit, an enquiry inbox and a deal tracker, so sponsors can find and reach you.' },
] as const;

const SEE = [
  { f: '2-verdict-and-opening', title: 'A plain verdict before you commit', text: 'A clear verdict and the opening a small channel has, from official YouTube data. When the data is thin, it says so, like here: not enough to judge.', alt: 'Baalvion Research panel showing a verdict and an opening for a small channel' },
  { f: '3-speed-window-and-gaps', title: 'How fast the topic moves, and what you are missing', text: 'The speed window shows how quickly new videos are winning. Gaps list the tags and subtopics competitors use that you do not.', alt: 'Baalvion Research panel showing the speed window and topic gaps' },
  { f: '4-winners-and-posting-times', title: 'Who won, and when they posted', text: 'The winning videos, with posted times in your time zone and the channel country’s time zone.', alt: 'Baalvion Research panel listing winning videos and posting times' },
] as const;

const STEPS = [
  { n: '01', title: 'Search a keyword', text: 'Type what your viewers might search for and pick the country you want to reach.' },
  { n: '02', title: 'Read the picture', text: 'See who ranks, whether small channels win, which tags repeat, and when winners posted.' },
  { n: '03', title: 'Make with confidence', text: 'Choose topics with a real opening, title and tag them like the winners, and publish at a proven time.' },
] as const;

const PRINCIPLES = [
  { icon: 'shield', title: 'Snapshots, never promises', text: 'Rankings differ by viewer, place and time. We show what YouTube returned when we checked, and say so on every result.' },
  { icon: 'check', title: 'Official data only', text: 'Everything comes from the YouTube Data API. We do not scrape, and we do not guess at things the data cannot show.' },
  { icon: 'chart', title: 'Thin data is called thin', text: 'If a keyword has too few winners to say when to post, we tell you instead of inventing an answer.' },
  { icon: 'sprout', title: 'Built for small channels', text: 'The score favours keywords where channels like yours already win, not keywords only giants can take.' },
] as const;

const AUDIENCES = [
  { icon: 'users', title: 'Creators', text: 'Pick your next topic, title and tags from evidence instead of a hunch, in your own language.' },
  { icon: 'map', title: 'Agencies', text: 'Research many niches and countries quickly, and bring proof to client conversations.' },
  { icon: 'trend', title: 'Brands and marketers', text: 'See what audiences in a country are watching and which hashtags travel with it.' },
] as const;

export default function Home() {
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />

      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="hero-kicker">Baalvion Research · YouTube research · Free to start</span>
            <h1>Know what to make next, in any niche.</h1>
            <p className="sub">Type a keyword and a country. See who ranks, which hashtags the winners use, when they posted, and whether a small channel has a real chance.</p>
            <SearchForm />
            <p style={{ marginTop: 14 }}><AddToChrome className="btn" label="Get the Chrome extension, free" /></p>
            <p className="try">
              Try
              <Link href="/explore?q=budget+tips&country=US&lang=en">budget tips</Link>
              <Link href="/explore?q=passkeys+explained&country=US&lang=en">passkeys explained</Link>
              <Link href="/explore?q=ramayan+story&country=IN&lang=en">ramayan story</Link>
              <Link href="/explore?q=meal+prep&country=GB&lang=en">meal prep</Link>
            </p>
          </div>
          <aside className="datapanel" aria-label="Example result">
            <div className="dp-head"><span>EXAMPLE RESULT</span><span>{SAMPLE.region} · checked 1 Dec 2026</span></div>
            <p className="dp-q">{SAMPLE.q}</p>
            <div className="dp-score"><b>{SAMPLE.score}</b><span>/ 100</span><i>Possible opening</i></div>
            <dl className="dp-rows">
              <div><dt>Small-channel wins</dt><dd>{SAMPLE.small_wins}</dd></div>
              <div><dt>Typical views</dt><dd>{SAMPLE.median_views}</dd></div>
              <div><dt>Typical length</dt><dd>{SAMPLE.typical_minutes} min</dd></div>
              <div><dt>Shorts in results</dt><dd>{SAMPLE.shorts_share}%</dd></div>
              <div><dt>Posted last 30 days</dt><dd>{SAMPLE.fresh_share}%</dd></div>
            </dl>
            <p className="dp-foot">A real result from our tool. The score is our own rule of thumb, not a YouTube number.</p>
          </aside>
        </div>
      </section>

      <section className="section soft" id="about" aria-labelledby="about-title">
        <div className="wrap narrow">
          <div className="head-center">
            <span className="kicker">About the app</span>
            <h2 id="about-title">What is Baalvion Research?</h2>
          </div>
          <p style={{ marginTop: 24 }}>Baalvion Research is a web tool from {site.company} that helps YouTube creators decide what video to make next. Type a keyword and a country, and Baalvion Research shows who ranks, which tags the top videos use, and whether a small channel has a real chance. You can search without an account.</p>
          <p style={{ marginTop: 14 }}>If you choose to connect your own YouTube channel, Baalvion Research reads it with your permission, read-only, to show your channel’s own views, watch time and subscriber changes in your private dashboard. It never posts, edits or deletes anything on your channel, and you can disconnect at any time.</p>
          <p style={{ marginTop: 14 }}><Link href="/privacy#google">How Baalvion Research uses Google and YouTube data</Link> · <Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of use</Link></p>
        </div>
      </section>

      <div className="facts" role="list" aria-label="What we stand on">
        <div className="wrap">
          <div role="listitem"><b>Official data</b><span>YouTube Data API, never scraped</span></div>
          <div role="listitem"><b>30+ countries</b><span>Any keyword, any language</span></div>
          <div role="listitem"><b>Dated snapshots</b><span>Every result shows when it was checked</span></div>
          <div role="listitem"><b>Built for small channels</b><span>Scores favour openings you can win</span></div>
        </div>
      </div>

      <section className="wrap" aria-labelledby="sample-title" style={{ paddingBottom: 96 }}>
        <h2 id="sample-title" className="sr-only">An example result</h2>
        <div className="frame">
          <div className="frame-bar" aria-hidden="true"><i /><i /><i /><span className="url">{site.url.replace(/^https?:\/\//, '')}/explore</span></div>
          <div className="frame-body"><ResultView r={SAMPLE} as="h2" sample /></div>
        </div>
        <p className="sample-note">A real result from our tool, checked 1 December 2026, shortened to 5 of its 15 rows.</p>
      </section>

      <section className="section soft" id="how">
        <div className="wrap">
          <div className="head-center">
            <span className="kicker">How it works</span>
            <h2>From a keyword to a decision in a minute</h2>
          </div>
          <div className="grid g3">
            {STEPS.map((s) => (
              <div className="card" key={s.n}><span className="step-no">{s.n}</span><h3>{s.title}</h3><p>{s.text}</p></div>
            ))}
          </div>
        </div>
      </section>


      <section className="section" id="see">
        <div className="wrap">
          <div className="head-center">
            <span className="kicker">On YouTube itself</span>
            <h2>The answer sits next to the video you are about to copy</h2>
            <p className="lede">The browser extension puts the same verdict, speed window and topic gaps on YouTube search and watch pages. Real screenshots.</p>
          </div>
          {SEE.map((s, i) => (
            <div className={`see-row${i % 2 ? ' flip' : ''}`} key={s.f}>
              <div className="see-text"><span className="step-no">0{i + 1}</span><h3>{s.title}</h3><p>{s.text}</p></div>
              <figure className="see-shot"><Image src={`/screens/${s.f}.webp`} alt={s.alt} width={1280} height={800} loading="lazy" unoptimized /></figure>
            </div>
          ))}
          <p style={{ textAlign: 'center', marginTop: 12 }}><Link href="/features" className="btn">All features <Icon name="arrow" size={17} /></Link> <Link href="/vs" className="btn">Compare with other tools</Link></p>
        </div>
      </section>

      <section className="section soft" id="features">
        <div className="wrap">
          <div className="head-center">
            <span className="kicker">What you get</span>
            <h2>Everything you check before you hit record</h2>
            <p className="lede">One page per keyword, with the data shown plainly and the limits written next to it.</p>
          </div>
          <div className="grid g3">
            {FEATURES.map((f) => (
              <div className="card" key={f.title}><div className="icon-box"><Icon name={f.icon} size={22} /></div><h3>{f.title}</h3><p>{f.text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="members">
        <div className="wrap">
          <div className="head-center">
            <span className="kicker">For serious creators</span>
            <h2>When YouTube is your business</h2>
            <p className="lede">Paid plans add the tools that turn research into finished work. Free stays free.</p>
          </div>
          <div className="grid g2">
            {MEMBERS.map((f) => (
              <div className="card" key={f.title}><div className="icon-box"><Icon name={f.icon} size={22} /></div><h3>{f.title}</h3><p>{f.text}</p></div>
            ))}
          </div>
          <p style={{ textAlign: 'center', marginTop: 28 }}><Link href="/pricing" className="btn btn-primary btn-lg">See plans and prices</Link></p>
        </div>
      </section>

      <section className="section soft" id="honest">
        <div className="wrap">
          <div style={{ maxWidth: 680 }}>
            <span className="kicker">Honest by design</span>
            <h2>Research you can trust, because it tells you where it is weak</h2>
          </div>
          <div className="grid g2" style={{ marginTop: 44, gap: 36 }}>
            {PRINCIPLES.map((p) => (
              <div className="principle" key={p.title}>
                <div className="icon-box" style={{ flex: 'none' }}><Icon name={p.icon} size={22} /></div>
                <div><h3>{p.title}</h3><p>{p.text}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="who">
        <div className="wrap">
          <div className="head-center"><span className="kicker">Who it is for</span><h2>For anyone who publishes on YouTube</h2></div>
          <div className="grid g3">
            {AUDIENCES.map((a) => (
              <div className="card" key={a.title}><div className="icon-box"><Icon name={a.icon} size={22} /></div><h3>{a.title}</h3><p>{a.text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section soft faq" id="faq">
        <div className="wrap narrow">
          <div className="head-center"><span className="kicker">Questions</span><h2>Straight answers</h2></div>
          <div style={{ marginTop: 36 }}>
            {faqs.slice(0, 5).map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
          <p style={{ marginTop: 24, textAlign: 'center' }}><Link href="/faq" className="btn">All questions <Icon name="arrow" size={17} /></Link></p>
        </div>
      </section>

      <section className="section">
        <div className="cta">
          <h2>Find your next video before anyone else does</h2>
          <p>Free to use. No sign-up. Search any keyword in any country.</p>
          <SearchForm />
        </div>
      </section>
    </>
  );
}
