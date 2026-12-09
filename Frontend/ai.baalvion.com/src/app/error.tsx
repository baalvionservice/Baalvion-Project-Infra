'use client';

import { Button, Container } from '@/components/ui';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <Container width="prose" className="py-32 text-center">
      <h1 className="heading text-3xl">Something went wrong.</h1>
      <p className="mt-3 text-muted">Please try again. If it keeps happening, contact support.</p>
      <Button className="mt-8" onClick={reset}>Try again</Button>
    </Container>
  );
}
