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

      <h2>If you create an account</h2>
      <p>An account is optional. We store your email address, an optional name, and your password in a protected (hashed) form, in Baalvion’s shared sign-in service, which also serves other Baalvion products. We also store the keywords you save, the country and language you chose, and the score and typical views each time you re-check one, so we can show how it changes. To stay signed in we set a sign-in cookie that is necessary for the account to work; it is not used for advertising or tracking. You can delete every saved keyword and its history yourself from the My keywords page. To close the account itself, write to <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a> from the address you signed up with.</p>

      <h2>Sign in with Google</h2>
      <p>If you choose “Continue with Google”, Google tells us your name and verified email address, and nothing else. We use them only to create or open your account. Google does not tell us your password, and we do not read your YouTube account or channel through sign-in. If we ever ask to connect a YouTube channel (for example to show your own analytics), that is a separate request with its own screen, and we will explain what we read and why before you agree.</p>
      <p>{site.name}’s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>

      <h2>What we do not do</h2>
      <ul>
        <li>We do not set advertising or analytics cookies, and we do not track you across other sites. The only cookie is the sign-in cookie, and only if you log in.</li>
        <li>We do not sell your information.</li>
        <li>We do not require an account to use the explorer. An account is optional and only adds saved keywords.</li>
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
