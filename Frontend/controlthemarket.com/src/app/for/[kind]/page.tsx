import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Json, Page } from '@/components/Chrome';
import { AUDIENCES } from '@/lib/audiences';
import { meta } from '@/lib/meta';
import { SITE } from '@/lib/site';

type Props = { params: Promise<{ kind: string }> };
const find = async (params: Props['params']) => { const { kind } = await params; return AUDIENCES.find((a) => a.slug === kind); };

export const dynamicParams = false;
export const generateStaticParams = () => AUDIENCES.map((a) => ({ kind: a.slug }));

export async function generateMetadata({ params }: Props) {
  const a = await find(params);
  return a ? meta(a.title, a.description, `/for/${a.slug}`) : {};
}

export default async function For({ params }: Props) {
  const a = await find(params);
  if (!a) notFound();
  return (
    <Page trail={[[a.name, `/for/${a.slug}`]]}>
      <Json data={{ '@context': 'https://schema.org', '@type': 'Service', name: a.title, description: a.description, url: `${SITE.url}/for/${a.slug}`, provider: { '@type': 'Organization', name: SITE.name, url: SITE.url } }} />
      <Json data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: a.questions.map(([q, text]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text } })) }} />
      <h1>{a.h1}</h1>
      <p className="lead">{a.lead}</p>
      <div className="row"><a className="btn primary" href="/brand">Start a campaign</a><Link className="btn" href="/pricing">See pricing</Link></div>
      <h2>How it works</h2>
      <ol>
        <li>Upload {a.video}.</li>
        <li>Make 100, 360 or even 500 versions: up to 360 at a time, from 12 looks, three shapes and your opening lines. You approve each one.</li>
        <li>Creators post the approved versions from their own accounts.</li>
        <li>We check the views they report. Rewards never go over the budget you funded.</li>
      </ol>
      <h2>What works well</h2>
      <div className="grid">{a.edits.map((text) => <div key={text} className="card"><p>{text}</p></div>)}</div>
      <h2>Questions</h2>
      {a.questions.map(([q, text]) => <section key={q} className="card" style={{ marginBottom: 12 }}><h3 style={{ margin: 0 }}>{q}</h3><p>{text}</p></section>)}
      <p>Also for: {AUDIENCES.filter((x) => x.slug !== a.slug).map((x, i) => <span key={x.slug}>{i > 0 && ', '}<Link href={`/for/${x.slug}`}>{x.name}</Link></span>)}.</p>
    </Page>
  );
}
