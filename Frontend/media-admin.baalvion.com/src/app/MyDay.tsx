'use client';

import type { Focus, View } from '@/lib/nav';
import { shortDate } from '@/lib/production';
import { Empty } from './ui/kit';

interface Item {
  id: number;
  title: string;
  detail: string;
  due?: string | null;
  publish_at?: string | null;
  q: string;
}

export interface Group {
  key: string;
  text: string;
  view: View;
  count: number;
  items: Item[];
  tone?: 'bad' | 'warn';
}

export interface MyDayData {
  mine: Group[];
  alerts: Group[];
}

/** Date-only values and full timestamps both read as "3 Dec". */
const day = (value: string) => (value.length === 10 ? shortDate(value) : new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));

function Groups({ title, groups, empty, open }: { title: string; groups: Group[]; empty: string; open: (view: View, focus?: Focus) => void }) {
  return (
    <section className="block">
      <h3>{title}</h3>
      {groups.length === 0 && <Empty icon="check" title={empty} />}
      {groups.map((group) => (
        <div key={group.key} className="daygroup">
          <button className="daygrouphead" onClick={() => open(group.view)}>
            <span className={`badge ${group.tone ?? ''}`}>{group.count}</span>
            <b>{group.text}</b>
          </button>
          <ul>
            {group.items.map((item, index) => {
              const when = item.publish_at ? `Publishes ${day(item.publish_at)}` : item.due ? `Due ${day(item.due)}` : '';
              return (
                <li key={`${item.id}-${index}`}>
                  <button className="link" onClick={() => open(group.view, item.q ? { q: item.q, id: item.id } : undefined)}>{item.title}</button>
                  <small>{[item.detail, when].filter(Boolean).join(' · ')}</small>
                </li>
              );
            })}
          </ul>
          {group.count > group.items.length && <p className="muted">and {group.count - group.items.length} more</p>}
        </div>
      ))}
    </section>
  );
}

export function MyDay({ data, open }: { data: MyDayData; open: (view: View, focus?: Focus) => void }) {
  return (
    <div className="myday">
      <Groups title="Needs attention" groups={data.alerts} empty="No alerts" open={open} />
      <Groups title="My work" groups={data.mine} empty="Nothing is assigned to you" open={open} />
    </div>
  );
}
