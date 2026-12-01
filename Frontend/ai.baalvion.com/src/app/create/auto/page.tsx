import { Suspense } from 'react';
import { SmartSelect } from '@/components/studio/smart-select';
import { Container, LoadingState } from '@/components/ui';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Choose a model for me', 'Compare the models that can do a task by price and capability, and let Baalvion pick within your budget.', '/create/auto');

export default function AutoSelectPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<LoadingState rows={4} />}><SmartSelect /></Suspense>
    </Container>
  );
}
