import Link from 'next/link';
import { LEGAL_NAME } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="font-display text-[19px] text-ink">{PRODUCT}</Link>
        <nav aria-label="Main" className="flex items-center gap-5 text-[13.5px] font-medium">
          <Link href="/#book" className="link">Book</Link>
          <Link href="/contact" className="link">Contact</Link>
          <Link href="/accounts" className="link">Sign in</Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-[13px] text-muted">
        <p>{PRODUCT} is a product of {LEGAL_NAME}.</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href="/" className="link">Home</Link>
          <Link href="/contact" className="link">Contact</Link>
          <Link href="/privacy" className="link">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}

export function Crumbs({ trail }: { trail: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-muted">
      <ol className="flex flex-wrap gap-2">
        {trail.map((t, i) => (
          <li key={t.name} className="flex gap-2">
            {t.href ? <Link href={t.href} className="link">{t.name}</Link> : <span aria-current="page">{t.name}</span>}
            {i < trail.length - 1 && <span aria-hidden="true">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
