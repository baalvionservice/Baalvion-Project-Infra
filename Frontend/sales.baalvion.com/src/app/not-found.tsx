import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-5 py-24">
      <h1 className="text-[26px] font-semibold">Page not found</h1>
      <p className="mt-3 text-muted">The address may be mistyped, or the page has moved.</p>
      <p className="mt-6"><Link href="/accounts" className="link">Go to your accounts</Link></p>
    </main>
  );
}
