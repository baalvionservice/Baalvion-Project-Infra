import { LegalPage } from '@/components/site/legal';
import { SITE } from '@/lib/site';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Terms of Service', 'The terms that apply when you use Baalvion AI.', '/terms');

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="29 November 2026">
      <p>These terms are an agreement between you and {SITE.legalName} for your use of Baalvion AI. By creating an account you accept them.</p>
      <h2>Your account</h2>
      <p>You must be at least 18 years old. You need a verified email address to generate. Keep your sign-in details and API keys secret; activity on your account is your responsibility.</p>
      <h2>Credits</h2>
      <ul>
        <li>Generations are paid for in credits. The cost is shown before you generate and you are never charged more than that amount.</li>
        <li>If a generation fails, times out or is blocked by a safety filter, its credits are returned.</li>
        <li>Subscription credits expire at the end of their billing period. Purchased packs expire after the period shown at purchase. Promotional credits expire as stated when issued.</li>
        <li>Credits have no cash value and cannot be transferred.</li>
      </ul>
      <h2>Payments, renewals and refunds</h2>
      <p>Subscriptions renew automatically until cancelled. Cancelling stops the next renewal and you keep access until the end of the paid period. Where a payment is refunded, credits issued for it that remain unspent are removed.</p>
      <h2>Acceptable use</h2>
      <p>You must not use Baalvion AI to create content that is illegal, sexualises minors, depicts real people in a sexual or defamatory way, infringes someone else&apos;s rights, or is designed to deceive or harass. We may remove content and suspend accounts that break these rules.</p>
      <h2>Your content and the outputs</h2>
      <p>You keep whatever rights you have in the material you upload. Your right to use an output depends on the licence of the model that produced it, which the studio shows next to each model. You are responsible for checking that your intended use is permitted.</p>
      <h2>Model providers</h2>
      <p>Generations run on models supplied by third-party providers, shown with each model. Your use is also subject to that provider&apos;s acceptable-use rules and the model&apos;s licence, and you must not use Baalvion AI or its API to resell access to a provider&apos;s models or to build a service that competes with them.</p>
      <h2>The service</h2>
      <p>Models are provided by third parties and can change or be withdrawn. We work to keep the service available but do not guarantee uninterrupted operation.</p>
      <h2>Liability</h2>
      <p>To the extent the law allows, our total liability to you is limited to the amount you paid us in the three months before the claim.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India.</p>
    </LegalPage>
  );
}
