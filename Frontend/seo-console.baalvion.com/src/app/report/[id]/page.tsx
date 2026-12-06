import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SEVERITIES, Tag } from '@/components/badges';
import { Ring } from '@/components/charts';
import { CheckForm } from '@/components/checkForm';
import { SupportWidget } from '@/components/supportWidget';
import { Answers, Areas, Headline, Images, Links, Passed, SearchPreview, SECTIONS, Server, Social, Structure, Words } from '@/components/reportDetails';
import { Empty, Notice, Panel } from '@/components/ui';
import { howToFix } from '@/lib/checks';
import { publicData } from '@/lib/publicApi';
import { checkName, date, PRODUCT } from '@/lib/text';
import type { Report } from '@/lib/types';
import { verdict } from '@/lib/verdict';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Website report', robots: { index: false, follow: false } };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  const r = await publicData<Report>(`/checks/${id}`);
  if (!r) notFound();
  const findings = [...r.findings].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));

  const d = r.details;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-10">
      <p className="font-semibold text-deep"><Link href="/">{PRODUCT}</Link></p>
      <header className="flex flex-wrap items-center gap-6">
        <Ring score={r.score} size={130} />
        <div className="min-w-0">
          <h1 className="text-[24px] leading-tight">{r.title || 'Page report'}</h1>
          <p className="mt-1 break-all text-muted">{r.url}</p>
          <p className="mt-1 text-muted">{verdict(r.score).word} · checked {date(r.createdAt)} · one page · <Link className="link" href="/how-we-score">our own score</Link>, not Google’s</p>
        </div>
      </header>

      {d && (
        <>
          <Headline report={r} details={d} />
          <nav aria-label="Report sections" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-ground py-2">
            {SECTIONS.filter(([id]) => id !== 'answers' || r.answers).map(([id, label]) => <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-md px-3 py-2 font-medium text-body hover:bg-soft hover:text-deep">{label}</a>)}
          </nav>
        </>
      )}

      {r.previous && (
        <Panel title="Since the last check" note={`${date(r.previous.checkedAt)}: score ${r.previous.score}, now ${r.score}`}>
          {r.previous.fixed.length === 0
            ? <Empty>Nothing from the last list is fixed yet.</Empty>
            : <ul className="space-y-1 p-5">{r.previous.fixed.map((f) => <li key={`${f.checkId}|${f.subject}`}>Fixed: {f.message}</li>)}</ul>}
          {r.previous.added.length > 0 && <p className="border-t border-line px-5 py-3 text-warn">{r.previous.added.length} new since then.</p>}
        </Panel>
      )}

      <div id="fixes" className="scroll-mt-16">
      <Panel title="What to fix" note={findings.length ? 'Worst first' : undefined}>
        {findings.length === 0 ? <Empty>No problems found by these checks on this page.</Empty> : (
          <ol className="divide-y divide-line">
            {findings.map((f) => (
              <li key={`${f.checkId}|${f.subject}|${f.evidence}`} className="space-y-1.5 px-5 py-4">
                <p className="flex flex-wrap items-center gap-2"><Tag severity={f.severity} /><span className="font-semibold text-ink">{checkName(f.checkId)}</span></p>
                <p>{f.message}</p>
                {howToFix(f.checkId) && <p><span className="font-medium text-ink">Fix: </span>{howToFix(f.checkId)}</p>}
                {f.evidence && <p className="break-all text-[12.5px] text-muted">{f.evidence}</p>}
              </li>
            ))}
          </ol>
        )}
      </Panel>

      </div>

      {r.answers && <div id="answers" className="scroll-mt-16"><Answers answers={r.answers} /></div>}

      {d && (
        <>
          <div id="summary" className="scroll-mt-16"><Areas report={r} details={d} /></div>
          <div id="search" className="scroll-mt-16"><SearchPreview report={r} details={d} /></div>
          <div id="words" className="scroll-mt-16"><Words details={d} /></div>
          <div id="headings" className="scroll-mt-16"><Structure details={d} /></div>
          <div id="links" className="scroll-mt-16"><Links details={d} /></div>
          <div id="images" className="scroll-mt-16"><Images details={d} /></div>
          <div id="speed" className="scroll-mt-16"><Server details={d} /></div>
          <div id="social" className="scroll-mt-16"><Social details={d} /></div>
        </>
      )}

      <div id="access" className="scroll-mt-16">
      <Panel title="Who can read this page" note="What robots.txt allows. Allowing a crawler does not promise that a service will show the page.">
        {!r.access ? <Empty>robots.txt could not be read, so this is unknown.</Empty> : (
          <div className="overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Used for</th><th>Crawler</th><th>Access</th></tr></thead>
              <tbody>{r.access.map((c) => (
                <tr key={c.agent}>
                  <td>{c.who}{c.kind === 'training' && <span className="block text-[12.5px] text-muted">Your choice; not counted as a problem</span>}</td>
                  <td>{c.agent}</td>
                  <td className={!c.allowed && c.kind !== 'training' ? 'text-danger' : undefined}>{c.allowed ? 'Allowed' : 'Blocked'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <p className="border-t border-line px-5 py-3 text-muted">Without running scripts, the page shows {r.words} words. Structured data: {r.schemaTypes.length ? r.schemaTypes.join(', ') : 'none found'}.</p>
      </Panel>

      </div>

      {d && <div id="passed" className="scroll-mt-16"><Passed details={d} /></div>}

      {r.rendered && (
        <Notice tone={r.rendered.failed ? 'warn' : 'info'}>
          {r.rendered.failed ? 'This page was not read with its scripts running this time.'
            : `With scripts running: ${r.rendered.words} words, ${r.rendered.mainHeadings} main headings, ${r.rendered.links} internal links. Without them: ${r.words} words.`}
        </Notice>
      )}

      {r.words < 100 && <Notice tone="warn">Very little text is in the page itself. Crawlers that do not run scripts may see almost nothing.</Notice>}

      <Panel title="Made your changes?" note="A new reading is possible ten minutes after the last one.">
        <div className="p-5"><CheckForm address={r.url} label="Check this page again" /></div>
      </Panel>
      <section aria-label="What next" className="rounded-2xl bg-[#07142e] p-7 text-white">
        <h2 className="text-[22px] font-semibold text-white">Want this checked across your whole website?</h2>
        <p className="mt-2 max-w-2xl text-white/75">This report read one page. A plan audits up to 500 pages, ranks the fixes, and shows proof when each one lands.</p>
        <p className="mt-5 flex flex-wrap gap-3">
          <Link href="/pricing" className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-white hover:bg-deep">See plans</Link>
          <Link href="/check" className="rounded-lg border border-white/25 px-5 py-2.5 font-semibold text-white hover:bg-white/10">Check another page</Link>
          <Link href="/help/read-your-report" className="rounded-lg px-5 py-2.5 font-semibold text-white/85 hover:text-white">How to read this report</Link>
        </p>
      </section>
      <SupportWidget />
    </main>
  );
}
