import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { getBilling, getModels } from '@/lib/api/public';
import { ButtonLink } from '@/components/ui';
import { PromptShowcase } from '@/components/site/prompt-showcase';
import { ModelCard, TASK_LABEL } from '@/components/site/model-card';
import { PricingCards } from '@/components/site/pricing-cards';
import { Faq, faqJsonLd } from '@/components/site/faq';
import { Code } from '@/components/site/code';
import { PixelField } from '@/components/art/pixel-field';
import { CategoryArt } from '@/components/art/category-art';
import { ErasedNotice } from '@/components/site/erased-notice';
import { PUBLIC_API_BASE } from '@/lib/api/public-base';
import { families } from '@/lib/models';
import { SITE } from '@/lib/site';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

export const revalidate = 300;

const MEDIA = [
  { kind: 'image', href: '/ai-image-generator', title: 'Image', line: 'Text to image, editing, inpainting, upscaling, cut-outs.', block: 'bg-accent text-ink', palette: 2 },
  { kind: 'video', href: '/ai-video-generator', title: 'Video', line: 'Cinematic clips from a prompt or a single still frame.', block: 'bg-iris text-paper', palette: 1 },
  { kind: 'audio', href: '/ai-audio-generator', title: 'Audio', line: 'Voiceovers, transcription and sound effects.', block: 'bg-paper text-ink', palette: 3 },
  { kind: '3d', href: '/ai-3d-generator', title: '3D', line: 'One image in, a production-ready GLB mesh out.', block: 'bg-ink text-paper', palette: 0 },
] as const;

const PRINCIPLES = [
  { title: 'Priced before you press generate', body: 'Every model quotes its cost in credits for your exact settings. You are never charged more than the quote, and usually less when a result comes in under it.' },
  { title: 'Failed means free', body: 'If a model errors, times out or a safety filter blocks the result, the reserved credits go straight back to your balance. Automatically.' },
  { title: 'Private by default', body: 'Uploads and results live in private storage and are served through short-lived signed links tied to your account. Nothing is public unless you share it.' },
  { title: 'One balance, every medium', body: 'Image, video, audio and 3D share one account, one credit balance, one history and one API key.' },
];

const FAQS = [
  { q: 'What is a credit?', a: 'Credits are how generations are paid for. Every model shows its price in credits before you generate, and failed generations are refunded automatically.' },
  { q: 'Is there a free plan?', a: 'Yes. Verified accounts on the Free plan receive a monthly allowance of credits, which reset at the start of each month.' },
  { q: 'Who owns what I generate?', a: 'Your generations are stored privately in your account. Usage rights depend on each model\'s licence, shown next to every model; see our Terms of Service for details.' },
  { q: 'Do you have an API?', a: 'Yes. Create an API key in your dashboard and call the same models from your own code, billed to the same credit balance.' },
  { q: 'How do I pay?', a: 'Subscriptions and credit packs are paid in Indian rupees through Razorpay. International payment options will follow.' },
];

const TICKER = ['Text to image', 'Image to image', 'Inpainting', 'Upscaling', 'Background removal', 'Text to video', 'Image to video', 'Text to speech', 'Transcription', 'Sound effects', 'Image to 3D', 'Developer API'];

