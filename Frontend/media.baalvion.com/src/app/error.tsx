'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" className="bg-white px-4 py-28 text-center text-slate-900">
      <h1 className="text-3xl md:text-5xl">Something went wrong</h1>
      <p className="mx-auto mt-5 max-w-md text-lg text-slate-600">
        The fault is on our side. Try again, and if it keeps happening, tell us.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3 text-sm font-semibold">
        <button type="button" onClick={() => reset()} className="bg-slate-950 px-6 py-3 text-white">
          Try again
        </button>
        <Link href="/contact" className="border border-slate-900 px-6 py-3">
          Contact us
        </Link>
      </div>
      {error.digest && <p className="mt-8 text-xs text-slate-500">Reference: {error.digest}</p>}
    </main>
  );
}
