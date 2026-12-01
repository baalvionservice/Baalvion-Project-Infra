'use client';

import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { dayOf, isLate, KINDS, OPEN_STAGES, shortDate, STAGES, type Production as Item } from '@/lib/production';
import { Pager, usePaged } from '@/lib/usePaged';
import { ExportButton } from './ExportButton';
import { ProductionDrawer } from './ProductionDrawer';
import { toast } from './ui/feedback';
import { Icon } from './ui/icons';
import { Alert, Badge, Empty, label, Loading, PageHeader, SearchField, Segmented } from './ui/kit';

type Mode = 'board' | 'calendar' | 'list';
const MODES: [Mode, string][] = [['board', 'Board'], ['calendar', 'Calendar'], ['list', 'Everything']];

function Card({ item, draggable, open }: { item: Item; draggable: boolean; open: () => void }) {
  return (
    <li>
      <button
        className="prodcard"
        draggable={draggable}
        onDragStart={(e: DragEvent) => e.dataTransfer.setData('text/plain', String(item.id))}
        onClick={open}
      >
        <span className="kind">{item.kind}{item.priority === 'high' && <em> · high</em>}</span>
        <b>{item.title}</b>
        <small>{[item.channel_name ?? item.creator_name, item.owner_name ?? 'Unassigned'].filter(Boolean).join(' · ')}</small>
        {item.company_channel_id && !item.approved_at && ['review', 'editing'].includes(item.status) && <small>Needs approval</small>}
        {(item.due_date || item.tasks_total > 0) && (
          <small className="meta">
            {item.due_date && <span className={isLate(item) ? 'late' : undefined}>{isLate(item) ? 'Late · ' : 'Due '}{shortDate(item.due_date)}</span>}
            {item.tasks_total > 0 && <span>{item.tasks_done}/{item.tasks_total} tasks</span>}
          </small>
        )}
      </button>
    </li>
  );
}

