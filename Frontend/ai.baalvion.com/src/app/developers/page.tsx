import { notFound } from 'next/navigation';
import { DEVELOPER_API_OPEN } from '@/lib/flags';
import { ArrowRight, Braces, KeyRound, Webhook } from 'lucide-react';
import { ButtonLink, Container } from '@/components/ui';
import { Code } from '@/components/site/code';
import { PUBLIC_API_BASE } from '@/lib/api/public-base';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Developers', 'Generate images, video, audio and 3D from your own code with one API key and one credit balance.', '/developers');

export default function DevelopersPage() {
  if (!DEVELOPER_API_OPEN) notFound();
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="aurora absolute inset-0" aria-hidden />
        <Container className="relative grid gap-12 py-20 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow mb-3">Developers</p>
            <h1 className="heading text-4xl sm:text-5xl">Every model, one API.</h1>
            <p className="mt-5 text-lg text-muted">One key, one balance, one response shape for images, video, audio and 3D. You never need an account with the model providers behind it.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/dashboard/developer" size="lg">Get an API key <ArrowRight className="h-4 w-4" /></ButtonLink>
              <ButtonLink href="/docs" size="lg" variant="outline">Read the docs</ButtonLink>
            </div>
          </div>
          <Code title="Create a generation">{`curl ${PUBLIC_API_BASE}/generations \\
  -H "Authorization: Bearer $BAALVION_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -d '{
    "model": "flux-schnell",
    "prompt": "a lighthouse in a storm",
    "parameters": { "aspect_ratio": "16:9" }
  }'`}</Code>
        </Container>
      </section>
      <Container className="py-16">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: KeyRound, title: 'Simple auth', body: 'A bearer API key you create and revoke in your dashboard. Keys are shown once and stored only as a hash.' },
            { icon: Braces, title: 'Asynchronous by design', body: 'Submit a job, then poll it or receive a signed webhook when it finishes. Nothing holds a connection open for minutes.' },
            { icon: Webhook, title: 'Signed webhooks', body: 'Completion events carry an HMAC signature and timestamp so you can verify they came from us.' },
          ].map((f) => (
            <div key={f.title} className="card p-6">
              <f.icon className="h-5 w-5 text-accent" aria-hidden />
              <h2 className="heading mt-4 text-lg">{f.title}</h2>
              <p className="mt-2 text-sm text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </Container>
    </>
  );
}
