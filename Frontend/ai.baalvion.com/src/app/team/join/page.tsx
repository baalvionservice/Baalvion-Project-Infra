import { Suspense } from 'react';
import { Container, LoadingState } from '@/components/ui';
import { privateMeta } from '@/lib/seo';
import { Join } from './join';

export const metadata = privateMeta('Join a team');

export default function JoinPage() {
  return (
    <Container width="prose" className="py-20">
      <Suspense fallback={<LoadingState rows={2} />}><Join /></Suspense>
    </Container>
  );
}
