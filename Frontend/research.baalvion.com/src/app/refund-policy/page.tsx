import type { Metadata } from 'next';
import Link from 'next/link';
import { Operator } from '@/components/Operator';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Refund & cancellation policy', description: `Cancelling a paid ${site.name} plan, and when money is returned.`, alternates: { canonical: '/refund-policy' } };

export default function RefundPolicy() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <div className="wrap narrow prose">
      <h1>Refund &amp; cancellation policy</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>This policy covers paid plans of {site.name}. The free features cost nothing, so there is nothing to refund for them.</p>

      <h2>1. Renewal</h2>
      <p>A paid plan renews automatically every month or every year, whichever you chose, until you cancel. Payments are taken by our payment partner on its own page. For recurring payments in India, your bank or card issuer sends its own notice before each debit and may ask you to approve it.</p>

      <h2>2. Cancelling</h2>
      <ul>
        <li>Cancel at any time on the <Link href="/plan">Plan &amp; billing</Link> page, or by writing to {mail} from the address you signed up with.</li>
        <li>Cancelling stops the next renewal. Your plan keeps working until the end of the period you have already paid for.</li>
        <li>Apart from the cases in section 3, we do not refund the unused part of a period.</li>
      </ul>

      <h2>3. When we refund</h2>
      <ul>
        <li><b>First purchase:</b> ask within 7 days of your first payment for a paid plan and we refund that payment in full.</li>
        <li><b>Duplicate or wrong charge:</b> refunded in full once we have checked it.</li>
        <li><b>Service failure:</b> if a paid feature is materially unavailable or does not work as described and we cannot fix it within a reasonable time, we refund the affected period.</li>
      </ul>
      <p>We may refuse a refund where an account was closed for breaking the <Link href="/terms">terms of service</Link>. Nothing here limits rights you have under law.</p>

      <h2>4. How to ask, and how you are paid back</h2>
      <p>Write to {mail} with the email address on your account, the date and amount, and the receipt number from Plan &amp; billing. We reply within 2 business days. An approved refund goes back to the original payment method, normally within 5 to 10 business days of approval.</p>

      <h2>5. Failed payments</h2>
      <p>If a renewal fails, we keep your plan for a short grace period while the payment is retried. If it still does not go through, the account returns to the free plan. If money left your account but your plan did not change, write to us.</p>
      <Operator />
    </div>
  );
}
