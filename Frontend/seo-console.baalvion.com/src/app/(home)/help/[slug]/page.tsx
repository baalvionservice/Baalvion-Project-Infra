import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHero, Section } from '@/components/home/sections';
import { guide, GUIDES } from '@/lib/guides';
import { meta } from '@/lib/site';

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  return g ? meta(`/help/${g.slug}`, g.title, g.summary) : {};
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  return (
    <div>
      <PageHero trail={[['Help', '/help'], [g.title, `/help/${g.slug}`]]} eyebrow="Help guide" title={g.title}>{g.summary}</PageHero>
      <Section>
        <article className="mx-auto max-w-2xl space-y-8 text-[16.5px]">
          <ol className="space-y-5">
            {g.steps.map((s, i) => (
              <li key={s} className="flex gap-4"><span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-[14px] font-semibold text-white">{i + 1}</span><p className="pt-0.5 text-body">{s}</p></li>
            ))}
          </ol>
          {g.notes && <section className="rounded-2xl border border-line bg-ground p-6"><h2 className="text-[17px] font-semibold text-ink">Good to know</h2><ul className="mt-3 list-disc space-y-1.5 pl-5 text-body">{g.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
          {g.more && <p className="flex flex-wrap gap-x-6 gap-y-2">{g.more.map((m) => <Link key={m.href} className="link" href={m.href}>{m.label} →</Link>)}</p>}
          <p className="border-t border-line pt-5"><Link className="link" href="/help">← All guides</Link></p>
        </article>
      </Section>
    </div>
  );
}
