'use client';
import { useState } from 'react';
import { api, useData } from '@/lib/client';
import { Column, Load, Table } from '@/components/ui';
import { Card } from '@/components/kit';

/* ---------- Downloads ---------- */

/** One cell of a file that Excel opens. A value that starts like a formula is kept as plain text. */
function cell(value: unknown) {
  if (value == null) return '""';
  const text = Array.isArray(value) ? value.join(', ') : String(value);
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function download(name: string) {
  const rows: Record<string, unknown>[] = await api(`/admin/export/${name}`);
  if (!rows.length) { window.alert('There is nothing to download yet.'); return; }
  const keys = Object.keys(rows[0]);
  const head = keys.map((k) => (k.endsWith('_paise') ? `${k.slice(0, -6)} (rupees)` : k).replace(/_/g, ' '));
  const lines = [head.map(cell), ...rows.map((row) => keys.map((k) => cell(k.endsWith('_paise') && row[k] != null ? Number(row[k]) / 100 : row[k])))];
  // The mark at the start tells Excel the file is UTF-8, so Hindi and other scripts read correctly.
  const url = URL.createObjectURL(new Blob(['﻿' + lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const Download = ({ name }: { name: string }) => (
  <button type="button" className="btn small" onClick={() => download(name).catch((e) => window.alert(e.message))}>Download for Excel</button>
);

/** One admin list: a titled card with search, row actions and, for some, a download. */
export function List({ name, title, help, empty, columns, file }: {
  name: string; title: string; help?: string; empty: string; columns: (reload: () => void) => Column[]; file?: string;
}) {
  const q = useData(`/admin/list/${name}`);
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase();
  const search = (q.data?.length ?? 0) > 5;
  return (
    <Card title={title} help={help} action={(search || file) && (
      <div className="tools">
        {search && <input type="search" className="find" placeholder="Search" aria-label={`Search ${title}`} value={find} onChange={(e) => setFind(e.target.value)} />}
        {file && <Download name={file} />}
      </div>
    )}>
      <Load q={q}>{(rows: any[]) => {
        const shown = words ? rows.filter((row) => JSON.stringify(Object.values(row)).toLowerCase().includes(words)) : rows;
        return <Table rows={shown} empty={words ? 'Nothing matches your search.' : empty} columns={columns(q.reload)} />;
      }}</Load>
    </Card>
  );
}

export const link = (url: string, text = 'Open') => <a href={url} target="_blank" rel="noreferrer">{text}</a>;
/** "campaign.price_approved" reads "Campaign price approved"; "campaign:3" reads "Campaign 3". */
export const words = (code: string) => code.replace(/[._]/g, ' ').replace(':', ' ').replace(/^./, (l) => l.toUpperCase());
