'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchPage, type Me, type Row } from '@/lib/api';
import type { Focus, Screen, View } from '@/lib/nav';
import { Icon, type IconName } from './ui/icons';

interface Result {
  key: string;
  title: string;
  hint: string;
  icon: IconName;
  view: View;
  focus?: Focus;
}

interface Source {
  view: View;
  icon: IconName;
  allowed: (me: Me) => boolean;
  path: string;
  result: (row: Row) => { title: string; hint: string; q: string };
}

const SOURCES: Source[] = [
  { view: 'production', icon: 'film', allowed: (me) => me.permissions.includes('production.read'), path: 'productions', result: (r) => ({ title: r.title, hint: `${r.kind} · ${r.status}`, q: r.title }) },
  { view: 'creators', icon: 'users', allowed: (me) => me.permissions.includes('creator.read'), path: '/brand-bff/media-creators', result: (r) => ({ title: r.display_name, hint: `Creator · ${r.status}`, q: r.email }) },
  { view: 'brands', icon: 'building', allowed: (me) => me.permissions.includes('brand.read'), path: 'brands', result: (r) => ({ title: r.company_name, hint: `Brand · ${r.status}`, q: r.company_name }) },
  { view: 'briefs', icon: 'megaphone', allowed: (me) => me.permissions.includes('brief.read'), path: 'briefs', result: (r) => ({ title: r.title, hint: `Brief · ${r.status}`, q: r.title }) },
  { view: 'support', icon: 'support', allowed: (me) => me.permissions.includes('ticket.read'), path: 'tickets', result: (r) => ({ title: r.subject, hint: `Support #${r.id} · ${r.status}`, q: r.subject }) },
  { view: 'inbox', icon: 'inbox', allowed: (me) => me.permissions.some((p) => p.startsWith('enquiry.')), path: '/brand-bff/enquiries', result: (r) => ({ title: r.name, hint: `${r.type} · ${r.status}`, q: r.email }) },
];

export function CommandPalette({ me, screens, open, close }: { me: Me; screens: Screen[]; open: (view: View, focus?: Focus) => void; close: () => void }) {
  const [text, setText] = useState('');
  const [records, setRecords] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const term = text.trim();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    setRecords([]);
    if (term.length < 2) {
      setBusy(false);
      return;
    }
    let stale = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      const found = await Promise.all(
        SOURCES.filter((s) => s.allowed(me)).map((source) =>
          fetchPage<Row>(`${source.path}?${new URLSearchParams({ q: term, limit: '5' })}`).then(
            ({ rows }) =>
              rows.slice(0, 5).map((row) => {
                const { title, hint, q } = source.result(row);
                return { key: `${source.view}-${row.id}`, title, hint, icon: source.icon, view: source.view, focus: { q, id: row.id } };
              }),
            () => [],
          ),
        ),
      );
      if (stale) return;
      setRecords(found.flat());
      setBusy(false);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [term, me]);

  const jumps: Result[] = screens
    .filter((s) => s.label.toLowerCase().includes(term.toLowerCase()))
    .map((s) => ({ key: s.view, title: s.label, hint: 'Go to screen', icon: s.icon, view: s.view }));
  const results = [...records, ...jumps];

  useEffect(() => setActive(0), [term, records.length]);
  useEffect(() => {
    list.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function choose(result: Result) {
    open(result.view, result.focus);
    close();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (results.length ? (i + step + results.length) % results.length : 0));
    }
    if (event.key === 'Enter' && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  }

  return (
    <dialog ref={dialog} className="palette" aria-label="Search" onCancel={close} onClick={(e) => e.target === dialog.current && close()}>
      <input autoFocus value={text} placeholder="Search content, creators, brands, requests or screens" onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
      <ul ref={list}>
        {results.map((result, i) => (
          <li key={result.key}>
            <button className={i === active ? 'active' : undefined} onMouseMove={() => setActive(i)} onClick={() => choose(result)}>
              <Icon name={result.icon} />
              {result.title}
              <small>{result.hint}</small>
            </button>
          </li>
        ))}
        {results.length === 0 && !busy && <li className="empty">Nothing matches “{term}”.</li>}
      </ul>
      <footer>{busy ? 'Searching…' : '↑ ↓ to move · Enter to open · Esc to close'}</footer>
    </dialog>
  );
}
