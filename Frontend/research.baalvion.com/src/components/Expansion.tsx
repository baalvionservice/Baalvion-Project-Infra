'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Expansion as Data } from '@/lib/api';
import { short } from '@/lib/format';

const KINDS = [['all', 'All'], ['long_tail', 'Narrower topics'], ['question', 'Questions'], ['shorts', 'Shorts'], ['related', 'Related']] as const;
const KIND_NAME = { long_tail: 'Narrower topic', question: 'Question', shorts: 'Shorts', related: 'Related' } as const;
const OPENING = { open: ['Open', 'good'], mixed: ['Mixed', 'warn'], crowded: ['Crowded', 'bad'], thin: ['Too few videos', ''] } as const;
const INTENT = { learn: 'Wants to learn', compare: 'Comparing options', buy: 'Ready to buy', news: 'Wants news', general: 'General' } as const;

/** Narrower and related keywords read from the same results, each with its own small reading. Searching one runs a fresh search. */
export function Expansion({ data, region, language, to = '/explore' }: { data: Data; region: string; language: string; to?: string }) {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all');
  const [every, setEvery] = useState(false);
  const items = data.items.filter((i) => kind === 'all' || i.kind === kind);
  const link = (q: string) => `${to}?${new URLSearchParams({ q, country: region, lang: language })}`;
  if (data.items.length === 0) return null;
  return (
    <section aria-labelledby="expand-h" style={{ marginTop: 28 }}>
      <h2 id="expand-h" className="h4" style={{ marginTop: 0 }}>Keyword ideas and narrower topics</h2>
      <div className="seg" role="group" aria-label="Kind of keyword" style={{ marginTop: 10, flexWrap: 'wrap', maxWidth: '100%', height: 'auto' }}>
        {KINDS.map(([id, name]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>)}
      </div>
      {items.length === 0 ? <p className="note" style={{ marginTop: 12 }}>None of this kind in these results.</p> : (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Keyword</th><th>Kind</th><th>Why someone searches</th><th className="num">Videos using it</th><th className="num">Typical views</th><th>In these videos</th></tr></thead>
            <tbody>
              {(every ? items : items.slice(0, 12)).map((i) => (
                <tr key={i.phrase}>
                  <td><Link href={link(i.phrase)}>{i.phrase}</Link></td>
                  <td>{KIND_NAME[i.kind]}</td>
                  <td>{INTENT[i.intent]}</td>
                  <td className="num">{i.videos}</td>
                  <td className="num">{short(i.median_views)}</td>
                  <td><span className={`pill ${OPENING[i.opening][1]}`}>{OPENING[i.opening][0]}</span> <span className="note">{i.small_wins} small-channel {i.small_wins === 1 ? 'win' : 'wins'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {items.length > 12 && <p style={{ marginTop: 10 }}><button type="button" className="btn" onClick={() => setEvery(!every)}>{every ? 'Show fewer' : `Show all ${items.length}`}</button></p>}
      {data.clusters.length > 0 && (
        <>
          <h3 style={{ marginTop: 20, fontSize: 17 }}>Groups of related ideas</h3>
          <div className="chips" style={{ marginTop: 8 }}>
            {data.clusters.map((c) => <span key={c.name} className="chip">{c.name}<small>{c.phrases.length} phrases</small></span>)}
          </div>
        </>
      )}
      <p className="note" style={{ marginTop: 12 }}>{data.note} Searching a keyword uses a fresh YouTube search, so choose the ones you care about. Reasons people search are a guide from the wording, not a measurement.</p>
    </section>
  );
}
