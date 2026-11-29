import { Container } from '@/components/ui';
import { SITE } from '@/lib/site';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('About us', 'Baalvion AI is a generative media platform built by Baalvion Industries Private Limited in India.', '/about');

export default function AboutPage() {
  return (
    <Container width="prose" className="py-16">
      <p className="eyebrow mb-3">About</p>
      <h1 className="heading text-4xl">One studio for everything you imagine.</h1>
      <div className="mt-8 space-y-5 leading-relaxed text-muted">
        <p>Baalvion AI brings image, video, audio and 3D generation together in one place, with one account, one balance and one history. You should not need five subscriptions and five logins to make one campaign.</p>
        <p>We work with specialist model providers and choose models for the job they do best. Prices are shown in credits before you generate, a failed generation costs nothing, and the work you create stays private to your account.</p>
        <p>We only offer a model when its provider lists terms that allow the use we are offering it for. Where we are not yet sure, the model stays switched off.</p>
        <p>Baalvion AI is built and operated by {SITE.legalName}, a private limited company incorporated in India (CIN {SITE.cin}).</p>
      </div>
    </Container>
  );
}
