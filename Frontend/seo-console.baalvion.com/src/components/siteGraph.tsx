'use client';

import { useMemo, useState } from 'react';
import { DataTable } from './dataTable';
import { Empty, Figures, Notice, Panel } from './ui';
import { layout } from '@/lib/layout';
import { number } from '@/lib/text';
import type { SiteGraph } from '@/lib/types';

// Colours that stay apart from each other; the first group is the largest.
const PALETTE = ['#1d63eb', '#0a8f6a', '#d9822b', '#c2386b', '#0e9bd8', '#8a6d00', '#64748b', '#3b8f2e'];
const NONE = '#9aa1b3';
const colourOf = (group: number) => (group < 0 ? NONE : PALETTE[group % PALETTE.length]!);
const short = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

export function Graph({ graph }: { graph: SiteGraph }) {
  const [chosen, setChosen] = useState<number | null>(null);
  // Links to pages that most of the site links to (menus, footers) say little about topics, and
  // would hide everything else, so they are left out of the picture.
  const shown = useMemo(() => graph.edges.filter(([, b]) => graph.nodes[b]!.in < 0.4 * graph.nodes.length), [graph]);
  const points = useMemo(() => layout(graph.nodes.length, shown, graph.nodes.map((n) => n.group)), [graph, shown]);
  const view = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const side = Math.max(x1 - x0, y1 - y0, 200) + 80;
    return `${(x0 + x1) / 2 - side / 2} ${(y0 + y1) / 2 - side / 2} ${side} ${side}`;
  }, [points]);
  const node = chosen === null ? null : graph.nodes[chosen]!;
  const near = useMemo(() => new Set(chosen === null ? [] : shown.flatMap(([a, b]) => (a === chosen ? [b] : b === chosen ? [a] : []))), [shown, chosen]);
  const { insights: i } = graph;

  return (
    <div className="space-y-6">
      <Figures items={[
        { label: 'Pages mapped', value: number(i.pages) }, { label: 'Links between them', value: number(i.links), note: 'Site-wide menu links are hidden in the picture' },
        { label: 'Topic groups', value: number(i.groups), note: 'Pages that link to each other' }, { label: 'Weakly linked pages', value: number(i.weaklyLinked.length), note: 'One link or none pointing at them' },
      ]} />
      <Panel title="How the pages connect" note="Each dot is a page, each line a link. Colours are topic groups, and bigger dots have more links pointing at them. Select a dot for details.">
        <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
          <svg viewBox={view} role="img" aria-label="Map of the website's pages and the links between them" className="h-[520px] w-full bg-ground/40">
            {shown.map(([a, b], n) => (
              <line key={n} x1={points[a]!.x} y1={points[a]!.y} x2={points[b]!.x} y2={points[b]!.y}
                stroke={chosen !== null && (a === chosen || b === chosen) ? '#181c28' : '#c9cdd9'} strokeWidth={chosen !== null && (a === chosen || b === chosen) ? 3 : 1.2} opacity={chosen !== null && a !== chosen && b !== chosen ? 0.12 : 0.6} />
            ))}
            {graph.nodes.map((n, k) => (
              <circle key={n.url} cx={points[k]!.x} cy={points[k]!.y} r={9 + Math.min(26, Math.sqrt(n.in) * 4)} fill={colourOf(n.group)}
                stroke={k === chosen ? '#181c28' : '#fff'} strokeWidth={k === chosen ? 5 : 2} opacity={chosen !== null && k !== chosen && !near.has(k) ? 0.25 : 1}
                className="cursor-pointer" tabIndex={0} role="button" aria-label={`${n.title || short(n.url)}, ${n.in} links in`}
                onClick={() => setChosen(k === chosen ? null : k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setChosen(k === chosen ? null : k); } }} />
            ))}
          </svg>
          <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
            {node ? (
              <div className="space-y-1.5">
                <p className="font-semibold text-ink">{node.title || short(node.url)}</p>
                <p className="break-all text-[12.5px] text-muted">{node.url}</p>
                <p>{node.in} links in · {node.out} links out</p>
                <p>{node.depth !== null ? `${node.depth} clicks from the home page` : ''}{node.words ? ` · ${number(node.words)} words` : ''}</p>
                <p>{node.group < 0 ? 'Not in a topic group' : `Group: ${graph.groups.find((g) => g.id === node.group)?.topic ?? `#${node.group + 1}`}`}</p>
              </div>
            ) : <p className="text-muted">Nothing selected.</p>}
          </div>
        </div>
      </Panel>

      <Panel title="Topic groups" note="Groups of pages that link to each other. Navigation links that appear on most pages are left out when grouping.">
        {graph.groups.length === 0 ? <Empty>No groups found.</Empty> : (
          <ul className="divide-y divide-line">
            {graph.groups.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: colourOf(g.id) }} />
                <span className="font-semibold text-ink">{g.topic ? `About “${g.topic}”` : `Group ${g.id + 1}`}</span>
                <span className="text-muted">{g.pages} pages · {g.links} links inside</span>
                {i.loosely.includes(g.id) && <span className="text-warn">Pages here barely link to each other</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {i.weaklyLinked.length > 0 && (
        <Panel title="Pages that few pages link to" note="Linking to them from related pages helps readers and crawlers find them.">
          <DataTable file="weakly-linked.csv" size={10} head={['Page', 'Links in']} rows={i.weaklyLinked.map((w) => [w.url, w.in])} />
        </Panel>
      )}
      {i.deep.length > 0 && <Notice tone="warn">{i.deep.length} page{i.deep.length === 1 ? ' is' : 's are'} four or more clicks from the home page, for example {short(i.deep[0]!.url)}.</Notice>}
    </div>
  );
}
