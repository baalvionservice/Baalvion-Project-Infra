import { getModels } from '@/lib/api/public';
import { Container, ErrorState } from '@/components/ui';
import { ModelsBrowser } from '@/components/site/models-browser';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const metadata = pageMeta('Model gallery', 'Every image, video, audio and 3D model on Baalvion AI, with its price in credits and an API for each.', '/models');

export default async function ModelsPage() {
  const models = await getModels();
  return (
    <Container className="pb-24 pt-16">
      <p className="eyebrow">Model gallery</p>
      <h1 className="display mt-4 max-w-4xl text-[clamp(2.8rem,7vw,6.5rem)]">The right model<br />for every job.</h1>
      <p className="mb-12 mt-6 max-w-xl text-lg text-muted">Fast models for exploring, premium models for the final cut. Each one is priced in credits and callable from the studio or the API.</p>
      {!models ? <ErrorState message="The model list could not be loaded right now. Please try again in a moment." /> : <ModelsBrowser models={models} />}
    </Container>
  );
}
