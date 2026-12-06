import type { Metadata } from 'next';
import Link from 'next/link';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Terms of service', description: `The terms for using ${site.name}.`, alternates: { canonical: '/terms' } };

export default function Terms() {
  return (
    <div className="wrap narrow prose">
      <h1>Terms of service</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>These terms apply when you use {site.name} (the “Service”), provided by {site.company}. By using the Service you agree to them. If you do not agree, please do not use it.</p>

      <h2>1. What the Service is</h2>
      <p>The Service shows information about public YouTube videos and channels for a keyword and country, such as who ranks, which tags and hashtags recur, and when videos were published. It also shows YouTube’s own trending lists. We obtain this information through the YouTube API Services.</p>

      <h2>2. YouTube</h2>
      <p>The Service uses YouTube API Services. By using it you also agree to be bound by the <a href="https://www.youtube.com/t/terms" rel="noopener noreferrer" target="_blank">YouTube Terms of Service</a>. Google’s handling of data is described in the <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">Google Privacy Policy</a>. We are not affiliated with or endorsed by YouTube or Google.</p>

      <h2>3. No guarantees</h2>
      <p>Results are a snapshot of what YouTube returned when we checked. What YouTube shows differs by viewer, place and time, so we do not guarantee any ranking, view count, reach or outcome. Scores, such as the opportunity score, are our own rules of thumb and not figures published by YouTube. Information may be incomplete, delayed or wrong. Use your own judgement.</p>

      <h2>4. Acceptable use</h2>
      <ul>
        <li>Use the Service for your own research and publishing decisions.</li>
        <li>Do not use automated means to collect results in bulk, to copy the Service’s data into another product, or to resell it.</li>
        <li>Do not try to disrupt the Service, bypass its limits, or access it in a way that harms other users.</li>
        <li>Follow the law and the YouTube Terms of Service.</li>
      </ul>
      <p>We may limit or block use that breaks these rules or puts the Service at risk. The Service has daily capacity limits, so at busy times a new search may ask you to try again later.</p>

      <h2>5. Plans, payments and waiting lists</h2>
      <p>Some features are free. Paid plans can be bought only when a price is shown to you before you pay, and access to some features may first require an approved application from the waiting list. Joining a list creates no obligation for you or for us.</p>
      <ul>
        <li>A paid plan is a subscription that renews every month or year, as you chose, until you cancel it. The price and currency are shown before you pay; taxes may be added.</li>
        <li>Some currencies are offered only to customers in their own country; Indian rupee prices are for customers in India. We may refuse or cancel, with a refund, a subscription bought at a price not offered in your country.</li>
        <li>Payments are taken by our payment partner on its own page. We do not see or store your card, UPI or bank details.</li>
        <li>In India you may instead pay once, through PayU or Cashfree, for one month or one year. That payment does not renew and nothing is charged later; access ends when the period does. Paying again for the same plan before then adds to the time left.</li>
        <li>You can cancel at any time. Upgrades start when confirmed; downgrades start at the end of the period you have paid for.</li>
        <li>Each plan has fair-use allowances, shown with the plan. If we change a price, people already subscribed keep the price they agreed to for that subscription.</li>
        <li>Cancellation and refunds follow our <Link href="/refund-policy">refund and cancellation policy</Link>, and access is delivered as described in our <Link href="/shipping-policy">delivery policy</Link>.</li>
      </ul>

      <h2>6. Our content</h2>
      <p>The Service, its design and the way results are presented belong to {site.company}. YouTube video titles, channel names and similar data belong to their owners and are shown to inform your research.</p>

      <h2>7. Availability and liability</h2>
      <p>The Service is provided “as is” and “as available”. To the fullest extent the law allows, {site.company} is not liable for any indirect or consequential loss, or for loss of revenue, views or opportunity, arising from use of the Service. Nothing in these terms limits liability that cannot be limited by law.</p>

      <h2>8. Governing law</h2>
      <p>These terms are governed by the laws of India. Courts at Virar, Maharashtra, India have exclusive jurisdiction, without limiting rights a consumer has by law.</p>

      <h2>9. Changes</h2>
      <p>We may update these terms. The date at the top shows the latest version. If you keep using the Service after a change, you accept the new terms.</p>

      <h2>10. Contact</h2>
      <p>Questions about these terms: <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>. See also <Link href="/contact">Contact us</Link> and <Link href="/grievance">complaints</Link>.</p>
    </div>
  );
}
