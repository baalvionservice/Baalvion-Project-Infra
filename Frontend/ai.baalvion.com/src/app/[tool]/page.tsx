import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { TOOLS, toolBySlug } from '@/content/tools';
import { getModels } from '@/lib/api/public';
import { ButtonLink, Container } from '@/components/ui';
import { ModelCard } from '@/components/site/model-card';
import { Faq, faqJsonLd } from '@/components/site/faq';
import { CategoryArt } from '@/components/art/category-art';
import { families } from '@/lib/models';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => TOOLS.map((t) => ({ tool: t.slug }));

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }) {
  const t = toolBySlug((await params).tool);
  return t ? pageMeta(t.title, t.lede, `/${t.slug}`) : {};
}

const ART: Record<string, 'image' | 'video' | 'audio' | '3d'> = {
  'ai-image-generator': 'image', 'ai-video-generator': 'video', 'ai-voice-generator': 'audio', 'ai-audio-generator': 'audio',
  'ai-music-generator': 'audio', 'ai-3d-generator': '3d', 'ai-product-photography': 'image',
};

export default async function ToolPage({ params }: { params: Promise<{ tool: string }> }) {
  const tool = toolBySlug((await params).tool);
  if (!tool) notFound();
  const models = families(((await getModels()) ?? []).filter((m) => tool.tasks.includes(m.task)));

  return (
    <>
      {tool.faqs.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(tool.faqs)) }} />}
      <section className="border-b border-foreground bg-ink text-paper">
        <Container className="grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow !text-paper/60">{tool.title}</p>
            <h1 className="display mt-6 text-[clamp(2.8rem,6.5vw,6rem)]">{tool.h1}</h1>
            <p className="mt-8 max-w-xl text-lg text-paper/75">{tool.lede}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              {tool.studioHref ? (
                <>
                  <ButtonLink href={tool.studioHref} size="lg" variant="signal">Open in studio <ArrowRight className="h-4 w-4" /></ButtonLink>
                  <ButtonLink href="/pricing" size="lg" className="!bg-transparent !text-paper ring-1 ring-paper/40 hover:!bg-paper/10">See pricing</ButtonLink>
                </>
              ) : (
                <ButtonLink href="/create/audio?task=sound_effect" size="lg" className="!bg-paper !text-ink">Try sound effects instead</ButtonLink>
              )}
            </div>
          </div>
          <CategoryArt kind={ART[tool.slug] ?? 'image'} seed={tool.slug} className="aspect-[4/3] w-full border border-paper/20" />
        </Container>
      </section>

      <Container className="py-20">
        {tool.points.map((p, i) => (
          <div key={p.title}>
            <div className="rule text-foreground" />
            <div className="grid gap-4 py-8 md:grid-cols-[4rem_1fr_1fr] md:gap-10">
              <span className="font-mono text-sm text-muted">0{i + 1}</span>
              <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.045em]">{p.title}</h2>
              <p className="self-end text-muted">{p.body}</p>
            </div>
          </div>
        ))}
        <div className="rule text-foreground" />
      </Container>

      {models.length > 0 && (
        <section className="border-y border-foreground bg-surface-2/50 py-20">
          <Container>
            <h2 className="display text-[clamp(2.2rem,4.5vw,4rem)]">Models for this</h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{models.map(({ primary, members }) => <ModelCard key={primary.family} model={primary} providerLabel={members.length > 1 ? `${members.length} providers` : primary.provider.name} />)}</div>
          </Container>
        </section>
      )}

      {tool.faqs.length > 0 && (
        <Container className="grid gap-12 py-20 lg:grid-cols-[1fr_1.4fr]">
          <h2 className="display text-[clamp(2.2rem,4.5vw,4rem)]">Questions</h2>
          <Faq items={tool.faqs} />
        </Container>
      )}
    </>
  );
}
