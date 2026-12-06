import Link from 'next/link';

const ROWS: { area: string; why: string; instead: { label: string; href: string }[] }[] = [
  { area: 'Backlinks, referring domains, backlink audit', why: 'These come from a crawl of the web’s links. YouTube publishes no link data, and we do not run a web crawler.', instead: [{ label: 'Topic gap', href: '/gap' }] },
  { area: '12-month trend graphs, rising and declining keywords', why: 'YouTube does not publish how interest in a phrase changed over time. On paid plans we show Google Trends for YouTube as relative interest from 0 to 100 (not a count of searches), bought from a data provider and saved for a week. Where the provider is not connected, or a keyword has too little data, it says so instead of drawing a guess.', instead: [{ label: 'Trending now', href: '/trending' }, { label: 'Keyword explorer', href: '/explore' }] },
  { area: 'Search volume', why: 'YouTube does not publish how often a phrase is searched. Other tools estimate it from panels or paid data. We will not show an invented number; a paid provider is not connected yet.', instead: [{ label: 'Opportunity score', href: '/explore' }, { label: 'Keyword tracking', href: '/tracking' }] },
  { area: 'Competitor traffic and traffic sources', why: 'A channel’s watch time, traffic sources and earnings are private to its owner. We show only public counters: subscribers, views, uploads, and how they move between our own daily checks.', instead: [{ label: 'Compare channels', href: '/compare' }, { label: 'Top videos', href: '/top-videos' }] },
  { area: 'Local, Ads and Social tools', why: 'They need data from other platforms (maps, ad networks, social networks). Baalvion Research is built on YouTube data only.', instead: [{ label: 'Rank tracking', href: '/rank' }] },
  { area: 'AI Visibility and AI PR', why: 'They measure how brands appear in AI assistants’ answers, which is not YouTube data and is not built here.', instead: [{ label: 'Channel audit', href: '/audit' }] },
];

/** One honest page for everything Semrush has that YouTube data cannot support. */
export function NotAvailable() {
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>What YouTube data cannot show</span></nav>
        <h1>What YouTube data cannot show</h1>
        <p className="muted">Some tools in big SEO suites cannot be built honestly on YouTube data. We leave them out instead of filling them with guesses. Here is what is missing, why, and what to use instead.</p>
      </div></header>
      <div className="twrap"><table className="ktable">
        <thead><tr><th scope="col">Tool area</th><th scope="col">Why it is not here</th><th scope="col">Use instead</th></tr></thead>
        <tbody>{ROWS.map((r) => (
          <tr key={r.area}><th scope="row">{r.area}</th><td>{r.why}</td><td>{r.instead.map((i, n) => <span key={i.href}>{n > 0 && ' · '}<Link href={i.href}>{i.label}</Link></span>)}</td></tr>
        ))}</tbody>
      </table></div>
      <p className="muted">If you need one of these, tell us with the feedback button. Where a paid data source could supply it honestly, we say so here before building.</p>
    </div>
  );
}
