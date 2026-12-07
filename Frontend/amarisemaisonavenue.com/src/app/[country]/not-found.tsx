import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container mx-auto min-h-[60vh] px-6 py-32 text-center">
      <p className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Error 404</p>
      <h1 className="mt-4 font-headline text-4xl italic text-gray-900">This page could not be found</h1>
      <p className="mt-4 text-muted-foreground">It may have been moved or is no longer available.</p>
      <Link href="/" className="mt-8 inline-block underline underline-offset-4">
        Return to the Maison
      </Link>
    </div>
  );
}
