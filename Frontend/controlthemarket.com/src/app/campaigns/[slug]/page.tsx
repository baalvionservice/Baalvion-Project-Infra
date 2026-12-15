import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { publicData, type CaseStudy } from '@/lib/public';
import { count, day } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };
const load = async (params: Props['params']) => publicData<CaseStudy>(`/campaigns/${encodeURIComponent((await params).slug)}`);

export async function generateMetadata({ params }: Props) {
  const c = await load(params);
  return c ? meta(`${c.brand}: ${c.title}`, `${count(c.views)} checked views from ${c.videos} ${c.videos === 1 ? 'video' : 'videos'} by ${c.creators} ${c.creators === 1 ? 'creator' : 'creators'}.`, `/campaigns/${c.slug}`) : {};
}

export default async function Case({ params }: Props) {
  const c = await load(params);
  if (!c) notFound();
  return (
    <Page trail={[['Campaigns', '/campaigns'], [c.title, `/campaigns/${c.slug}`]]}>
      <span className="pill">{c.brand}</span>
      <h1>{c.title}</h1>
      <p className="lead">{c.objective}</p>
      <div className="card">
        <div className="big">{count(c.views)} views</div>
        <p className="muted small">Combined platform-reported views across participating creator posts, checked by our team. Not unique people.</p>
        <dl className="stats">
          <div><dt>Participating creators</dt><dd>{count(c.creators)}</dd></div>
          <div><dt>Published videos</dt><dd>{count(c.videos)}</dd></div>
          <div><dt>Social platforms</dt><dd>{c.platforms}</dd></div>
          <div><dt>Campaign dates</dt><dd>{day(c.starts_at)} to {day(c.ends_at)}</dd></div>
          <div><dt>Last checked</dt><dd>{c.updated_at ? day(c.updated_at) : 'Not yet'}</dd></div>
        </dl>
      </div>
    </Page>
  );
}
