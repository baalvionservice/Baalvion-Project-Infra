import type { Metadata } from 'next';
import Link from 'next/link';
import { site } from '@/config/site';

export const metadata: Metadata = {
  title: 'Methodology: how every number is worked out',
  description: 'Where the data comes from, how the opportunity score is calculated, what counts as a small-channel win, how best posting times are found, and what we cannot know.',
  alternates: { canonical: '/methodology' },
};

export default function Methodology() {
  return (
    <div className="wrap narrow prose">
      <span className="kicker">Methodology</span>
      <h1>How every number is worked out</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>Research is only useful if you can check it. This page says exactly where each number comes from and where it is weak. If anything here is unclear, write to <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>.</p>

      <h2>Where the data comes from</h2>
      <p>Everything comes from the official YouTube Data API. For a keyword and country we ask YouTube for up to 50 videos in the order it returns them, then read each video’s public views, length, publish date, tags and description, and each channel’s public subscriber count. We do not scrape YouTube and we do not use private data. A result is a snapshot of one moment.</p>

      <h2>What a snapshot can and cannot tell you</h2>
      <ul>
        <li>YouTube personalises results. Another viewer, in another place or at another time, may see a different order. So no ranking is guaranteed, and we never say it is.</li>
        <li>Channels can hide their subscriber count. Those channels are left out of every calculation that needs it.</li>
        <li>Views and subscriber counts are rounded by YouTube for large channels.</li>
        <li>Saved results are reused for 24 hours (trending lists for 1 hour) so popular searches load instantly. The page tells you how old a result is.</li>
      </ul>

      <h2>Definitions</h2>
      <ul>
        <li><b>Small channel:</b> fewer than 100,000 subscribers.</li>
        <li><b>Small-channel win:</b> a video longer than 3 minutes, from a small channel, with at least 10,000 views.</li>
        <li><b>Winning video:</b> a video whose views are at least equal to its channel’s subscriber count (channels under 1,000 subscribers are treated as 1,000). It means the topic, not just the audience, pulled viewers.</li>
        <li><b>Views vs channel size:</b> a video’s views divided by its channel’s subscribers, on the same basis.</li>
        <li><b>Short:</b> a video of 3 minutes or less.</li>
      </ul>

      <h2>The opportunity score (0 to 100)</h2>
      <p>The score is our own rule of thumb, not a YouTube figure. It adds three parts, using only the videos in the snapshot:</p>
      <ul>
        <li><b>55 points: small channels already win.</b> The share of long videos that are small-channel wins, doubled and capped at 100%.</li>
        <li><b>30 points: giants do not own the top.</b> The share of the first 10 results that do not come from channels with 1,000,000 or more subscribers.</li>
        <li><b>15 points: it is a long-video topic.</b> The share of results that are longer than 3 minutes.</li>
      </ul>
      <p>The label beside the score follows the number of small-channel wins: 3 or more is a <b>good opening</b>, 1 or 2 is <b>possible</b>, none is <b>hard to break into</b>. A high score does not promise views. It says that, in this snapshot, channels your size are already getting them.</p>

      <h2>Tags and hashtags</h2>
      <p>We count the tags and hashtags that appear in at least two of the videos. “Personal finance”, “personalfinance” and “#PersonalFinance” are counted as one. Tags used by only one video are left out because they say nothing about a pattern.</p>

      <h2>Best day and hour to post</h2>
      <p>We look at the publish day and hour of the winning videos. If there are fewer than eight, we say there is not enough data and show nothing, rather than guess. Times are converted to the country’s main time zone; daylight saving is ignored, so they can be an hour off for part of the year.</p>

      <h2>Trending</h2>
      <p>This is YouTube’s own most-popular list for the country (and category, if chosen), as returned when we checked. We add the tags and hashtags that appear most across the list.</p>

      <h2>What we do not show</h2>
      <p>Other channels’ earnings. YouTube does not publish them, and an estimate presented as a fact would mislead you.</p>

      <p style={{ marginTop: 40 }}><Link href="/explore" className="btn btn-primary">Try the explorer</Link></p>
    </div>
  );
}
