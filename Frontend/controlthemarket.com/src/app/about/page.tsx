import { LEGAL_ENTITY_NAME, CIN, ENTITY_TYPE, REGISTERED_ADDRESS as A } from '@baalvion/company';
import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';

export const metadata = meta('About', 'Control The Market is a creator campaign network operated by Baalvion Industries Private Limited.', '/about');

export default function About() {
  return (
    <Page trail={[['About', '/about']]}>
      <h1>About Control The Market</h1>
      <p className="lead">A creator campaign network built on three rules: open registration, clear reward calculations and no payout promise without funding behind it.</p>
      <h2>Who operates it</h2>
      <p>{LEGAL_ENTITY_NAME} ({ENTITY_TYPE}), CIN {CIN}.<br />Registered office: {A.street}, {A.locality}, {A.region} {A.postalCode}, India.</p>
      <p><Link href="/contact">Contact us</Link></p>
    </Page>
  );
}