function Board({ version, canManage, open, changed }: { version: number; canManage: boolean; open: (id: number) => void; changed: () => void }) {
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState('');

  const load = useCallback(() => fetchData<Item[]>('productions/board').then(setRows, () => setError('Could not load the board.')), []);
  useEffect(() => { load(); }, [load, version]);

  async function drop(event: DragEvent, stage: string) {
    event.preventDefault();
    setOver('');
    const id = Number(event.dataTransfer.getData('text/plain'));
    const item = rows?.find((r) => r.id === id);
    if (!item || item.status === stage) return;
    try {
      await sendData('PATCH', `productions/${id}`, { status: stage });
      setError('');
      toast(`Moved to ${label(stage)}`);
      changed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move it');
    }
  }

  if (!rows) return error ? <Alert>{error}</Alert> : <Loading />;
  return (
    <>
      {error && <Alert>{error}</Alert>}
      {rows.length === 0 && <Empty icon="film" title="Nothing in production">Create the first piece of content to see it here.</Empty>}
      <div className="board">
        {OPEN_STAGES.map((stage) => {
          const column = rows.filter((r) => r.status === stage);
          return (
            <section
              key={stage}
              className={over === stage ? 'column over' : 'column'}
              aria-label={label(stage)}
              onDragOver={(e) => { if (canManage) { e.preventDefault(); setOver(stage); } }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => canManage && drop(e, stage)}
            >
              <h3>{label(stage)} <span>{column.length}</span></h3>
              <ul>
                {column.map((item) => <Card key={item.id} item={item} draggable={canManage} open={() => open(item.id)} />)}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

function Calendar({ version, open }: { version: number; open: (id: number) => void }) {
  const [month, setMonth] = useState(() => dayOf(new Date()).slice(0, 7));
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    setRows(null);
    fetchData<Item[]>(`productions/calendar?month=${month}`).then(
      (data) => { if (!stale) { setRows(data); setError(''); } },
      () => { if (!stale) setError('Could not load the calendar.'); },
    );
    return () => { stale = true; };
  }, [month, version]);

  const [year, number] = month.split('-').map(Number);
  const first = new Date(year, number - 1, 1);
  const blanks = (first.getDay() + 6) % 7;
  const days = new Date(year, number, 0).getDate();
  const today = dayOf(new Date());
  const shift = (by: number) => setMonth(dayOf(new Date(year, number - 1 + by, 1)).slice(0, 7));

  const entries = (day: string) => [
    ...(rows ?? []).filter((r) => r.publish_at && dayOf(new Date(r.publish_at)) === day).map((r) => ({ item: r, publishes: true })),
    ...(rows ?? []).filter((r) => r.due_date === day && r.status !== 'published').map((r) => ({ item: r, publishes: false })),
  ];

  return (
    <>
      {error && <Alert>{error}</Alert>}
      <div className="calendarbar">
        <button onClick={() => shift(-1)}>Previous</button>
        <h2>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button onClick={() => shift(1)}>Next</button>
        <span className="legend"><i className="publish" /> Publishes <i className="due" /> Deadline</span>
      </div>
      <div className="calendar">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="weekday">{d}</div>)}
        {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} className="day blank" />)}
        {Array.from({ length: days }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`;
          const list = entries(day);
          return (
            <div key={day} className={`day${day === today ? ' today' : ''}${list.length ? '' : ' free'}`}>
              <span className="number">{i + 1}</span>
              {list.map(({ item, publishes }) => (
                <button key={`${item.id}-${publishes}`} className={publishes ? 'entry publish' : 'entry due'} title={`${publishes ? 'Publishes' : 'Deadline'}: ${item.title}`} onClick={() => open(item.id)}>
                  {item.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Everything({ version, open, search: initial }: { version: number; open: (id: number) => void; search?: string }) {
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Item>(`productions?status=${status}&kind=${kind}`, initial);

  useEffect(() => { if (version) run(); }, [version, run]);

  return (
    <>
      <Segmented value={status} options={STAGES} onChange={setStatus} />
      <div className="toolbar">
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Every type</option>
          {KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
        </select>
        <SearchField value={search} onChange={setSearch} placeholder="Search titles" />
      </div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="film" title="Nothing matches" />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead><tr><th>Title</th><th>Type</th><th>Stage</th><th>Owner</th><th>Deadline</th><th>Publishes</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><button className="link" onClick={() => open(r.id)}>{r.title}</button></td>
                  <td>{label(r.kind)}</td>
                  <td><Badge value={r.status} /></td>
                  <td>{r.owner_name ?? '—'}</td>
                  <td className={isLate(r) ? 'late' : undefined}>{r.due_date ? shortDate(r.due_date) : '—'}</td>
                  <td>{r.published_url ? <a href={r.published_url} target="_blank" rel="noopener noreferrer">Published</a> : r.publish_at ? new Date(r.publish_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function Production({ me, focus }: { me: Me; focus?: Focus }) {
  const [mode, setMode] = useState<Mode>('board');
  const [openId, setOpenId] = useState<number | null | undefined>(focus?.id);
  const [version, setVersion] = useState(0);
  const canManage = me.permissions.includes('production.manage');
  const changed = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <>
      <PageHeader title="Production" description="Every piece of content, from first idea to published.">
        {canManage && <ExportButton kind="productions" />}
        {canManage && (
          <button className="primary" onClick={() => setOpenId(null)}><Icon name="plus" /> New production</button>
        )}
      </PageHeader>
      <div className="segmented" role="group" aria-label="View">
        {MODES.map(([value, text]) => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{text}</button>)}
      </div>
      {mode === 'board' && <Board version={version} canManage={canManage} open={setOpenId} changed={changed} />}
      {mode === 'calendar' && <Calendar version={version} open={setOpenId} />}
      {mode === 'list' && <Everything version={version} open={setOpenId} />}
      {openId !== undefined && (
        <ProductionDrawer
          id={openId}
          canManage={canManage}
          canLinkCreators={me.permissions.includes('directory.read')}
          canApprove={me.permissions.includes('production.approve')}
          userId={String(me.user_id)}
          close={() => setOpenId(undefined)}
          changed={changed}
        />
      )}
    </>
  );
}
