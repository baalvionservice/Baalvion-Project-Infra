'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" className="bg-[#121214] px-4 py-28 text-center text-white">
      <h1 className="text-3xl md:text-5xl">Something went wrong</h1>
      <p className="mx-auto mt-5 max-w-md text-lg text-zinc-400">
        The fault is on our side. Try again, and if it keeps happening, tell us.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3 text-sm font-semibold">
        <button type="button" onClick={() => reset()} className="rounded-xl bg-white px-6 py-3 text-slate-950">
          Try again
        </button>
        <Link href="/contact" className="rounded-xl border border-white/40 px-6 py-3">
          Contact us
        </Link>
      </div>
      {error.digest && <p className="mt-8 text-xs text-zinc-500">Reference: {error.digest}</p>}
    </main>
  );
}
