import type { Metadata } from 'next';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Privacy policy', description: `How ${site.name} handles your information.`, alternates: { canonical: '/privacy' } };

export default function Privacy() {
  const mail = <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>;
  return (
    <div className="wrap narrow prose">
      <h1>Privacy policy</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>This policy explains what {site.name}, provided by {site.company} (“we”), collects, why, who receives it, how long we keep it and how you can remove it. It covers the website, the signed-in dashboard and the browser extension.</p>

      <h2>1. What we collect</h2>
      <h3>Without an account</h3>
      <ul>
        <li><b>Keywords and countries you search.</b> We use them to fetch and show results. To make repeat searches instant, the result for a keyword is saved without any link to you, and is deleted within 30 days.</li>
        <li><b>Your email address, only if you join a waiting list.</b> We store the address, the plan you asked about and the date, and email you once when that plan opens. We ask for your consent when you join.</li>
        <li><b>Technical data.</b> Our hosting systems may record standard server logs (IP address, pages requested) for security and troubleshooting. We also use your IP address briefly, in memory, to limit how many new searches one visitor can start in an hour.</li>
        <li><b>Your country.</b> We work out your country from your IP address, using a list kept on our own server, to show the right currencies. For signed-in accounts we keep the two-letter country and the dates it was seen, to understand where our users are. We do not store the IP address for this. (<a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">IP Geolocation by DB-IP</a>)</li>
      </ul>
      <h3>With an account</h3>
      <ul>
        <li><b>Account details:</b> your email address, an optional name and your password in hashed form, held in Baalvion’s shared sign-in service, which also serves other Baalvion products. If you use “Continue with Google”, Google gives us your name and verified email address only (see section 3).</li>
        <li><b>Your research:</b> saved keywords with country, language and the score and typical views from each re-check; channels you follow; rank-tracking follows and the daily positions we record; projects, saved reports and workspace items you create.</li>
        <li><b>Earlier access applications:</b> if you applied while new accounts were opened by approval, we still hold your name or creator name, country, subject, a short description, links to your social profiles and your follower and view figures. We read the public subscriber count of a YouTube channel you list from YouTube. We also keep the decision and any note. We no longer take new applications, and you can delete yours from your account page.</li>
        <li><b>Visit days:</b> the days you opened the site while signed in, kept for 90 days, to show how many days in a row you came back. Included in your download and removed when you delete your data.</li>
        <li><b>Weekly summary choice:</b> only if you switch the weekly summary email on, we keep your sign-in email address for it, when you agreed and when we last sent it. Nothing is sent unless you turn it on, and every email has a link to stop it.</li>
        <li><b>Set-up answers</b> you give after signing up (role, experience, focus, channel name). You may skip them.</li>
        <li><b>Business records you enter:</b> deals, invoices, payments and rights you choose to record, and the enquiries sent to your public media kit.</li>
        <li><b>Content checks:</b> when you run a risk check, we store the title you give, the word count, a fingerprint, and the findings. The text itself is checked and not kept.</li>
        <li><b>Sharing and feedback:</b> share links you create (stored only as a hash and a date), and feedback messages you send.</li>
        <li><b>Plan and payments:</b> your plan, subscription status and payment references. Card, UPI and bank details are entered on the payment company’s own page and are never seen or stored by us.</li>
        <li><b>Usage counters</b> (for example AI credits used) so plan limits can be applied.</li>
      </ul>

      <h2>2. Cookies and similar storage</h2>
      <p>We set a sign-in cookie that is necessary for the account to work, and a preference cookie that remembers your language and currency. If you accept, we also use Google Analytics cookies to count visits to our public pages. We do not set advertising cookies.</p>

      <h2 id="google">3. Google sign-in and YouTube channel connection</h2>
      <h3>Sign in with Google</h3>
      <p>If you choose “Continue with Google”, Google tells us your name and verified email address, and nothing else. We use them only to create or open your account.</p>
      <h3>Connect your YouTube channel (optional)</h3>
      <p>Separately, and only if you choose “Connect YouTube”, Google shows its own consent screen. We request read-only access to:</p>
      <ul>
        <li><b>youtube.readonly</b>: to identify the channel you own (its name and ID).</li>
        <li><b>yt-analytics.readonly</b>: to read your channel’s daily views, watch time and subscribers gained and lost, which we show in your dashboard and use for your channel audit.</li>
        <li><b>yt-analytics-monetary.readonly</b> (optional, asked only if you choose “Also show my revenue”): to show your own revenue figures if your channel has them. It is not requested when you first connect. If you do not allow it, everything else works and revenue stays blank. We never estimate it.</li>
      </ul>
      <p>We never post, edit, delete or upload anything on your channel, and we do not read your private videos’ contents, comments or viewers’ identities. Every day we refresh the last 28 days of those numbers and keep them in your account for up to 30 days, so charts can show change over that period. Your Google refresh token is stored encrypted and is used only for that refresh.</p>
      <p><b>How we use that Google data.</b> Only to provide and improve the features you see in the product: your dashboard, charts, channel audit, reports and, when you ask the AI coach about your channel, the answer to that question. We do not sell it, we do not use it for advertising, and we do not use it to build or train AI models. We do not transfer it to others except as needed to provide those features (see section 4), to comply with law, or for security and abuse prevention, and no person at {site.company} reads it unless you ask us for help with a specific problem, it is needed for security or abuse investigation, or the law requires it. Revenue figures are never sent to our AI provider.</p>
      <p>{site.name}’s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
      <p><b>Disconnecting.</b> You can disconnect a channel at any time from the My channels page. We then revoke our access at Google and delete that channel’s stored numbers and token straight away, and in any case within 7 days. You can also revoke access at any time in your <a href="https://security.google.com/settings/security/permissions" rel="noopener noreferrer" target="_blank">Google security settings</a> (also reachable from your <a href="https://myaccount.google.com/permissions" rel="noopener noreferrer" target="_blank">Google Account permissions</a>); after that our daily refresh stops working, and we delete that channel’s stored data within 30 days of the revocation.</p>

      <h2>4. Who receives your information</h2>
      <ul>
        <li><b>Hosting providers</b> that run our servers, only to run the service.</li>
        <li><b>Our payment gateways</b> (Razorpay and, for one-time rupee payments, PayU or Cashfree), which take payments on their own pages and tell us whether a payment succeeded. For PayU or Cashfree we pass them the name, email address and mobile number you type at checkout.</li>
        <li><b>Our AI provider (Anthropic)</b>, only when you use an AI feature. We send what that feature needs: the text you type, and, if you pick a channel for the coach, that channel’s last 28 days of views, watch time and subscriber change plus your saved keywords and their scores. To find moments for short clips we send the words and times in the captions file you choose; your video is never uploaded. For a thumbnail review we send a smaller copy of the picture you choose and the title you type; we do not keep the picture. If you ask AI to make a thumbnail picture, your description goes to Baalvion AI, our company’s AI service, which passes it to an image provider (fal.ai). We do not send revenue, your email address or your name. We use the provider’s API under terms that do not allow it to train its models on what we send.</li>
        <li><b>YouTube / Google</b>, which supply the data described above. This service uses YouTube API Services. Google’s handling of data is described in the <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">Google Privacy Policy</a>, and use of YouTube API Services is subject to the <a href="https://www.youtube.com/t/terms" rel="noopener noreferrer" target="_blank">YouTube Terms of Service</a>.</li>
        <li><b>Authorities</b>, only where the law requires it.</li>
        <li><b>People with a share link you create.</b> A share link shows a reduced, read-only view (no email, money, deals, usage or plan). You can revoke it at any time.</li>
      </ul>
      <p>We do not sell your information.</p>

      <h2>5. Browser extension</h2>
      <p>The extension adds a small panel to YouTube and YouTube Studio. It sends a keyword and a country to {site.name} only when you press Check. In YouTube Studio it may read the title you are typing, on your computer, to suggest a keyword. That title is sent to {site.name} only if you press the AI title help button (a Pro feature), together with the keyword and country you chose, so that it can write the rewrites; it is not sent in any other way. If you choose to link the extension to your account, it stores a link token in your browser so it can save keywords for you; you can remove it from the Browser extension page. Nothing else from your channel, account or videos is read or sent.</p>

      <h2>6. How long we keep it</h2>
      <ul>
        <li>Data we fetch from YouTube (video and channel titles, tags, names, public subscriber and view counts, search results): refreshed or deleted within 30 days. A daily automatic job removes anything older.</li>
        <li>Keyword scores, rank positions and the numbers from your connected channel: kept for 30 days so charts can show change. Titles and tags are never kept longer than 30 days.</li>
        <li>Cached search results: up to 30 days, not linked to you.</li>
        <li>Waiting-list addresses: until we have emailed you about your plan or you ask us to remove it.</li>
        <li>YouTube channel tokens: until you disconnect the channel or delete your data. If a connection cannot be refreshed for 30 days (for example because you revoked access at Google), we revoke and delete it and its numbers.</li>
        <li>Everything else in your account: until you delete it or close your account.</li>
        <li>Payment and subscription records: for as long as the law requires us to keep accounting records, even after you close the account.</li>
      </ul>

      <h2>7. Your choices and rights</h2>
      <p>From your account page you can download a copy of your data and delete your research data (saved keywords, followed channels, connected channels and their numbers, AI usage, reports, workspaces, business records, linked browsers, set-up answers, your access application and share links). Deleting your research data does not remove the sign-in account, your payment and subscription records, or records we must keep by law. To close the account, or to ask what we hold, correct it or remove it, write to {mail} from the address you signed up with. We will act on it promptly, and delete data we received from YouTube within 7 days of your request. You may also withdraw any consent you gave.</p>
      {site.grievanceEmail ? <p><b>Grievance officer.</b> For complaints about how we handle your personal data, write to <a href={`mailto:${site.grievanceEmail}`}>{site.grievanceEmail}</a>.</p> : null}

      <h2>8. Security</h2>
      <p>Passwords are hashed. Google tokens are encrypted. Share and browser-link tokens are stored only as hashes. Traffic is encrypted in transit. No system is perfectly secure; if a breach affects you we will tell you as the law requires.</p>

      <h2>9. Children</h2>
      <p>The Service is not directed to children under 18 and we do not knowingly collect their information.</p>

      <h2>10. Changes</h2>
      <p>If we change this policy, the date above will change. If we begin to collect more, we will say so here before we do.</p>
    </div>
  );
}
