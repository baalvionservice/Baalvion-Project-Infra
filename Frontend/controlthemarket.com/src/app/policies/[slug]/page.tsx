import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { POLICIES } from './content';

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(POLICIES).map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const p = POLICIES[slug];
  return p ? meta(p.title, p.summary, `/policies/${slug}`) : {};
}

const anchor = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Web and email addresses written in the text become links.
const linked = (line: string) => line.split(/(https:\/\/[^\s)]+[^\s).,]|[\w.-]+@[\w-]+\.[a-z]+)/).map((part, i) => (
  i % 2 ? <a key={i} href={part.includes('://') ? part : `mailto:${part}`}>{part}</a> : part
));

/** Lines starting with "- " become a list; the rest are paragraphs. */
function Lines({ lines }: { lines: string[] }) {
  const blocks: (string | string[])[] = [];
  for (const line of lines) {
    if (!line.startsWith('- ')) blocks.push(line);
    else if (Array.isArray(blocks.at(-1))) (blocks.at(-1) as string[]).push(line.slice(2));
    else blocks.push([line.slice(2)]);
  }
  return <>{blocks.map((b, i) => (Array.isArray(b)
    ? <ul key={i}>{b.map((l) => <li key={l}>{linked(l)}</li>)}</ul>
    : <p key={i}>{linked(b)}</p>))}</>;
}

export default async function Policy({ params }: Props) {
  const { slug } = await params;
  const p = POLICIES[slug];
  if (!p) notFound();
  return (
    <Page trail={[[p.title, `/policies/${slug}`]]}>
      <article className="policy">
        <h1>{p.title}</h1>
        <p className="lead">{p.summary}</p>
        <p className="muted small">In force from 14 December 2026.</p>
        {p.contents && <nav aria-label="On this page" className="toc"><ul>{p.sections.map(([h]) => <li key={h}><a href={`#${anchor(h)}`}>{h}</a></li>)}</ul></nav>}
        {p.sections.map(([heading, lines]) => <section key={heading} id={anchor(heading)}><h2>{heading}</h2><Lines lines={lines} /></section>)}
      </article>
    </Page>
  );
}
