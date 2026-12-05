import { DataTable } from './dataTable';
import { Empty, Figures, Panel } from './ui';
import { categoryOf, CATEGORIES } from '@/lib/checks';
import { checkName, number } from '@/lib/text';
import type { PageDetails, Report } from '@/lib/types';

export const SECTIONS = [
  ['fixes', 'Fixes'], ['answers', 'AI answers'], ['summary', 'Scores by area'], ['search', 'In search results'], ['words', 'Keywords on page'],
  ['headings', 'Headings'], ['links', 'Links'], ['images', 'Images'], ['speed', 'Server'], ['social', 'Social'],
  ['access', 'Crawler access'], ['passed', 'Passed checks'],
] as const;

const cut = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
const size = (bytes: number | null) => (bytes == null ? '—' : `${number(Math.round(bytes / 1024))} KB`);

function Rows({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value === null || value === '' ? <span className="text-muted">Not set</span> : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Headline({ report, details }: { report: Report; details: PageDetails }) {
  const { response, links, images, passed } = details;
  return (
    <Figures items={[
      { label: 'Checks passed', value: passed.length, note: `${report.findings.length} to fix` },
      { label: 'Words on the page', value: number(report.words), note: 'Read without running scripts' },
      { label: 'Links', value: number(links.internal.total + links.external.total), note: `${links.internal.total} internal, ${links.external.total} external` },
      { label: 'Images', value: number(images.total), note: `${images.missingAlt ?? 0} without alt text` },
      { label: 'Server first byte', value: response.firstByteMs == null ? '—' : `${number(response.firstByteMs)} ms`, note: 'From our server, one reading' },
      { label: 'HTML size', value: size(response.htmlBytes), note: response.compression ? `Sent with ${response.compression}` : 'Sent without compression' },
      { label: 'Headings', value: details.headings.length },
      { label: 'Structured data types', value: report.schemaTypes.length },
    ]} />
  );
}

export function Areas({ report, details }: { report: Report; details: PageDetails }) {
  const areas = CATEGORIES.map((area) => {
    const failed = report.findings.filter((f) => categoryOf(f.checkId) === area).length;
    const ok = details.passed.filter((id) => categoryOf(id) === area).length;
    return { area, failed, ok, share: ok + failed ? Math.round((100 * ok) / (ok + failed)) : null };
  }).filter((a) => a.share !== null);
  return (
    <Panel title="Scores by area" note="Share of our checks passed in each area">
      <ul className="divide-y divide-line">
        {areas.map((a) => (
          <li key={a.area} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[160px_1fr_170px]">
            <span className="font-medium text-ink">{a.area}</span>
            <span className="block h-2 overflow-hidden rounded bg-sand"><span className="block h-full rounded bg-accent" style={{ width: `${a.share}%` }} /></span>
            <span className="text-muted sm:text-right">{a.share}% · {a.failed} to fix</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function SearchPreview({ report, details }: { report: Report; details: PageDetails }) {
  const b = details.basics;
  return (
    <Panel title="How it may look in search results" note="A preview built from your tags. Search engines may choose their own wording.">
      <div className="border-b border-line p-5">
        <p className="break-all text-[12.5px] text-muted">{report.url}</p>
        <p className="mt-1 text-[19px] leading-snug text-[#1a0dab]">{cut(b.title ?? 'No title', 60)}</p>
        <p className="mt-1 max-w-xl text-body">{b.description ? cut(b.description, 160) : 'No description set.'}</p>
      </div>
      <Rows items={[
        ['Title', b.title && `${b.title} (${b.titleLength} characters)`],
        ['Description', b.description && `${b.description} (${b.descriptionLength} characters)`],
        ['Preferred address (canonical)', b.canonical], ['Robots instruction', b.robots], ['Language', b.language],
        ['Character set', b.charset], ['Mobile viewport', b.mobileViewport ? 'Set' : null], ['Other language versions', b.alternateLanguages],
        ['Structured data', report.schemaTypes.join(', ')], ['Page elements', b.elements == null ? null : `${number(b.elements)}, nested ${b.depth} deep`],
      ]} />
    </Panel>
  );
}

export function Words({ details }: { details: PageDetails }) {
  const yes = (v: boolean) => (v ? 'Yes' : 'No');
  return (
    <Panel title="Keywords on this page" note="The words this page uses most. This is not search volume: it shows what the page is about.">
      {([['1', 'Single words'], ['2', 'Two-word phrases'], ['3', 'Three-word phrases']] as const).map(([key, title]) => (
        <details key={key} open={key !== '3'} className="border-b border-line last:border-b-0">
          <summary className="cursor-pointer px-5 py-3 font-medium text-ink">{title}</summary>
          <DataTable file={`phrases-${key}.csv`} size={10} head={['Phrase', 'Times', 'Share %', 'In title', 'In main heading', 'In description']}
            rows={(details.phrases[key] ?? []).map((p) => [p.phrase, p.count, p.share, yes(p.inTitle), yes(p.inHeading), yes(p.inDescription)])} />
        </details>
      ))}
    </Panel>
  );
}

export function Structure({ details }: { details: PageDetails }) {
  return (
    <Panel title="Headings" note="The page outline as written">
      {details.headings.length === 0 ? <Empty>No headings found.</Empty> : (
        <ul className="max-h-96 space-y-1 overflow-auto p-5">
          {details.headings.map((h, i) => (
            <li key={i} style={{ paddingLeft: (h.level - 1) * 18 }}><span className="mr-2 text-[11px] font-semibold text-muted">H{h.level}</span>{h.text || <span className="text-warn">Empty heading</span>}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function Links({ details }: { details: PageDetails }) {
  return (
    <Panel title="Links on this page" note="Up to 150 of each kind are listed">
      {(['internal', 'external'] as const).map((kind) => (
        <details key={kind} open={kind === 'internal'} className="border-b border-line last:border-b-0">
          <summary className="cursor-pointer px-5 py-3 font-medium capitalize text-ink">{kind} links ({details.links[kind].total})</summary>
          <DataTable file={`${kind}-links.csv`} size={10} head={['Address', 'Link text', 'Followed']}
            rows={details.links[kind].items.map((l) => [l.href, l.text, l.nofollow ? 'No' : 'Yes'])} />
        </details>
      ))}
    </Panel>
  );
}

export function Images({ details }: { details: PageDetails }) {
  return (
    <Panel title="Images" note={`${details.images.total} found · ${details.images.missingAlt ?? 0} without alt text · ${details.images.missingSize ?? 0} without width and height`}>
      <DataTable file="images.csv" size={10} head={['Image', 'Alt text', 'Width', 'Height']}
        rows={details.images.items.map((i) => [i.src, i.alt, i.width, i.height])} />
    </Panel>
  );
}

export function Server({ details }: { details: PageDetails }) {
  const r = details.response;
  return (
    <Panel title="Server and security" note="What the server answered. Real visitor speed needs a Google PageSpeed test.">
      <Rows items={[
        ['Answer', `HTTP ${r.status}`], ['Secure connection (https)', r.https ? 'Yes' : 'No'], ['Redirects on the way', r.redirects],
        ['First byte', r.firstByteMs == null ? null : `${r.firstByteMs} ms`], ['Download of the page', r.downloadMs == null ? null : `${r.downloadMs} ms`],
        ['HTML size', size(r.htmlBytes)], ['Compression', r.compression], ['Server', r.server], ['Caching rule', r.cacheControl],
        ...details.security.map((s): [string, React.ReactNode] => [s.header, s.value && cut(s.value, 160)]),
      ]} />
    </Panel>
  );
}

export function Social({ details }: { details: PageDetails }) {
  return (
    <Panel title="Social sharing tags" note="Used when the page is shared">
      {details.social.length === 0 ? <Empty>No Open Graph or Twitter tags found.</Empty> : <Rows items={details.social.map((s) => [s.tag, s.value])} />}
    </Panel>
  );
}

export function Passed({ details }: { details: PageDetails }) {
  return (
    <Panel title={`Passed checks (${details.passed.length})`}>
      <ul className="grid gap-x-6 gap-y-1.5 p-5 sm:grid-cols-2">
        {details.passed.map((id) => <li key={id}><span aria-hidden className="mr-2 text-[#0a7d0a]">✓</span>{checkName(id)}: no problem found</li>)}
      </ul>
    </Panel>
  );
}

export function Answers({ answers }: { answers: NonNullable<Report['answers']> }) {
  const known = answers.signals.filter((s) => s.passed !== null);
  return (
    <Panel title={`Ready to be quoted in answers: ${known.filter((s) => s.passed).length} of ${known.length}`}
      note="Our own checklist for answer engines. No AI company publishes such a score, and passing does not mean a page will be quoted. It does not change the score above.">
      <ul className="divide-y divide-line">
        {answers.signals.map((s) => (
          <li key={s.id} className="grid gap-1 px-5 py-3 sm:grid-cols-[90px_1fr]">
            <span className={s.passed ? 'font-semibold text-[#0a7d0a]' : s.passed === null ? 'text-muted' : 'font-semibold text-warn'}>{s.passed ? 'Yes' : s.passed === null ? 'Unknown' : 'Not yet'}</span>
            <span><span className="font-medium text-ink">{s.title}</span><span className="block text-muted">{s.found}</span>{s.passed === false && <span className="block">{s.advice}</span>}</span>
          </li>
        ))}
      </ul>
      {answers.questions.length > 0 && <p className="border-t border-line px-5 py-3 text-muted">Questions found: {answers.questions.join(' · ')}</p>}
    </Panel>
  );
}
