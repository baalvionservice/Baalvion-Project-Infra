'use client';

import { useEffect, useState } from 'react';
import { askText, confirmAction, toast } from './ui/feedback';

export type Filters = Record<string, string>;

/**
 * Named filter combinations, kept in this browser for this person. They hold only what is
 * chosen on screen, never records.
 */
export function SavedViews({ screen, userId, current, apply }: { screen: string; userId: string; current: Filters; apply: (filters: Filters) => void }) {
  const key = `media-admin-views:${userId}:${screen}`;
  const [views, setViews] = useState<Record<string, Filters>>({});
  const [chosen, setChosen] = useState('');

  useEffect(() => {
    try { setViews(JSON.parse(localStorage.getItem(key) || '{}')); } catch { setViews({}); }
  }, [key]);

  function store(next: Record<string, Filters>) {
    setViews(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private browsing */ }
  }

  async function save() {
    const name = (await askText('Save these filters', 'Name', { required: true, confirm: 'Save' }))?.trim().slice(0, 40);
    if (!name) return;
    store({ ...views, [name]: current });
    setChosen(name);
    toast('Filters saved in this browser');
  }

  async function remove() {
    if (!(await confirmAction(`Delete the saved filter “${chosen}”?`, 'Delete'))) return;
    const next = { ...views };
    delete next[chosen];
    store(next);
    setChosen('');
  }

  return (
    <span className="savedviews">
      <select
        aria-label="Saved filters"
        value={chosen}
        onChange={(e) => {
          setChosen(e.target.value);
          if (views[e.target.value]) apply(views[e.target.value]);
        }}
      >
        <option value="">Saved filters</option>
        {Object.keys(views).sort().map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      <button type="button" onClick={save}>Save filter</button>
      {views[chosen] && <button type="button" className="danger" onClick={remove}>Delete</button>}
    </span>
  );
}

/** A column heading that sorts: first ascending, then descending. */
export function SortHeader({ field, sort, setSort, children }: { field: string; sort: string; setSort: (sort: string) => void; children: string }) {
  const direction = sort === field ? 'ascending' : sort === `-${field}` ? 'descending' : undefined;
  return (
    <th aria-sort={direction}>
      <button type="button" className="sortbutton" onClick={() => setSort(direction === 'ascending' ? `-${field}` : field)}>
        {children}<span aria-hidden="true">{direction === 'ascending' ? ' ▲' : direction === 'descending' ? ' ▼' : ''}</span>
      </button>
    </th>
  );
}

export function SortSelect({ sort, setSort, options }: { sort: string; setSort: (sort: string) => void; options: readonly (readonly [string, string])[] }) {
  return (
    <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
      <option value="">Newest first</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );
}

/** Only the filters that are set, ready for an address. */
export const query = (filters: Filters) => new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
