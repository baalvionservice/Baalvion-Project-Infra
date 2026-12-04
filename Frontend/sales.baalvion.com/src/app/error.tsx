'use client';

import { Button } from '@/components/ui';

export default function Error({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-5 py-24">
      <h1 className="text-[26px] font-semibold">This page stopped working</h1>
      <p className="mt-3 text-muted">Nothing was changed. Try loading it again.</p>
      <Button tone="primary" className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
