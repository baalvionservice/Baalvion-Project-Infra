import { ButtonLink, Container } from '@/components/ui';

export default function NotFound() {
  return (
    <Container width="prose" className="py-32 text-center">
      <p className="eyebrow">404</p>
      <h1 className="heading mt-3 text-4xl">This page does not exist.</h1>
      <p className="mt-3 text-muted">The link may be old, or the page may have moved.</p>
      <div className="mt-8 flex justify-center gap-3"><ButtonLink href="/">Home</ButtonLink><ButtonLink href="/create" variant="outline">Open studio</ButtonLink></div>
    </Container>
  );
}
