import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';

export const metadata = meta('Questions and answers', 'Common questions about joining, view checks, rewards, payouts and running campaigns.', '/faq');

const FAQ: [string, string][] = [
  ['Is every video I post paid?', 'No. Only videos approved for a campaign you were accepted into, published inside its dates.'],
  ['When can I be paid?', 'After the campaign finishes and its dispute window passes, with a balance of at least ₹1,000 and verified payout details. Smaller balances carry over.'],
  ['Do you need my social password?', 'No. Never share it with anyone.'],
  ['How do you know an account is mine?', 'We give you a short code to put in your profile bio, and our team checks it.'],
  ['Are views guaranteed to brands?', 'No.'],
  ['What happens if a reward pool runs out?', 'The campaign stops adding rewards and creators are told.'],
];

export default function Faq() {
  return (
    <Page trail={[['Questions', '/faq']]}>
      <h1>Questions and answers</h1>
      {FAQ.map(([q, a]) => <section key={q} className="card" style={{ marginBottom: 12 }}><h2 style={{ margin: 0, fontSize: '1.05rem' }}>{q}</h2><p>{a}</p></section>)}
      <p>Something else? <Link href="/contact">Write to us</Link>.</p>
    </Page>
  );
}
