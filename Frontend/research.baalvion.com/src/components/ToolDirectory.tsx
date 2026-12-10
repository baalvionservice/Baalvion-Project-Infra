'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AREAS, TOOLS } from '@/lib/tools';

const ABOUT: Record<string, string> = {
  '/projects': 'Group a channel, keywords and competitors under one name.',
  '/dashboard': 'Your channels, saved keywords and what to do next.',
  '/audit': 'Check a channel’s uploads and get the fixes that matter first.',
  '/rank': 'Where your video or channel appears in YouTube search, per country, day by day.',
  '/channels': 'Open any channel by link, or connect your own for private numbers.',
  '/outliers': 'Videos beating their channel’s size, title shapes, thumbnails and title changes.',
  '/compare': 'Channels side by side on public numbers.',
  '/top-videos': 'The most-watched videos of a channel.',
  '/gap': 'Tags competitors use that you do not.',
  '/niches': 'Searched topics with an Enter, Wait or Avoid verdict.',
  '/explore': 'Whether a small channel can win a keyword, with the videos behind the answer.',
  '/shorts': 'What small channels get from Shorts on a topic.',
  '/long-form': 'The same reading for long videos.',
  '/hidden': 'Topics where small channels beat their size.',
  '/micro-niches': 'Narrower topics inside a broad one.',
  '/publishing-time': 'Days and hours the videos in a search were published.',
  '/trending': 'YouTube’s most popular videos by country.',
  '/tracking': 'How a saved keyword’s score changes.',
  '/strategy': 'Sort keywords into a content plan.',
  '/account': 'Your saved keywords and tracked channels.',
  '/seo-check': 'Check a title, description and tags before you publish.',
  '/analyzer': 'Preview and check a title and thumbnail.',
  '/thumbnails': 'Make a thumbnail and see it at phone size.',
  '/clips': 'Cut vertical or square clips from your own video.',
  '/ai': 'Ideas, titles and script outlines. Uses monthly credits.',
  '/workspace': 'Move a video from idea to published with checklists and approvals.',
  '/protect': 'Check for policy and copyright risks.',
  '/business': 'Brand deals, deliverables and invoices.',
  '/reports': 'Build, save, export and print reports.',
  '/extension': 'Scores on YouTube itself, from your browser.',
};

/** Every working tool, searchable. The list is the same one the menu uses, so nothing here is unbuilt. */
export function ToolDirectory() {
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase();
  const tools = TOOLS.filter((t) => ABOUT[t.href] && `${t.label} ${t.keywords ?? ''} ${ABOUT[t.href]}`.toLowerCase().includes(words));
  return (
    <div className="ds">
      <input className="input" type="search" aria-label="Find a tool" placeholder="Find a tool, for example thumbnail or competitor" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: 460 }} />
      {tools.length === 0 && <p className="muted">No tool matches “{find}”.</p>}
      {AREAS.map((area) => {
        const inArea = tools.filter((t) => t.area === area.id);
        if (!inArea.length) return null;
        const groups = [...new Set(inArea.map((t) => t.group ?? area.label))];
        return groups.map((g) => (
          <section key={`${area.id}-${g}`}>
            <h2 className="ds-h">{g}</h2>
            <div className="ds-tools">
              {inArea.filter((t) => (t.group ?? area.label) === g).map((t) => (
                <Link key={t.href} href={t.href} className="dcard ds-tool">
                  <span aria-hidden="true">{t.icon}</span>
                  <div><b>{t.label}</b><p className="muted">{ABOUT[t.href]}</p></div>
                </Link>
              ))}
            </div>
          </section>
        ));
      })}
    </div>
  );
}
