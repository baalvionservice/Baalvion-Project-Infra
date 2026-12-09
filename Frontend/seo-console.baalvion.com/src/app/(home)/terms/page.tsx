import { Legal } from '@/components/legal';
import { meta } from '@/lib/site';

export const metadata = meta('/terms', 'Terms of use', 'The rules for using the website checker: what you may check, how accounts and paid plans work, and where our responsibility ends.');

export default function TermsPage() {
  return <Legal path="/terms" title="Terms of use" sections={[
    ['What the service does', ['It reads web pages and reports on them. The score and advice are our own assessment. We do not promise any search position, number of visitors or income.']],
    ['What you may check', ['Whole-site audits are only for websites you own or are allowed to manage, and we ask you to prove it. Do not use the free check to overload a website or to get around our limits.']],
    ['Your account', ['Keep your password to yourself. You are responsible for what happens under your account and for the people you invite.']],
    ['Plans and payment', ['Paid plans are bought in advance for one month or one year and do not renew by themselves. When a plan ends, your account returns to the free limits and your data is kept.']],
    ['Enquiry forms', ['If you put our check form on your website, you must handle the details you receive lawfully, contact only for what the person agreed to, and delete an entry when asked.']],
    ['Availability and liability', ['The service is in beta and may change or be unavailable. As far as the law allows, our total liability is limited to what you paid us in the twelve months before the claim.']],
    ['Ending', ['You can stop at any time. We may suspend an account that breaks these terms.']],
    ['Law', ['These terms are governed by the law of India. Nothing here removes a right the law gives you that cannot be removed.']],
  ]} />;
}
