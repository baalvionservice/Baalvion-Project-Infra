import { Building2, KeyRound, Receipt, Scale } from 'lucide-react';
import { Container } from '@/components/ui';
import { ContactForm } from '@/components/site/contact-form';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Enterprise', 'Volume credit pricing, contracted terms and API access for teams and agencies building on Baalvion AI.', '/enterprise');

const POINTS = [
  { icon: Receipt, title: 'Volume pricing', body: 'Credit allocations sized to your actual usage, invoiced on agreed terms.' },
  { icon: KeyRound, title: 'API at scale', body: 'Raise per-key rate limits and run generations from your own systems with signed completion webhooks.' },
  { icon: Scale, title: 'Contracted terms', body: 'Written agreements covering usage rights, data handling and support expectations.' },
  { icon: Building2, title: 'For agencies', body: 'Run client work through one account with separate projects per client.' },
];

export default function EnterprisePage() {
  return (
    <Container className="py-16">
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <p className="eyebrow mb-3">Enterprise</p>
          <h1 className="heading text-4xl sm:text-5xl">Generative media for your whole team.</h1>
          <p className="mt-5 text-lg text-muted">Tell us what you need to make and how much of it. We will come back with a plan that fits, rather than a tier that almost does.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {POINTS.map((p) => (
              <div key={p.title} className="card p-5">
                <p.icon className="h-5 w-5 text-accent" aria-hidden />
                <h2 className="heading mt-3 text-base">{p.title}</h2>
                <p className="mt-1.5 text-sm text-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
        <div><ContactForm defaultTopic="sales" /></div>
      </div>
    </Container>
  );
}
