import { getModels } from '@/lib/api/public';
import { Container, ErrorState, PageHeader } from '@/components/ui';
import { ModelCard } from '@/components/site/model-card';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const metadata = pageMeta('Explore models', 'Every image, video, audio and 3D model available on Baalvion AI, with its price in credits.', '/models');

const SECTIONS = [
  { id: 'image', title: 'Image' },
  { id: 'video', title: 'Video' },
  { id: 'audio', title: 'Audio and voice' },
  { id: '3d', title: '3D' },
] as const;

export default async function ModelsPage() {
  const models = await getModels();
  return (
    <Container className="py-16">
      <PageHeader eyebrow="Models" title="Explore models" description="Every model shows its price in credits. Prices follow what each model costs us to run, so a quick draft costs a fraction of a premium render." />
      {!models ? (
        <ErrorState message="The model list could not be loaded right now. Please try again in a moment." />
      ) : (
        <div className="space-y-14">
          {SECTIONS.map((s) => {
            const list = models.filter((m) => m.category === s.id);
            if (!list.length) return null;
            return (
              <section key={s.id} aria-labelledby={`h-${s.id}`}>
                <h2 id={`h-${s.id}`} className="heading mb-5 text-xl">{s.title} <span className="text-sm font-normal text-muted">({list.length})</span></h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((m) => <ModelCard key={m.id} model={m} />)}</div>
              </section>
            );
          })}
        </div>
      )}
    </Container>
  );
}
