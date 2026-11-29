import { notFound } from 'next/navigation';
import { ArrowRight, Check } from 'lucide-react';
import { TOOLS, toolBySlug } from '@/content/tools';
import { getModels } from '@/lib/api/public';
import { ButtonLink, Container } from '@/components/ui';
import { ModelCard } from '@/components/site/model-card';
import { Faq, faqJsonLd } from '@/components/site/faq';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => TOOLS.map((t) => ({ tool: t.slug }));

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }) {
  const t = toolBySlug((await params).tool);
  return t ? pageMeta(t.title, t.lede, `/${t.slug}`) : {};
}

export default async function ToolPage({ params }: { params: Promise<{ tool: string }> }) {
  const tool = toolBySlug((await params).tool);
  if (!tool) notFound();
  const models = ((await getModels()) ?? []).filter((m) => tool.tasks.includes(m.task));

  return (
    <>
      {tool.faqs.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(tool.faqs)) }} />}
      <section className="relative overflow-hidden">
        <div className="aurora absolute inset-0" aria-hidden />
        <Container className="relative py-20 sm:py-28">
          <p className="eyebrow mb-4">{tool.title}</p>
          <h1 className="heading max-w-3xl text-4xl leading-tight sm:text-6xl">{tool.h1}</h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">{tool.lede}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {tool.studioHref ? (
              <>
                <ButtonLink href={tool.studioHref} size="lg">Open in studio <ArrowRight className="h-4 w-4" /></ButtonLink>
                <ButtonLink href="/pricing" size="lg" variant="outline">See pricing</ButtonLink>
              </>
            ) : (
              <ButtonLink href="/create/audio?task=sound_effect" size="lg" variant="secondary">Try sound effects instead</ButtonLink>
            )}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="grid gap-4 md:grid-cols-3">
            {tool.points.map((p) => (
              <div key={p.title} className="card p-6">
                <Check className="h-5 w-5 text-accent" aria-hidden />
                <h2 className="heading mt-4 text-lg">{p.title}</h2>
                <p className="mt-2 text-sm text-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {models.length > 0 && (
        <section className="py-12">
          <Container>
            <h2 className="heading mb-6 text-2xl">Models for this</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{models.map((m) => <ModelCard key={m.id} model={m} />)}</div>
          </Container>
        </section>
      )}

      {tool.faqs.length > 0 && (
        <section className="py-16">
          <Container width="prose">
            <h2 className="heading mb-6 text-2xl">Questions</h2>
            <Faq items={tool.faqs} />
          </Container>
        </section>
      )}
    </>
  );
}
