import type { Metadata } from 'next';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Privacy policy', description: `How ${site.name} handles your information.`, alternates: { canonical: '/privacy' } };

export default function Privacy() {
  return (
    <div className="wrap narrow prose">
      <h1>Privacy policy</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>This policy explains what {site.name}, provided by {site.company}, collects and why. We keep it short because we collect very little.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Keywords and countries you search.</b> We use them to fetch and show results. To make repeat searches instant, the result for a keyword is saved without any link to you, and is deleted within 30 days.</li>
        <li><b>Your email address, only if you join a waiting list.</b> We store the address, the plan you asked about and the date, and use them to email you once when that plan opens. We ask for your consent when you join.</li>
        <li><b>Technical data.</b> Like most websites, our hosting systems may record standard server logs, such as your IP address and the pages requested, for security and troubleshooting. We also use your IP address briefly, in memory, to limit how many new searches one visitor can start in an hour.</li>
      </ul>

      <h2>What we do not do</h2>
      <ul>
        <li>We do not set advertising or analytics cookies, and we do not track you across other sites.</li>
        <li>We do not sell your information.</li>
        <li>We do not ask you to create an account.</li>
      </ul>

      <h2>Browser extension</h2>
      <p>If you install the {site.name} browser extension, it adds a small panel to YouTube and YouTube Studio. It sends a keyword and a country to {site.name} only when you press Check. In YouTube Studio it may read the title you are typing, on your computer, to suggest a keyword; the title itself is not sent, and nothing else from your channel, account or videos is read or sent. The extension keeps your chosen country in your browser’s own settings storage and has no other storage, tracking or advertising.</p>

      <h2>YouTube</h2>
      <p>The Service uses YouTube API Services. Information about public videos and channels comes from YouTube. Google’s handling of data is described in the <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">Google Privacy Policy</a>. You can find out about, and revoke, any access you have given Google through your <a href="https://security.google.com/settings/security/permissions" rel="noopener noreferrer" target="_blank">Google security settings</a>. This Service does not ask you to sign in to Google.</p>

      <h2>Who can see your information</h2>
      <p>Only people at {site.company} who run the Service, and the companies that host it for us. We share information with authorities only where the law requires it.</p>

      <h2>Your choices</h2>
      <p>To be removed from a waiting list, or to ask what we hold about you, write to <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a> from the address you used. We will act on it promptly.</p>

      <h2>Changes</h2>
      <p>If we change this policy, the date above will change. If we begin to collect more, we will say so here before we do.</p>
    </div>
  );
}
