import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { publicData, type CaseStudy } from '@/lib/public';
import { count, day } from '@/lib/site';

export const revalidate = 60;
export const metadata = meta('Campaign results', 'Campaigns that brands have agreed to publish, with checked views, videos and creators.', '/campaigns');

export default async function Campaigns() {
  const cases = await publicData<CaseStudy[]>('/campaigns');
  return (
    <Page trail={[['Campaigns', '/campaigns']]}>
      <h1>Campaign results</h1>
      <p className="lead">Shown only where the brand has agreed to publication.</p>
      {!cases && <p className="note warn">Campaign results are temporarily unavailable.</p>}
      {cases?.length === 0 && <p className="note">No campaign results have been published yet. <Link href="/for-brands">Run the first one</Link>.</p>}
      <div className="grid">
        {cases?.map((c) => (
          <article className="card" key={c.slug}>
            <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}><Link href={`/campaigns/${c.slug}`}>{c.brand}: {c.title}</Link></h2>
            <div className="figure">{count(c.views)} views</div>
            <p className="muted small">{c.videos} {c.videos === 1 ? 'video' : 'videos'} · {c.creators} {c.creators === 1 ? 'creator' : 'creators'} · {day(c.starts_at)} to {day(c.ends_at)}</p>
          </article>
        ))}
      </div>
    </Page>
  );
}
