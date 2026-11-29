import Link from 'next/link';
import { ArrowRight, AudioLines, Box, Clapperboard, Coins, ImageIcon, Layers, ShieldCheck, Wand2 } from 'lucide-react';
import { getBilling, getModels } from '@/lib/api/public';
import { TOOLS } from '@/content/tools';
import { ButtonLink, Container } from '@/components/ui';
import { PromptShowcase } from '@/components/site/prompt-showcase';
import { ModelCard } from '@/components/site/model-card';
import { PricingCards } from '@/components/site/pricing-cards';
import { Faq, faqJsonLd } from '@/components/site/faq';
import { SITE } from '@/lib/site';

export const revalidate = 300;

const TOOL_ICONS: Record<string, typeof ImageIcon> = {
  'ai-image-generator': ImageIcon, 'ai-video-generator': Clapperboard, 'ai-voice-generator': AudioLines,
  'ai-audio-generator': AudioLines, 'ai-music-generator': AudioLines, 'ai-3d-generator': Box, 'ai-product-photography': Wand2,
};

const STEPS = [
  { icon: Wand2, title: 'Describe it', body: 'Type a prompt or upload a starting image. Pick a model, or stay with the one we suggest.' },
  { icon: Coins, title: 'See the price', body: 'The exact number of credits appears before you generate. You are never charged more than that.' },
  { icon: Layers, title: 'Keep and build', body: 'Results land in your private history. Download them, favourite them or file them into projects.' },
];

const FAQS = [
  { q: 'What is a credit?', a: 'Credits are how generations are paid for. Every model shows its price in credits before you generate, and failed generations are refunded automatically.' },
  { q: 'Is there a free plan?', a: 'Yes. Verified accounts on the Free plan receive a monthly allowance of credits, which reset at the start of each month.' },
  { q: 'Who owns what I generate?', a: 'Your generations are stored privately in your account. Usage rights depend on each model\'s licence, which the studio shows next to every model; see our Terms of Service for details.' },
  { q: 'Do you have an API?', a: 'Yes. Create an API key in your dashboard and call the same models from your own code, billed to the same credit balance.' },
  { q: 'How do I pay?', a: 'Subscriptions and credit packs are paid in Indian rupees through Razorpay. International payment options will follow.' },
];

