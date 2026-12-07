import { LegalPage } from '@/components/site/legal';
import { SITE } from '@/lib/site';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Privacy Policy', 'How Baalvion AI collects, uses and protects your information.', '/privacy');

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="7 December 2026">
      <p>This policy explains what {SITE.legalName} (&ldquo;we&rdquo;) collects when you use Baalvion AI at ai.baalvion.com, why, and the choices you have.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong className="text-foreground">Account details.</strong> Your email address and password are held by the Baalvion identity service that signs you in. The Baalvion AI service itself stores an account reference, not your password.</li>
        <li><strong className="text-foreground">What you create.</strong> Prompts, settings, files you upload and the results generated for you.</li>
        <li><strong className="text-foreground">What you organise.</strong> Brand details, post drafts and schedules, social account handles you list, workflows, and your name in teams if you give one. Listing a handle does not connect the account, and we never ask for a social media password.</li>
        <li><strong className="text-foreground">Billing records.</strong> Payment amounts, status and references. Card and bank details are entered with our payment processor, Razorpay, and are not stored by us.</li>
        <li><strong className="text-foreground">Usage and security data.</strong> Request logs, API usage and audit records needed to run the service, prevent abuse and resolve disputes.</li>
      </ul>
      <h2>How your content is processed</h2>
      <p>To generate a result we send your prompt, settings and any input file to the model provider that runs the chosen model. The provider is shown with each model; providers may keep request data and usage information for a period under their own terms, and may process it on servers outside India. Results are copied into our private storage and served to you only through short-lived links.</p>
      <p>Camera information, including location, is removed from images you upload. It is not removed from video or audio files. Uploads may be checked by a malware scanner.</p>
      <h2>Teams</h2>
      <p>Content you add to a team workspace is visible to that team&apos;s members according to their role. The team owner and administrators can see how many credits each member used, but not their prompts.</p>
      <h2>Why we use it</h2>
      <ul>
        <li>To provide the service, charge the correct credits and keep your history.</li>
        <li>To process payments and meet our accounting and tax obligations.</li>
        <li>To detect and prevent fraud, abuse and content that breaks our Terms.</li>
      </ul>
      <h2>Analytics</h2>
      <p>If you accept in the cookie banner, we use Google Analytics to count visits to our public pages and see which pages are useful. Google sets cookies and receives details such as the page address, your browser and device type and your approximate location. We have turned off Google signals and advertising personalisation. Nothing is loaded unless you accept. To change your answer, delete this site&apos;s cookies and stored data in your browser, and the banner will ask again.</p>
      <h2>Sharing</h2>
      <p>We share data only with the processors needed to run the service (model providers, payment processing, storage and email delivery), or where the law requires it. We do not sell personal data.</p>
      <h2>Retention and deletion</h2>
      <p>You can delete individual results from your history at any time. Billing and audit records are kept for as long as the law requires. If you delete your data, we keep a one-way fingerprint of your sign-in only so that free credits and promo codes you already used cannot be claimed again, and drop it when they lapse. Your personal workspace is deleted entirely. Files and posts you added to a team that continues stay with that team, no longer linked to your account details; hand over or delete a team you own before deleting your data. Request logs are removed after 90 days and notifications after 180.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct or delete your personal data through the contact page. We will respond within the time the applicable law allows.</p>
      <h2>Contact</h2>
      <p>{SITE.legalName}, CIN {SITE.cin}. Use the contact page to reach us about this policy.</p>
    </LegalPage>
  );
}