export default async function HomePage() {
  const [models, billing] = await Promise.all([getModels(), getBilling()]);
  const distinct = families(models ?? []);
  const gallery = distinct.slice(0, 8);
  const tasks = new Set((models ?? []).map((m) => m.task));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: SITE.name, url: SITE.url, applicationCategory: 'MultimediaApplication', operatingSystem: 'Web', publisher: { '@type': 'Organization', name: SITE.legalName } },
        faqJsonLd(FAQS),
      ]) }} />

      <ErasedNotice />

      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-paper">
        <PixelField className="absolute inset-0 h-full w-full opacity-90" />
        <div className="relative mx-auto max-w-site px-5 pb-16 pt-20 sm:px-8 lg:px-12 sm:pb-24 sm:pt-28">
          <p className="eyebrow !text-paper/60">Image · Video · Audio · 3D</p>
          <h1 className="display mt-6 max-w-5xl text-[clamp(3.2rem,9vw,8.5rem)]">
            Your Imagination.<br /><span className="text-accent">Infinite Possibilities.</span>
          </h1>
          <p className="mt-8 max-w-xl text-lg text-paper/75">{SITE.description}</p>
          <div className="mt-10"><PromptShowcase /></div>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/register" size="lg" variant="signal">Start free</ButtonLink>
            <ButtonLink href="/models" size="lg" className="!bg-transparent !text-paper ring-1 ring-paper/40 hover:!bg-paper/10">Explore models</ButtonLink>
          </div>
        </div>
      </section>

      {/* Capability ticker */}
      <div className="overflow-hidden border-b border-foreground bg-accent py-3 text-ink" aria-hidden>
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-mono text-sm font-medium uppercase tracking-[0.12em]">
          {[...TICKER, ...TICKER].map((t, i) => <span key={i} className="flex items-center gap-10">{t}<span className="h-1.5 w-1.5 bg-ink" /></span>)}
        </div>
      </div>

      {/* Media blocks */}
      <section className="mx-auto max-w-site px-5 py-24 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <h2 className="display max-w-3xl text-[clamp(2.4rem,5vw,4.5rem)]">One studio.<br />Every medium.</h2>
          <p className="max-w-sm text-muted">Move a result straight from one medium to the next: generate a still, animate it, then turn the object into a 3D mesh.</p>
        </div>
        <div className="mt-14 grid gap-px border border-foreground bg-foreground sm:grid-cols-2 lg:grid-cols-4">
          {MEDIA.map((m) => (
            <Link key={m.kind} href={m.href} className={`focus-ring group flex flex-col ${m.block}`}>
              <CategoryArt kind={m.kind} seed={`home-${m.kind}`} palette={m.palette} className="aspect-[4/3] w-full" />
              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-4xl font-semibold tracking-[-0.05em]">{m.title}</h3>
                  <ArrowUpRight className="h-6 w-6 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
                </div>
                <p className="mt-3 text-sm opacity-80">{m.line}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Model gallery */}
      {gallery.length > 0 && (
        <section className="border-y border-foreground bg-surface-2/50 py-24">
          <div className="mx-auto max-w-site px-5 sm:px-8 lg:px-12">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Model gallery</p>
                <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.5rem)]">{distinct.length} models.<br />{tasks.size} ways to create.</h2>
              </div>
              <ButtonLink href="/models" variant="outline" size="lg">All models <ArrowRight className="h-4 w-4" /></ButtonLink>
            </div>
            <div className="mt-8 flex flex-wrap gap-2">
              {[...tasks].map((t) => <span key={t} className="tag bg-foreground/[0.06]">{TASK_LABEL[t] ?? t}</span>)}
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {gallery.map(({ primary, members }) => <ModelCard key={primary.family} model={primary} providerLabel={members.length > 1 ? `${members.length} providers` : primary.provider.name} />)}
            </div>
          </div>
        </section>
      )}

      {/* Principles */}
      <section className="mx-auto max-w-site px-5 py-24 sm:px-8 lg:px-12">
        <h2 className="display text-[clamp(2.4rem,5vw,4.5rem)]">Built to be trusted<br />with your money.</h2>
        <div className="mt-14">
          {PRINCIPLES.map((p, i) => (
            <div key={p.title}>
              <div className="rule text-foreground" />
              <div className="grid gap-4 py-8 md:grid-cols-[4rem_1fr_1fr] md:gap-10">
                <span className="font-mono text-sm text-muted">0{i + 1}</span>
                <h3 className="font-display text-3xl font-semibold leading-tight tracking-[-0.045em]">{p.title}</h3>
                <p className="self-end text-muted">{p.body}</p>
              </div>
            </div>
          ))}
          <div className="rule text-foreground" />
        </div>
      </section>

      {DEVELOPER_API_OPEN && (
      <section className="bg-iris text-paper">
        <div className="mx-auto grid max-w-site gap-12 px-5 py-24 sm:px-8 lg:px-12 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow !text-paper/70">For developers</p>
            <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.5rem)]">Every model.<br />One API key.</h2>
            <p className="mt-6 max-w-md text-paper/80">Submit a job, get a signed webhook when it finishes. Idempotent requests, one response shape for every medium, and no accounts with the providers behind it.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/dashboard/developer" size="lg" className="!bg-paper !text-ink hover:!bg-paper/90">Get an API key</ButtonLink>
              <ButtonLink href="/docs" size="lg" className="!bg-transparent !text-paper ring-1 ring-paper/50 hover:!bg-paper/10">Read the docs</ButtonLink>
            </div>
          </div>
          <Code title="POST /generations">{`curl ${PUBLIC_API_BASE}/generations \\
  -H "Authorization: Bearer $BAALVION_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -d '{
    "model": "flux-dev",
    "prompt": "an isometric solar-powered village",
    "parameters": { "aspect_ratio": "4:3" }
  }'`}</Code>
        </div>
      </section>
      )}

      {/* Pricing */}
      {billing && billing.plans.length > 0 && (
        <section className="mx-auto max-w-site px-5 py-24 sm:px-8 lg:px-12">
          <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <h2 className="display text-[clamp(2.4rem,5vw,4.5rem)]">Start free.<br />Scale when ready.</h2>
            <Link href="/pricing" className="focus-ring inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline">Packs, enterprise and per-model prices <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <PricingCards plans={billing.plans} compact />
        </section>
      )}

      {/* FAQ */}
      <section className="border-t border-foreground">
        <div className="mx-auto grid max-w-site gap-12 px-5 py-24 sm:px-8 lg:px-12 lg:grid-cols-[1fr_1.4fr]">
          <h2 className="display text-[clamp(2.4rem,5vw,4.5rem)]">Questions,<br />answered.</h2>
          <Faq items={FAQS} />
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-accent text-ink">
        <div className="mx-auto max-w-site px-5 py-24 sm:px-8 lg:px-12">
          <h2 className="display text-[clamp(3rem,10vw,9rem)]">Make something<br />today.</h2>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/register" size="lg">Create a free account</ButtonLink>
            <ButtonLink href="/pricing" size="lg" className="!bg-transparent !text-ink ring-1 ring-ink hover:!bg-ink/10">See pricing</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