export default async function HomePage() {
  const [models, billing] = await Promise.all([getModels(), getBilling()]);
  const featured = (models ?? []).filter((m) => m.tier !== 'tool').slice(0, 6);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: SITE.name, url: SITE.url, applicationCategory: 'MultimediaApplication', operatingSystem: 'Web', publisher: { '@type': 'Organization', name: SITE.legalName } },
        faqJsonLd(FAQS),
      ]) }} />

      <section className="relative overflow-hidden">
        <div className="aurora absolute inset-0" aria-hidden />
        <div className="grid-fade absolute inset-0" aria-hidden />
        <Container className="relative pb-20 pt-20 text-center sm:pt-28">
          <p className="eyebrow mb-6 animate-rise">Images · Video · Audio · 3D</p>
          <h1 className="heading mx-auto max-w-4xl animate-rise text-5xl leading-[1.02] sm:text-7xl">
            Your Imagination.<br /><span className="text-gradient">Infinite Possibilities.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl animate-rise text-lg text-muted [animation-delay:80ms]">
            One powerful AI platform to create stunning images, cinematic videos, audio and 3D content.
          </p>
          <div className="mt-10 animate-rise [animation-delay:160ms]"><PromptShowcase /></div>
        </Container>
      </section>

      <section className="py-20">
        <Container>
          <div className="mb-10 flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow mb-2">Tools</p>
              <h2 className="heading text-3xl sm:text-4xl">Everything you make, in one studio</h2>
            </div>
            <ButtonLink href="/create" variant="outline" className="hidden sm:inline-flex">Open studio <ArrowRight className="h-4 w-4" /></ButtonLink>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TOOLS.map((t) => {
              const Icon = TOOL_ICONS[t.slug] ?? Wand2;
              return (
                <Link key={t.slug} href={`/${t.slug}`} className="card group relative overflow-hidden p-6 transition-colors hover:border-line-strong">
                  <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-accent/10 blur-2xl transition-opacity group-hover:opacity-100 sm:opacity-0" aria-hidden />
                  <Icon className="h-6 w-6 text-accent" aria-hidden />
                  <h3 className="heading mt-5 text-lg">{t.title}</h3>
                  <p className="mt-2 text-sm text-muted">{t.h1}</p>
                  {!t.available && <span className="mt-4 inline-block rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">Coming soon</span>}
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      {featured.length > 0 && (
        <section className="border-y border-line bg-surface/40 py-20">
          <Container>
            <div className="mb-10 flex items-end justify-between gap-6">
              <div>
                <p className="eyebrow mb-2">Models</p>
                <h2 className="heading text-3xl sm:text-4xl">The right model for every job</h2>
                <p className="mt-3 max-w-xl text-muted">Fast models for exploring, premium models for the final cut. Prices are shown in credits, so you always know what a result costs.</p>
              </div>
              <ButtonLink href="/models" variant="outline" className="hidden sm:inline-flex">All models <ArrowRight className="h-4 w-4" /></ButtonLink>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((m) => <ModelCard key={m.id} model={m} />)}
            </div>
          </Container>
        </section>
      )}

      <section className="py-20">
        <Container>
          <p className="eyebrow mb-2 text-center">How it works</p>
          <h2 className="heading text-center text-3xl sm:text-4xl">From idea to file in three steps</h2>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted">0{i + 1}</span>
                  <s.icon className="h-5 w-5 text-accent" aria-hidden />
                </div>
                <h3 className="heading mt-5 text-lg">{s.title}</h3>
                <p className="mt-2 text-sm text-muted">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="card flex gap-4 p-6">
              <ShieldCheck className="h-6 w-6 shrink-0 text-accent" aria-hidden />
              <div>
                <h3 className="heading text-base">Private by default</h3>
                <p className="mt-1.5 text-sm text-muted">Your uploads and results are stored privately and served only through short-lived links tied to your account.</p>
              </div>
            </div>
            <div className="card flex gap-4 p-6">
              <Coins className="h-6 w-6 shrink-0 text-accent" aria-hidden />
              <div>
                <h3 className="heading text-base">Failed means free</h3>
                <p className="mt-1.5 text-sm text-muted">If a model errors, times out or its safety filter blocks the result, the credits go straight back to your balance.</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {billing && billing.plans.length > 0 && (
        <section className="border-t border-line py-20">
          <Container>
            <div className="mb-10 text-center">
              <p className="eyebrow mb-2">Pricing</p>
              <h2 className="heading text-3xl sm:text-4xl">Start free. Upgrade when you are ready.</h2>
            </div>
            <PricingCards plans={billing.plans} compact />
            <p className="mt-6 text-center text-sm text-muted">Need more? <Link href="/pricing" className="text-foreground underline underline-offset-4">Credit packs and enterprise plans</Link></p>
          </Container>
        </section>
      )}

      <section className="py-20">
        <Container width="prose">
          <h2 className="heading mb-8 text-center text-3xl">Questions</h2>
          <Faq items={FAQS} />
        </Container>
      </section>

      <section className="pb-8">
        <Container>
          <div className="relative overflow-hidden rounded-[1.5rem] border border-line p-10 text-center sm:p-16">
            <div className="aurora absolute inset-0" aria-hidden />
            <div className="relative">
              <h2 className="heading text-3xl sm:text-5xl">Make something today.</h2>
              <p className="mx-auto mt-4 max-w-lg text-muted">Create a free account, verify your email and your first monthly credits are waiting.</p>
              <div className="mt-8 flex justify-center gap-3">
                <ButtonLink href="/register" size="lg">Start free</ButtonLink>
                <ButtonLink href="/pricing" size="lg" variant="outline">See pricing</ButtonLink>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
