import { Page } from '@/components/Chrome';
import { Ico } from '@/components/Mark';
import { meta } from '@/lib/meta';
import { EnterpriseForm } from './EnterpriseForm';

export const metadata = meta('Enterprise', 'For brands and agencies promoting many videos: volume pricing, one contact on our team, and help setting up campaigns.', '/enterprise');

const POINTS: [Parameters<typeof Ico>[0]['name'], string, string][] = [
  ['people', 'One contact on our team', 'A named person helps you set up your campaigns and answers you directly.'],
  ['layers', 'Volume pricing', 'Credits and campaign fees set for the number of videos and campaigns you run.'],
  ['shield', 'Bank transfer billing', 'Pay by bank transfer against a quote, with a refund policy in writing.'],
  ['eye', 'Reports for your team', 'See every post and its checked views in one dashboard, and invite your team.'],
];

export default function Enterprise() {
  return (
    <Page trail={[['Enterprise', '/enterprise']]}>
      <section className="pricing-head">
        <p className="eyebrow-s">Enterprise</p>
        <h1>Run creator campaigns <span className="grad">at scale</span></h1>
        <p className="lead">For brands and agencies promoting many videos at once. Tell us about your work. If it is a fit, we set up a call.</p>
      </section>
      <div className="trust">
        {POINTS.map(([icon, title, text]) => <article key={title}><div className="ic"><Ico name={icon} /></div><h3>{title}</h3><p>{text}</p></article>)}
      </div>
      <section className="enterprise-form">
        <h2>Request a call</h2>
        <EnterpriseForm />
      </section>
    </Page>
  );
}
